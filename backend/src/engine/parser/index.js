import { LIMITS } from '../config/limits.js';
import { round2 } from '../text/round.js';
import { findTitle } from '../text/match.js';
import { tokenize, words } from '../text/tokens.js';
import { assemble, blank, docxLine, isEnglish, pdfLine } from './clean.js';
import { totalMonths } from './dates.js';
import { findEducations } from './education.js';
import { findExperiences } from './experience.js';
import { findFields, lowered } from './fields.js';
import { readLayout } from './layout.js';
import { findSections, sectionAt } from './sections.js';
import { findSkills, findUnknownTerms } from './skills.js';

const ENTRY_KEYS = ['experience', 'internship', 'projects'];
/** Under a year of full-time work. A work section that could not be read does not make someone a fresher. */
export const isFresherResume = (experiences, sections, asOfDate) =>
  !(sections.some((s) => s.key === 'experience' && s.headingStart !== null) && !experiences.length)
  && (!experiences.some((e) => e.kind === 'job') || totalMonths(experiences, asOfDate).fullTime < LIMITS.fresherMonths);
const visibleLength = (s) => s.replace(/\s/g, '').length;

/**
 * Turns extracted text items into a structured resume (08 §3). Never throws for a bad resume.
 * @param extracted what the child process read from the file
 * @param ref prepared reference data (text/match.js)
 * @param {string} asOfDate "YYYY-MM-DD"
 */
export function parseResume(extracted, ref, asOfDate) {
  const { raw, flags, unreadable } = extracted.kind === 'pdf' ? fromPdf(extracted) : fromDocx(extracted);
  if (unreadable) return { status: 'unreadable', reason: unreadable };

  const aliasKnown = (word) => Boolean(ref.exact.longest([{ t: word, gap: '' }], 0));
  const heights = extracted.kind === 'pdf' ? Object.fromEntries(extracted.pages.map((p) => [p.n, p.height])) : {};
  const { text, positionMap, lines, excluded } = assemble(raw, heights, (word) => isEnglish(word) || aliasKnown(word));
  if (!lines.length) return { status: 'unreadable', reason: 'scan' };
  if (excluded.length && !flags.includes('hidden_text') && !flags.includes('tiny_text')) flags.push('hidden_text');

  const searchable = blank(text, excluded); // hidden text is kept, but never read
  const links = [...new Set(extracted.kind === 'pdf' ? extracted.pages.flatMap((p) => p.links.map((l) => l.url)) : extracted.docx.links.map((l) => l.url))];
  const isTitle = (line) => Boolean(findTitle(ref, tokenize(line)));
  const { sections, headings } = findSections(searchable, lines, isTitle);
  const shared = { text: searchable, searchable, lines, sections, links, asOfDate };

  const { fields, headlineTitle } = findFields(ref, shared);
  const experiences = findExperiences(ref, shared);
  const educations = findEducations(shared);
  const { rows: skills, covered } = findSkills(ref, { ...shared, experiences, studySpans: studySpansOf(educations) });
  const name = fields.find((f) => f.key === 'name')?.value;

  if (flags.includes('ocr_layer')) for (const item of [...fields, ...experiences, ...educations]) item.confidence = lowered(item.confidence);
  const months = totalMonths(experiences, asOfDate);
  const isFresher = isFresherResume(experiences, sections, asOfDate);

  return {
    status: 'parsed', kind: extracted.kind, cleanText: text, positionMap, sections, headings, excluded,
    fields, headlineTitle: headlineTitle && { id: headlineTitle.id, family: headlineTitle.family },
    experiences, educations, skills, bullets: findUnits(searchable, lines, sections),
    unknownTerms: findUnknownTerms({ searchable, sections, covered, name }),
    flags: flags.sort(), pageCount: extracted.kind === 'pdf' ? extracted.pages.length : null, wordCount: searchable.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
    isFresher, months, parseRate: parseRate({ fields, sections, experiences, educations, isFresher }),
  };
}

/** Where degrees and institutes are named: their words are not skills. */
export const studySpansOf = (educations) => educations.flatMap((e) => [e.degreeSpan, e.instituteSpan].filter(Boolean));

/** Finds the skills again in a stored parse, for a company with its own skills or a list that changed since. */
export function rereadSkills(parse, ref) {
  const searchable = blank(parse.cleanText, parse.excluded);
  let at = 0;
  const lines = searchable.split('\n').map((line) => { const start = at; at += line.length + 1; return { start, end: start + line.length }; }).filter((l) => l.end > l.start);
  return findSkills(ref, { text: searchable, searchable, lines, sections: parse.sections, experiences: parse.experiences, studySpans: parse.studySpans }).rows;
}

