import { findDegrees, findField } from '../config/degrees.js';
import { JD_HEADINGS, headingKey } from '../config/headings.js';
import { DEFAULT_JD_WEIGHTS } from '../config/scoring.js';
import { JD_FILLER, SENIORITY, STOP_WORDS } from '../config/words.js';
import { isPlace } from '../config/places.js';
import { hasContext, matchSkills } from '../parser/skills.js';
import { findTitle } from '../text/match.js';
import { compare, normalize, tokenize } from '../text/tokens.js';

const REQUIRED_CUE = /\b(must[ -]haves?|must be|required|mandatory|essential|strong knowledge of|should have|proficien(t|cy) in|strong experience (in|with)|hands[ -]on)\b/i;
const PREFERRED_CUE = /\b(nice to haves?|preferred|preferably|good to have|is a plus|a plus|plus|bonus|added advantage|an advantage|desirable)\b/i;
const FRESHER = /\bfreshers?\b|\b0\s*[-–to]+\s*1\s*(?:years?|yrs?)|\bentry[ -]level\b/i;
const YEARS = '(?:years?|yrs?)';
const MIN_ONLY = [new RegExp(`(\\d{1,2})\\s*\\+\\s*${YEARS}`, 'i'), new RegExp(`(?:minimum|min\\.?|at ?least)\\s*(?:of\\s*)?(\\d{1,2})\\s*\\+?\\s*${YEARS}?`, 'i'), new RegExp(`(\\d{1,2})\\s*${YEARS}(?:\\s+(?:of|in)\\b|\\s+(?:relevant |work )?experience)`, 'i')];
const RANGE = new RegExp(`(\\d{1,2})\\s*(?:[-–—]|to)\\s*(\\d{1,2})\\s*\\+?\\s*${YEARS}`, 'i');
const MAX_KEYWORDS = 10;

/** Suggests skills, experience, degree and keywords from a job description (08 §4). HR confirms them; the checker uses them as they are. */
export function parseJd(text, ref) {
  const lines = readLines(text);
  const title = findJobTitle(lines, ref);
  const degreeSpans = lines.flatMap((l) => findDegrees(l.tokens, (t) => /^(BE|ME|MS|BS)$/.test(t.raw)).map((d) => ({ ...d, line: l, field: findField(l.tokens.slice(d.next, d.next + 20)) })));
  const isStudy = (m) => degreeSpans.some((d) => (m.start >= d.start && m.end <= d.end) || (d.field && m.start < d.field.end && m.end > d.field.start));
  const all = matchSkills(ref, lines.flatMap((l) => l.tokens)).filter((m) => !isStudy(m));

  const skills = new Map();
  for (const match of all) {
    const line = lines.find((l) => match.start >= l.start && match.start < l.end);
    if (!hasContext(match, all.filter((o) => o.start >= line.start && o.start < line.end))) continue;
    // The job title itself ("Python Developer") names a skill but says nothing about how much it matters.
    const importance = PREFERRED_CUE.test(line.text) ? 'preferred' : REQUIRED_CUE.test(line.text) ? 'required' : line.block;
    const known = skills.get(match.skill.id);
    const next = { skillId: match.skill.id, name: match.skill.name, type: match.skill.type, importance: importance ?? 'required', needsReview: !importance, start: match.start };
    if (!known) skills.set(match.skill.id, next);
    else if (known.needsReview && importance) Object.assign(known, { importance, needsReview: false });
  }
  const list = [...skills.values()].sort((a, b) => (a.importance === b.importance ? a.start - b.start : a.importance === 'required' ? -1 : 1)).map(({ start, ...s }) => s);
  // A job where everything is only "preferred" still needs something required.
  const hard = list.filter((s) => s.type !== 'soft');
  if (hard.length && !hard.some((s) => s.importance === 'required')) for (const s of hard) Object.assign(s, { importance: 'required', needsReview: true });

  return {
    title: title.text, titleId: title.match?.id ?? null, titleFamily: title.match?.family ?? null,
    skills: list, ...findYears(lines), ...findDegree(degreeSpans),
    keywords: findKeywords(lines.filter((l) => !degreeSpans.some((d) => d.line === l)), all, title.text), weights: { ...DEFAULT_JD_WEIGHTS },
    problem: hard.length ? null : 'NO_SKILLS_IN_JD',
  };
}

