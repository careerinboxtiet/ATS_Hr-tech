/** What each email is called, for the templates page, the compose dialog and a candidate's history. */
export const EMAIL_LABELS = {
  application_received: 'Application received', stage_screened: 'Moved to Screened', shortlisted: 'Shortlisted', interview_invite: 'Interview invite', selected: 'Selected', rejected: 'Rejected', privacy_notice_bulk: 'Privacy notice', message: 'Message',
};
/** What the words in double brackets become, for an example. */
const EXAMPLES = {
  candidate_name: 'Rahul Verma', job_title: 'Node.js Developer', stage: 'Interview', interview_date: '15 Jan 2027, 10:30 am', interview_place: '4th floor, MG Road office',
};
export const fillExample = (text, own) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, field) => own[field] ?? EXAMPLES[field] ?? all);
