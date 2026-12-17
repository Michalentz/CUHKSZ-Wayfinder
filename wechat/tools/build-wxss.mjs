/**
 * The website's stylesheet (src/index.css with Tailwind) for the Mini Program, as WXSS.
 *
 *   1. Tailwind compiles src/index.css over the classes used in src/ and wechat/src/, as the
 *      website's build does.
 *   2. lightningcss lowers newer CSS for older WebViews (oklch colours, nesting, colour fallbacks).
 *   3. Then this file rewrites what WXSS cannot hold or a Mini Program does not have:
 *      - class names with ":" "/" "." "[" … are renamed (wechat/src/ui/wxclass.ts, shared with the runtime)
 *      - HTML element selectors (button, p, ul…) become classes the runtime puts on each view (.t-button…)
 *      - html, body, :root become page; * becomes view
 *      - @layer blocks are flattened in their declared order (theme, base, components, utilities)
 *      - breakpoints (@media width >= 40rem…) become root classes the page sets from the window width
 *        (.bp-sm .x), so they do not depend on media query support in WXSS
 *      - prefers-reduced-motion becomes the root class .wf-reduced (the app's own reduce-motion setting)
 *      - hover and focus rules, attribute selectors and browser-only pseudo-elements are dropped (touch
 *        screens; no attributes in the page's data); :disabled becomes .is-disabled;
 *        ::placeholder becomes a class for the input's placeholder-class
 *      - rem becomes px (16 px to the rem), dvh becomes vh
 */
import fs from 'node:fs';
import path from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { transform } from 'lightningcss';
import { escapeClass } from '../src/ui/wxclass.ts';

const BREAKPOINTS = { 40: 'bp-sm', 48: 'bp-md', 64: 'bp-lg', 80: 'bp-xl', 96: 'bp-2xl' };
const DROP_PSEUDO = new Set([
  'hover', 'focus', 'focus-visible', 'focus-within', 'active', 'visited', 'link', 'any-link', 'target', 'autofill', 'placeholder-shown',
  'popover-open', 'open', 'checked', 'indeterminate', 'default', 'required', 'optional', 'valid', 'invalid', 'user-valid', 'user-invalid',
  'in-range', 'out-of-range', 'read-only', 'read-write', 'enabled', 'host', 'modal', 'fullscreen', 'scope', 'defined', 'playing', 'paused',
]);
const KEEP_PSEUDO = new Set(['first-child', 'last-child', 'only-child', 'nth-child', 'nth-last-child', 'first-of-type', 'last-of-type', 'only-of-type', 'nth-of-type', 'nth-last-of-type', 'empty']);

// ---------------------------------------------------------------------------------------------
// a small CSS parser (enough for lowered Tailwind output)

function skipString(css, i) {
  const q = css[i];
  for (i++; i < css.length; i++) {
    if (css[i] === '\\') i++;
    else if (css[i] === q) return i;
  }
  return i;
}

/** Index of the character that closes the block opened at `open`. */
function matchBrace(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (c === '"' || c === "'") i = skipString(css, i);
    else if (c === '\\') i++;
    else if (c === '/' && css[i + 1] === '*') i = css.indexOf('*/', i + 2) + 1;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  throw new Error('unbalanced braces in CSS');
}

const NESTED_AT = new Set(['media', 'supports', 'layer', 'container', 'keyframes', '-webkit-keyframes', 'document', 'starting-style', 'scope']);

