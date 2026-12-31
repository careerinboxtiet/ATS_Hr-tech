import { Icon } from './Icon.jsx';

const STATES = {
  proven: ['tick', 'Proven'], listed_only: ['list', 'Listed only'], implied: ['link', 'Implied'],
  missing_required: ['flag', 'Missing'], missing_preferred: ['dash', 'Not found'],
};

/** The only place that decides how a skill looks (Design §6). */
export function SkillChip({ name, state, impliedBy }) {
  const [icon, label] = STATES[state];
  return <span className={`chip chip--${state}`}><Icon name={icon} />{name} · {impliedBy ? `Implied by ${impliedBy}` : label}</span>;
}
