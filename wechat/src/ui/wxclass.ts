/**
 * Tailwind class names hold characters a WXSS selector cannot ("sm:hidden", "size-3.5",
 * "bg-white/60", "max-w-[60vw]"). The stylesheet converter (wechat/tools/build-wxss.mjs) and the
 * runtime both rename classes with this one function, so the two always agree:
 *   "_" → "__", and every other character outside [A-Za-z0-9-] → "_" + a letter.
 */
const CODES: Record<string, string> = {
  ':': 'c', '/': 's', '.': 'd', '[': 'b', ']': 'e', '(': 'p', ')': 'q', '%': 'P', '#': 'h', ',': 'm',
  '!': 'i', "'": 'a', '&': 'n', '>': 'g', '*': 't', '=': 'E', '+': 'A', '"': 'Q', '@': 'r', '~': 'T',
  '<': 'l', '$': 'D', '?': 'k', ';': 'S', '{': 'o', '}': 'O', '|': 'v', '^': 'x',
};

export function escapeClass(name: string): string {
  let out = '';
  for (const ch of name) {
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch === '-') out += ch;
    else if (ch === '_') out += '__';
    else out += `_${CODES[ch] ?? `u${ch.codePointAt(0)!.toString(16)}_`}`;
  }
  return /^(-?[0-9]|--)/.test(out) ? `_N${out}` : out;
}

/** A className attribute, each class renamed. */
export const wxClasses = (className: string | undefined) => (className ?? '').split(/\s+/).filter(Boolean).map(escapeClass).join(' ');
