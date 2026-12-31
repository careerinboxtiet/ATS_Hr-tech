import { formatDuration, plural } from './format.js';

export const SCORE_LABELS = { jd_match: 'JD Match', quality: 'Resume Quality' };
export const PART_LABELS = {
  hard_skills: 'Hard skills', job_title: 'Job title', experience: 'Experience', education: 'Education', soft_skills: 'Soft skills', keywords: 'Other keywords',
  parse_format: 'Easy to read', sections: 'Sections', measurable_results: 'Results you can measure', action_verbs: 'Strong first words', length: 'Length', contact: 'Contact details',
};
export const NOT_USED = {
  weight_zero: 'not counted for this job', none_asked: 'not asked for in this job', unknown_title: "we don't know this job title", not_required: 'not required for this job',
};
const SECTION_LABELS = { summary: 'Summary', skills: 'Skills', education: 'Education', experience: 'Experience', projects: 'Projects or internship' };

const missing = (what) => `${what}: not found in the resume`;
const TEXT = {
  title_exact: (e) => `${e.name}: same title as the job`,
  title_family: (e) => `${e.name}: the same kind of work as the job`,
  title_words: (e) => `${e.name}: shares words with the job title`,
  title_none: (e) => (e.name ? `${e.name}: not close to the job title` : 'No job title found in the resume'),
  experience_entry: (e) => `${e.name ?? 'Job'}: ${formatDuration(e.months)}`,
  experience_internship: (e) => `${e.name ?? 'Internship'}: internship, ${formatDuration(e.months)}`,
  experience_projects: (e) => `${e.name ?? 'Project'}: project`,
  education_match: (e) => `${e.name}: meets the degree asked for`,
  education_other_field: (e) => `${e.name}: right level, another field`,
  education_missing: () => 'No degree of the level asked for was found in the resume',
  education_equivalent: (e) => `${formatDuration(e.months)} of experience counts in place of a degree`,
  keyword_found: (e) => e.name,
  keyword_missing: (e) => missing(e.name),
  section_present: (e) => SECTION_LABELS[e.name],
  section_missing: (e) => missing(SECTION_LABELS[e.name]),
  bullet_result: () => 'Shows a result',
  bullet_no_result: () => 'No result shown',
  bullet_strong_verb: () => 'Starts with a strong word',
  bullet_weak_start: () => 'Weak start',
  bullet_other_start: () => 'Plain start',
  pages: (e) => `${plural(e.pages, 'page')}, ${e.words} words. Up to ${plural(e.limit, 'page')} is a good length`,
  bullet_length: (e) => `${e.got} of ${plural(e.of, 'line')} have 8 to 30 words`,
  contact_email: (e) => (e.points ? 'Email' : missing('Email')),
  contact_phone: (e) => (e.points ? 'Phone number' : missing('Phone number')),
  contact_link: (e) => (e.points ? 'LinkedIn, GitHub or portfolio' : missing('LinkedIn, GitHub or portfolio')),
  format_parse_rate: (e) => `We could read ${e.parseRate}% of the main details`,
  format_order: (e) => (e.credit ? 'Lines are in a clear order' : 'Some lines overlap, so their order is unclear'),
  format_headings: (e) => (e.credit === 1 ? 'Section headings are common ones' : 'Some section headings are unusual'),
  format_dates: (e) => (e.credit === 1 ? 'Dates are written in one style' : 'Dates are written in different styles'),
  format_hidden: (e) => (e.credit ? 'No hidden text' : "The file has text that readers can't see"),
};
export const describe = (evidence) => (TEXT[evidence.reason] ?? (() => evidence.name))(evidence);

/** Skill evidence is shown as a chip instead of a sentence. */
export const skillState = (e) => {
  if (e.reason?.startsWith('proven_')) return 'proven';
  if (e.reason === 'listed_only' || e.reason === 'implied') return e.reason;
  if (e.reason === 'missing') return e.importance === 'required' ? 'missing_required' : 'missing_preferred';
  return null;
};

/** The line of the resume around a location, with the part that counts. */
export function lineAt(text, { start, end }) {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const to = text.indexOf('\n', end) === -1 ? text.length : text.indexOf('\n', end);
  const [left, right] = [Math.max(from, start - 90), Math.min(to, end + 90)];
  return {
    before: (left > from ? '…' : '') + text.slice(left, start).replace(/^\s*•\s*/, ''), at: text.slice(start, end).replace(/^\s*•\s*/, ''),
    after: text.slice(end, right) + (right < to ? '…' : ''),
  };
}
