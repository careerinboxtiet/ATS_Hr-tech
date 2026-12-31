import pg from 'pg';
import { config } from '#src/config/index.js';

const RETRY_MS = 1000;

/**
 * Listens to a channel on a connection of its own, and connects again when it is lost. Messages sent in between are gone,
 * so `onReconnect` is where the caller makes up for them.
 * @returns a function that stops listening
 */
export async function listen(channel, onMessage, onReconnect = () => {}) {
  let client;
  let stopped = false;

  async function connect() {
    const mine = new pg.Client({ connectionString: config.DATABASE_URL, keepAlive: true });
    client = mine;
    let lost = false;
    const again = () => {
      if (lost || stopped) return;
      lost = true;
      mine.end().catch(() => {});
      setTimeout(() => connect().then(onReconnect, () => {}), RETRY_MS);
    };
    mine.on('notification', (m) => onMessage(m.payload));
    mine.on('error', again);
    mine.on('end', again);
    try {
      await mine.connect();
      await mine.query(`listen ${mine.escapeIdentifier(channel)}`);
    } catch (err) {
      again();
      throw err;
    }
  }

  await connect();
  return () => { stopped = true; return client.end(); };
}
