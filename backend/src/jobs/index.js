import * as bulkUploads from '#src/modules/bulk-uploads/service.js';
import * as campaigns from '#src/modules/campaigns/service.js';
import * as checks from '#src/modules/checks/service.js';
import * as emails from '#src/modules/emails/service.js';
import * as purge from '#src/modules/purge/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as scoring from '#src/modules/scoring/service.js';
import * as tasks from '#src/modules/tasks/service.js';

const isLastTry = (job) => job.retryCount >= job.retryLimit;

/** Queue name → how many run at once, when it runs by itself, and the handler. Handlers unpack the job and call one service. */
export const handlers = {
  'resume.parse': { concurrency: 4, run: (job) => resumes.parse({ ...job.data, isLastTry: isLastTry(job) }) },
  'candidate.check': { concurrency: 2, run: (job) => checks.run({ ...job.data, isLastTry: isLastTry(job) }) },
  'application.score': { concurrency: 4, run: (job) => scoring.scoreApplication(job.data) },
  'bulk.expand': { concurrency: 1, run: (job) => bulkUploads.expand({ ...job.data, isLastTry: isLastTry(job) }) },
  'bulk.item': { concurrency: 4, run: (job) => bulkUploads.readItem({ ...job.data, isLastTry: isLastTry(job) }) },
  'campaign.close': { concurrency: 1, cron: '0 * * * *', run: () => campaigns.closeEnded() },
  // 08:00 in India. pg-boss counts in UTC.
  'task.remind': { concurrency: 1, cron: '30 2 * * *', run: () => tasks.remind() },
  // 02:00 in India, when nobody is working.
  'privacy.purge': { concurrency: 1, cron: '30 20 * * *', run: () => purge.run() },
  'email.send': { concurrency: 4, run: (job) => emails.deliver({ ...job.data, isLastTry: isLastTry(job) }) },
};
