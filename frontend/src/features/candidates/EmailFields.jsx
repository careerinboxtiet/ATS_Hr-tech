import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { Field } from '../../components/Form.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';

/** The email in a form: where and when for an interview, the text if someone wants to change it, and how it will arrive. */
export function EmailFields({ draft: { templateKey, preview } }) {
  const [editing, setEditing] = useState(false);
  const { data: email, error } = preview;
  if (!email) return error ? <ErrorState error={error} onRetry={preview.refetch} /> : <Skeleton />;
  return (
    <>
      {templateKey === 'interview_invite' && (
        <div className="grid">
          <Field label="Date and time" name="interviewDate" type="datetime-local" optional />
          <Field label="Place or link" name="interviewPlace" optional maxLength={300} />
        </div>
      )}
      {editing && (
        <>
          <Field label="Subject" name="subject" defaultValue={email.template.subject} maxLength={200} />
          <Field label="Email" name="body" rows={8} defaultValue={email.template.body} maxLength={10_000} help="Words in double brackets are filled in for each candidate." />
        </>
      )}
      <section className="mail" aria-label="The email">
        {error && <p className="field__note--error">{error.fields ? Object.values(error.fields)[0] : error.message}</p>}
        <p className="mail__subject">{email.subject}</p>
        <p className="mail__body">{email.text}</p>
        {!editing && <Button kind="plain" size="small" onClick={() => setEditing(true)}>Edit the email</Button>}
      </section>
    </>
  );
}
