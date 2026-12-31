import { CREDIT, EDUCATION_RATIO, FRESHER, IMPORTANCE, TITLE_RATIO } from '../config/scoring.js';
import { SENIORITY, STOP_WORDS } from '../config/words.js';
import { round2, round4, roundHalfUp } from '../text/round.js';
import { by, tokenize, words } from '../text/tokens.js';
import { sortInput } from './input.js';
import { orderTips } from './tips.js';

const PROVEN = new Set(['job', 'internship', 'project', 'certificate']);
const span = ({ start, end }) => ({ start, end });
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
export const meaningfulWords = (title) => words(title ?? '').filter((w) => !SENIORITY.has(w) && !STOP_WORDS.has(w));

/** Scores a resume against a job (08 §5). Pure: the same input always gives the same result. */
export function scoreJdMatch(raw) {
  const input = sortInput(raw);
  const score = evaluate(input);
  return {
    type: 'jd_match', total: score.total, asOfDate: input.asOfDate, versions: input.versions,
    missingRequired: score.missingRequired, parts: score.parts, tips: jdTips(input, score),
  };
}

/** @param {{ skillId?: string, keyword?: string }} [fix] one thing imagined as fixed, to learn what a tip is worth */
function evaluate({ parse, job, relations }, fix = {}) {
  const ctx = { parse, job, relations, fix };
  const results = {
    hard_skills: hardSkills(ctx), job_title: jobTitle(ctx), experience: experience(ctx),
    education: education(ctx), soft_skills: softSkills(ctx), keywords: keywords(ctx),
  };
  const parts = Object.entries(results).map(([key, result]) => {
    const weight = job.weights[key];
    return { key, weight, ...result, notUsedReason: weight === 0 ? 'weight_zero' : result.notUsedReason };
  });
  const weights = sum(parts, (p) => (p.notUsedReason ? 0 : p.weight));
  let total = 0;
  return {
    parts: parts.map(({ key, weight, got = 0, of = 1, evidence = [], notUsedReason }) => {
      if (notUsedReason) return { key, used: false, weight, points: 0, max: 0, ratio: { got: 0, of: 1 }, evidence: [], notUsedReason };
      const max = (weight / weights) * 100;
      const points = (got / of) * max;
      total += points;
      return { key, used: true, weight, points: round2(points), max: round2(max), ratio: { got: round4(got), of }, evidence };
    }),
    total: roundHalfUp(total),
    missingRequired: results.hard_skills.evidence
      .filter((e) => e.importance === 'required' && e.credit === 0).map(({ skillId, name }) => ({ skillId, name })).toSorted(by((s) => s.name)),
  };
}

/** Best single piece of evidence for a skill. Repeating a skill adds nothing. */
function direct({ parse, fix }, skillId) {
  const rows = parse.skills.filter((row) => row.skillId === skillId);
  const locations = rows.map(span);
  if (fix.skillId === skillId) return { credit: CREDIT.proven, reason: 'proven_job', locations };
  const proven = rows.find((row) => PROVEN.has(row.foundIn));
  if (proven) return { credit: CREDIT.proven, reason: `proven_${proven.foundIn}`, locations };
  return rows.length ? { credit: CREDIT.listed, reason: 'listed_only', locations } : { credit: 0, reason: 'missing', locations };
}

function hardSkills(ctx) {
  const { job, relations } = ctx;
  const nameOf = (relation) => relation.name ?? job.skills.find((s) => s.skillId === relation.skillId)?.name ?? null;
  const evidence = job.skills.filter((s) => s.type !== 'soft').map(({ skillId, name, importance }) => {
    let best = direct(ctx, skillId);
    for (const relation of relations.filter((r) => r.impliesSkillId === skillId)) {
      const source = direct(ctx, relation.skillId); // one hop only: the source's own implied credit is ignored
      const credit = source.credit * CREDIT.impliedFactor;
      if (credit > best.credit) best = { credit, reason: 'implied', impliedBy: nameOf(relation), locations: source.locations };
    }
    return { skillId, name, importance, ...best, credit: round4(best.credit), points: round4(IMPORTANCE[importance] * best.credit) };
  });
  return {
    got: sum(evidence, (e) => e.points), of: sum(evidence, (e) => IMPORTANCE[e.importance]) || 1, evidence,
    notUsedReason: evidence.length ? undefined : 'none_asked',
  };
}

function softSkills(ctx) {
  const asked = ctx.job.skills.filter((s) => s.type === 'soft');
  if (!asked.length) return { notUsedReason: 'none_asked' };
  const evidence = asked.map(({ skillId, name, importance }) => {
    const best = direct(ctx, skillId);
    return { skillId, name, importance, ...best, points: best.credit };
  });
  return { got: sum(evidence, (e) => e.credit), of: asked.length, evidence };
}

