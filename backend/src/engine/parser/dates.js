import { LIMITS } from '../config/limits.js';
import { MONTHS } from '../config/words.js';

const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const YEAR = '(?:19[5-9]\\d|20\\d\\d)';
const DAY = '(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?';
const POINT = [
  `(?:${DAY}[\\s,.-]+)?${MON}[\\s.,'’‘/-]*(?:${DAY},?\\s+)?${YEAR}`, // Jan 2022, 15 January 2022, Jan 15, 2022
  `${MON}[\\s.]*['’‘]?\\s?\\d{2}(?!\\d)`, // Jan'22
  `(?:${DAY}\\s?[/.-]\\s?)?(?:0?[1-9]|1[0-2])\\s?[/.-]\\s?${YEAR}`, // 01/2022, 15/01/2022
  `${YEAR}\\s?[/.-]\\s?(?:0[1-9]|1[0-2])(?![\\d/])`, // 2022-01
  YEAR,
].join('|');
const NOW = '(?:present|current(?:ly)?(?: working)?|till\\s*(?:date|now)|to\\s*date|now|ongoing|today)';
const SEP = '\\s*(?:[-–—―−~]+|\\bto\\b|\\btill\\b|\\buntil\\b|\\bupto\\b)\\s*';
const EDGE = '(?<![\\p{L}\\d/.])';
const END = '(?![\\p{L}\\d]|/\\d)';

const RANGE = `(?:from\\s+)?(?:${POINT})(?:${SEP}(?:${POINT}|${NOW})|\\s+(?:onwards?|till\\s*(?:date|now)|to\\s*date))|since\\s+(?:${POINT})|${YEAR}\\s?[-–/]\\s?\\d{2}(?!\\d)`;
const findRange = new RegExp(`${EDGE}(?:${RANGE})${END}`, 'giu');
const findPoint = new RegExp(`${EDGE}(?:${POINT})${END}`, 'giu');
const findNow = new RegExp(NOW, 'i');
/** A piece of text that is nothing but dates, for the "dates on the right" test. */
export const DATE_ONLY = new RegExp(`^[(\\[|\\s]*(?:${RANGE}|${POINT}|${YEAR}\\s?[-–/]\\s?\\d{2})(?:\\s*[,|(]?\\s*(?:\\d+\\+?\\s*(?:years?|yrs?|months?|mos?)\\.?\\s*,?\\s*(?:and)?\\s*)+)?[)\\]|\\s]*$`, 'iu');

/** "2026-12-22" → months since year 0. */
export const monthOf = (asOfDate) => Number(asOfDate.slice(0, 4)) * 12 + Number(asOfDate.slice(5, 7)) - 1;

/** One date → { month, precision, format }. */
export function parsePoint(text, asOfMonth) {
  const s = text.trim().toLowerCase();
  const named = s.match(new RegExp(MON));
  if (named) {
    const month = MONTHS.indexOf(named[0].slice(0, 3));
    const full = s.match(new RegExp(YEAR));
    if (full) return { month: Number(full[0]) * 12 + month, precision: 'month', format: 'mon yyyy' };
    const short = Number(s.match(/(\d{2})\D*$/)[1]);
    return { month: (short <= Math.floor(asOfMonth / 12) % 100 ? 2000 + short : 1900 + short) * 12 + month, precision: 'month', format: "mon'yy" };
  }
  const digits = s.match(/\d+/g).map(Number);
  if (digits.length === 1) return { month: digits[0] * 12, precision: 'year', format: 'yyyy' };
  if (digits[0] > 1900) return { month: digits[0] * 12 + digits[1] - 1, precision: 'month', format: 'yyyy-mm' };
  return { month: digits.at(-1) * 12 + digits.at(-2) - 1, precision: 'month', format: 'mm/yyyy' };
}

/**
 * Every date range in the text (08 §3.10). `single` also returns lone dates.
 * @returns {Array<{ start, end, startMonth, endMonth, isCurrent, datePrecision, dateFormat, single }>}
 */
