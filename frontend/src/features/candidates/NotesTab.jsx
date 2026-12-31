import { useState } from 'react';
import { useAddNote, useChangeNote, useNotes } from '../../api/applications.js';
import { Button } from '../../components/Button.jsx';
import { Field, Form, Tick } from '../../components/Form.jsx';
import { Loaded } from '../../components/states.jsx';
import { formatDateTime } from '../../lib/format.js';

export function NotesTab({ applicationId }) {
  const add = useAddNote(applicationId);
  const [round, setRound] = useState(0);
  return (
    <div className="notes">
      {/* A new key empties the form once the note is saved. */}
      <Form key={round} mutation={{ ...add, mutate: ({ body, shared }, options) => add.mutate({ body, visibility: shared ? 'shared' : 'private' }, options) }} onDone={() => setRound(round + 1)} submitLabel="Add note">
        <Field label="New note" name="body" rows={3} maxLength={5000} help="Private notes can be read by you, Head HR and SuperAdmins." />
        <Tick name="shared" label="Share with everyone on this campaign" />
      </Form>
      <Loaded query={useNotes(applicationId)} lines={3}>
        {(notes) => (notes.length === 0 ? <p>No notes yet.</p> : <ul className="lines lines--block">{notes.map((n) => <li key={n.id}><Note note={n} applicationId={applicationId} /></li>)}</ul>)}
      </Loaded>
    </div>
  );
}

function Note({ note: n, applicationId }) {
  const change = useChangeNote(applicationId);
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <Form mutation={{ ...change, mutate: ({ body }, options) => change.mutate({ noteId: n.id, body }, options) }} onDone={() => setEditing(false)} submitLabel="Save note" actions={<Button kind="secondary" onClick={() => setEditing(false)}>Cancel</Button>}>
        <Field label="Note" name="body" rows={3} maxLength={5000} defaultValue={n.body} />
      </Form>
    );
  }
  const isShared = n.visibility === 'shared';
  return (
    <>
      <p className="note__body">{n.body}</p>
      <p className="field__note">{n.canEdit ? 'You' : n.author.name}, {formatDateTime(n.createdAt)}, {isShared ? 'shared' : 'private'}</p>
      {n.canEdit && (
        <div className="actions">
          <Button kind="plain" size="small" onClick={() => setEditing(true)}>Edit</Button>
          <Button kind="plain" size="small" busy={change.isPending} onClick={() => change.mutate({ noteId: n.id, visibility: isShared ? 'private' : 'shared' })}>{isShared ? 'Make private' : 'Share'}</Button>
        </div>
      )}
      {change.error && <p className="form__error" role="alert">{change.error.message}</p>}
    </>
  );
}
