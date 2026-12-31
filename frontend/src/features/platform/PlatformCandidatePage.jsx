import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useOpen, useOpened } from '../../api/platform.js';
import { Button } from '../../components/Button.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { NoAccess } from '../../components/states.jsx';
import { REASON_MAX } from '../../lib/constants.js';
import { ResumePane } from '../candidates/ResumePane.jsx';
import { ScorePane } from '../candidates/ScorePane.jsx';

/** Nothing is loaded before the reason is given, and leaving or reloading the page asks again (PO-02.2). */
export function PlatformCandidatePage() {
  const { id } = useParams();
  const detail = useOpened(id);
  return detail ? <Opened detail={detail} /> : <AskWhy id={id} />;
}

function AskWhy({ id }) {
  const open = useOpen(id);
  const navigate = useNavigate();
  if (open.error?.code === 'NOT_FOUND') return <NoAccess />;
  // The reason is this form's only field, so a refusal belongs at that field.
  const error = open.error?.code === 'REASON_REQUIRED' ? Object.assign(new Error(), { fields: { reason: open.error.message } }) : open.error;
  return (
    <section className="tile ask">
      <PageTitle tab="Open a candidate">Why do you need to open this candidate?</PageTitle>
      <p>This shows someone's name, contact details and resume. Your reason goes into the audit log, where the company can read it.</p>
      <Form mutation={{ ...open, error }} submitLabel="Open" busyLabel="Opening…" actions={<Button kind="secondary" onClick={() => navigate(-1)}>Back</Button>}>
        <Field label="Reason" name="reason" rows={3} maxLength={REASON_MAX} help="For example: Acme asked why this score is so low." />
      </Form>
    </section>
  );
}

function Opened({ detail }) {
  const { application: a, candidate, resume } = detail;
  const [shown, setShown] = useState(null);
  const [pane, setPane] = useState('score');
  return (
    <>
      <div className="review__who"><PageTitle focus>{candidate.name}</PageTitle><StageChip stage={a.stage} /></div>
      <p className="notice">You can look, not change anything. {detail.campaign.companyName} can see that you opened this.</p>
      <div className="review__switch" role="group" aria-label="Show">
        {[['score', 'Score'], ['resume', 'Resume']].map(([key, text]) => <button key={key} type="button" className="button button--secondary button--small" aria-pressed={pane === key} onClick={() => setPane(key)}>{text}</button>)}
      </div>
      <div className="review" data-pane={pane}>
        <ResumePane applicationId={a.id} resume={resume} deleted={candidate.deleted} shown={shown} onShown={setShown} readOnly />
        <ScorePane detail={detail} onShow={(locations) => { setShown({ locations, index: 0 }); setPane('resume'); }} readOnly />
      </div>
    </>
  );
}
