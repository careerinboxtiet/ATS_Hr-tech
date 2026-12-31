import { HEADINGS, headingKey } from '../config/headings.js';
import { LIMITS } from '../config/limits.js';
import { words } from '../text/tokens.js';
import { DATE_ONLY } from './dates.js';

/** Inside these, "Skills: Java" describes one job or project and does not start a new section. */
const ENTRY_SECTIONS = new Set(['experience', 'internship', 'projects']);
/** "Languages: Java, SQL" is a list of skills, "Languages: Hindi, English" is personal. */
const SPOKEN = /\b(english|hindi|marathi|gujarati|tamil|telugu|kannada|malayalam|bengali|bangla|punjabi|urdu|odia|oriya|assamese|konkani|sanskrit|sindhi|nepali|french|german|spanish|japanese|chinese|mandarin|arabic|russian)\b/i;
const languageKey = (key, heading, below) => (key === 'personal' && /^\W*(programming )?languages?\W*$/i.test(heading) && /\p{L}/u.test(below) && !SPOKEN.test(below) ? 'skills' : key);
const isCaps = (text) => /\p{Lu}.*\p{Lu}.*\p{Lu}/u.test(text) && text === text.toUpperCase();

/** The size most characters are set in. Null for DOCX, which has no sizes. */
export function bodySize(lines) {
  const count = new Map();
  for (const l of lines) if (l.size) count.set(Math.round(l.size * 2) / 2, (count.get(Math.round(l.size * 2) / 2) ?? 0) + l.end - l.start);
  return [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
}

/**
 * Splits the text into sections (08 §3.8).
 * @param {(text: string) => boolean} isTitle tells job titles from headings
 */
export function findSections(text, lines, isTitle) {
  const body = bodySize(lines);
  const read = lines.map((line) => {
    const content = text.slice(line.start, line.end);
    const plain = content.replace(/^• /, '').trim();
    const signs = [line.bold, isCaps(plain), Boolean(body && line.size >= LIMITS.headingSize * body), /:\s*$/.test(plain), /^h\d$/.test(line.style ?? '')].filter(Boolean).length;
    // "S K I L L S" counts as one word, not six.
    const count = /^(\p{L}{1,2} )+\p{L}{1,2}$/u.test(plain) ? 1 : plain.split(/\s+/).length;
    return { line, plain, signs, count, look: `${line.bold}|${isCaps(plain)}|${Math.round(line.size ?? 0)}|${line.style}` };
  });
  read.forEach((r, i) => {
    const key = r.count <= LIMITS.headingWords && r.signs > 0 && !r.plain.includes('\t') ? HEADINGS.get(headingKey(r.plain)) : undefined;
    r.key = languageKey(key, r.plain, read.slice(i + 1, i + 4).map((n) => n.plain).join(' '));
  });
  const looks = new Set(read.filter((r) => r.key && r.key !== 'header').map((r) => r.look));
  const firstKnown = read.findIndex((r) => r.key && r.key !== 'header');

  const sections = [{ key: 'header', start: 0, end: 0, headingStart: null, headingEnd: null }];
  let other = 0;
  read.forEach((r, i) => {
    const open = sections.at(-1);
    const add = (key, headingEnd, start) => sections.push({ key, start, end: start, headingStart: r.line.start, headingEnd });
    if (r.key) add(r.key, r.line.end, r.line.end);
    else {
      const inline = ENTRY_SECTIONS.has(open.key) ? null : r.plain.match(/^([\p{L}&/ -]{3,40}?)\s*[:–-]\s+\S/u);
      const key = inline && languageKey(HEADINGS.get(headingKey(inline[1])), inline[1], r.plain.slice(inline[1].length));
      const isOther = firstKnown !== -1 && i > firstKnown && r.signs >= 3 && looks.has(r.look) && r.count <= LIMITS.headingWords
        && !/[\d\t@|]/.test(r.plain) && !DATE_ONLY.test(r.plain) && !isTitle(r.plain);
      if (key && key === open.key) { /* "Tools: Git" inside Skills is a label, not a new section */ }
      else if (key && inline[1].split(/\s+/).length <= 4) {
        const end = r.line.start + text.slice(r.line.start, r.line.end).indexOf(inline[1]) + inline[1].length;
        add(key, end, end);
      } else if (isOther) { add('other', r.line.end, r.line.end); other++; }
    }
    sections.at(-1).end = r.line.end;
  });
  splitHeader(text, lines, sections);
  return { sections: sections.filter((s) => s.end > s.start || s.headingStart !== null), headings: { known: read.filter((r) => r.key && r.key !== 'header').length, other } };
}

const CONTACT_LINE = /@|\d{5}|https?:|www\.|linkedin|github|\.com\b/i;

/** An introduction above the first heading is a summary, even without its own heading. With no headings at all, the rest is `other`. */
function splitHeader(text, lines, sections) {
  const header = sections[0];
  const own = lines.filter((l) => l.start < header.end);
  const isProse = (l) => { const t = text.slice(l.start, l.end); return !CONTACT_LINE.test(t) && !t.includes('\t') && !t.includes(' | ') && words(t).length >= 8; };
  let at = own.findIndex((l, i) => i > 0 && isProse(l));
  let key = 'summary';
  if (at === -1 && sections.length === 1) {
    const lastContact = own.slice(0, 8).findLastIndex((l) => CONTACT_LINE.test(text.slice(l.start, l.end)));
    at = Math.max(1, lastContact + 1);
    key = 'other';
  }
  if (at === -1 || !own[at]) return;
  // Contact lines below the introduction stay in the header.
  const next = own.findIndex((l, i) => i > at && CONTACT_LINE.test(text.slice(l.start, l.end)) && words(text.slice(l.start, l.end)).length < 12);
  const end = key === 'summary' && next !== -1 ? own[next - 1].end : header.end;
  const added = [{ key, start: own[at].start, end, headingStart: null, headingEnd: null }];
  if (end < header.end) added.push({ key: 'header', start: own[next].start, end: header.end, headingStart: null, headingEnd: null });
  header.end = own[at - 1].end;
  sections.splice(1, 0, ...added);
}

export const sectionAt = (sections, offset) => sections.findLast((s) => offset >= (s.headingStart ?? s.start) && offset < Math.max(s.end, s.start + 1));
