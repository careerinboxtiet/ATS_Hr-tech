import { ROLE_LABELS, TEMPLATE_FIELDS } from '#src/constants/index.js';

/** Emails sent by the platform itself. Companies cannot edit these (03 §10). */
const TEMPLATES = {
  verify_email: ({ link }) => ({
    subject: 'Confirm your email',
    lines: ['Confirm this email address to start applying for jobs.', { label: 'Confirm email', link },
      'We ask for the password you chose. The link works once and expires in 24 hours.', "If you didn't create an account, you can ignore this email."],
  }),
  account_exists: ({ link }) => ({
    subject: 'You already have an account',
    lines: ['Someone tried to sign up with this email address, but it already has an account.',
      { label: 'Log in', link }, 'If you forgot your password, you can reset it from the login page.',
      "If this wasn't you, you don't need to do anything."],
  }),
  reset_password: ({ link }) => ({
    subject: 'Set a new password',
    lines: ['Use this link to set a new password.', { label: 'Set new password', link },
      'The link works once and expires in 1 hour. Setting a new password logs you out everywhere.',
      "If you didn't ask for this, you can ignore this email."],
  }),
  invite: ({ link, companyName, role }) => ({
    subject: `Join ${companyName} on ATS Score Finder`,
    lines: [`${companyName} has invited you to join as ${ROLE_LABELS[role]}.`, { label: 'Accept invite', link },
      'The link works once and expires in 7 days.'],
  }),
};

/** Emails to candidates, in the company's name. A company can write its own (phase 5); these are the defaults (03 §10). */
export const COMPANY_TEMPLATES = Object.freeze({
  application_received: { subject: 'We received your application for {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nThank you for applying for {{job_title}} at {{company_name}}. We will read your application and write to you when there is news.\n\n{{company_name}}' },
  stage_screened: { subject: 'Your application for {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nWe have started reading your application for {{job_title}}. We will write to you when there is news.\n\n{{company_name}}' },
  shortlisted: { subject: 'You are on the shortlist for {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nYou are on the shortlist for {{job_title}} at {{company_name}}. We will contact you about the next step.\n\n{{hr_name}}\n{{company_name}}' },
  interview_invite: { subject: 'Interview for {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nWe would like to meet you for {{job_title}} at {{company_name}}.\n\nDate: {{interview_date}}\nPlace: {{interview_place}}\n\nPlease reply if you have questions.\n\n{{hr_name}}\n{{company_name}}' },
  selected: { subject: 'Good news about {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nWe are happy to tell you that you have been selected for {{job_title}} at {{company_name}}. We will contact you about what happens next.\n\n{{hr_name}}\n{{company_name}}' },
  rejected: { subject: 'Your application for {{job_title}}',
    body: 'Hello {{candidate_name}},\n\nThank you for your interest in {{job_title}} at {{company_name}}. We will not be taking your application further this time. We wish you well in your search.\n\n{{hr_name}}\n{{company_name}}' },
  // Draft wording, to be replaced by the lawyer's text before launch (09 X3).
  privacy_notice_bulk: { subject: '{{company_name}} has your resume',
    body: 'Hello {{candidate_name}},\n\n{{company_name}} received your resume and is considering you for {{job_title}}. We keep your resume, contact details and how well your resume matches the job, only to decide on this job.\n\nYou can ask us to show you, correct or delete this information at any time. Reply to this email.\n\n{{company_name}}' },
});

const FIELD = /\{\{([^{}]*)\}\}/g;
const fieldsIn = (text) => [...text.matchAll(FIELD)].map((m) => m[1].trim());
export const unknownFields = (text) => fieldsIn(text).filter((name) => !TEMPLATE_FIELDS.includes(name));

/** Fills the fields. A line that only made sense with an empty field, like "Date: {{interview_date}}", is left out. */
export function fillTemplate({ subject, body }, values) {
  const fill = (text) => text.replace(FIELD, (_, name) => values[name.trim()] ?? '');
  const lines = body.split(/\r?\n/).filter((line) => !fieldsIn(line).some((name) => !values[name])).map(fill);
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { subject: fill(subject).replace(/[\r\n]+/g, ' ').trim(), text, html: text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replaceAll('\n', '<br>')}</p>`).join('') };
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function renderTemplate(key, values) {
  const { subject, lines } = TEMPLATES[key](values);
  const text = lines.map((l) => (typeof l === 'string' ? l : `${l.label}: ${l.link}`)).join('\n\n');
  const html = lines
    .map((l) => `<p>${typeof l === 'string' ? escapeHtml(l) : `<a href="${escapeHtml(l.link)}">${escapeHtml(l.label)}</a>`}</p>`)
    .join('');
  // A line break in a subject could add mail headers.
  return { subject: subject.replace(/[\r\n]+/g, ' '), text, html };
}
