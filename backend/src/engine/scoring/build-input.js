import { INSTITUTE } from '../config/words.js';
import { blank } from '../parser/clean.js';
import { totalMonths, monthsOf } from '../parser/dates.js';
import { isFresherResume } from '../parser/index.js';
import { findTitle } from '../text/match.js';
import { normalize, tokenize } from '../text/tokens.js';
import { ENGINE_VERSION, PARSER_VERSION } from '../version.js';
import { meaningfulWords } from './jd-match.js';

const GENDER = /\b(he|she|him|her|his|hers|himself|herself|mr|mrs|ms|miss|male|female|married|unmarried|single|husband|wife|father|mother|son|daughter|gender|dob|date of birth|nationality|religion|caste)\b/gi;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The fairness boundary (INV-06): name, contact details, address, gender, birth date, institute, marks and graduation year
 * stop here. Whatever is not returned from this function cannot influence a score.
 */
export function buildScoreInput(parse, job, ref, asOfDate) {
  const { cleanText, sections, fields } = parse;
  const field = (key) => fields.find((f) => f.key === key)?.value;
  const spans = [...parse.excluded, ...fields.filter((f) => f.start !== null && f.key !== 'headline').map((f) => [f.start, f.end])];
  for (const s of sections) if (s.key === 'header' || s.key === 'personal') spans.push([s.headingStart ?? s.start, s.end]);
  for (const name of [field('name')].filter(Boolean)) for (const m of cleanText.matchAll(new RegExp(escape(name), 'gi'))) spans.push([m.index, m.index + m[0].length]);
  for (const m of cleanText.matchAll(GENDER)) spans.push([m.index, m.index + m[0].length]);
  for (const s of sections.filter((x) => x.key === 'education')) {
    const text = cleanText.slice(s.start, s.end);
    for (const m of text.matchAll(/\d+/g)) spans.push([s.start + m.index, s.start + m.index + m[0].length]);
    let at = s.start;
    for (const line of text.split('\n')) { if (INSTITUTE.test(line)) spans.push([at, at + line.length]); at += line.length + 1; }
  }
  const experiences = parse.experiences.map((e) => ({
    ordinal: e.ordinal, kind: e.kind, title: e.title, titleId: e.titleId, titleFamily: e.titleFamily, employer: e.employer,
    startMonth: e.startMonth, endMonth: e.endMonth, isCurrent: e.isCurrent, months: monthsOf(e, asOfDate),
    datePrecision: e.datePrecision, dateFormat: e.dateFormat ?? null, start: e.start, end: e.end, titleSpan: e.titleSpan ?? null, dateSpan: e.dateSpan ?? null,
  }));
  const headline = field('headline');
  const headlineTitle = headline && findTitle(ref, tokenize(headline))?.title;
  const headlineField = fields.find((f) => f.key === 'headline');
  const present = new Set(sections.filter((s) => s.end > s.start).map((s) => s.key));

  return {
    asOfDate,
    parse: {
      cleanTextForMatch: blank(cleanText, spans),
      sectionsPresent: [...present].filter((k) => k !== 'header' && k !== 'personal').sort(),
      headings: parse.headings, isDocx: parse.kind === 'docx',
      experiences,
      educations: parse.educations.map(({ ordinal, degree, degreeLevel, fieldOfStudy, inProgress, start, end }) => ({ ordinal, degree, degreeLevel, fieldOfStudy, inProgress, start, end })),
      skills: parse.skills.map(({ skillId, foundIn, matchType, start, end }) => ({ skillId, foundIn, matchType, start, end })),
      bullets: parse.bullets, flags: parse.flags,
      isFresher: isFresherResume(experiences, sections, asOfDate), parseRate: parse.parseRate, pageCount: parse.pageCount, wordCount: parse.wordCount,
      months: totalMonths(experiences, asOfDate),
      headline: headline ? { title: headline, titleId: headlineTitle?.id ?? null, titleFamily: headlineTitle?.family ?? null, at: headlineField.start === null ? null : [headlineField.start, headlineField.end] } : null,
      contact: { hasEmail: Boolean(field('email')), hasPhone: Boolean(field('phone')), hasLink: ['linkedin', 'github', 'portfolio'].some((k) => field(k)) },
    },
    job: job && resolveJob(job, ref),
    relations: job ? ref.relations.filter((r) => job.skills.some((s) => s.skillId === r.impliesSkillId) && parse.skills.some((s) => s.skillId === r.skillId)) : [],
    versions: { parser: PARSER_VERSION, engine: ENGINE_VERSION, skillDb: ref.skillDbVersion },
  };
}

/** Months in jobs of the same title family. Shown to HR, never scored (MVP-Tech-Doc §4.4). */
export const relatedMonths = (experiences, family, asOfDate) =>
  (family ? totalMonths(experiences.filter((e) => e.titleFamily === family), asOfDate).fullTime : null);

function resolveJob({ title, ...job }, ref) {
  const { skills, keywords, weights, minMonths, maxMonths, isFresherJob, degreeRequired, degreeRule } = job;
  const match = findTitle(ref, tokenize(title))?.title;
  return {
    titleNormalized: normalize(title), titleId: match?.id ?? null, titleFamily: match?.family ?? null,
    titleKnown: Boolean(match) || meaningfulWords(title).some((w) => ref.titleWords.has(w)),
    minMonths, maxMonths, isFresherJob, degreeRequired, degreeRule, keywords, weights,
    skills: skills.map(({ skillId, name, type, importance }) => ({ skillId, name, type, importance })),
  };
}
