import { STEM_SUFFIXES } from '../config/words.js';

/** Code-unit order. localeCompare depends on the machine, so the engine never uses it. */
export const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const by = (...keys) => (a, b) => {
  for (const key of keys) { const order = compare(key(a), key(b)); if (order) return order; }
  return 0;
};

/**
 * Lower-case words with their offsets. `+`, `#` and `.` stay inside words (c++, c#, node.js, .net).
 * `gap` is what stood before the word, so "React, Native" is not read as "React Native".
 */
export function tokenize(text, offset = 0) {
  const tokens = [];
  let last = 0;
  for (const match of text.matchAll(/\.?[\p{L}\p{N}][\p{L}\p{N}\p{M}+#.]*/gu)) {
    const word = match[0].replace(/\.+$/, '');
    tokens.push({ t: word.toLowerCase(), raw: word, start: offset + match.index, end: offset + match.index + word.length, gap: text.slice(last, match.index) });
    last = match.index + word.length;
  }
  return tokens;
}
export const words = (text) => tokenize(text).map((token) => token.t);
export const normalize = (text) => words(text).join(' ');

export function stem(word) {
  const suffix = STEM_SUFFIXES.find((s) => word.endsWith(s) && word.length - s.length >= 4);
  const base = suffix ? word.slice(0, -suffix.length) : word;
  return base.endsWith('e') && base.length > 4 ? base.slice(0, -1) : base;
}

/** Optimal string alignment distance, or `max + 1` as soon as it cannot be `max` or less. */
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let [before, previous] = [[], Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    [before, previous] = [previous, row];
  }
  return previous[b.length];
}
