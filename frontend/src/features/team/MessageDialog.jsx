import { useState } from 'react';
import { useSendMessage, useTeam } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form, Tick } from '../../components/Form.jsx';
import { useToast } from '../../components/Toast.jsx';
import { plural } from '../../lib/format.js';

/** S29. Nobody ticked means everyone (SA-06.1). */
export function MessageDialog({ to, onClose }) {
  const { data: team = [] } = useTeam();
  const [ticked, setTicked] = useState(to);
  const send = useSendMessage();
  const toast = useToast();
  const mutate = ({ title, body, alsoEmail }, options) => send.mutate({ title, body, alsoEmail: Boolean(alsoEmail), userIds: ticked.length ? ticked : 'all' }, options);
  return (
    <Dialog open onClose={onClose} title="Message HR" size="panel">
      <Form mutation={{ ...send, mutate }} onDone={({ sent }) => { onClose(); toast(`Sent to ${plural(sent, 'person', 'people')}.`); }} submitLabel="Send message" busyLabel="Sending…" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <fieldset className="group group--tight">
          <legend className="field__label">To</legend>
          <label className="tickbox"><input type="checkbox" checked={ticked.length === 0} onChange={() => setTicked([])} />All HR and Head HR ({team.length})</label>
          {team.map(({ user }) => <label key={user.id} className="tickbox"><input type="checkbox" checked={ticked.includes(user.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, user.id] : ticked.filter((id) => id !== user.id))} />{user.name}</label>)}
        </fieldset>
        <Field label="Subject" name="title" maxLength={200} />
        <Field label="Message" name="body" rows={6} maxLength={5000} />
        <Tick name="alsoEmail" label="Also send by email" />
      </Form>
    </Dialog>
  );
}
