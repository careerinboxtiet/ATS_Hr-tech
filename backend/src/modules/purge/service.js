import { asPurge } from '#src/db/purge.js';
import { emailHash } from '#src/lib/crypto.js';
import { logger } from '#src/lib/logger.js';
import * as storage from '#src/storage/index.js';
import * as repository from './repository.js';

const BATCH = 200;
const DAY_MS = 86_400_000;

/**
 * Files go first, inside the transaction. If the rest fails, the rows are still there and the next run takes them again;
 * the other way round, a file could stay behind that nothing points to.
 */
const removeFiles = async (keys) => { for (const key of keys) await storage.remove(key); };

/** Repeats a step until it has nothing left. Every round is its own transaction, so a stop in the middle loses nothing. */
async function untilDone(db, step) {
  let total = 0;
  for (let done = -1; done !== 0; total += done) done = await db.transaction(step);
  return total;
}

async function applications(trx) {
  const due = await repository.dueApplications(trx, BATCH);
  if (!due.length) return 0;
  await removeFiles(await repository.eraseApplications(trx, due.map((a) => a.id)));
  await repository.forgetPeople(trx, [...new Set(due.map((a) => a.company_candidate_id))]);
  for (const [companyId, rows] of Map.groupBy(due, (a) => a.company_id)) await repository.record(trx, { companyId, action: 'privacy.purged', after: { applications: rows.length } });
  return due.length;
}

async function accounts(trx) {
  const due = await repository.dueAccounts(trx, BATCH);
  for (const { id, email } of due) await removeFiles(await repository.eraseAccount(trx, id, emailHash(email)));
  return due.length;
}

async function bulkItems(trx) {
  const { count, keys } = await repository.eraseOldBulkItems(trx, BATCH);
  await removeFiles(keys);
  return count;
}

/** Erases what nobody may keep any longer (05 §15). Runs every night; running it twice does no harm. */
export const run = () =>
  asPurge(async (db) => {
    const done = { applications: await untilDone(db, applications) };
    // A company's part of a closed account ends when its applications are gone. The account itself goes last.
    await db.transaction(repository.finishCompanyRequests);
    done.accounts = await untilDone(db, accounts);
    done.bulkItems = await untilDone(db, bulkItems);
    await db.transaction(repository.eraseLeftovers);
    await storage.removeOldIncoming(DAY_MS);
    logger.info(done, 'purge finished');
    return done;
  });
