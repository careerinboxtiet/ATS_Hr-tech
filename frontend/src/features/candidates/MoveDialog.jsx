import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';
import { REVIEWED_STAGES, STAGE_LABELS } from '../../lib/constants.js';
import { messageOf, useDraft } from './email-draft.js';
import { EmailFields } from './EmailFields.jsx';

const TEMPLATES = { screened: 'stage_screened', shortlisted: 'shortlisted', interview: 'interview_invite', selected: 'selected', rejected: 'rejected' };
const VERBS = { rejected: 'Reject', selected: 'Select' };

/** Shows the email exactly as it will arrive, before anyone is told anything. Cancel changes nothing. */
export function MoveDialog({ to, people, who, move, onSend, onClose }) {
  const templateKey = TEMPLATES[to];
  const draft = useDraft(people[0].id, templateKey);
  const { data: email, error: problem, refetch } = draft.preview;
  const send = templateKey && email?.willSend;
  const verb = VERBS[to] ?? 'Move';
  const title = VERBS[to] ? `${verb} ${who}?` : `Move ${who} to ${STAGE_LABELS[to]}?`;

  function submit({ reason, ...values }) {
    const message = messageOf(values);
    onSend({ ...(reason.trim() && { reason: reason.trim() }), ...(templateKey && Object.keys(message).length && { email: message }), ...(REVIEWED_STAGES.includes(to) && { emailConfirmed: true }) });
  }
  const error = move.error?.fields ? { ...move.error, message: move.error.message, fields: Object.fromEntries(Object.entries(move.error.fields).map(([k, v]) => [k.replace(/^email\./, ''), v])) } : move.error;

  return (
    <Dialog open onClose={onClose} title={title} size={send ? 'wide' : undefined}>
      {templateKey && email && <p>{!send ? 'They will see this in their account. No email goes out, because your company has not set up email or we have no address for them.' : people.length > 1 ? 'Each of them will get this email, with their own name.' : 'They will get this email.'}</p>}
      {!templateKey && <p>They will see the new stage in their account. No email goes out for this stage.</p>}
      <div onBlur={draft.refresh}>
        <Form mutation={{ mutate: submit, error, isPending: move.isPending }} submitLabel={send ? (VERBS[to] ? `Send and ${verb.toLowerCase()}` : 'Send and move') : verb} busyLabel="Working…" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
          {send && <EmailFields draft={draft} />}
          {templateKey && !email && (problem ? <ErrorState error={problem} onRetry={refetch} /> : <Skeleton />)}
          <Field label="Reason" name="reason" optional maxLength={1000} help="Only your team can read this" />
        </Form>
      </div>
    </Dialog>
  );
}