function jobTitle({ parse, job }) {
  if (!job.titleKnown) return { notUsedReason: 'unknown_title' };
  const kinds = job.isFresherJob ? ['job', 'internship'] : ['job'];
  const titles = parse.experiences.filter((e) => kinds.includes(e.kind) && e.title)
    .map((e) => ({ title: e.title, titleId: e.titleId, titleFamily: e.titleFamily, at: e.titleSpan }));
  if (job.isFresherJob && parse.headline) titles.push(parse.headline);

  const wanted = meaningfulWords(job.titleNormalized);
  const compareTitle = ({ title, titleId, titleFamily }) => {
    const has = meaningfulWords(title);
    if ((titleId && titleId === job.titleId) || (wanted.length && wanted.join(' ') === has.join(' '))) return [TITLE_RATIO.exact, 'title_exact'];
    if (titleFamily && titleFamily === job.titleFamily) return [TITLE_RATIO.family, 'title_family'];
    const shared = wanted.filter((w) => has.includes(w)).length;
    return wanted.length && shared / wanted.length >= TITLE_RATIO.wordShare ? [TITLE_RATIO.words, 'title_words'] : [0, 'title_none'];
  };
  let best = { credit: 0, reason: 'title_none', locations: [] };
  for (const title of titles) {
    const [credit, reason] = compareTitle(title);
    if (credit > best.credit || (best.name === undefined && credit === best.credit)) {
      best = { name: title.title, credit, reason, locations: title.at ? [{ start: title.at[0], end: title.at[1] }] : [] };
    }
  }
  return { got: best.credit, of: 1, evidence: [{ ...best, points: best.credit }] };
}

function experience({ parse, job }) {
  if (!job.minMonths && !job.isFresherJob) return { notUsedReason: 'none_asked' };
  const { fullTime, internship, projects } = parse.months;
  const entries = (kind, reason) => parse.experiences.filter((e) => e.kind === kind && (kind === 'project' || e.months > 0))
    .map((e) => ({ name: e.title, reason, months: e.months, locations: [span(e)] }));
  const evidence = entries('job', 'experience_entry');
  const got = job.isFresherJob
    ? (fullTime + internship) / FRESHER.fullMonths + FRESHER.perProject * Math.min(projects, FRESHER.maxProjects)
    : fullTime / job.minMonths;
  if (job.isFresherJob) evidence.push(...entries('internship', 'experience_internship'), ...entries('project', 'experience_projects'));
  return { got: Math.min(1, got), of: 1, evidence };
}

function education({ parse, job }) {
  if (!job.degreeRequired) return { notUsedReason: 'not_required' };
  const { minLevel, fields = [], orEquivalentExperience } = job.degreeRule;
  const accepted = new Set(fields.map((f) => f.toLowerCase()));
  let best = { got: 0, evidence: [{ reason: 'education_missing', credit: 0, locations: [] }] };
  for (const e of parse.educations) {
    if (!(e.degreeLevel >= minLevel) || (e.inProgress && !job.isFresherJob)) continue;
    const inField = !accepted.size || accepted.has(e.fieldOfStudy?.toLowerCase());
    const got = inField ? EDUCATION_RATIO.match : EDUCATION_RATIO.otherField;
    if (got > best.got) best = { got, evidence: [{ name: e.degree, reason: inField ? 'education_match' : 'education_other_field', credit: got, locations: [span(e)] }] };
  }
  if (best.got < 1 && orEquivalentExperience && job.minMonths > 0 && parse.months.fullTime >= job.minMonths) {
    best = { got: 1, evidence: [{ reason: 'education_equivalent', credit: 1, months: parse.months.fullTime, locations: [] }] };
  }
  return { ...best, of: 1 };
}

function keywords({ parse, job, fix }) {
  if (!job.keywords.length) return { notUsedReason: 'none_asked' };
  const tokens = tokenize(parse.cleanTextForMatch);
  const evidence = job.keywords.map((keyword) => {
    const at = findWords(tokens, words(keyword));
    const found = at || fix.keyword === keyword;
    return { name: keyword, reason: found ? 'keyword_found' : 'keyword_missing', credit: found ? 1 : 0, points: found ? 1 : 0, locations: at ? [at] : [] };
  });
  return { got: sum(evidence, (e) => e.credit), of: evidence.length, evidence };
}

function findWords(tokens, wanted) {
  if (!wanted.length) return null;
  for (let i = 0; i + wanted.length <= tokens.length; i++) {
    if (wanted.every((w, j) => tokens[i + j].t === w)) return { start: tokens[i].start, end: tokens[i + wanted.length - 1].end };
  }
  return null;
}

function jdTips(input, score) {
  const part = (key) => score.parts.find((p) => p.key === key);
  const gain = (fix) => evaluate(input, fix).total - score.total;
  const tips = [];
  for (const e of [...part('hard_skills').evidence, ...part('soft_skills').evidence]) {
    if (e.reason === 'listed_only') {
      tips.push({ key: 'listed_only', skill: e.name, gain: gain({ skillId: e.skillId }), location: e.locations[0],
        text: `${e.name} is only in your skills list. If you used it in a job or project, say where.` });
    } else if (e.reason === 'missing') {
      const required = e.importance === 'required';
      tips.push({ key: required ? 'missing_required' : 'missing_preferred', skill: e.name, gain: gain({ skillId: e.skillId }),
        text: `The job ${required ? 'asks for' : 'would like'} ${e.name}. If you know it, add it with an example of how you used it.` });
    }
  }
  for (const e of part('keywords').evidence.filter((k) => k.credit === 0)) {
    tips.push({ key: 'missing_keyword', keyword: e.name, gain: gain({ keyword: e.name }), text: `The job mentions '${e.name}'. If it fits your work, mention it.` });
  }
  return orderTips(tips);
}
