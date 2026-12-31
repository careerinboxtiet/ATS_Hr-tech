/** Every action the backend writes to the audit log, as people say it. backend/tests/unit/constants.test.js fails when one is missing. */
export const ACTION_LABELS = {
  'account.deleted': 'Deleted their account', 'application.created': 'New application', 'application.scored': 'Scored', 'application.stage_changed': 'Changed the stage', 'application.withdrawn': 'Withdrew',
  'auth.login': 'Logged in', 'auth.logout': 'Logged out', 'auth.password_reset': 'Reset their password',
  'bulk.uploaded': 'Uploaded resumes', 'bulk.resolved': 'Settled an uploaded file',
  'campaign.created': 'Created a campaign', 'campaign.updated': 'Changed a campaign', 'campaign.published': 'Published a campaign', 'campaign.closed': 'Closed a campaign', 'campaign.rescored': 'Scored a campaign again',
  'campaign.owner_changed': 'Changed the owner', 'campaign.members_changed': 'Changed who it is shared with',
  'company.created': 'Created the company', 'company.updated': 'Changed the company', 'company.suspended': 'Suspended the company', 'company.reactivated': 'Reactivated the company',
  'consent.withdrawn': 'Took back their consent', 'data.exported': 'Downloaded a copy of their data', 'po.application_viewed': 'Opened a candidate for the platform', 'privacy.purged': 'Erased old records',
  'email.sent': 'Sent an email', 'email.resent': 'Sent an email again', 'notices.sent': 'Sent privacy notices', 'message.sent': 'Sent a message',
  'export.created': 'Exported to Excel', 'field.corrected': 'Corrected a detail', 'note.added': 'Added a note', 'note.updated': 'Changed a note',
  'resume.viewed': 'Opened a resume', 'resume.downloaded': 'Downloaded a resume', 'settings.updated': 'Changed the settings', 'template.updated': 'Changed an email text', 'template.reset': 'Restored an email text',
  'skill.added': 'Added a skill', 'skill.updated': 'Changed a skill', 'skill.merged': 'Merged a skill',
  'user.invited': 'Invited someone', 'user.role_changed': 'Changed a role', 'user.deactivated': 'Deactivated someone', 'user.reactivated': 'Reactivated someone',
};
export const actionText = (action) => ACTION_LABELS[action] ?? action;
