// The backend owns these values. backend/tests/unit/constants.test.js fails if the two sides differ.
export const THEMES = ['glass-light', 'glass-dark'];
export const DEFAULT_THEME = 'glass-light';

export const ROLE_LABELS = {
  platform_owner: 'Platform Owner',
  superadmin: 'SuperAdmin',
  head_hr: 'Head HR',
  hr: 'HR',
  candidate: 'Candidate',
};

export const ROLE_HOME = {
  platform_owner: '/platform',
  superadmin: '/app',
  head_hr: '/app',
  hr: '/app',
  candidate: '/me/applications',
};

export const THEME_LABELS = { 'glass-light': 'Light', 'glass-dark': 'Dark' };

export const STAFF_ROLES = ['superadmin', 'head_hr', 'hr'];
export const PASSWORD_MIN = 10;
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const SOURCE_NOTE_MAX = 300;
export const CHECKS_PER_DAY = 10;

export const STAGES = ['applied', 'screened', 'shortlisted', 'interview', 'selected', 'rejected', 'on_hold', 'withdrawn'];
export const STAGE_LABELS = {
  applied: 'Applied', screened: 'Screened', shortlisted: 'Shortlisted', interview: 'Interview', selected: 'Selected', rejected: 'Rejected', on_hold: 'On hold', withdrawn: 'Withdrawn',
};
export const STAFF_STAGES = STAGES.filter((s) => s !== 'withdrawn');
export const REVIEWED_STAGES = ['selected', 'rejected'];
export const WEIGHT_KEYS = ['hard_skills', 'job_title', 'experience', 'education', 'soft_skills', 'keywords'];
export const SKILL_TYPES = ['hard', 'tool', 'certificate', 'soft'];
export const BULK_STAGE_MAX = 100;
export const PAGE_SIZE = 50;
export const SOURCE_LABELS = { link: 'Apply link', bulk: 'Upload' };
export const TASK_TITLE_MAX = 200;
export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const RETENTION_MAX = 120;
export const NOTICE_VERSION = '2026-12-v1';
export const SMTP_PORTS = [25, 465, 587, 2525];
/** The emails HR can write from a candidate's page. */
export const TEMPLATE_KEYS = ['stage_screened', 'shortlisted', 'interview_invite', 'selected', 'rejected'];
