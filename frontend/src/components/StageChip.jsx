import { STAGE_LABELS } from '../lib/constants.js';
import { Icon } from './Icon.jsx';

const ICONS = { applied: 'inbox', screened: 'eye', shortlisted: 'star', interview: 'calendar', selected: 'tick', rejected: 'cross', on_hold: 'pause', withdrawn: 'exit' };

/** The only place that decides how a stage looks (Design §6). */
export const StageChip = ({ stage }) => <span className={`chip chip--${stage}`}><Icon name={ICONS[stage]} />{STAGE_LABELS[stage]}</span>;
