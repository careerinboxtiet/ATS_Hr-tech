export const STAGES = Object.freeze(['applied', 'screened', 'shortlisted', 'interview', 'selected', 'rejected', 'on_hold', 'withdrawn']);
export const STAGE_LABELS = Object.freeze({
  applied: 'Applied', screened: 'Screened', shortlisted: 'Shortlisted', interview: 'Interview', selected: 'Selected', rejected: 'Rejected', on_hold: 'On hold', withdrawn: 'Withdrawn',
});
export const SOURCE_LABELS = Object.freeze({ link: 'Apply link', bulk: 'Upload' });
/** Only a candidate withdraws, so staff can choose any stage but this one (HR-06.3). */
export const STAFF_STAGES = Object.freeze(STAGES.filter((s) => s !== 'withdrawn'));
/** The email is reviewed before these moves, and the candidate sees both at the same moment (HR-06.5, CA-06.4). */
export const REVIEWED_STAGES = Object.freeze(['selected', 'rejected']);
/** Moving on from these is over for the candidate, so there is nothing left to withdraw (CA-08.1). */
export const FINAL_STAGES = Object.freeze(['selected', 'rejected', 'withdrawn']);

export const CAMPAIGN_STATUSES = Object.freeze(['draft', 'active', 'closed']);
export const VISIBILITIES = Object.freeze(['public', 'link_only']);
export const FIELD_MODES = Object.freeze(['required', 'optional', 'hidden']);
export const SKILL_TYPES = Object.freeze(['hard', 'tool', 'certificate', 'soft']);
export const WEIGHT_KEYS = Object.freeze(['hard_skills', 'job_title', 'experience', 'education', 'soft_skills', 'keywords']);
export const TEMPLATE_FIELDS = Object.freeze(['candidate_name', 'job_title', 'company_name', 'stage', 'interview_date', 'interview_place', 'hr_name']);

/** Emails HR can send from a candidate's page or with a stage change. */
export const TEMPLATE_KEYS = Object.freeze(['stage_screened', 'shortlisted', 'interview_invite', 'selected', 'rejected']);
/** What a company may word itself. The privacy notice is not among them: a lawyer writes it. */
export const EDITABLE_TEMPLATES = Object.freeze(['application_received', ...TEMPLATE_KEYS]);

/** The groups of the Needs attention page. */
export const ATTENTION_REASONS = Object.freeze(['no_email', 'unreadable', 'duplicate', 'failed']);

export const TITLE_MAX = 120;
export const KEYWORDS_MAX = 10;
export const KEYWORD_MAX = 40;
export const NOTE_MAX = 5000;
export const PAGE_SIZE = 50;
export const PAGE_SIZE_MAX = 100;
export const BULK_STAGE_MAX = 100;