function readLines(text) {
  let at = 0;
  let block = null;
  return text.split('\n').map((raw) => {
    const line = { text: raw, start: at, end: at + raw.length + 1, tokens: tokenize(raw, at) };
    at = line.end;
    // The newline belongs to the first word's gap, so phrases do not run across lines.
    if (line.tokens[0]) line.tokens[0].gap = '\t';
    const heading = raw.replace(/^[\s*#•-]+|[\s:*]+$/g, '');
    const [label] = raw.split(':');
    const key = heading.split(/\s+/).length <= 7 && (JD_HEADINGS.get(headingKey(heading)) ?? (raw.includes(':') && JD_HEADINGS.get(headingKey(label))));
    if (key) block = key === 'other' ? null : key;
    else if (raw.includes(':') && JD_HEADINGS.has(headingKey(label))) block = JD_HEADINGS.get(headingKey(label)) === 'other' ? null : JD_HEADINGS.get(headingKey(label));
    return { ...line, block };
  });
}

function findJobTitle(lines, ref) {
  const labelled = lines.map((l) => l.text.match(/^\W*(?:job title|position|role|designation|title|hiring(?: for)?|we are hiring)\s*[:–-]\s*(.+)$/i)?.[1]).find(Boolean);
  const first = lines.find((l) => l.text.trim())?.text ?? '';
  const candidates = [labelled, first, ...lines.slice(0, 6).map((l) => l.text)].filter(Boolean);
  for (const text of candidates) {
    const match = findTitle(ref, tokenize(text));
    if (match) return { text: text.slice(match.start, match.end), match: match.title };
  }
  const short = (labelled ?? first).split(/[,(|–]| - /)[0].trim();
  return { text: short.split(/\s+/).length <= 8 ? short : '', match: null };
}

function findYears(lines) {
  // A line in a requirements block speaks for the job. A line elsewhere may be about the company ("20+ years in business").
  const about = /\b(company|founded|we have|in business|legacy|history|since)\b/i;
  const ordered = [...lines.filter((l) => l.block === 'required'), ...lines.filter((l) => l.block !== 'required' && !about.test(l.text))];
  for (const { text } of ordered) {
    const range = text.match(RANGE);
    if (range && Number(range[1]) <= Number(range[2])) return years(Number(range[1]), Number(range[2]));
    const min = MIN_ONLY.map((r) => text.match(r)).find(Boolean);
    if (min) return years(Number(min[1]), null);
  }
  return ordered.some((l) => FRESHER.test(l.text)) ? { minMonths: 0, maxMonths: 12, isFresherJob: true } : { minMonths: 0, maxMonths: null, isFresherJob: false };
}
const years = (min, max) => ({ minMonths: min * 12, maxMonths: max === null ? null : max * 12, isFresherJob: min === 0 && max !== null && max <= 1 });

function findDegree(degrees) {
  const real = degrees.filter((d) => d.level >= 3);
  if (!real.length) return { degreeRequired: false, degreeRule: { minLevel: 4, fields: [], orEquivalentExperience: false } };
  const preferred = real.every((d) => /\b(preferred|preferably|plus|nice to have|good to have)\b/i.test(d.line.text) || d.line.block === 'preferred');
  const equivalent = real.some((d) => /\bequivalent (?:work |practical |professional )?experience\b|\bor equivalent\b/i.test(d.line.text));
  const related = real.some((d) => /\b(any|related|relevant|similar|equivalent) (?:field|discipline|stream|graduate|degree)/i.test(d.line.text));
  return {
    degreeRequired: !preferred,
    degreeRule: { minLevel: Math.min(...real.map((d) => d.level)), fields: related ? [] : [...new Set(real.map((d) => d.field?.name).filter(Boolean))].sort(), orEquivalentExperience: equivalent },
  };
}

/** Up to ten words or word pairs that are not skills, titles or everyday advert language. */
function findKeywords(lines, skillMatches, title) {
  const titleWords = new Set(normalize(title).split(' '));
  const useful = (t) => /\p{L}/u.test(t.t) && t.t.length >= 3 && !/\d/.test(t.t) && !STOP_WORDS.has(t.t) && !JD_FILLER.has(t.t) && !SENIORITY.has(t.t) && !titleWords.has(t.t)
    && !isPlace(t.t) && !skillMatches.some((m) => t.start >= m.start && t.end <= m.end);
  const counts = new Map();
  const add = (k) => counts.set(k, (counts.get(k) ?? 0) + 1);
  for (const { tokens } of lines) {
    tokens.forEach((t, i) => {
      if (!useful(t)) return;
      add(t.t);
      const next = tokens[i + 1];
      if (next && useful(next) && /^\s$/.test(next.gap)) add(`${t.t} ${next.t}`);
    });
  }
  // A pair counts only when it repeats; its words then do not count again on their own.
  const pairs = [...counts].filter(([k, n]) => k.includes(' ') && n >= 2);
  const inPair = (word) => pairs.some(([k, n]) => k.split(' ').includes(word) && n >= counts.get(word));
  return [...counts].filter(([k, n]) => (k.includes(' ') ? n >= 2 : !inPair(k)))
    .sort((a, b) => b[1] - a[1] || compare(a[0], b[0])).slice(0, MAX_KEYWORDS).map(([k]) => k);
}
