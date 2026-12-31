import { PgBoss, fromKnex } from 'pg-boss';
import { config } from '#src/config/index.js';
import { logger } from '#src/lib/logger.js';

/** Queue options from 04 §10. Email waits roughly 1, 2, 4, 8 and 16 minutes between its five retries. */
export const QUEUES = {
  'resume.parse': { retryLimit: 1, expireInSeconds: 120 },
  'candidate.check': { retryLimit: 1, expireInSeconds: 60 },
  // `short`: an application waits in the queue at most once, so pressing Re-score all twice does the work once.
  'application.score': { retryLimit: 3, retryDelay: 5, retryBackoff: true, expireInSeconds: 120, policy: 'short' },
  'bulk.expand': { retryLimit: 1, expireInSeconds: 900 },
  'bulk.item': { retryLimit: 1, expireInSeconds: 120 },
  'campaign.close': { retryLimit: 0, expireInSeconds: 60 },
  'task.remind': { retryLimit: 2, expireInSeconds: 60 },
  'privacy.purge': { retryLimit: 0, expireInSeconds: 3600 },
  'email.send': { retryLimit: 5, retryDelay: 60, retryBackoff: true, expireInSeconds: 120 },
};

let boss;

/** The API only adds jobs. The worker also runs them and does the queue's housekeeping. */
export async function startQueue({ worker = false } = {}) {
  boss = new PgBoss({
    connectionString: config.DATABASE_URL,
    migrate: false,
    supervise: worker,
    schedule: worker,
    max: worker ? 5 : 1,
  });
  boss.on('error', (err) => logger.error({ err }, 'queue error'));
  await boss.start();
  for (const [name, options] of Object.entries(QUEUES)) await boss.createQueue(name, options);
  return boss;
}

export const stopQueue = () => boss?.stop({ graceful: true, timeout: 10_000 });

/** Adds a job inside the caller's transaction, so it exists only if the data it needs was committed. */
export const enqueue = (trx, queue, data, options) => boss.send(queue, data, { ...options, db: fromKnex(trx) });

/** The same for many jobs of one queue. */
export const enqueueMany = (trx, queue, list) => boss.insert(queue, list.map((data) => ({ data })), { db: fromKnex(trx) });

/** Scores one or many applications after the caller's transaction commits. */
export const enqueueScoring = (trx, companyId, applicationIds) =>
  boss.insert('application.score', applicationIds.map((applicationId) => ({ data: { applicationId, companyId }, singletonKey: applicationId })), { db: fromKnex(trx) });
