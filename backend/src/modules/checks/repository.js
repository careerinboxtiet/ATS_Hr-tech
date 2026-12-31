import { decrypt, encrypt } from '#src/lib/crypto.js';

const JD = 'candidate_checks.jd_text';

/** Two checks sent at once wait for each other here, so the daily limit holds. */
export const lockCandidate = (trx, userId) => trx('candidate_profiles').where({ user_id: userId }).forUpdate().first('id');

export const countSince = (trx, userId, timeZone) =>
  trx('candidate_checks').where({ user_id: userId }).whereRaw(`created_at >= date_trunc('day', now() at time zone ?) at time zone ?`, [timeZone, timeZone])
    .count({ n: '*' }).first().then((r) => Number(r.n));
export const nextMidnight = (trx, timeZone) =>
  trx.raw(`select (date_trunc('day', now() at time zone ?) + interval '1 day') at time zone ? as at`, [timeZone, timeZone]).then((r) => r.rows[0].at);

export const insert = (trx, { id, userId, parseId, jdText }) => trx('candidate_checks').insert({ id, user_id: userId, parse_id: parseId, jd_text: encrypt(jdText, JD) });

const toCheck = (row) => ({ id: row.id, userId: row.user_id, parseId: row.parse_id, jdText: decrypt(row.jd_text, JD), status: row.status, jdProblem: row.jd_problem, createdAt: row.created_at });
export async function find(trx, id, { lock = false } = {}) {
  const row = await trx('candidate_checks').where({ id }).modify((q) => { if (lock) q.forUpdate(); }).first();
  return row && toCheck(row);
}
export const listMine = async (trx, userId) => (await trx('candidate_checks').where({ user_id: userId }).orderBy('created_at', 'desc')).map(toCheck);

export const finish = (trx, id, { status, jdProblem = null }) => trx('candidate_checks').where({ id }).update({ status, jd_problem: jdProblem });
