import { Link } from 'react-router';
import { useHistory, useResendEmail } from '../../api/applications.js';
import { Button } from '../../components/Button.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { Loaded } from '../../components/states.jsx';
import { STAGE_LABELS } from '../../lib/constants.js';
import { EMAIL_LABELS } from '../../lib/emails.js';
import { formatDate, formatDateTime } from '../../lib/format.js';

const EMAIL_STATUS = { queued: 'Waiting to be sent', sent: 'Sent', failed: 'Failed', skipped: 'Not sent, because email is not set up' };

function Email({ email: e }) {
  const resend = useResendEmail();
  return (
    <>
      <span>{EMAIL_LABELS[e.templateKey] ?? 'Email'}</span>
      <span className={`field__note${e.status === 'failed' ? ' late' : ''}`}>{EMAIL_STATUS[e.status]}, {formatDateTime(e.at)}</span>
      {e.canResend && <Button kind="secondary" size="small" busy={resend.isPending} busyLabel="Sending…" onClick={() => resend.mutate(e.id)}>Send again</Button>}
      {resend.error && <p className="form__error" role="alert">{resend.error.message}</p>}
    </>
  );
}

export const HistoryTab = ({ applicationId }) => (
  <Loaded query={useHistory(applicationId)}>
    {({ stages, emails, past }) => (
      <div className="details">
        <section><h2>Stages</h2>
          <ul className="lines lines--block">{stages.map((h, i) => (
            <li key={i}>
              <span>{h.from ? <>{h.movedBy?.name ?? 'Someone'} moved them from {STAGE_LABELS[h.from]} to {STAGE_LABELS[h.to]}</> : 'Applied'}</span>
              <span className="field__note">{formatDateTime(h.at)}</span>
              {h.reason && <span className="note__body">Reason: {h.reason}</span>}
            </li>
          ))}</ul>
        </section>
        <section><h2>Emails</h2>
          {emails.length === 0 ? <p>None yet.</p> : <ul className="lines lines--block">{emails.map((e) => <li key={e.id}><Email email={e} /></li>)}</ul>}
        </section>
        <section><h2>Earlier applications to your company</h2>
          {past.length === 0 ? <p>None.</p> : (
            <ul className="lines lines--block">{past.map((p) => (
              <li key={p.applicationId}>
                <span>{p.canOpen ? <Link to={`/app/applications/${p.applicationId}`}>{p.jobTitle}</Link> : p.jobTitle}</span>
                <span className="field__note">{formatDate(p.submittedAt)}, JD Match {p.jdMatch ?? 'not scored'}, Resume Quality {p.quality ?? 'not scored'}</span>
                <span><StageChip stage={p.finalStage} /></span>
              </li>
            ))}</ul>
          )}
        </section>
      </div>
    )}
  </Loaded>
);
