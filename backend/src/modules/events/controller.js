import * as service from './service.js';

const PING_MS = 25_000;
/** The session is checked when a stream opens, so no stream outlives this. */
const MAX_MS = 30 * 60_000;

export function stream(req, res) {
  const forget = service.open(req.ctx.userId, {
    send: (type, id) => res.write(`event: ${type}\ndata: ${JSON.stringify({ id })}\n\n`),
    end: () => res.end(),
  });
  // 204 tells the browser not to try again.
  if (!forget) return res.status(204).end();
  res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' }).flushHeaders();
  res.write('retry: 3000\n\n');
  const ping = setInterval(() => res.write(': ping\n\n'), PING_MS);
  const last = setTimeout(() => res.end(), MAX_MS);
  res.on('close', () => { clearInterval(ping); clearTimeout(last); forget(); });
}
