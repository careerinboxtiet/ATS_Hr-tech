import { config } from './config/index.js';
import { knex } from './db/knex.js';
import { handlers } from './jobs/index.js';
import { startQueue, stopQueue } from './jobs/queue.js';
import { logger } from './lib/logger.js';
import { beat } from './modules/health/service.js';

const boss = await startQueue({ worker: true });
for (const [queue, { concurrency, cron, run }] of Object.entries(handlers)) {
  if (cron) await boss.schedule(queue, cron);
  await boss.work(queue, { includeMetadata: true, localConcurrency: Math.min(concurrency, config.WORKER_MAX_PARALLEL) }, async ([job]) => {
    try {
      await run(job);
    } catch (err) {
      logger.error({ err, queue, jobId: job.id, retry: job.retryCount }, 'job failed');
      throw err;
    }
  });
}

const heartbeat = () => beat().catch((err) => logger.error({ err }, 'heartbeat failed'));
await heartbeat();
const timer = setInterval(heartbeat, 60_000);
logger.info({ queues: Object.keys(handlers) }, 'worker ready');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    clearInterval(timer);
    await stopQueue();
    await knex.destroy();
  });
}
