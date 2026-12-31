import { useState } from 'react';
import { useMove } from '../../api/applications.js';
import { Button } from '../../components/Button.jsx';
import { Menu } from '../../components/Menu.jsx';
import { useToast } from '../../components/Toast.jsx';
import { REVIEWED_STAGES, STAFF_STAGES, STAGE_LABELS } from '../../lib/constants.js';
import { plural } from '../../lib/format.js';
import { MoveDialog } from './MoveDialog.jsx';

/** These open a dialog first: an interview needs a date, and a decision or taking one back needs a second look (HR-06.5). */
const needsDialog = (to, people) => to === 'interview' || REVIEWED_STAGES.includes(to) || people.some((p) => REVIEWED_STAGES.includes(p.stage));

/** The one way to change a stage, for the list, the board and the candidate page. */
export function MoveTo({ campaignId, people, label = 'Move to', onMoved }) {
  const [target, setTarget] = useState(null);
  const move = useMove(campaignId);
  const toast = useToast();
  const who = people.length === 1 ? people[0].name : plural(people.length, 'candidate');

  function send(to, values = {}) {
    move.mutate({ people, to, ...values }, { onSuccess: ({ moved, skipped }) => {
      setTarget(null);
      if (moved.length) toast(`${people.length === 1 ? people[0].name : plural(moved.length, 'candidate')} moved to ${STAGE_LABELS[to]}.`);
      if (skipped.length) toast(`${plural(skipped.length, 'candidate was', 'candidates were')} not moved, because the stage had changed or was already ${STAGE_LABELS[to]}.`);
      onMoved?.();
    }, onError: (err) => { if (err.code === 'STAGE_CHANGED') setTarget(null); } });
  }
  const stages = STAFF_STAGES.filter((s) => !people.every((p) => p.stage === s));
  return (
    <div className="move">
      <Menu label={label} name={people.length === 1 ? `Move ${who} to another stage` : `Move ${who} to a stage`}>
        {(close) => (
          <ul className="popover__list">
            {stages.map((to) => <li key={to}><Button kind="plain" size="small" onClick={() => { close(); move.reset(); if (needsDialog(to, people)) setTarget(to); else send(to); }}>{STAGE_LABELS[to]}</Button></li>)}
          </ul>
        )}
      </Menu>
      {move.error && !target && <p className="form__error" role="alert">{move.error.message}{move.error.code === 'STAGE_CHANGED' && " We've updated the page."}</p>}
      {target && <MoveDialog to={target} people={people} who={who} move={move} onSend={(values) => send(target, values)} onClose={() => { setTarget(null); move.reset(); }} />}
    </div>
  );
}
