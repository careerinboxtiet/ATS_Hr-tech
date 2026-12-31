import { useId, useState } from 'react';
import { Link } from 'react-router';
import { itemFileUrl, useBulkItem, useResolve } from '../../api/bulk.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { resultOf } from '../../lib/bulk.js';
import { formatDate, formatDuration } from '../../lib/format.js';

export const ItemTable = ({ items }) => (
  <table className="table table--cards table--files">
    <thead><tr><th scope="col">File</th><th scope="col">Result</th><th scope="col">What you can do</th></tr></thead>
    <tbody>
      {items.map((item) => (
        <tr key={item.id}>
          <th scope="row">{item.fileName}</th>
          <td>{resultOf(item)}</td>
          <td>{item.applicationId ? <Link to={`/app/applications/${item.applicationId}`}>Open candidate</Link> : <Decide item={item} />}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** The next step for a file that is not an application yet. */
function Decide({ item }) {
  const resolve = useResolve(item.id);
  const toast = useToast();
  if (['queued', 'discarded'].includes(item.status)) return null;
  const leaveOut = <Button kind="plain" size="small" busy={resolve.isPending && resolve.variables.action === 'discard'} busyLabel="Removing…" onClick={() => resolve.mutate({ action: 'discard' }, { onSuccess: () => toast(`${item.fileName} left out.`) })}>Leave out<span className="visually-hidden"> {item.fileName}</span></Button>;
  return (
    <div className="decide">
      {item.reason === 'no_email' && <AddEmail item={item} resolve={resolve} />}
      <div className="actions">
        {item.status === 'duplicate' && <Compare item={item} resolve={resolve} />}
        {item.hasFile && item.status !== 'duplicate' && <a className="button button--secondary button--small" href={itemFileUrl(item.id)}>Download<span className="visually-hidden"> {item.fileName}</span></a>}
        {item.status !== 'duplicate' && leaveOut}
      </div>
      {resolve.error && !resolve.error.fields?.email && resolve.variables.action !== 'use_new' && <p className="field__note field__note--error" role="alert">{resolve.error.message}</p>}
    </div>
  );
}

function AddEmail({ item, resolve }) {
  const id = useId();
  const toast = useToast();
  const error = resolve.error?.fields?.email;
  function submit(event) {
    event.preventDefault();
    if (resolve.isPending) return;
    resolve.mutate({ action: 'set_email', email: new FormData(event.currentTarget).get('email') }, {
      onSuccess: (done) => toast(done.status === 'duplicate' ? 'Someone in this campaign already has this email address. Compare the two.' : `${item.fileName} added.`) });
  }
  return (
    <form className="decide__email" noValidate onSubmit={submit}>
      <label htmlFor={id} className="visually-hidden">Email address for {item.fileName}</label>
      <input id={id} name="email" type="email" className="input" placeholder="name@example.com" autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-note` : undefined} />
      <Button type="submit" kind="secondary" size="small" busy={resolve.isPending && resolve.variables.action === 'set_email'} busyLabel="Adding…">Add</Button>
      {error && <p id={`${id}-note`} className="field__note field__note--error" role="alert">{error}</p>}
    </form>
  );
}

/** Both resumes beside each other. Nothing changes until one is chosen (HR-08.6). */
function Compare({ item, resolve }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const choose = (action, message) => resolve.mutate({ action }, { onSuccess: () => { setOpen(false); toast(message); } });
  const busy = (action) => resolve.isPending && resolve.variables.action === action;
  return (
    <>
      <Button kind="secondary" size="small" onClick={() => setOpen(true)}>Compare<span className="visually-hidden"> {item.fileName}</span></Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Which resume should we use for ${item.duplicateOf.name}?`} size="full" actions={(
        <>
          <Button kind="plain" onClick={() => setOpen(false)}>Decide later</Button>
          <Button kind="secondary" busy={busy('use_new')} onClick={() => choose('use_new', 'We now use the new resume. The score changes in a moment.')}>Use new</Button>
          <Button kind="secondary" busy={busy('keep_existing')} onClick={() => choose('keep_existing', 'Nothing changed. The new file was removed.')}>Keep existing</Button>
        </>
      )}>
        {open && <Both id={item.id} />}
        {resolve.error && <p className="form__error" role="alert">{resolve.error.message}</p>}
      </Dialog>
    </>
  );
}

const Both = ({ id }) => (
  <Loaded query={useBulkItem(id)} lines={8}>
    {({ resume, existing, sourceNote }) => (
      <div className="compare">
        <Side title="Existing" note={`${existing.source === 'link' ? 'Sent by the candidate' : 'Uploaded'}, ${formatDate(existing.submittedAt)}`} resume={existing.resume} />
        <Side title="New" note={sourceNote} resume={resume} />
      </div>
    )}
  </Loaded>
);

function Side({ title, note, resume }) {
  const valueOf = (key) => resume.fields.find((f) => f.key === key)?.value ?? 'Not found';
  return (
    <section className="compare__side" aria-label={title}>
      <h3>{title}</h3>
      <dl className="facts facts--tight">
        {[['File', resume.fileName], ['Came from', note], ['Name', valueOf('name')], ['Email', valueOf('email')], ['Phone', valueOf('phone')], ['Experience', formatDuration(resume.summary.totalMonths)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="resume-text compare__text" tabIndex={0} role="region" aria-label={`${title} resume`}>{resume.text}</div>
    </section>
  );
}
