import { findDegrees, findField } from '../config/degrees.js';
import { isPlace } from '../config/places.js';
import { INSTITUTE } from '../config/words.js';
import { tokenize } from '../text/tokens.js';

const YEAR = /(?<!\d)(?:19[5-9]\d|20\d\d)(?!\d)/g;
const SHORT_YEARS = /(?<!\d)((?:19[5-9]|20\d)\d)\s?[-–/]\s?(\d{2})(?!\d)/;
const CGPA = [/(\d{1,2}(?:\.\d{1,2})?)\s*\/\s*(?:10|4)(?:\.0)?(?!\d)/, /(?:c\.?g\.?p\.?a\.?|s\.?g\.?p\.?a\.?|gpa|pointer)\s*(?:of|[:–-])?\s*(\d{1,2}(?:\.\d{1,2})?)/i, /(\d{1,2}(?:\.\d{1,2})?)\s*(?:c\.?g\.?p\.?a|s\.?g\.?p\.?a|gpa)/i];
const PERCENT = /(\d{2,3}(?:\.\d{1,2})?)\s*(?:%|per\s?cent)/i;
const IN_PROGRESS = /\b(pursuing|expected|ongoing|present|currently|till date|appearing)\b/i;

/** Degrees with their institute, field, marks and year (08 §3.9). */
export function findEducations({ text, lines, sections, asOfDate }) {
  const entries = [];
  for (const section of sections.filter((s) => s.key === 'education')) {
    const own = lines.filter((l) => l.start >= section.start && l.end <= section.end && l.end > l.start).map((l) => ({ ...l, text: text.slice(l.start, l.end), tokens: tokenize(text.slice(l.start, l.end), l.start) }));
    // BE, MA and the like are also words, so they need an institute or a year close by.
    own.forEach((l, i) => {
      const near = [own[i - 1], l, own[i + 1]].filter(Boolean).map((x) => x.text).join(' ');
      l.degrees = findDegrees(l.tokens, () => INSTITUTE.test(near) || near.search(YEAR) !== -1);
      l.institute = findInstitute(l);
    });
    const at = own.flatMap((l, i) => l.degrees.map((d) => ({ i, line: l, degree: d })));
    const firstInstitute = own.findIndex((l) => l.institute);
    const instituteFirst = at.length > 0 && firstInstitute !== -1 && firstInstitute < at[0].i;
    at.forEach(({ i, line, degree }, n) => {
      let from = i;
      const floor = n ? at[n - 1].i : -1;
      if (instituteFirst) for (let j = i - 1; j > floor; j--) if (own[j].institute) { from = j; break; }
      const nextDegree = at[n + 1]?.i ?? own.length;
      let to = nextDegree;
      if (instituteFirst && at[n + 1]) for (let j = nextDegree - 1; j > i; j--) if (own[j].institute) { to = j; break; }
      const block = at[n + 1]?.i === i || at[n - 1]?.i === i ? [line] : own.slice(from, Math.max(to, i + 1));
      entries.push(toEntry(text, block, line, degree, asOfDate));
    });
  }
  return entries.map((e, ordinal) => ({ ...e, ordinal }));
}

function findInstitute(line) {
  let at = 0;
  for (const part of line.text.split(/(\t+|\s[|–—-]\s|,|\(|\)|\bfrom\b|\bat\b)/)) {
    const value = part.replace(/^[\s•:.-]+|[\s:-]+$/g, '');
    const plain = value.replace(/\b(high|secondary) school\b(?=$|\s*(certificate|examination|exam|\())/i, '');
    if (INSTITUTE.test(plain) && !/^(school|college|university|institute)$/i.test(value) && !isPlace(value)) {
      const start = line.start + at + part.indexOf(value);
      return { value, start, end: start + value.length };
    }
    at += part.length;
  }
  return null;
}

function toEntry(text, block, line, degree, asOfDate) {
  const start = block[0].start;
  const end = block.at(-1).end;
  const all = text.slice(start, end);
  const rest = line.tokens.slice(degree.next);
  const schoolLevel = degree.level <= 2;
  const field = schoolLevel ? null : findField(rest) ?? block.filter((l) => l !== line && !l.institute).map((l) => findField(l.tokens)).find(Boolean);
  const institute = line.institute ?? block.map((l) => l.institute).find(Boolean) ?? null;
  const short = all.match(SHORT_YEARS);
  const years = [...all.matchAll(YEAR)].map((m) => Number(m[0]));
  if (short && Number(short[2]) > Number(short[1]) % 100) years.push(Math.floor(Number(short[1]) / 100) * 100 + Number(short[2]));
  const endYear = years.length ? Math.max(...years) : null;
  const withoutYears = all.replace(SHORT_YEARS, ' ');
  const cgpa = CGPA.map((r) => withoutYears.match(r)).find(Boolean);
  const percent = withoutYears.match(PERCENT);
  const marks = cgpa ? { marksValue: Number(cgpa[1]), marksType: 'cgpa' } : percent && Number(percent[1]) <= 100 ? { marksValue: Number(percent[1]), marksType: 'percent' } : { marksValue: null, marksType: null };
  const missing = [!institute, !endYear].filter(Boolean).length;
  return {
    degree: degree.name, degreeLevel: degree.level, fieldOfStudy: field?.name ?? null,
    institute: institute?.value ?? null, instituteSpan: institute ? [institute.start, institute.end] : null, degreeSpan: [degree.start, degree.end],
    ...marks, endYear, inProgress: IN_PROGRESS.test(all) || (endYear !== null && endYear > Number(asOfDate.slice(0, 4))),
    confidence: ['high', 'medium', 'low'][missing], start, end,
  };
}