export function findDateRanges(text, asOfDate, { single = false } = {}) {
  const now = monthOf(asOfDate);
  const ranges = [...text.matchAll(findRange)].map((match) => {
    const span = { start: match.index, end: match.index + match[0].length, single: false };
    const shortEnd = match[0].match(new RegExp(`^(${YEAR})\\s?[-–/]\\s?(\\d{2})$`)); // 2020-21, but 2022-01 is January 2022
    if (shortEnd) {
      const [from, to] = [Number(shortEnd[1]), Math.floor(Number(shortEnd[1]) / 100) * 100 + Number(shortEnd[2])];
      if (to <= from) return null;
      return { ...span, startMonth: from * 12, endMonth: to * 12, isCurrent: false, datePrecision: 'year', dateFormat: 'yyyy' };
    }
    const points = [...match[0].matchAll(findPoint)].map((p) => parsePoint(p[0], now));
    if (!points.length) return null;
    const isCurrent = points.length === 1 && (findNow.test(match[0]) || /since|onward/i.test(match[0]));
    const [from, to = from] = points;
    const yearOnly = from.precision === 'year' || (!isCurrent && to.precision === 'year');
    return { ...span, startMonth: from.month, endMonth: isCurrent ? now : to.month, isCurrent, datePrecision: yearOnly ? 'year' : 'month',
      dateFormat: yearOnly ? 'yyyy' : from.format };
  }).filter(Boolean);
  if (!single) return ranges;
  const inRange = (i) => ranges.some((r) => i >= r.start && i < r.end);
  const lone = [...text.matchAll(findPoint)].filter((m) => !inRange(m.index)).map((m) => {
    const p = parsePoint(m[0], now);
    return { start: m.index, end: m.index + m[0].length, startMonth: p.month, endMonth: p.month, isCurrent: false, datePrecision: p.precision, dateFormat: p.format, single: true };
  });
  return [...ranges, ...lone].sort((a, b) => a.start - b.start);
}

/**
 * The months an entry covers, both ends included. Null when it cannot be counted (end before start, or it starts in the future).
 * Years only: Jan of the first year to Dec of the year before the last. One year only: 6 months.
 */
export function countedRange({ startMonth, endMonth, isCurrent, datePrecision }, asOfDate) {
  if (startMonth === null || startMonth === undefined || (!isCurrent && (endMonth === null || endMonth === undefined))) return null;
  const now = monthOf(asOfDate);
  let end = isCurrent ? now : endMonth;
  if (datePrecision === 'year' && !isCurrent) {
    const [from, to] = [Math.floor(startMonth / 12), Math.floor(endMonth / 12)];
    if (to < from) return null;
    end = to === from ? startMonth + LIMITS.sameYearMonths - 1 : to * 12 - 1;
  }
  end = Math.min(end, now);
  return end < startMonth ? null : [startMonth, end];
}

export const monthsOf = (entry, asOfDate) => {
  const range = countedRange(entry, asOfDate);
  return range ? range[1] - range[0] + 1 : 0;
};

/** Overlapping and touching jobs count once (MVP-Tech-Doc §2.8). */
export function mergedMonths(entries, asOfDate) {
  const ranges = entries.map((e) => countedRange(e, asOfDate)).filter(Boolean).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let total = 0;
  let current = null;
  for (const [start, end] of ranges) {
    if (current && start <= current[1] + 1) current[1] = Math.max(current[1], end);
    else { if (current) total += current[1] - current[0] + 1; current = [start, end]; }
  }
  return current ? total + current[1] - current[0] + 1 : 0;
}

export const totalMonths = (experiences, asOfDate) => ({
  fullTime: mergedMonths(experiences.filter((e) => e.kind === 'job'), asOfDate),
  internship: mergedMonths(experiences.filter((e) => e.kind === 'internship'), asOfDate),
  projects: experiences.filter((e) => e.kind === 'project').length,
});
