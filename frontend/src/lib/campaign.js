import { formatDate, formatExperience } from './format.js';

export const WEIGHT_LABELS = { hard_skills: 'Hard skills', job_title: 'Job title', experience: 'Experience', education: 'Education', soft_skills: 'Soft skills', keywords: 'Other keywords' };
export const DEGREE_LEVELS = [['1', 'Class 10'], ['2', 'Class 12'], ['3', 'Diploma'], ['4', "Bachelor's"], ['5', "Master's"], ['6', 'Doctorate']];
export const SKILL_TYPE_LABELS = { hard: 'Hard skill', tool: 'Tool', certificate: 'Certificate', soft: 'Soft skill' };
export const MODE_LABELS = { required: 'Ask, must be answered', optional: 'Ask, may be left empty', hidden: 'Do not ask' };

/** "Active, closes 15 Jan 2027" */
export function campaignState({ status, startDate, endDate }) {
  if (status === 'draft') return 'Draft';
  if (status === 'closed') return 'Closed';
  const notYet = startDate && new Date(startDate) > new Date();
  return [notYet ? `Opens ${formatDate(startDate)}` : 'Active', endDate && `closes ${formatDate(endDate)}`].filter(Boolean).join(', ');
}
export const experienceOf = (version) => (version.isFresherJob ? 'For people starting out' : formatExperience(version.minMonths, version.maxMonths) ?? 'None asked for');
export function degreeOf({ degreeRequired, degreeRule }) {
  if (!degreeRequired) return 'Not required';
  const level = DEGREE_LEVELS.find(([key]) => Number(key) === degreeRule.minLevel)[1];
  return `${level} or higher${degreeRule.fields.length ? ` in ${degreeRule.fields.join(', ')}` : ''}${degreeRule.orEquivalentExperience ? ', or the same in experience' : ''}`;
}