function parse(css) {
  const nodes = [];
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;
    if (css.startsWith('/*', i)) {
      i = css.indexOf('*/', i + 2) + 2;
      continue;
    }
    // the prelude runs to "{" or ";" outside strings and brackets
    let j = i;
    let paren = 0;
    for (; j < css.length; j++) {
      const c = css[j];
      if (c === '"' || c === "'") j = skipString(css, j);
      else if (c === '\\') j++;
      else if (c === '(' || c === '[') paren++;
      else if (c === ')' || c === ']') paren--;
      else if (paren === 0 && (c === '{' || c === ';')) break;
    }
    const prelude = css.slice(i, j).trim();
    if (css[j] === ';' || j >= css.length) {
      nodes.push({ type: 'statement', prelude });
      i = j + 1;
      continue;
    }
    const close = matchBrace(css, j);
    const body = css.slice(j + 1, close);
    if (prelude.startsWith('@')) {
      const name = prelude.slice(1).split(/[\s(]/)[0];
      const params = prelude.slice(1 + name.length).trim();
      if (NESTED_AT.has(name)) nodes.push({ type: 'at', name, params, children: name.endsWith('keyframes') ? body : parse(body) });
      else nodes.push({ type: 'at', name, params, decls: body });
    } else nodes.push({ type: 'rule', selector: prelude, decls: body });
    i = close + 1;
  }
  return nodes;
}

// ---------------------------------------------------------------------------------------------
// selectors

function splitTop(text, sep) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = skipString(text, i);
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && c === sep) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

function readIdent(s, i) {
  let v = '';
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const hex = /^[0-9a-fA-F]{1,6}/.exec(s.slice(i + 1));
      if (hex) {
        v += String.fromCodePoint(parseInt(hex[0], 16));
        i += 1 + hex[0].length;
        if (s[i] === ' ') i++;
      } else {
        v += s[i + 1];
        i += 2;
      }
    } else if (/[A-Za-z0-9_\-\u0080-￿]/.test(c)) {
      v += c;
      i++;
    } else break;
  }
  return [v, i];
}

function readParens(s, i) {
  // s[i] === '('
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === '(') depth++;
    else if (s[j] === ')' && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  throw new Error(`unbalanced parens in selector ${s}`);
}

/** A complex selector as [compound, combinator, compound, …]; a compound is a list of parts. */
function tokenize(sel) {
  const out = [];
  let compound = [];
  let i = 0;
  const end = () => {
    if (compound.length) out.push(compound);
    compound = [];
  };
  while (i < sel.length) {
    const c = sel[i];
    if (/\s/.test(c) || c === '>' || c === '+' || c === '~') {
      let comb = ' ';
      while (i < sel.length && /[\s>+~]/.test(sel[i])) {
        if (sel[i] !== ' ' && !/\s/.test(sel[i])) comb = sel[i];
        i++;
      }
      end();
      if (out.length && i < sel.length) out.push(comb);
      continue;
    }
    if (c === '.') {
      const [v, j] = readIdent(sel, i + 1);
      compound.push({ t: 'class', v });
      i = j;
    } else if (c === '#') {
      const [v, j] = readIdent(sel, i + 1);
      compound.push({ t: 'id', v });
      i = j;
    } else if (c === '*') {
      compound.push({ t: 'universal' });
      i++;
    } else if (c === '[') {
      let j = i;
      while (sel[j] !== ']') j += sel[j] === '\\' ? 2 : 1;
      compound.push({ t: 'attr', v: sel.slice(i, j + 1) });
      i = j + 1;
    } else if (c === ':') {
      const el = sel[i + 1] === ':';
      const [name, j] = readIdent(sel, i + (el ? 2 : 1));
      let args = null;
      let k = j;
      if (sel[j] === '(') [args, k] = readParens(sel, j);
      compound.push({ t: el ? 'pseudo-el' : 'pseudo', v: name.toLowerCase(), args });
      i = k;
    } else if (c === '&') {
      compound.push({ t: 'nesting' });
      i++;
    } else {
      const [v, j] = readIdent(sel, i);
      if (!v) throw new Error(`cannot read selector "${sel}" at ${i}`);
      compound.push({ t: 'type', v: v.toLowerCase() });
      i = j;
    }
  }
  end();
  return out;
}

const stats = { dropped: 0 };

