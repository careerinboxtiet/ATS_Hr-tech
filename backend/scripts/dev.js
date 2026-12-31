// Runs the API and the worker together and restarts them on changes. Ctrl+C stops both.
// Not node --watch: on Windows that also restarts when a file is only read, in the middle of someone's upload.
import { spawn } from 'node:child_process';
import { statSync, watch } from 'node:fs';
import { join } from 'node:path';

const running = new Map();
let startedAt;

function start() {
  startedAt = Date.now();
  for (const name of ['server', 'worker']) {
    const child = spawn(process.execPath, ['--env-file-if-exists=.env', `src/${name}.js`]);
    running.set(name, child);
    for (const stream of ['stdout', 'stderr']) {
      child[stream].on('data', (chunk) => process[stream].write(String(chunk).replace(/^(?=.)/gm, `[${name}] `)));
    }
  }
}
const stop = () => Promise.all([...running.values()].map((child) => new Promise((done) => {
  if (child.exitCode !== null || child.signalCode) return done();
  child.once('exit', done);
  child.kill();
})));

let timer;
watch('src', { recursive: true }, (_, file) => {
  try {
    if (!file?.endsWith('.js') || statSync(join('src', file)).mtimeMs <= startedAt) return;
  } catch { /* deleted, so it changed */ }
  clearTimeout(timer);
  timer = setTimeout(async () => { await stop(); console.log('Restarting after a change'); start(); }, 200);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await stop(); process.exit(); });
start();
