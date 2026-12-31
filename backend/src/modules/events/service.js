import * as repository from './repository.js';

/** One message holds at most 8000 bytes, and a user id takes 39 of them. */
const USERS_PER_MESSAGE = 150;
const STREAMS_PER_USER = 10;

/**
 * Tells open browsers that something changed. PostgreSQL delivers it when the caller's transaction commits, so a change
 * that was rolled back tells nobody. Only a type and an id travel: the browser asks for the rest and access is checked then (ALL-03.3).
 * @param {{ type: string, id: string, userIds: (string | null)[] }[]} events
 */
export async function publish(trx, events) {
  const payloads = events.flatMap(({ type, id, userIds }) => {
    const people = [...new Set(userIds)].filter(Boolean);
    return Array.from({ length: Math.ceil(people.length / USERS_PER_MESSAGE) }, (_, i) =>
      JSON.stringify({ type, id, userIds: people.slice(i * USERS_PER_MESSAGE, (i + 1) * USERS_PER_MESSAGE) }));
  });
  if (payloads.length) await repository.send(trx, payloads);
}

/** User → open streams of this process. Every API process listens to the same channel, so more of them need no change. */
const streams = new Map();

/** @returns a function that forgets the stream, or null when this person has too many open */
export function open(userId, stream) {
  const mine = streams.get(userId) ?? new Set();
  if (mine.size >= STREAMS_PER_USER) return null;
  streams.set(userId, mine.add(stream));
  return () => { mine.delete(stream); if (!mine.size) streams.delete(userId); };
}

export function dispatch(payload) {
  const { type, id, userIds } = JSON.parse(payload);
  for (const userId of userIds) {
    for (const stream of [...streams.get(userId) ?? []]) {
      stream.send(type, id);
      if (type === 'session.revoked') stream.end();
    }
  }
}

/** Browsers connect again by themselves and then ask for everything anew. */
export const closeAll = () => { for (const mine of streams.values()) for (const stream of mine) stream.end(); };