/** One compound → WXSS text, a whole complex selector to splice in ({ splice }), or null to drop. */
function convertCompound(parts, inner = false) {
  let out = '';
  let placeholder = false;
  let element = false;
  for (const p of parts) {
    if (p.t === 'class') out += `.${escapeClass(p.v)}`;
    else if (p.t === 'id') out += `#${escapeClass(p.v)}`;
    else if (p.t === 'universal') {
      out = `view${out}`;
      element = true;
    } else if (p.t === 'type') {
      if (p.v === 'html' || p.v === 'body' || p.v === 'page') out = `page${out}`;
      else out += `.t-${p.v}`;
      element = true;
    } else if (p.t === 'attr' || p.t === 'nesting') return null;
    else if (p.t === 'pseudo-el') {
      if (p.v === 'before' || p.v === 'after') out += `::${p.v}`;
      else if (p.v === 'placeholder') placeholder = true;
      else return null;
    } else if (p.t === 'pseudo') {
      if (p.v === 'root') {
        out = `page${out}`;
        element = true;
      } else if (p.v === 'disabled') out += '.is-disabled';
      else if (KEEP_PSEUDO.has(p.v)) out += `:${p.v}${p.args !== null ? `(${p.args})` : ''}`;
      else if (p.v === 'not') {
        const args = splitTop(p.args, ',').map((a) => convertComplex(a, true));
        if (args.some((x) => x === null)) return null;
        out += `:not(${args.join(',')})`;
      } else if (p.v === 'where' || p.v === 'is') {
        const args = splitTop(p.args, ',').map((a) => convertComplex(a));
        if (args.length !== 1 || args[0] === null) return null;
        if (parts.length === 1) return { splice: args[0] };
        if (/[\s>+~]/.test(args[0])) return null;
        out += args[0];
      } else if (DROP_PSEUDO.has(p.v) || p.v.startsWith('-')) return null;
      else return null;
    }
  }
  if (placeholder) {
    const cls = parts.find((p) => p.t === 'class');
    return cls ? `.ph-${escapeClass(cls.v)}` : null;
  }
  if (!inner && !element && (out.startsWith(':') || out === '')) out = `view${out}`;
  return out;
}

function convertComplex(sel, inner = false) {
  const tokens = tokenize(sel);
  let out = '';
  for (const t of tokens) {
    if (typeof t === 'string') {
      out += t === ' ' ? ' ' : t;
      continue;
    }
    const c = convertCompound(t, inner);
    if (c === null) return null;
    out += typeof c === 'string' ? c : c.splice;
  }
  return out;
}

function convertSelectorList(list, scope = '') {
  const out = [];
  for (const s of splitTop(list, ',')) {
    const c = convertComplex(s);
    if (c === null) {
      stats.dropped++;
      continue;
    }
    out.push(scope && !c.startsWith('page') ? `${scope} ${c}` : c);
  }
  return [...new Set(out)];
}

// ---------------------------------------------------------------------------------------------
// values

function oklchToRgb(l, c, h) {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  const lin = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
  return lin.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255);
  });
}

function num(s, pct = 1) {
  s = s.trim();
  if (s === 'none') return 0;
  return s.endsWith('%') ? (parseFloat(s) / 100) * pct : parseFloat(s);
}

function convertValue(v) {
  v = v.replace(/oklch\(([^)]*)\)/g, (_, inner) => {
    const [main, alpha] = inner.split('/');
    const [l, c, h] = main.trim().split(/\s+/);
    const rgb = oklchToRgb(num(l), num(c, 0.4), num(h ?? '0'));
    const a = alpha === undefined ? 1 : num(alpha);
    return a >= 1 ? `rgb(${rgb.join(',')})` : `rgba(${rgb.join(',')},${+a.toFixed(3)})`;
  });
  v = v.replace(/(^|[\s(,:+*/-])(-?\d*\.?\d+)rem\b/g, (_, pre, n) => `${pre}${+(parseFloat(n) * 16).toFixed(3)}px`);
  v = v.replace(/(\d)(dvh|svh|lvh)\b/g, '$1vh').replace(/(\d)(dvw|svw|lvw)\b/g, '$1vw');
  return v;
}

