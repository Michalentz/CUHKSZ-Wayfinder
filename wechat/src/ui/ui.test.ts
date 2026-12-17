import { createElement as h, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import * as events from './events';
import { base64, Container, containerData, styleString, type UINode } from './nodes';
import { createUIRoot } from './reconciler';
import { attach, onSnapshot } from './sink';
import { escapeClass, wxClasses } from './wxclass';

const tick = () => new Promise((r) => setTimeout(r, 20));

/** A page stand-in: applies setData paths to its data, as WeChat's view layer does. */
function fakePage() {
  const data: Record<string, unknown> = { t: { k: [] } };
  return {
    data,
    setData(patch: Record<string, unknown>) {
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.replace(/\[(\d+)\]/g, '.$1').split('.');
        let o = data as Record<string, unknown>;
        for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] as Record<string, unknown>;
        o[parts[parts.length - 1]] = value;
      }
    },
  };
}

const container = new Container(() => 't');
onSnapshot(() => ({ 't.k': containerData(container) }));
const root = createUIRoot(container);
const page = fakePage();
attach(page);

const tree = () => (page.data.t as { k: UINode[] }).k;
function find(nodes: UINode[], pred: (n: UINode) => boolean): UINode | undefined {
  for (const n of nodes) {
    if (pred(n)) return n;
    const k = n.k && find(n.k, pred);
    if (k) return k;
  }
  return undefined;
}
const text = (nodes: UINode[]): string => nodes.map((n) => (n.n === 't' ? String(n.v) : text(n.k ?? []))).join('');

afterEach(async () => {
  root.render(null);
  await tick();
});

describe('class names for WXSS', () => {
  it('renames the characters a WXSS selector cannot hold, the same way every time', () => {
    expect(escapeClass('sm:hidden')).toBe('sm_chidden');
    expect(escapeClass('bg-white/60')).toBe('bg-white_s60');
    expect(escapeClass('size-3.5')).toBe('size-3_d5');
    expect(escapeClass('max-w-[60vw]')).toBe('max-w-_b60vw_e');
    expect(escapeClass('grid-cols-[1fr_auto]')).toBe('grid-cols-_b1fr__auto_e');
    expect(escapeClass('2xl:block')).toBe('_N2xl_cblock');
    expect(wxClasses('  flex  md:hidden ')).toBe('flex md_chidden');
  });
  it('gives distinct names to distinct classes, all valid identifiers', () => {
    const names = ['a_b', 'a:b', 'a/b', 'a.b', 'a__b', 'a_cb', '-mt-1', 'top-[calc(1rem+2px)]', 'text-[10px]', '!p-0'];
    const out = names.map(escapeClass);
    expect(new Set(out).size).toBe(names.length);
    for (const o of out) expect(o).toMatch(/^-?[A-Za-z_][A-Za-z0-9_-]*$/);
  });
});

describe('helpers', () => {
  it('encodes base64 like Buffer, Chinese included', () => {
    for (const s of ['<svg/>', '北 N', 'a', 'ab', 'abc', 'Wayfinder 校园导航 ✓']) expect(base64(s)).toBe(Buffer.from(s, 'utf8').toString('base64'));
  });
  it('writes React style objects as CSS, with px where React adds them', () => {
    expect(styleString({ width: 10, opacity: 0.5, zIndex: 3, backgroundColor: 'red', WebkitMask: 'x', '--wf-heading': '4deg', margin: 0 })).toBe(
      'width:10px;opacity:0.5;z-index:3;background-color:red;-webkit-mask:x;--wf-heading:4deg;margin:0;',
    );
  });
});

