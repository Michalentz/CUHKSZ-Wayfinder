import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildWxss, convertCss } from './build-wxss.mjs';

const lines = (css) => convertCss(css).split('\n');

describe('lowered CSS as WXSS', () => {
  it('flattens layers in their declared order, with unlayered rules last', () => {
    const out = lines(`@layer theme, base, utilities;
      .glass { color: red }
      @layer utilities { .p-4 { padding: 1rem } }
      @layer base { html, :host { line-height: 1.5 } }
      @layer theme { :root { --c: 1px } }`);
    expect(out).toEqual(['page{--c:1px}', 'page{line-height:1.5}', '.p-4{padding:16px}', '.glass{color:red}']);
  });

  it('renames classes, turns breakpoints and reduced motion into root classes, rem into px, dvh into vh', () => {
    const out = lines(`@media (min-width: 40rem) { .sm\\:hidden { display: none } }
      @media (min-width: 768px) { .md\\:w-\\[22rem\\] { width: 22rem } }
      @media (prefers-reduced-motion: reduce) { .animate-spin { animation: none } }
      .bg-white\\/60 { background: rgb(255 255 255 / .6) }
      .h-\\[60dvh\\] { height: 60dvh }`);
    expect(out).toEqual([
      '.bp-sm .sm_chidden{display:none}',
      '.bp-md .md_cw-_b22rem_e{width:352px}',
      '.wf-reduced .animate-spin{animation:none}',
      '.bg-white_s60{background:rgb(255 255 255 / .6)}',
      '.h-_b60dvh_e{height:60vh}',
    ]);
  });

  it('turns elements into classes and * into view, and keeps :not() free of the view prefix', () => {
    const out = lines(`*, :after, :before { box-sizing: border-box }
      button:disabled { opacity: .5 }
      .space-y-2 > :not(:last-child) { margin-bottom: .5rem }
      ul li { margin: 0 }`);
    expect(out).toEqual([
      'view{box-sizing:border-box}',
      '.t-button.is-disabled{opacity:.5}',
      '.space-y-2>view:not(:last-child){margin-bottom:8px}',
      '.t-ul .t-li{margin:0}',
    ]);
  });

  it('drops what a touch screen or the page data cannot match', () => {
    const out = convertCss(`.hover\\:bg-white:hover { background: white }
      .focus\\:ring:focus-visible { outline: 0 }
      [hidden] { display: none }
      @media (hover: hover) { .x:hover { color: red } }`);
    expect(out.trim()).toBe('');
  });

  it("gives a placeholder:… class to the input's placeholder-class", () => {
    expect(lines('.placeholder\\:text-ink-soft\\/70::placeholder { color: gray }')).toEqual(['.ph-placeholder_ctext-ink-soft_s70{color:gray}']);
  });
});

describe('the stylesheet of the real project', () => {
  it('builds, with the layout classes the app uses and nothing WXSS rejects', async () => {
    const wx = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const { wxss } = await buildWxss({ root: path.resolve(wx, '..'), wx });
    for (const sel of ['.wf-page', '.wf-map', '.bp-md ', '.bp-sm ', '.glass', '.t-button', '.wf-checkbox']) expect(wxss).toContain(sel);
    // every selector is plain WXSS: classes, page/view/input/slider, combinators and structural pseudo-classes
    const rules = wxss.split('\n').filter((l) => l && !l.startsWith('/*') && !l.startsWith('@keyframes'));
    for (const rule of rules) {
      const sel = rule.slice(0, rule.indexOf('{'));
      expect(sel, rule).toMatch(/^[\w\-.,>+~:() #]+$/);
      expect(sel, rule).not.toMatch(/:hover|:focus|:active/);
    }
    expect(wxss).not.toMatch(/@layer|@property|@media|@supports/);
    // (class names keep their original spelling, so only the declarations are checked for units)
    const decls = rules.map((r) => r.slice(r.indexOf('{'))).join('\n');
    expect(decls).not.toMatch(/\d+(\.\d+)?rem\b|\ddvh|oklch\(|color-mix\(/);
  }, 60000);
});
