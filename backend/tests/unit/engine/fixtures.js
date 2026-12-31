/** The worked examples of MVP-Tech-Doc §4.8 and §5 as engine input. No parser involved: the maths is tested alone. */
const YEAR = 12;
export const month = (year, m) => year * YEAR + m - 1;

const skill = (skillId, name, type, importance) => ({ skillId, name, type, importance });
export const row = (skillId, foundIn, start) => ({ skillId, foundIn, matchType: 'exact', start, end: start + 4 });

export const job = (changes) => ({
  titleKnown: true, titleId: 'node_dev', titleFamily: 'backend_developer', titleNormalized: 'node.js developer',
  minMonths: 36, maxMonths: null, isFresherJob: false,
  degreeRequired: false, degreeRule: null,
  keywords: ['microservices', 'payments', 'kafka', 'ci/cd', 'agile'],
  weights: { hard_skills: 40, job_title: 15, experience: 15, education: 10, soft_skills: 10, keywords: 10 },
  skills: [
    skill('node', 'Node.js', 'hard', 'required'), skill('express', 'Express', 'hard', 'required'),
    skill('rest', 'REST API', 'hard', 'required'), skill('pg', 'PostgreSQL', 'hard', 'required'),
    skill('git', 'Git', 'tool', 'required'), skill('docker', 'Docker', 'tool', 'preferred'),
    skill('aws', 'AWS', 'hard', 'preferred'), skill('comm', 'Communication', 'soft', 'required'),
    skill('lead', 'Leadership', 'soft', 'required'),
  ],
  ...changes,
});

export const parse = (changes) => ({
  cleanTextForMatch: 'Built microservices for payments in an agile team',
  sectionsPresent: ['experience', 'skills'],
  headings: { known: 2, other: 0 },
  experiences: [{
    ordinal: 0, kind: 'job', title: 'Backend Developer', titleId: 'backend', titleFamily: 'backend_developer', employer: 'ABC Pvt Ltd',
    startMonth: month(2024, 7), endMonth: month(2026, 12), months: 30, datePrecision: 'month', dateFormat: 'mon yyyy', confidence: 'high', start: 0, end: 40, titleSpan: [0, 17], dateSpan: null,
  }],
  educations: [], bullets: [], flags: [], headline: null, isDocx: false,
  skills: [row('node', 'job', 10), row('express', 'job', 20), row('rest', 'job', 30), row('pg', 'list', 80), row('docker', 'project', 60), row('comm', 'job', 40)],
  isFresher: false, parseRate: 90, pageCount: 1, wordCount: 300,
  months: { fullTime: 30, internship: 0, projects: 1 },
  contact: { hasEmail: true, hasPhone: true, hasLink: true },
  ...changes,
});

export const input = ({ job: j, parse: p, relations = [] } = {}) => ({
  asOfDate: '2026-12-22', parse: parse(p), job: job(j), relations, versions: { parser: '0', engine: '0', skillDb: '1.0' },
});

/** §5: 12 bullets, 3 with a result, 6 starting with a strong verb, all 8 to 30 words. */
export function qualityInput(changes) {
  const plain = 'code for the internal billing tool used by the finance team';
  const lines = Array.from({ length: 12 }, (_, i) =>
    `• ${i < 6 ? 'Built' : 'Responsible for'} ${i < 3 ? `reports that saved ${i + 20}% of the effort for the finance team` : plain}`);
  const text = lines.join('\n');
  let at = 0;
  const bullets = lines.map((line) => {
    const unit = { section: 'experience', start: at, end: at + line.length, isBullet: true };
    at = unit.end + 1;
    return unit;
  });
  return {
    ...input({ parse: {
      cleanTextForMatch: text, bullets, parseRate: 80, pageCount: 2, wordCount: 600,
      sectionsPresent: ['experience', 'education', 'skills'], headings: { known: 3, other: 0 },
      experiences: [exp('mon yyyy', 0), exp('mm/yyyy', 1)],
      contact: { hasEmail: true, hasPhone: true, hasLink: false }, ...changes,
    } }),
    job: null,
  };
}
const exp = (dateFormat, ordinal) => ({ ordinal, kind: 'job', months: 30, dateFormat, datePrecision: 'month', start: 0, end: 5, dateSpan: [0, 5], titleSpan: null });
