export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const NAME_MAX = 120;
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
/** Uploaded resumes of one campaign, counted over all its uploads (HR-08.1). */
export const BULK_MAX = 500;
export const BULK_MAX_BYTES = 200 * 1024 * 1024;
export const BULK_MAX_UNPACKED = 1024 * 1024 * 1024;
export const SOURCE_NOTE_MAX = 300;
export const JD_MAX = 20_000;
export const CHECKS_PER_DAY = 10;
export const TASK_TITLE_MAX = 200;
/** Why the Platform Owner opens a candidate (PO-02.2). */
export const REASON_MIN = 10;
export const REASON_MAX = 500;
/** The version of the text on /privacy. Raise it whenever that text changes; people then agree to the new one (CA-05.3). */
export const NOTICE_VERSION = '2026-12-v1';
/** How long a company may keep people it did not hire, in months (SA-05.4). */
export const RETENTION_MAX = 120;
export const SMTP_PORTS = Object.freeze([25, 465, 587, 2525]);
/** Candidates have no company, so their days are counted here. */
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
