export const ROLES = Object.freeze({
  PLATFORM_OWNER: 'platform_owner',
  SUPERADMIN: 'superadmin',
  HEAD_HR: 'head_hr',
  HR: 'hr',
  CANDIDATE: 'candidate',
});

export const STAFF_ROLES = Object.freeze([ROLES.SUPERADMIN, ROLES.HEAD_HR, ROLES.HR]);

export const ROLE_LABELS = Object.freeze({
  platform_owner: 'Platform Owner',
  superadmin: 'SuperAdmin',
  head_hr: 'Head HR',
  hr: 'HR',
  candidate: 'Candidate',
});

/** Where each role lands after login (AC-ALL-01-11). */
export const ROLE_HOME = Object.freeze({
  platform_owner: '/platform',
  superadmin: '/app',
  head_hr: '/app',
  hr: '/app',
  candidate: '/me/applications',
});
