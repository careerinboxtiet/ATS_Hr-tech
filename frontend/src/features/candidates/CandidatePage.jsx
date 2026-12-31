import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { resumeUrl, useApplication } from '../../api/applications.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Icon } from '../../components/Icon.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { Loaded } from '../../components/states.jsx';
import { TaskDialog } from '../tasks/TaskDialog.jsx';
import { ComposeDialog } from './ComposeDialog.jsx';
import { MoveTo } from './MoveTo.jsx';
import { ResumePane } from './ResumePane.jsx';
import { ScorePane } from './ScorePane.jsx';
import { useNeighbours } from './use-neighbours.js';

export function CandidatePage() {
  const { id } = useParams();
  return <Loaded query={useApplication(id)} lines={10}>{(detail) => <Candidate key={id} detail={detail} />}</Loaded>;
}

function Candidate({ detail }) {
  const { application: a, candidate, campaign, resume } = detail;
  const canMove = a.stage !== 'withdrawn' && !a.consentWithdrawn;
  const near = useNeighbours(campaign.id, a.id);
  // What the resume pane highlights: the places one piece of evidence was found, and which of them is shown.
  const [shown, setShown] = useState(null);
  const [pane, setPane] = useState('score');
  const [dialog, setDialog] = useState(null);
  const show = (locations) => { setShown({ locations, index: 0 }); setPane('resume'); };
  return (
    <>
      <div className="review__top">
        <Link className="button button--plain button--small" to={near.back}><Icon name="chevron" />Back to list</Link>
        <div className="actions">
          {near.position && <span className="field__note">{near.position} of {near.total}</span>}
          <NearLink to={near.previous}>Previous</NearLink>
          <NearLink to={near.next}>Next</NearLink>
          <Shortcuts near={near} />
        </div>
      </div>
      <div className="heading-row">
        <div className="review__who"><PageTitle>{candidate.name}</PageTitle><StageChip stage={a.stage} /></div>
        <div className="actions">
          {canMove && <MoveTo campaignId={campaign.id} people={[{ id: a.id, name: candidate.name, stage: a.stage }]} />}
          {canMove && candidate.email && <Button kind="secondary" size="small" onClick={() => setDialog('email')}>Email</Button>}
          <Button kind="secondary" size="small" onClick={() => setDialog('task')}>Add task</Button>
          {!candidate.deleted && <a className="button button--secondary button--small" href={resumeUrl(a.id)}>Download resume</a>}
        </div>
      </div>
      {dialog === 'email' && <ComposeDialog applicationId={a.id} name={candidate.name} onClose={() => setDialog(null)} />}
      {dialog === 'task' && <TaskDialog candidate={{ id: a.id, name: candidate.name }} onClose={() => setDialog(null)} />}
      {!canMove && <p className="notice">{candidate.deleted ? 'This candidate deleted their account. We erase the rest when the time your company keeps people is over.' : 'This candidate has withdrawn, so the stage can no longer change.'}</p>}
      <div className="review__switch" role="group" aria-label="Show">
        {[['score', 'Score'], ['resume', 'Resume']].map(([key, text]) => <button key={key} type="button" className="button button--secondary button--small" aria-pressed={pane === key} onClick={() => setPane(key)}>{text}</button>)}
      </div>
      <div className="review" data-pane={pane}>
        <ResumePane applicationId={a.id} resume={resume} deleted={candidate.deleted} shown={shown} onShown={setShown} />
        <ScorePane detail={detail} onShow={show} />
      </div>
    </>
  );
}

const NearLink = ({ to, children }) => (to
  ? <Link className="button button--secondary button--small" to={to} replace>{children}</Link>
  : <span className="button button--secondary button--small" aria-disabled="true">{children}</span>);

const OFF = 'shortcuts-off';
const stored = () => { try { return localStorage.getItem(OFF) === '1'; } catch { return false; } };

/** J next, K previous, ? this list. Quiet while someone types, and off for people whose own tools use the same keys. */
function Shortcuts({ near }) {
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState(stored);
  const navigate = useNavigate();
  useEffect(() => {
    if (off) return undefined;
    function press(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input, textarea, select, dialog, [contenteditable]')) return;
      const to = { j: near.next, k: near.previous }[event.key.toLowerCase()];
      if (to) navigate(to, { replace: true });
      if (event.key === '?') setOpen(true);
    }
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [off, near.next, near.previous]);
  function toggle(event) {
    setOff(!event.target.checked);
    try { localStorage.setItem(OFF, event.target.checked ? '0' : '1'); } catch { /* Storage is blocked. It holds until the page closes. */ }
  }
  return (
    <>
      <Button kind="plain" size="small" onClick={() => setOpen(true)}>Shortcuts</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts" actions={<Button kind="secondary" onClick={() => setOpen(false)}>Close</Button>}>
        <dl className="facts">
          {[['J', 'Next candidate'], ['K', 'Previous candidate'], ['?', 'Show this list']].map(([key, text]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{text}</dd></div>)}
        </dl>
        <label className="tickbox"><input type="checkbox" checked={!off} onChange={toggle} />Use shortcuts</label>
      </Dialog>
    </>
  );
}
