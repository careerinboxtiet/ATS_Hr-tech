// Writes .env from .env.example with fresh secrets. Never replaces an existing .env.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const env = readFileSync('.env.example', 'utf8').replace(/<base64 32 bytes>/g, (match, at, text) =>
  (text.lastIndexOf('#', at) > text.lastIndexOf('\n', at) ? match : randomBytes(32).toString('base64')));
try {
  writeFileSync('.env', env, { flag: 'wx' });
  console.log('Created .env');
} catch (err) {
  if (err.code !== 'EEXIST') throw err;
  console.log('.env already exists, nothing changed');
}