describe('the UI renderer', () => {
  it('renders elements to page data: tags as classes, Tailwind names renamed, text, icons, inputs', async () => {
    root.render(
      h('div', { className: 'flex sm:hidden', 'data-hud': 'top' },
        h('button', { type: 'button', 'aria-label': 'Close', disabled: true }, 'x'),
        h('svg', { viewBox: '0 0 24 24', className: 'size-4', fill: 'none', stroke: 'currentColor' }, h('path', { d: 'M6 6l12 12' })),
        h('svg', { viewBox: '0 0 32 32' }, h('path', { d: 'M16 3 21 16H11Z', fill: '#e5484d' })),
        h('input', { type: 'search', value: 'lib', placeholder: 'Search', className: 'placeholder:text-ink-soft/70 w-full', onChange: () => {} }),
        h('input', { type: 'range', min: 50, max: 150, step: 5, value: 100, onChange: () => {} }),
        h('div', { className: 'overflow-y-auto flex gap-2 p-1' }, 'scrolls'),
      ),
    );
    await tick();
    const [div] = tree();
    expect(div).toMatchObject({ n: 'v', c: 't-div flex sm_chidden wf-hud', h: 'top' });
    const [btn, mask, image, input, slider, scroller] = div.k!;
    expect(btn).toMatchObject({ n: 'v', c: 't-button is-disabled', al: 'Close' });
    expect(btn.k![0]).toMatchObject({ n: 't', v: 'x' });
    expect(mask.n).toBe('ic');
    expect(mask.s).toContain('-webkit-mask:url(data:image/svg+xml;base64,');
    expect(mask.s).toContain('background-color:currentColor');
    expect(Buffer.from(/base64,([^)]*)\)/.exec(mask.s!)![1], 'base64').toString()).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M6 6l12 12"></path></svg>',
    );
    expect(image.s).toContain('background:url(data:image/svg+xml;base64,');
    expect(input).toMatchObject({ n: 'in', v: 'lib', p: 'Search', pc: 'ph-placeholder_ctext-ink-soft_s70', c: 't-input w-full', ct: 'search' });
    expect(slider).toMatchObject({ n: 'sl', mn: 50, mx: 150, st: 5, v: 100 });
    expect(scroller).toMatchObject({ n: 'sv', sy: true, sx: false, c: 't-div overflow-y-auto p-1', ic: 'flex gap-2' });
  });

  it('lays out a sideways scroller in a row', async () => {
    root.render(h('div', { className: 'flex gap-1.5 overflow-x-auto' }, h('button', null, 'All'), h('button', null, 'Upper')));
    await tick();
    expect(tree()[0]).toMatchObject({ n: 'sv', sx: true, sy: false, c: 't-div overflow-x-auto', ic: 'flex gap-1_d5 wf-sx' });
  });

  it('sends only what changed, by data path', async () => {
    const sent: string[] = [];
    function Counter() {
      const [n, setN] = useState(0);
      return h('div', { className: n ? 'on' : 'off' }, h('span', null, 'count '), h('button', { onClick: () => setN(n + 1) }, String(n)));
    }
    root.render(h(Counter));
    await tick();
    attach({ setData: (d) => { sent.push(...Object.keys(d)); page.setData(d); } });
    await tick();
    sent.length = 0;
    const btn = find(tree(), (n) => n.c === 't-button')!;
    events.tap(btn.i);
    await tick();
    expect(sent.sort()).toEqual(['t.k[0].c', 't.k[0].k[1].k[0].v']);
    expect(text(tree())).toBe('count 1');
    attach(page);
  });

  it('bubbles taps like the DOM, with stopPropagation and disabled buttons', async () => {
    const log: string[] = [];
    root.render(
      h('div', { onClick: () => log.push('outer') },
        h('button', { onClick: () => log.push('button') }, h('span', null, 'go')),
        h('button', { onClick: (e: { stopPropagation(): void }) => { log.push('stop'); e.stopPropagation(); } }, 'stop'),
        h('button', { disabled: true, onClick: () => log.push('disabled') }, 'off'),
      ),
    );
    await tick();
    const span = find(tree(), (n) => n.c === 't-span')!;
    events.tap(span.i);
    const [, , stop, off] = [null, null, ...tree()[0].k!.slice(1)];
    events.tap(stop!.i);
    events.tap(off!.i);
    expect(log).toEqual(['button', 'outer', 'stop']);
  });

  it('opens <details> from its <summary>, toggles a checkbox from its <label>, copies links', async () => {
    const changes: boolean[] = [];
    const copied: string[] = [];
    events.setLinkOpener((href) => copied.push(href));
    function Form() {
      const [on, setOn] = useState(false);
      return h('div', null,
        h('details', null, h('summary', null, 'Data sources'), h('ul', null, h('li', null, 'OpenStreetMap'))),
        h('label', null, h('input', { type: 'checkbox', checked: on, onChange: (e: { target: { checked: boolean } }) => { changes.push(e.target.checked); setOn(e.target.checked); } }), h('span', null, 'Reduce motion')),
        h('a', { href: 'https://example.org/timetable' }, 'timetable'),
      );
    }
    root.render(h(Form));
    await tick();
    expect(text(tree())).not.toContain('OpenStreetMap');
    events.tap(find(tree(), (n) => n.c === 't-summary')!.i);
    await tick();
    expect(text(tree())).toContain('OpenStreetMap');
    expect(find(tree(), (n) => n.c?.startsWith('t-details') ?? false)!.c).toContain('is-open');
    events.tap(find(tree(), (n) => n.c === 't-span')!.i);
    await tick();
    expect(changes).toEqual([true]);
    expect(find(tree(), (n) => n.n === 'cb')!.on).toBe(true);
    events.tap(find(tree(), (n) => n.c === 't-a')!.i);
    expect(copied).toEqual(['https://example.org/timetable']);
  });

  it('passes typing to onChange and keeps the page data equal to what the input shows', async () => {
    function Search() {
      const [q, setQ] = useState('');
      return h('div', null, h('input', { type: 'text', value: q, onChange: (e: { target: { value: string } }) => setQ(e.target.value) }), h('p', null, `q=${q}`));
    }
    root.render(h(Search));
    await tick();
    const input = find(tree(), (n) => n.n === 'in')!;
    events.typed(input.i, 'lib');
    await tick();
    expect(text(tree())).toBe('q=lib');
    expect(find(tree(), (n) => n.n === 'in')!.v).toBe('lib');
  });

  it('lets refs write styles (labels hide themselves this way)', async () => {
    let el: { style: Record<string, string> } | null = null;
    root.render(h('div', { ref: (x: unknown) => { el = x as typeof el; }, style: { color: 'red' } }, 'label'));
    await tick();
    el!.style.display = 'none';
    await tick();
    expect(tree()[0].s).toBe('color:red;display:none;');
  });

  it('tells document listeners about taps anywhere, with the target, so popovers can close', async () => {
    const seen: unknown[] = [];
    root.render(h('div', null, 'panel'));
    await tick();
    const off = events.listen('pointerdown', (e) => seen.push((e as { target: unknown }).target));
    events.pointerDown(tree()[0].i);
    events.pointerDown(null);
    off();
    events.pointerDown(null);
    expect(seen.length).toBe(2);
    expect(seen[1]).toBe(null);
  });
});
