import { CONTACT_POINTS, FORMAT_POINTS, LENGTH, QUALITY_MAX, RESULT_TARGET, SECTION_POINTS, VERB_TARGET } from '../config/scoring.js';
import { MONTHS, NUMBER_WORDS, RESULT_UNITS, RESULT_UNITS_NEXT, STRONG_VERBS, WEAK_STARTS } from '../config/words.js';
import { round2, round4, roundHalfUp } from '../text/round.js';
import { sortInput } from './input.js';
import { orderTips } from './tips.js';

const SECTION_TIPS = {
  summary: 'Add a short Summary of 2 to 3 lines at the top.',
  skills: 'Add a Skills section that lists the tools and skills you can use.',
  education: 'Add an Education section with your degree, institute and year.',
  experience: 'Add an Experience section with your job title, employer and dates.',
  projects: 'Add a Projects or Internship section. For a fresher it counts like work experience.',
};

/** Scores how well a resume is written, with no job in mind (08 §6). */
export function scoreQuality(raw) {
  const input = sortInput(raw);
  const facts = read(input.parse);
  const score = evaluate(facts);
  return {
    type: 'quality', total: score.total, asOfDate: input.asOfDate, versions: input.versions,
    missingRequired: [], parts: score.parts, tips: qualityTips(facts, score.total),
  };
}

/** Everything the parts need, read once from the text. */
function read(parse) {
  const { cleanTextForMatch: text, bullets, isFresher, months, isDocx, pageCount, wordCount } = parse;
  const units = (bullets.some((b) => b.isBullet) ? bullets.filter((b) => b.isBullet) : bullets).map(({ start, end }) => {
    const line = text.slice(start, end).replace(/^\s*•?\s*/, '');
    const words = line.split(/\s+/).filter(Boolean);
    return { start, end, result: hasResult(line), strong: STRONG_VERBS.has(words[0]?.toLowerCase().replace(/[^\p{L}-]/gu, '')),
      weak: WEAK_STARTS.find((w) => line.toLowerCase().startsWith(w)), words: words.length };
  });
  const work = isFresher ? 'projects' : 'experience';
  const has = (key) => parse.sectionsPresent.includes(key);
  const hasWork = isFresher ? parse.experiences.some((e) => e.kind !== 'job') && (has('projects') || has('internship')) : has('experience');
  const pageLimit = LENGTH.limits[isFresher ? 'fresher' : months.fullTime >= LENGTH.seniorMonths ? 'senior' : 'normal'];
  return {
    units, pageLimit, wordCount,
    results: units.filter((u) => u.result).length, strong: units.filter((u) => u.strong).length,
    sections: { [work]: hasWork, education: has('education'), skills: has('skills'), summary: has('summary') },
    pages: isDocx ? Math.max(1, Math.ceil(wordCount / LENGTH.docxWordsPerPage)) : pageCount,
    parseRate: parse.parseRate, headings: parse.headings, contact: parse.contact,
    dates: parse.experiences.filter((e) => e.dateFormat).map((e) => ({ format: e.dateFormat, yearOnly: e.datePrecision === 'year', at: e.dateSpan })),
    orderClear: isDocx || !parse.flags.includes('order_unclear'),
    hidden: parse.flags.some((f) => f === 'hidden_text' || f === 'tiny_text'),
  };
}

const part = (key, points, evidence, ratio = { got: round4(points), of: QUALITY_MAX[key] }) => ({ key, points, evidence, ratio });
const item = (reason, points, of, extra = {}) => ({ reason, credit: of ? round4(points / of) : 0, points: round4(points), locations: [], ...extra });
const at = ({ start, end }) => [{ start, end }];

function evaluate(f) {
  const { parseRate, headings } = f;
  const known = headings.known + headings.other;
  const format = [
    item('format_parse_rate', (parseRate / 100) * FORMAT_POINTS.parseRate, FORMAT_POINTS.parseRate, { parseRate }),
    item('format_order', f.orderClear ? FORMAT_POINTS.order : 0, FORMAT_POINTS.order),
    item('format_headings', FORMAT_POINTS.headings * (known ? headings.known / known : 1), FORMAT_POINTS.headings),
    item('format_dates', datePoints(f.dates), FORMAT_POINTS.dates),
    item('format_hidden', f.hidden ? 0 : FORMAT_POINTS.hidden, FORMAT_POINTS.hidden),
  ];
  const sections = Object.entries(f.sections).map(([name, present]) => {
    const max = SECTION_POINTS[name] ?? SECTION_POINTS.experience;
    return item(present ? 'section_present' : 'section_missing', present ? max : 0, max, { name });
  });
  const pages = pagePoints(f);
  const share = (count) => (f.units.length ? count / f.units.length : 0);
  const goodLength = f.units.filter((u) => u.words >= LENGTH.minWords && u.words <= LENGTH.maxWords).length;
  const bulletLength = Math.min(1, share(goodLength) / LENGTH.bulletTarget) * LENGTH.bullets;
  const contact = Object.entries(CONTACT_POINTS).map(([name, points]) =>
    item(`contact_${name}`, f.contact[`has${name[0].toUpperCase()}${name.slice(1)}`] ? points : 0, points));
  const total = (items) => items.reduce((sum, i) => sum + i.points, 0);

  const parts = [
    part('parse_format', (parseRate / 100) * FORMAT_POINTS.parseRate + total(format.slice(1)), format),
    part('sections', total(sections), sections),
    part('measurable_results', Math.min(1, share(f.results) / RESULT_TARGET) * QUALITY_MAX.measurable_results,
      f.units.map((u) => item(u.result ? 'bullet_result' : 'bullet_no_result', u.result ? 1 : 0, 1, { locations: at(u) })), { got: f.results, of: f.units.length }),
    part('action_verbs', Math.min(1, share(f.strong) / VERB_TARGET) * QUALITY_MAX.action_verbs,
      f.units.map((u) => item(u.strong ? 'bullet_strong_verb' : u.weak ? 'bullet_weak_start' : 'bullet_other_start', u.strong ? 1 : 0, 1, { locations: at(u) })), { got: f.strong, of: f.units.length }),
    part('length', pages + bulletLength, [
      item('pages', pages, LENGTH.pages, { pages: f.pages, limit: f.pageLimit, words: f.wordCount }),
      item('bullet_length', bulletLength, LENGTH.bullets, { got: goodLength, of: f.units.length }),
    ]),
    part('contact', total(contact), contact),
  ];
  return {
    total: roundHalfUp(parts.reduce((sum, p) => sum + p.points, 0)),
    parts: parts.map((p) => ({ ...p, used: true, weight: QUALITY_MAX[p.key], max: QUALITY_MAX[p.key], points: round2(p.points) })),
  };
}

