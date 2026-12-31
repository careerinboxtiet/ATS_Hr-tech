import { STAGE_LABELS } from '../../lib/constants.js';
import { formatLakh, plural } from '../../lib/format.js';

/** The ranked list's filters as they stand in the address (03 §5.2). */
export const FILTERS = ['stage', 'jd', 'skill', 'missing', 'name', 'q_score', 'parse', 'exp', 'notice', 'ctc', 'source', 'older'];
export const SORTS = { jd_desc: 'Best JD Match first', jd_asc: 'Lowest JD Match first', quality_desc: 'Best Resume Quality first', applied_desc: 'Newest first', name_asc: 'Name, A to Z' };

export const filtersOf = (params) => Object.fromEntries([...FILTERS, 'sort', 'page'].map((name) => [name, params.get(name)]).filter(([, value]) => value));
export const split = (range) => (range ?? '-').split('-');
export const join = (min, max) => (min || max ? `${min}-${max}` : '');

const RANGES = {
  jd: ['JD Match', String], q_score: ['Resume Quality', String], parse: ['Read', (n) => `${n}%`], exp: ['Experience', (n) => plural(n / 12, 'year')], notice: ['Notice', (n) => plural(Number(n), 'day')], ctc: ['Expected CTC', formatLakh],
};
/** What a chip says about an active filter. */
export function describeFilter(name, value, skills) {
  if (RANGES[name]) {
    const [label, show] = RANGES[name];
    const [min, max] = split(value);
    return `${label} ${min && max ? `${show(min)} to ${show(max)}` : min ? `from ${show(min)}` : `up to ${show(max)}`}`;
  }
  const skill = () => skills.find((s) => s.skillId === value)?.name ?? 'a skill';
  switch (name) {
    case 'stage': return value.split(',').map((s) => STAGE_LABELS[s]).join(' or ');
    case 'skill': return `Has ${skill()}`;
    case 'missing': return value === 'none' ? 'No required skill missing' : `Missing ${skill()}`;
    case 'name': return `Name has "${value}"`;
    case 'source': return value === 'link' ? 'Came by apply link' : 'Added by upload';
    default: return 'Scored with older rules';
  }
}
