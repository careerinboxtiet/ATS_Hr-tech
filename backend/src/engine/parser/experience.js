import { isPlace } from '../config/places.js';
import { COMPANY_SUFFIX } from '../config/words.js';
import { findTitle } from '../text/match.js';
import { tokenize } from '../text/tokens.js';
import { DATE_ONLY, findDateRanges, monthsOf } from './dates.js';

const KIND = { experience: 'job', internship: 'internship', projects: 'project' };
const MAX_HEAD = 2;
const INTERN = /\bintern(ship)?s?\b/i;

/** Jobs, internships and projects with their dates (08 §3.9). */
export function findExperiences(ref, { text, lines, sections, asOfDate }) {
  const entries = [];
  for (const section of sections.filter((s) => KIND[s.key])) {
    const own = lines.filter((l) => l.start >= section.start && l.end <= section.end && l.end > l.start).map((l) => ({ ...l, text: text.slice(l.start, l.end) }));
    const found = section.key === 'projects' ? findProjects(own, asOfDate) : findJobs(ref, own, asOfDate, KIND[section.key]);
    entries.push(...found.map((e, i) => ({ ...e, end: found[i + 1]?.start ?? section.end })));
  }
  return entries.sort((a, b) => a.start - b.start).map((e, ordinal) => {
    const entry = { ...e, end: text.slice(e.start, e.end).trimEnd().length + e.start, ordinal };
    return { ...entry, months: monthsOf(entry, asOfDate) };
  });
}

const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;
/** A line that can hold a title or an employer: not a bullet, not a sentence. */
const isHead = (line) => line && !line.bullet && wordCount(line.text) <= 14 && !/[.;]\s*$/.test(line.text.replace(/\b(ltd|inc|pvt|co|llp|corp)\.\s*$/i, ''))
  && !/^(tech(nolog(y|ies))?( stack| used)?|tools|skills|environment|responsibilities|roles?( and| &)? responsibilities|key|description|project|client|team size|location|reporting)\b.*:/i.test(line.text);

function findJobs(ref, lines, asOfDate, kind) {
  const anchors = lines.map((line, i) => ({ i, line, range: line.bullet ? null : findDateRanges(line.text, asOfDate)[0] })).filter((a) => a.range);
  if (!anchors.length) {
    // No range anywhere: a line with one date and a known title still starts an entry.
    for (const [i, line] of lines.entries()) {
      const [range] = line.bullet ? [] : findDateRanges(line.text, asOfDate, { single: true });
      if (range && isHead(line) && (findTitle(ref, tokenize(line.text)) || findTitle(ref, tokenize(lines[i - 1]?.text ?? '')))) anchors.push({ i, line, range });
    }
  }
  // The section opens with a line that has dates, so every entry does: the lines above a date belong to the job before it.
  const datesOnTop = anchors[0]?.i === 0;
  const taken = new Set(anchors.map((a) => a.i));
  const jobs = [];
  for (const [n, anchor] of anchors.entries()) {
    const { i, line, range } = anchor;
    const before = [];
    const after = [];
    const previousAnchor = anchors[n - 1]?.i ?? -1;
    if (!datesOnTop) for (let j = i - 1; j > previousAnchor && before.length < MAX_HEAD && !taken.has(j) && isHead(lines[j]); j--) before.push(lines[j]);
    const nextAnchor = anchors[n + 1]?.i ?? lines.length;
    for (let j = i + 1; j < nextAnchor && after.length < MAX_HEAD && !taken.has(j) && isHead(lines[j]); j++) after.push(lines[j]);
    // Two lines right above the next dates belong to the next entry when this one already has its own words.
    const own = { ...line, skip: [range.start, range.end] };
    const pieces = (l) => split(l).map((p) => ({ ...p, title: findTitle(ref, tokenize(p.text)) }));
    const ownPieces = pieces(own);
    const ordered = ownPieces.length || !before.length ? [ownPieces, before.flatMap(pieces), after.flatMap(pieces)] : [before.flatMap(pieces), after.flatMap(pieces)];
    const found = pickTitleAndEmployer(ordered, ownPieces, before.length ? pieces(before[0]) : [], jobs.at(-1), anchors[n - 1]?.i === i - 1);
    const head = [...before.filter((l) => found.used.some((u) => u.start >= l.start && u.end <= l.end)), line];
    head.forEach((l) => taken.add(lines.indexOf(l)));
    jobs.push(toEntry(found, range, line, Math.min(...head.map((l) => l.start)), kind, head.concat(after).map((l) => l.text).join(' ')));
  }
  return jobs;
}

/** "Engineer, ABC Pvt. Ltd. – Pune (Remote)" → its parts with offsets. `skip` is the date range, already read. */
function split({ text, start, skip }) {
  const source = skip ? text.slice(0, skip[0]) + '\t'.repeat(skip[1] - skip[0]) + text.slice(skip[1]) : text;
  const pieces = [];
  let at = 0;
  for (const part of source.split(/(\t+|\s[|–—-]\s|[|()[\]•]|,(?!\s*(?:inc|ltd|llc|pvt|llp)\b)|\s@\s|\s+at\s+(?=\p{Lu}))/iu)) {
    const value = part.replace(/^[\s,:–—-]+|[\s,:–—-]+$/g, '');
    if (value && /\p{L}{2}/u.test(value) && !DATE_ONLY.test(value) && !isPlace(value) && !/^(at|full[ -]?time|part[ -]?time|contract|permanent|duration|\d+ (years?|months?).*|years?|months?|yrs?|mos?)$/i.test(value)) {
      const from = start + at + part.indexOf(value);
      pieces.push({ text: value, start: from, end: from + value.length });
    }
    at += part.length;
  }
  return pieces;
}