function datePoints(dates) {
  if (!dates.length) return FORMAT_POINTS.dates;
  const share = Math.max(...Object.values(countBy(dates.map((d) => d.format)))) / dates.length;
  return share === 1 ? FORMAT_POINTS.dates : share >= FORMAT_POINTS.datesMostlyShare ? FORMAT_POINTS.datesMostly : 0;
}
const countBy = (list) => list.reduce((counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 }), {});

function pagePoints({ pages, pageLimit, wordCount }) {
  if (wordCount < LENGTH.minResumeWords) return 0;
  return pages <= pageLimit ? LENGTH.pages : pages === pageLimit + 1 ? LENGTH.onePageOver : 0;
}

/** A number close to a word that makes it a result: 30%, ₹12 lakh, 40 deals, team of six (08 §6.2). */
export function hasResult(line) {
  const text = line.toLowerCase();
  if (/\bteams? of (\d+|two|three|four|five|six|seven|eight|nine|ten)\b/.test(text)) return true;
  const tokens = text.match(/v?\d[\d,]*(?:\.\d+)*|[%₹$]|\p{L}+/gu) ?? [];
  return tokens.some((token, i) => {
    const isNumber = /^\d/.test(token) ? isResultNumber(token, tokens[i - 1]) : NUMBER_WORDS.has(token) && tokens[i + 1] !== 'of';
    if (!isNumber) return false;
    if (RESULT_UNITS_NEXT.has(tokens[i + 1])) return true;
    return tokens.slice(Math.max(0, i - 3), i + 4).some((near, j) => j !== Math.min(3, i) && RESULT_UNITS.has(near));
  });
}

function isResultNumber(token, before) {
  const digits = token.replace(/\D/g, '');
  if (digits.length >= 8 || /\d\.\d+\.\d/.test(token)) return false; // phone numbers, versions
  if (/^(19[5-9]\d|20\d\d)$/.test(token)) return false; // years
  return !(before && MONTHS.includes(before.slice(0, 3)) && /^\d{1,4}$/.test(token)); // Jan 22
}

function qualityTips(f, current) {
  const gain = (changes) => evaluate({ ...f, ...changes }).total - current;
  const tips = [];
  const add = (key, text, value, location) => tips.push({ key, text, gain: value, location });

  if (!f.units.length) add('no_bullets', 'Use short bullet points under each job or project, so each result stands out.', 0);
  const resultGain = gain({ results: f.results + 1 });
  const verbGain = gain({ strong: f.strong + 1 });
  for (const unit of f.units) {
    if (!unit.result) add('no_result', 'This line has no result. Add one, such as a %, ₹ amount or team size.', resultGain, at(unit)[0]);
    if (unit.weak) add('weak_start', `This line starts with '${unit.weak[0].toUpperCase()}${unit.weak.slice(1)}'. Try 'Led', 'Built' or 'Managed'.`, verbGain, at(unit)[0]);
  }
  for (const [name, present] of Object.entries(f.sections)) {
    if (!present) add('missing_section', SECTION_TIPS[name], gain({ sections: { ...f.sections, [name]: true } }));
  }
  const vague = f.dates.filter((d) => d.yearOnly);
  if (vague.length) {
    const format = f.dates.find((d) => !d.yearOnly)?.format ?? 'mon yyyy';
    add('unclear_dates', "Add months to these dates, such as 'Jan 2022 – Jun 2023'.",
      gain({ dates: f.dates.map((d) => (d.yearOnly ? { ...d, format } : d)) }), vague[0].at && { start: vague[0].at[0], end: vague[0].at[1] });
  }
  if (f.hidden) add('hidden_text', "Your file has text that readers can't see. Remove it.", gain({ hidden: false }));
  if (f.pages > f.pageLimit) add('too_long', `Your resume is ${f.pages} pages. Aim for ${f.pageLimit}.`, gain({ pages: f.pageLimit }));
  if (!f.contact.hasLink) add('no_link', 'Add your LinkedIn, GitHub or portfolio link.', gain({ contact: { ...f.contact, hasLink: true } }));
  return orderTips(tips);
}
