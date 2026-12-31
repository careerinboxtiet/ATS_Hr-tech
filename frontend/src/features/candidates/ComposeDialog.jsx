import { useState } from 'react';
import { useSendEmail } from '../../api/applications.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { useToast } from '../../components/Toast.jsx';
import { TEMPLATE_KEYS } from '../../lib/constants.js';
import { EMAIL_LABELS } from '../../lib/emails.js';
import { messageOf, useDraft } from './email-draft.js';
import { EmailFields } from './EmailFields.jsx';

/** An email that changes no stage, for example a new interview time (HR-10). */
export function ComposeDialog({ applicationId, name, onClose }) {
  const [templateKey, setTemplateKey] = useState('interview_invite');
  const draft = useDraft(applicationId, templateKey);
  const send = useSendEmail(applicationId);
  const toast = useToast();
  const { data: email } = draft.preview;
  const mutate = (values, options) => send.mutate({ templateKey, ...messageOf(values) }, options);
  const blocked = email && !email.willSend ? 'Email is not set up for your company yet. Your SuperAdmin can do this in Settings.' : undefined;
  return (
    <Dialog open onClose={onClose} title={`Email ${name}`} size="wide">
      <div onBlur={draft.refresh}>
        <Form mutation={{ ...send, mutate }} blocked={blocked} onDone={() => { onClose(); toast('Email on its way. Its state is under History.'); }} submitLabel="Send email" busyLabel="Sending…" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
          <Field label="Start from" name="templateKey" options={TEMPLATE_KEYS.map((key) => [key, EMAIL_LABELS[key]])} value={templateKey} onChange={(e) => { draft.clear(); setTemplateKey(e.target.value); }} help="The stage does not change." />
          <EmailFields key={templateKey} draft={draft} />
        </Form>
      </div>
    </Dialog>
  );
}
