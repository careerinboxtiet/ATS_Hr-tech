import { Field } from '../../components/Form.jsx';
import { WEIGHT_LABELS } from '../../lib/campaign.js';
import { WEIGHT_KEYS } from '../../lib/constants.js';

export const sumOf = (weights) => WEIGHT_KEYS.reduce((sum, key) => sum + (Number(weights[key]) || 0), 0);

/** How much each part counts in JD Match. The total is always in view, with what is still wrong. */
export function WeightsEditor({ weights, onChange }) {
  const total = sumOf(weights);
  return (
    <fieldset className="group weights">
      <legend>How much each part counts</legend>
      <p className="field__note">The parts must total 100. A part with 0 is not counted, except hard skills, which always count.</p>
      {WEIGHT_KEYS.map((key) => (
        <Field key={key} label={WEIGHT_LABELS[key]} name={`weights.${key}`} type="number" min={key === 'hard_skills' ? 1 : 0} max="100" step="1" value={weights[key]}
          onChange={(e) => onChange({ ...weights, [key]: e.target.value === '' ? '' : Number(e.target.value) })} />
      ))}
      <p className="weights__total" role="status" data-wrong={total !== 100 || undefined}><strong>{total} of 100</strong>{total !== 100 && `, ${total < 100 ? `${100 - total} left to give` : `${total - 100} too many`}`}</p>
    </fieldset>
  );
}
