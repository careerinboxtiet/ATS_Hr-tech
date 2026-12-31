import { createApp } from './app.js';
import { config } from './config/index.js';
import { knex } from './db/knex.js';
import { listen } from './db/listen.js';
import { startQueue, stopQueue } from './jobs/queue.js';
import { logger } from './lib/logger.js';
import * as events from './modules/events/service.js';

await startQueue();
// Whatever was sent while the connection was down is lost, so every open page starts over.
const stopListening = await listen('app_events', events.dispatch, events.closeAll);
const server = createApp().listen(config.API_PORT, (err) => {
  if (err) throw err;
  logger.info({ port: config.API_PORT }, 'api ready');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await stopListening();
      await stopQueue();
      await knex.destroy();
    });
    // The server waits for open requests, and a live stream never ends by itself.
    events.closeAll();
  });
}