function convertDecls(body) {
  const decls = splitTop(body, ';');
  const out = [];
  const seen = new Set();
  for (const d of decls) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const prop = d.slice(0, i).trim();
    const value = d.slice(i + 1).trim();
    // modern colour mixes follow their own fallback in Tailwind's output; the fallback is enough
    if (/color-mix\(|\blab\(|oklab\(|\bfrom\s/.test(value) && seen.has(prop)) continue;
    seen.add(prop);
    out.push(`${prop}:${convertValue(value.replace(/\s+/g, ' '))}`);
  }
  return out.join(';');
}

// ---------------------------------------------------------------------------------------------
// rules

function mediaScope(params) {
  const p = params.replace(/\s+/g, ' ').trim();
  let m = /^\(\s*(?:width\s*>=|min-width\s*:)\s*([\d.]+)(rem|px)\s*\)$/.exec(p);
  if (m) {
    const rem = m[2] === 'px' ? parseFloat(m[1]) / 16 : parseFloat(m[1]);
    const bp = BREAKPOINTS[rem];
    if (!bp) throw new Error(`unknown breakpoint ${params}`);
    return `.${bp}`;
  }
  if (/^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/.test(p)) return '.wf-reduced';
  if (/^\(\s*hover\s*:\s*hover\s*\)$/.test(p)) return null; // touch screens
  console.warn(`build-wxss: dropped @media ${params}`);
  return null;
}

function emit(nodes, scope, out) {
  for (const n of nodes) {
    if (n.type === 'rule') {
      const sels = convertSelectorList(n.selector, scope);
      if (sels.length) out.push(`${sels.join(',')}{${convertDecls(n.decls)}}`);
    } else if (n.type === 'at') {
      if (n.name === 'media') {
        const s = mediaScope(n.params);
        if (s) emit(n.children, scope ? `${scope} ${s}` : s, out);
      } else if (n.name === 'supports') {
        // Tailwind's stand-in for @property on browsers without it: always wanted
        if (/-webkit-hyphens|margin-trim|-moz-orient/.test(n.params)) emit(n.children, scope, out);
      } else if (n.name === 'keyframes' || n.name === '-webkit-keyframes') {
        const frames = parse(n.children).map((f) => `${f.selector}{${convertDecls(f.decls)}}`).join('');
        out.push(`@keyframes ${n.params}{${frames}}`);
      } else if (n.name === 'layer') emit(n.children, scope, out);
      // @property, @font-face, @page…: nothing to do in a Mini Program
    }
  }
}

/** Flattens @layer blocks in the declared order; rules outside layers come last, as they win in CSS. */
function flattenLayers(nodes) {
  const order = [];
  const buckets = new Map();
  const rest = [];
  const add = (name, list) => {
    if (!order.includes(name)) order.push(name);
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(...list);
  };
  for (const n of nodes) {
    if (n.type === 'statement' && n.prelude.startsWith('@layer')) n.prelude.slice(6).split(',').map((s) => s.trim()).forEach((s) => add(s, []));
    else if (n.type === 'at' && n.name === 'layer' && n.params) add(n.params, n.children);
    else if (n.type !== 'statement') rest.push(n);
  }
  return [...order.flatMap((name) => buckets.get(name)), ...rest];
}

/** Basic styles of the HTML elements the views stand for (a browser's own stylesheet, the part the UI needs). */
const ELEMENTS = `
.t-span,.t-a,.t-label,.t-b,.t-strong,.t-em,.t-i,.t-small,.t-code,.t-abbr,.t-time,.t-kbd,.t-sub,.t-sup{display:inline}
.t-button{display:inline-block;text-align:center}
.t-li{display:list-item}
.t-summary{display:list-item;list-style:none}
.t-summary::before{content:'';display:inline-block;width:0;height:0;margin-right:6px;vertical-align:1px;border-style:solid;border-width:4px 0 4px 6px;border-color:transparent transparent transparent currentColor}
.is-open>.t-summary::before{transform:rotate(90deg)}
.t-svg{display:block;flex-shrink:0}
input{box-sizing:border-box;min-height:0;font-family:inherit}
.wf-sx{width:max-content;min-width:100%}
.wf-checkbox{box-sizing:border-box;flex-shrink:0;border:1.5px solid #8a92a6;border-radius:4px;background:#fff;display:inline-flex;align-items:center;justify-content:center}
.wf-checkbox.wf-on{background:#4f6bd8;border-color:#4f6bd8}
.wf-checkbox.wf-on::after{content:'';width:5px;height:9px;margin-top:-2px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
`;

/** The page's own layout: the canvas, the label layer, the root that carries breakpoints and the heading. */
const PAGE = `
page{height:100%;overflow:hidden;background:#cfe6f5}
.wf-page{position:relative;width:100%;height:100vh;overflow:hidden;background:#cfe6f5;color:#1f2535;-webkit-user-select:none;user-select:none;font-family:'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC',system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;line-height:1.5}
.wf-map{position:absolute;left:0;top:0;width:100%;height:100%;display:block;z-index:0}
.wf-ovl{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none}
.wf-ov{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:auto}
.wf-ov-in{position:absolute}
.wf-center{transform:translate3d(-50%,-50%,0)}
.wf-error{position:absolute;left:16px;right:16px;top:40%;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.92);color:#9b2c1f;font-size:14px;text-align:center;z-index:100}
slider{margin:6px 10px}
.wf-privacy-shade{position:absolute;left:0;top:0;right:0;bottom:0;z-index:200;background:rgba(31,37,53,.35);display:flex;align-items:flex-end;justify-content:center}
.wf-privacy{box-sizing:border-box;width:100%;max-width:440px;margin:12px;padding:18px 18px 14px;border-radius:20px;background:rgba(255,255,255,.96);box-shadow:0 10px 30px rgba(0,0,0,.18)}
.wf-privacy-title{font-size:17px;font-weight:700;color:#1f2535}
.wf-privacy-body{margin-top:6px;font-size:14px;line-height:1.5;color:#4a5164}
.wf-privacy-link{margin-top:8px;font-size:13px;font-weight:600;color:#4f6bd8}
.wf-privacy-buttons{display:flex;gap:10px;margin-top:14px}
.wf-privacy-buttons button{flex:1;margin:0;padding:0;border:none;height:42px;line-height:42px;border-radius:12px;font-size:15px;font-weight:600}
.wf-privacy-buttons button::after{border:none}
.wf-privacy-no{background:#eef0f5;color:#1f2535}
.wf-privacy-yes{background:#4f6bd8;color:#fff}
`;

/** Step 3 above: lowered CSS rewritten as WXSS rules. */
export function convertCss(css) {
  const out = [];
  emit(flattenLayers(parse(css)), '', out);
  return out.join('\n');
}

export async function buildWxss({ root, wx }) {
  const cssPath = path.join(root, 'src', 'index.css');
  const compiler = await compile(fs.readFileSync(cssPath, 'utf8'), { base: path.dirname(cssPath), onDependency: () => {} });
  const sources = [
    { base: path.join(root, 'src'), pattern: '**/*', negated: false },
    { base: path.join(wx, 'src'), pattern: '**/*', negated: false },
    ...compiler.sources,
  ];
  const candidates = new Scanner({ sources }).scan();
  // lightningcss keeps only the prefixed copy when both are written (index.css's .glass); it adds the prefix itself
  const tailwind = compiler.build(candidates).replace(/-webkit-backdrop-filter\s*:[^;}]*;?/g, '');
  const { code } = transform({
    filename: 'index.css',
    code: Buffer.from(tailwind),
    minify: false,
    errorRecovery: true,
    // iOS 14.5 WebKit, and Chromium 87 (WeChat on Android uses its own, newer, Chromium build)
    targets: { safari: (14 << 16) | (5 << 8), ios_saf: (14 << 16) | (5 << 8), chrome: 87 << 16, android: 87 << 16 },
  });
  stats.dropped = 0;
  const wxss = `/* Generated by wechat/tools/build-wxss.mjs from src/index.css (Tailwind). Do not edit. */\n${ELEMENTS.trim()}\n${convertCss(code.toString())}\n${PAGE.trim()}\n`;
  return { wxss, dropped: stats.dropped, candidates: candidates.length };
}
