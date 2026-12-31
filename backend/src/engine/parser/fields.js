import { findPhoneNumbersInText } from 'libphonenumber-js';
import { HEADINGS, headingKey } from '../config/headings.js';
import { isPlace } from '../config/places.js';
import { COMPANY_SUFFIX, INSTITUTE } from '../config/words.js';
import { findTitle } from '../text/match.js';
import { tokenize } from '../text/tokens.js';
import { bodySize, sectionAt } from './sections.js';

// Both start at a word's edge and have a longest length, so one endless word cannot keep them busy.
const EMAIL = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}\.[A-Za-z]{2,63}/g;
const URL = /(?:https?:\/\/|www\.)[^\s|,;()<>]+|(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s|,;()<>]+|github\.com\/[^\s|,;()<>]+|(?<![@\w.-])[a-z0-9-]{1,63}\.(?:me|dev|io|in|com|tech|github\.io|netlify\.app|vercel\.app)(?:\/[^\s|,;()<>]*)?(?![\w@])/gi;
const NOT_A_PORTFOLIO = /linkedin\.|github\.com|naukri|indeed|monster|shine\.com|foundit|internshala|facebook|instagram|twitter|\bx\.com|youtube|wa\.me|whatsapp|google\.|gmail|yahoo|outlook|t\.me|play\.google|apps\.apple|credly|coursera|udemy|hackerrank|leetcode|maps\./i;
const NAME = /^(?:(?:mr|mrs|ms|miss|dr|shri|smt|er|ca)\.?\s+)?\p{L}[\p{L}\p{M}.'’-]*(?: [\p{L}][\p{L}\p{M}.'’-]*){0,3}$/iu;
const NOT_A_NAME = /\b(resume|curriculum|vitae|cv|bio ?data|profile|india|road|street|nagar|email|phone|mobile|address|male|female|page)\b/i;

const lower = { high: 'medium', medium: 'low', low: 'low' };
export const lowered = (confidence) => lower[confidence];

/** Contact details, name and headline (08 §3.9). `links` are addresses hidden behind words. */
export function findFields(ref, { text, lines, sections, links }) {
  const fields = [];
  const inHeader = (at) => sectionAt(sections, at)?.key === 'header';
  const add = (key, value, start, end, confidence) => fields.push({ key, value, start, end, confidence });

  const emails = [...text.matchAll(EMAIL)].map((m) => ({ value: m[0].replace(/^[._%+-]+/, ''), start: m.index, end: m.index + m[0].length }));
  const email = emails.find((e) => inHeader(e.start)) ?? emails[0];
  const mailto = links.find((l) => /^mailto:/i.test(l));
  if (email) add('email', email.value, email.start, email.end, inHeader(email.start) ? 'high' : 'medium');
  else if (mailto) add('email', mailto.replace(/^mailto:/i, '').split('?')[0], null, null, 'high');

  const phones = findPhoneNumbersInText(text, 'IN').filter((p) => p.number.isValid());
  const phone = phones.find((p) => inHeader(p.startsAt)) ?? phones[0];
  if (phone) add('phone', phone.number.number, phone.startsAt, phone.endsAt, inHeader(phone.startsAt) ? 'high' : 'medium');

  const urls = [...[...text.matchAll(URL)].map((m) => ({ url: m[0].replace(/[.,/]+$/, ''), start: m.index, end: m.index + m[0].replace(/[.,/]+$/, '').length })),
    ...links.filter((l) => /^https?:/i.test(l)).map((url) => ({ url: url.replace(/\/+$/, ''), start: null, end: null }))];
  const kinds = [['linkedin', (u) => /linkedin\.com\/(in|pub)\/[^/\s]+/i.test(u)], ['github', (u) => /github\.com\/[\w-]+$/i.test(u)], ['portfolio', (u, at) => !NOT_A_PORTFOLIO.test(u) && !u.includes('@') && (at === null || inHeader(at))]];
  for (const [key, test] of kinds) {
    const link = urls.find((u) => test(u.url, u.start) && !(emails.some((e) => u.start !== null && u.start >= e.start && u.end <= e.end)));
    if (link) add(key, link.url, link.start, link.end, 'high');
  }

  const name = findName(ref, text, lines, sections);
  if (name) add('name', name.value, name.start, name.end, name.confidence);
  const headline = findHeadline(ref, text, lines, sections, name);
  if (headline) add('headline', headline.value, headline.start, headline.end, 'medium');
  return { fields, headlineTitle: headline?.title ?? null };
}

/** Among the first five lines of each column on page 1: the largest line that reads like a name. */
function findName(ref, text, lines, sections) {
  const first = lines.filter((l) => l.page === lines[0].page);
  const starts = [0, ...first.flatMap((l, i) => (i > 0 && l.x !== null && l.x > first[i - 1].x + 80 ? [i] : []))];
  const near = [...new Set(starts.flatMap((s) => first.slice(s, s + 5)))];
  const body = bodySize(lines);
  const candidates = near.flatMap((line) => {
    const whole = text.slice(line.start, line.end);
    const part = whole.split(/\t| \| |,| – | - /)[0];
    // "R A H U L  V E R M A" and a "Name:" label.
    const label = part.match(/^\s*(?:full )?name\s*[:-]\s*/i)?.[0].length ?? 0;
    const value = part.slice(label).trim();
    if (!NAME.test(value) || NOT_A_NAME.test(value) || HEADINGS.has(headingKey(value)) || isPlace(value) || COMPANY_SUFFIX.test(value) || INSTITUTE.test(value)) return [];
    if (findTitle(ref, tokenize(value))) return [];
    const start = line.start + whole.indexOf(value);
    return [{ value, start, end: start + value.length, size: line.size ?? 0, bold: line.bold, labelled: label > 0, words: value.split(' ').length, key: sectionAt(sections, line.start)?.key }];
  });
  const best = candidates.toSorted((a, b) => b.labelled - a.labelled || b.size - a.size || (b.key === 'header') - (a.key === 'header') || b.bold - a.bold || a.start - b.start)[0];
  if (!best) return null;
  const stands = best.size && best.size >= Math.max(...near.map((l) => l.size ?? 0)) && best.size > (body ?? 0);
  const initials = best.words === 1 || /^\p{L}\.?\s|\s\p{L}\.?$/u.test(best.value);
  return { ...best, confidence: !stands && !best.labelled ? (lines[0].size ? 'medium' : 'low') : initials ? 'medium' : 'high' };
}

/** The line under the name when it holds a known title, else the first summary sentence with one. */
function findHeadline(ref, text, lines, sections, name) {
  const after = name ? lines.filter((l) => l.start > name.start && sectionAt(sections, l.start)?.key === 'header').slice(0, 2) : [];
  const summary = sections.find((s) => s.key === 'summary');
  const sentence = summary && { start: summary.start, end: Math.min(summary.end, summary.start + (text.slice(summary.start, summary.end).search(/[.!]\s/) + 1 || summary.end - summary.start)) };
  for (const span of [...after, sentence].filter(Boolean)) {
    const value = text.slice(span.start, span.end);
    if (value.includes('@')) continue;
    const match = findTitle(ref, tokenize(value, span.start));
    if (match) return { value: text.slice(match.start, match.end), start: match.start, end: match.end, title: match.title };
  }
  return null;
}