function pickTitleAndEmployer(groups, own, above, previous, sameEmployer) {
  const all = groups.flat();
  const isCompany = (p) => COMPANY_SUFFIX.test(p.text);
  const short = (p) => wordCount(p.text) <= 8;
  let title = all.find((p) => p.title && short(p) && !(isCompany(p) && !/engineer|developer|analyst|manager|executive|consultant/i.test(p.text))) ?? all.find((p) => p.title);
  let known = Boolean(title);
  let employer = all.find((p) => p !== title && isCompany(p) && short(p));
  if (!title) title = own.find((p) => p !== employer && short(p)) ?? above.find((p) => p !== employer && short(p)) ?? all.find((p) => p !== employer && short(p));
  employer ??= all.find((p) => p !== title && short(p) && !p.title && /\p{Lu}/u.test(p.text[0]));
  // Several roles at one employer: the second role stands right under the first and names no company.
  const inherited = !employer && sameEmployer && previous?.employer ? { text: previous.employer, start: previous.employerSpan[0], end: previous.employerSpan[1] } : null;
  return { title, employer: employer ?? inherited, known, suffix: Boolean(employer && isCompany(employer)), used: [title, employer].filter(Boolean) };
}

function toEntry({ title, employer, known, suffix }, range, line, start, sectionKind, headText) {
  const missing = [!known, !employer, range.datePrecision !== 'month' || range.single].filter(Boolean).length;
  const broken = range.endMonth < range.startMonth;
  let confidence = range.datePrecision === 'year' || broken || missing >= 2 ? 'low' : missing === 1 ? 'medium' : 'high';
  if (confidence === 'medium' && suffix) confidence = 'high';
  const long = title && title.title && wordCount(title.text) > 8; // a sentence that contains a title: keep only the title
  const at = long ? title.title : title;
  return {
    kind: sectionKind === 'job' && INTERN.test(headText) ? 'internship' : sectionKind,
    title: long ? title.text.slice(title.title.start - title.start, title.title.end - title.start) : title?.text ?? null,
    titleId: title?.title?.title.id ?? null, titleFamily: title?.title?.title.family ?? null,
    employer: employer?.text ?? null,
    startMonth: range.startMonth, endMonth: range.endMonth, isCurrent: range.isCurrent,
    datePrecision: range.datePrecision, dateFormat: range.dateFormat, confidence, start,
    titleSpan: at ? [at.start, at.end] : null, employerSpan: employer ? [employer.start, employer.end] : null,
    dateSpan: [line.start + range.start, line.start + range.end],
  };
}

/**
 * One entry per project. Projects often have no dates, so their title lines are told apart by how they look:
 * bold lines if there are any, else lines followed by a bullet or a sentence, else the bullets themselves.
 */
function findProjects(lines, asOfDate) {
  const content = (l) => l.text.replace(/^• /, '');
  const titles = lines.filter((l) => !DATE_ONLY.test(content(l)) && isHead(l) && !/^(https?:|www\.|github|link\b|role\b|duration\b)/i.test(l.text));
  const bold = titles.filter((l) => l.bold);
  const isBody = (l) => l && (l.bullet || !isHead(l) || wordCount(l.text) > 14);
  let starts = bold.length ? bold : titles.filter((l) => isBody(lines[lines.indexOf(l) + 1]) || DATE_ONLY.test(lines[lines.indexOf(l) + 1]?.text ?? ''));
  if (!starts.length) starts = titles.length && !lines.some((l) => l.bullet) ? titles : lines.filter((l) => l.bullet);
  // Two title-like lines in a row are one project's name and its subtitle.
  if (lines.some((l) => !starts.includes(l))) starts = starts.filter((l) => !starts.includes(lines[lines.indexOf(l) - 1]) || l.bullet);
  return starts.map((line) => {
    const value = content(line);
    const next = lines[lines.indexOf(line) + 1];
    const from = [line, next && DATE_ONLY.test(next.text) ? next : null].filter(Boolean).find((l) => findDateRanges(l.text, asOfDate, { single: true }).length);
    const range = from && findDateRanges(from.text, asOfDate, { single: true })[0];
    const name = value.split(/\t| \| |:| – | - /)[0].replace(/[\s([]*$/, '').trim().slice(0, 120);
    const start = line.start + line.text.indexOf(name);
    return {
      kind: 'project', title: name || null, titleId: null, titleFamily: null, employer: null,
      startMonth: range?.startMonth ?? null, endMonth: range?.endMonth ?? null, isCurrent: range?.isCurrent ?? false,
      datePrecision: range?.datePrecision ?? null, dateFormat: null, confidence: 'medium', start: line.start,
      titleSpan: [start, start + name.length], employerSpan: null, dateSpan: range ? [from.start + range.start, from.start + range.end] : null,
    };
  });
}
