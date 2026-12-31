import { useState } from 'react';
import { useParams } from 'react-router';
import { useMyApplication, useWithdraw } from '../../api/my-applications.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ScoreCard } from '../../components/Score.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { formatDate } from '../../lib/format.js';
import { Tips } from '../checker/Tips.jsx';

export function MyApplicationPage() {
  const { id } = useParams();
  return <Loaded query={useMyApplication(id)}>{(application) => <Application application={application} />}</Loaded>;
}

function Application({ application: a }) {
  const { scores: { jdMatch, quality }, resumeText } = a;
  return (
    <>
      <div className="heading-row">
        <div className="intro">
          <PageTitle>{a.jobTitle}</PageTitle>
          <p>{a.companyName}. You applied on {formatDate(a.submittedAt)}.</p>
        </div>
        {a.withdrawable && <Withdraw id={a.id} />}
      </div>
      <section className="section">
        <h2>Where it is now</h2>
        <ol className="timeline">
          {a.timeline.map((t, i) => <li key={i}><StageChip stage={t.stage} /><span className="field__note">{formatDate(t.at)}</span></li>)}
        </ol>
      </section>
      <section className="section">
        <h2>Your scores</h2>
        <p>This score helps the hiring team. It does not decide the result.</p>
        {quality ? (
          <div className="scores">
            {jdMatch && <ScoreCard score={jdMatch} text={resumeText} />}
            <ScoreCard score={quality} text={resumeText} />
          </div>
        ) : <p role="status">We are still working out your scores…</p>}
      </section>
      {quality && (
        <section className="section">
          <h2>Tips for next time</h2>
          <p>These tips are for your next application. This one is locked.</p>
          <Tips scores={[jdMatch, quality]} text={resumeText} />
        </section>
      )}
    </>
  );
}

function Withdraw({ id }) {
  const [open, setOpen] = useState(false);
  const withdraw = useWithdraw(id);
  const toast = useToast();
  const close = () => setOpen(false);
  return (
    <>
      <Button kind="danger" onClick={() => setOpen(true)}>Withdraw</Button>
      <Dialog open={open} onClose={close} title="Withdraw this application?" actions={(
        <>
          <Button kind="secondary" onClick={close}>Keep it</Button>
          <Button kind="danger" busy={withdraw.isPending} busyLabel="Withdrawing…" onClick={() => withdraw.mutate(undefined, { onSuccess: () => { close(); toast('Application withdrawn.'); } })}>Withdraw</Button>
        </>
      )}>
        <p>You can't apply for this job again.</p>
        {withdraw.error && <p className="form__error" role="alert">{withdraw.error.message}</p>}
      </Dialog>
    </>
  );
}
