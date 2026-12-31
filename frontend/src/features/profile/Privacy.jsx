import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DATA_COPY_URL, useConsents, useDeleteAccount, useForgetMe, useWithdrawConsent } from '../../api/privacy.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { formatDate } from '../../lib/format.js';

/** What someone agreed to, a copy of their data, and the way out (CA-07). */
export function Privacy() {
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <section className="section section--wide">
        <h2>What you agreed to</h2>
        <p>Each company you apply to may use your details for that job only. Read the <Link to="/privacy">privacy notice</Link>.</p>
        <Loaded query={useConsents()} lines={3}>
          {({ items }) => (items.length === 0 ? <EmptyState>Nothing yet. You agree when you apply for a job.</EmptyState> : (
            <table className="table table--cards">
              <thead><tr><th scope="col">Job</th><th scope="col">Agreed</th><th scope="col">Taken back</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>{items.map((consent) => <Consent key={consent.id} consent={consent} />)}</tbody>
            </table>
          ))}
        </Loaded>
      </section>
      <section className="section">
        <h2>A copy of your data</h2>
        <p>A ZIP file with your resumes and everything we store about you.</p>
        <div className="actions"><a className="button button--secondary" href={DATA_COPY_URL} download>Download my data</a></div>
      </section>
      <section className="section">
        <h2>Delete your account</h2>
        <p>Companies stop seeing your name, resume and answers at once, and your open applications are withdrawn. This can't be undone.</p>
        <div className="actions"><Button kind="danger" onClick={() => setDeleting(true)}>Delete my account</Button></div>
      </section>
      {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
    </>
  );
}

function Consent({ consent: { id, application, givenAt, withdrawnAt } }) {
  const [asking, setAsking] = useState(false);
  const withdraw = useWithdrawConsent();
  const toast = useToast();
  const isDecided = application && ['rejected', 'withdrawn'].includes(application.stage);
  return (
    <tr>
      <th scope="row">{application ? <><Link to={`/me/applications/${application.id}`}>{application.jobTitle}</Link><span className="table__sub">{application.companyName}</span></> : 'Using ATS Score Finder'}</th>
      <td data-label="Agreed">{formatDate(givenAt)}</td>
      <td data-label="Taken back">{withdrawnAt ? formatDate(withdrawnAt) : 'No'}</td>
      <td className="table__action">
        {application && !withdrawnAt && <Button kind="plain" size="small" onClick={() => setAsking(true)}>Take back<span className="visually-hidden"> consent for {application.jobTitle}</span></Button>}
        <Dialog open={asking} onClose={() => setAsking(false)} title="Take back your consent?" actions={(
          <>
            <Button kind="secondary" onClick={() => setAsking(false)}>Cancel</Button>
            <Button kind="danger" busy={withdraw.isPending} busyLabel="Working…" onClick={() => withdraw.mutate(id, { onSuccess: () => { setAsking(false); toast(`${application.companyName} can no longer use your details for this job.`); } })}>Take back consent</Button>
          </>
        )}>
          <p>{isDecided ? `${application?.companyName} may no longer contact you about this job.` : `This also withdraws your application to ${application?.companyName}. You can't apply for this job again.`}</p>
          {withdraw.error && <p className="form__error" role="alert">{withdraw.error.message}</p>}
        </Dialog>
      </td>
    </tr>
  );
}

function DeleteDialog({ onClose }) {
  const forget = useForgetMe();
  const navigate = useNavigate();
  const toast = useToast();
  // The page changes first, and is drawn at once. Without a session this one would ask for a login.
  const done = async ({ purgeAfter }) => { await navigate('/jobs', { replace: true, flushSync: true }); forget(); toast(`Your account is deleted. We erase what is left by ${formatDate(purgeAfter)}.`); };
  const remove = useDeleteAccount(done);
  return (
    <Dialog open onClose={onClose} title="Delete your account?" size="panel">
      <p>You are logged out everywhere and can't log in again. Companies must keep some records for a while, without your name, and then those are erased too.</p>
      <p>If you want a copy of your data, download it first.</p>
      <Form mutation={remove} submitLabel="Delete my account" busyLabel="Deleting…" submitKind="danger" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="Your password" name="password" type="password" autoComplete="current-password" />
      </Form>
    </Dialog>
  );
}
