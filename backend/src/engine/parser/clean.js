import { ENGLISH_WORDS } from '../config/english-words.js';
import { LIMITS } from '../config/limits.js';
import { linePieces } from './layout.js';
import { maskIds } from './mask-ids.js';

// Symbol fonts (Wingdings, Symbol) keep their bullets in the private use area.
const BULLET = /^\s*(?:[•●▪◦‣∙◆➢✓✔■□○➤►▶❖➔→·⁃\uF0B7\uF0A7\uF0D8\uF0FC\uF076\uF0A8\uF02D]\s*|[-–*o]\s+)/u;
const LIGATURES = { ﬀ: 'ff', ﬁ: 'fi', ﬂ: 'fl', ﬃ: 'ffi', ﬄ: 'ffl', ﬅ: 'st', ﬆ: 'st' };
const PAGE_NUMBER = /^(page\s*)?\d+(\s*(of|\/)\s*\d+)?$/i;

const cleanString = (s) => s.replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c]).normalize('NFC')
  .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ');

/**
 * Builds the one text that every offset points into. It is never edited afterwards (08 §3.6).
 * @returns {{ text, positionMap, lines, excluded }} a clean line is { start, end, page, size, bold, bullet, style }
 */
export function assemble(rawLines, pageHeights, knownWord) {
  const lines = dropRepeats(rawLines, pageHeights);
  const positionMap = [];
  const excluded = [];
  const out = [];
  let text = '';
  const append = (value, item) => {
    let clean = cleanString(value).replace(/[ \u00A0\u2000-\u200A\u202F\u3000]+/g, ' ');
    if (/(^|[\s])$/.test(text)) clean = clean.replace(/^ +/, '');
    if (!clean) return;
    const start = text.length;
    text += clean;
    if (item?.x !== undefined) positionMap.push({ start, end: text.length, page: item.page, box: [item.x, item.y - item.fontSize * 0.85, item.w, item.fontSize * 1.15].map((n) => Math.round(n * 10) / 10) });
    if (item?.hidden) excluded.push([start, text.length]);
  };

  lines.forEach((line, i) => {
    const pieces = [...line.pieces];
    const previous = out.at(-1);
    const first = pieces[0].text;
    const continues = previous && previous.page === line.page && /\p{L}-$/u.test(text) && /^\p{Ll}/u.test(first) && !line.bullet
      && knownWord(`${text.match(/[\p{L}]+-$/u)[0].slice(0, -1)}${first.match(/^\p{L}+/u)[0]}`.toLowerCase());
    if (continues) {
      text = text.slice(0, -1);
      const last = positionMap.at(-1);
      if (last) last.end = Math.min(last.end, text.length);
    } else {
      text = text.trimEnd();
      if (previous) { previous.end = text.length; text += line.page === previous.page ? '\n' : '\n\n'; }
      out.push({ start: text.length, page: line.page, size: line.size, bold: line.bold, style: line.style ?? null, bullet: false, x: line.x });
    }
    const current = out.at(-1);
    const head = pieces.length > 1 ? `${first} ` : first; // the bullet can be a piece of its own
    const isBullet = !continues && (line.bullet || BULLET.test(head));
    if (isBullet) {
      current.bullet = true;
      text += '• ';
      pieces[0] = { ...pieces[0], text: head.replace(BULLET, '') };
    }
    for (const piece of pieces) {
      if (piece.before && !/\s$/.test(text)) text += piece.before;
      append(piece.text, piece.item);
    }
    if (i === lines.length - 1) { text = text.trimEnd(); current.end = text.length; }
  });
  return { text: maskIds(text), positionMap, lines: out.filter((l) => l.end > l.start), excluded: mergeSpans(excluded) };
}

/** PDF lines and DOCX paragraphs in one shape. */
export const pdfLine = (line) => {
  const pieces = [...linePieces(line)].map(({ item, before }) => ({ text: item.str, before, item: { ...item, page: line.page } }));
  const letters = (bold) => pieces.filter((p) => !bold || p.item.bold).reduce((n, p) => n + p.text.replace(/\s/g, '').length, 0);
  return { pieces, page: line.page, y: line.y, size: line.size, bold: letters(true) > 0.6 * letters(false), bullet: line.bullet, x: line.items[0].x, plain: pieces.map((p) => p.text).join(' ') };
};
export const docxLine = (p) => ({ pieces: [{ text: p.text, before: '' }], page: 1, size: null, bold: p.bold, style: p.style, bullet: p.isList, x: null, plain: p.text });

/** Running headers and footers stay once. Page numbers go (08 §3.6). */
function dropRepeats(lines, heights) {
  const pages = Object.keys(heights).length;
  const inBand = (l) => heights[l.page] && (l.y < heights[l.page] * LIMITS.repeatBand || l.y > heights[l.page] * (1 - LIMITS.repeatBand));
  const key = (l) => l.plain.replace(/\d/g, '#').replace(/\s+/g, ' ').trim();
  const onPages = new Map();
  for (const line of lines.filter(inBand)) onPages.set(key(line), (onPages.get(key(line)) ?? new Set()).add(line.page));
  const seen = new Set();
  return lines.filter((line) => {
    if (!line.pieces.length) return false;
    if (!inBand(line)) return true;
    if (PAGE_NUMBER.test(line.plain.trim())) return false;
    const k = key(line);
    if (pages < 2 || onPages.get(k).size < Math.max(2, LIMITS.repeatPageShare * pages)) return true;
    return !seen.has(k) && Boolean(seen.add(k));
  });
}

export function mergeSpans(spans) {
  const merged = [];
  for (const [start, end] of spans.toSorted((a, b) => a[0] - b[0])) {
    if (merged.length && start <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** Same length, so every offset stays right. Line breaks survive. */
export function blank(text, spans) {
  let result = '';
  let at = 0;
  for (const [start, end] of mergeSpans(spans)) {
    result += text.slice(at, start) + text.slice(start, end).replace(/[^\n]/g, ' ');
    at = end;
  }
  return result + text.slice(at);
}
export const isEnglish = (word) => ENGLISH_WORDS.has(word);
