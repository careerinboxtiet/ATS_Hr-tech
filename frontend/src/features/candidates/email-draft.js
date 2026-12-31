import { useState } from 'react';
import { useEmailPreview } from '../../api/applications.js';

const PARTS = ['subject', 'body', 'interviewDate', 'interviewPlace'];
export const messageOf = (values) => Object.fromEntries(PARTS.map((k) => [k, values[k]?.trim()]).filter(([, value]) => value));

/** The email as the server would send it now. `refresh` is for onBlur: the preview follows when someone leaves a field, not at every key. */
export function useDraft(applicationId, templateKey) {
  const [message, setMessage] = useState({});
  const preview = useEmailPreview(applicationId, templateKey ? { templateKey, ...message } : null);
  const refresh = (event) => { if (PARTS.includes(event.target.name)) setMessage(messageOf(Object.fromEntries(new FormData(event.currentTarget.querySelector('form'))))); };
  return { templateKey, preview, refresh, clear: () => setMessage({}) };
}
