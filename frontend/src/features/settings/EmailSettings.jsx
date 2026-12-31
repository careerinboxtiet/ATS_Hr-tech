import { useState } from 'react';
import { useMe } from '../../api/auth.js';
import { useSaveSettings, useSettings, useTestEmail } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { SMTP_PORTS } from '../../lib/constants.js';

export const EmailSettings = () => (
  <>
    <div className="intro"><PageTitle tab="Email">Email to candidates</PageTitle><p>Candidates get emails from your own address. Your email provider can tell you these details, often under the name SMTP.</p></div>
    <Loaded query={useSettings()} lines={6}>
      {({ smtp }) => (
        <>
          {!smtp && <p className="notice">Email is not set up. Candidates are not receiving emails. They still see everything in their account.</p>}
          {smtp?.fromEnv ? <FromEnv smtp={smtp} /> : <Server key={JSON.stringify(smtp)} smtp={smtp} />}
          {smtp && <TestEmail />}
          {smtp && !smtp.fromEnv && <RemoveEmail />}
        </>
      )}
    </Loaded>
  </>
);

const FromEnv = ({ smtp }) => (
  <>
    <p className="info">Email is set up in the .env file on the server. Change it there, then restart the server.</p>
    <dl className="facts">{[['Emails come from', smtp.from], ['Server', smtp.host], ['Port', smtp.port], ['User name', smtp.user || 'None'], ['Password', smtp.passwordSet ? 'Saved' : 'None']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </>
);

function Server({ smtp }) {
  const save = useSaveSettings();
  const toast = useToast();
  const mutate = (values, options) => {
    const { password, ...rest } = Object.fromEntries(Object.entries(values).map(([name, value]) => [name.replace('smtp.', ''), value]));
    save.mutate({ smtp: { ...rest, ...(password && { password }) } }, options);
  };
  return (
    <Form mutation={{ ...save, mutate }} onDone={() => toast('Email settings saved. Send a test to be sure.')} submitLabel="Save email settings">
      <Field label="Emails come from" name="smtp.from" type="email" autoComplete="off" defaultValue={smtp?.from} help="The address candidates see and can answer" />
      <div className="grid">
        <Field label="Server" name="smtp.host" autoComplete="off" defaultValue={smtp?.host} help="Like smtp.example.com" />
        <Field label="Port" name="smtp.port" options={SMTP_PORTS.map((p) => [p, p])} defaultValue={smtp?.port ?? 587} help="587 for most providers. The connection is always encrypted" />
        <Field label="User name" name="smtp.user" autoComplete="off" optional defaultValue={smtp?.user} />
        <Field label="Password" name="smtp.password" type="password" autoComplete="new-password" optional help={smtp?.passwordSet ? 'One is saved. Leave this empty to keep it' : 'We keep it encrypted and never show it again'} />
      </div>
    </Form>
  );
}

function TestEmail() {
  const { data: me } = useMe();
  const test = useTestEmail();
  return (
    <section className="section section--wide">
      <h2>Send a test</h2>
      <Form mutation={test} submitLabel="Send test email" busyLabel="Sending…">
        <Field label="To" name="to" type="email" defaultValue={me.email} />
        <div role="status">{test.data && (test.data.ok ? <p className="info">It went out. Look in the inbox, and in spam if it isn't there.</p> : <p className="form__error">{test.data.error}</p>)}</div>
      </Form>
    </section>
  );
}

function RemoveEmail() {
  const [open, setOpen] = useState(false);
  const save = useSaveSettings();
  const toast = useToast();
  return (
    <section className="section">
      <h2>Stop sending email</h2>
      <p>Removes these settings and the saved password. Candidates then only see changes in their account.</p>
      <Button kind="danger" onClick={() => setOpen(true)}>Remove email settings</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Remove the email settings?" actions={(
        <>
          <Button kind="secondary" onClick={() => setOpen(false)}>Keep them</Button>
          <Button kind="danger" busy={save.isPending} busyLabel="Removing…" onClick={() => save.mutate({ smtp: null }, { onSuccess: () => { setOpen(false); toast('Email settings removed.'); } })}>Remove</Button>
        </>
      )}>
        <p>Candidates stop getting emails from your company at once.</p>
        {save.error && <p className="form__error" role="alert">{save.error.message}</p>}
      </Dialog>
    </section>
  );
}