function fromPdf({ pages }) {
  const items = pages.flatMap((p) => p.items);
  const count = (list) => list.reduce((n, i) => n + visibleLength(i.str), 0);
  const total = count(items);
  const invisible = count(items.filter((i) => i.invisible));
  // A scan that already went through text recognition: invisible text over a picture of the page.
  const isOcr = total > 0 && invisible / total >= 0.8 && pages.some((p) => p.imageCoverage >= 0.8);
  const visible = isOcr ? total : total - invisible;
  if (visible / pages.length < LIMITS.minCharsPerPage) return { unreadable: 'scan' };
  if (garbledShare(items.map((i) => i.str).join('')) > LIMITS.garbledShare) return { unreadable: 'garbled' };

  const flags = isOcr ? ['ocr_layer'] : [];
  for (const page of pages) {
    for (const item of page.items) {
      const tiny = item.fontSize < LIMITS.tinyFont;
      const outside = item.x > page.width || item.x + item.w < 0 || item.y < 0 || item.y - item.fontSize > page.height;
      const unseen = (item.invisible && !isOcr) || (item.fill && item.bg && contrast(item.fill, item.bg) < LIMITS.hiddenContrast) || outside;
      if (!item.str.trim() || !(tiny || unseen)) continue;
      item.hidden = true;
      const flag = unseen ? 'hidden_text' : 'tiny_text';
      if (!flags.includes(flag)) flags.push(flag);
    }
  }
  const layout = readLayout(pages);
  return { raw: layout.lines.map(pdfLine), flags: [...flags, ...layout.flags] };
}

function fromDocx({ docx }) {
  const all = docx.paragraphs.map((p) => p.text).join('');
  if (visibleLength(all) < LIMITS.minCharsPerPage) return { unreadable: 'scan' };
  if (garbledShare(all) > LIMITS.garbledShare) return { unreadable: 'garbled' };
  return { raw: docx.paragraphs.filter((p) => p.text.trim()).map(docxLine), flags: [] };
}

/** Characters that no font mapping explains. Symbol-font bullets are private use too, but there are few of them. */
const garbledShare = (s) => (s.match(/[\uE000-\uF8FF\uFFFD\u0000-\u0008\u000B-\u001F]/g)?.length ?? 0) / Math.max(1, visibleLength(s));

function contrast(a, b) {
  const light = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Bullets under jobs and projects. Without any, their sentences (08 §6.2). */
function findUnits(text, lines, sections) {
  const own = lines.filter((l) => ENTRY_KEYS.includes(sectionAt(sections, l.start)?.key));
  const bullets = [];
  own.forEach((line, i) => {
    const previous = bullets.at(-1);
    if (line.bullet) bullets.push({ section: sectionAt(sections, line.start).key, start: line.start, end: line.end, isBullet: true, x: line.x });
    // A wrapped bullet goes on below, indented like its first line (PDF only; DOCX paragraphs never wrap).
    else if (previous && line.x !== null && own[i - 1]?.end === previous.end && line.x >= previous.x - 1 && line.start - previous.end <= 2
      && !/\t/.test(text.slice(line.start, line.end)) && line.x > Math.min(...own.map((l) => l.x)) + 2) previous.end = line.end;
  });
  if (bullets.length) return bullets.map(({ x, ...b }) => b);
  return own.flatMap((line) => {
    const units = [];
    for (const m of text.slice(line.start, line.end).matchAll(/[^.;]+(?:[.;]|$)/g)) {
      const lead = m[0].length - m[0].trimStart().length;
      if (words(m[0]).length >= 6) units.push({ section: sectionAt(sections, line.start).key, start: line.start + m.index + lead, end: line.start + m.index + m[0].trimEnd().length, isBullet: false });
    }
    return units;
  });
}

/** Share of the details we expect that were found (MVP-Tech-Doc §2.11). Later corrections never change it. */
function parseRate({ fields, sections, experiences, educations, isFresher }) {
  const has = (key) => (fields.some((f) => f.key === key) ? 1 : 0);
  const shared = [has('name'), has('email'), has('phone'), sections.some((s) => s.key === 'skills') ? 1 : 0, educations.length ? 1 : 0, educations.some((e) => e.institute) ? 1 : 0];
  const jobs = experiences.filter((e) => e.kind === 'job');
  const share = (test) => (jobs.length ? jobs.filter(test).length / jobs.length : 0);
  const found = isFresher
    ? [...shared, experiences.some((e) => e.kind !== 'job') ? 1 : 0]
    : [...shared, share((e) => e.title), share((e) => e.employer), share((e) => e.startMonth !== null), share((e) => e.isCurrent || e.endMonth !== null)];
  return round2((found.reduce((a, b) => a + b, 0) / found.length) * 100);
}
