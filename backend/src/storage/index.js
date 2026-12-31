import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { config } from '#src/config/index.js';

/** Uploaded files on disk. Names are random, so nothing about a person shows in a path. */
const root = resolve(config.STORAGE_PATH);

export function pathOf(key) {
  const path = resolve(root, key);
  if (!path.startsWith(root + sep)) throw new Error('Storage key leaves the storage folder');
  return path;
}

const newKey = (folder, extension) => { const id = randomUUID(); return `${folder}/${id.slice(0, 2)}/${id}.${extension}`; };

/** Written under another name first, so a half-written file is never found. */
async function place(key, write) {
  const path = pathOf(key);
  await mkdir(dirname(path), { recursive: true });
  await write(`${path}.part`);
  await rename(`${path}.part`, path);
  return key;
}

export const save = (folder, extension, bytes) => place(newKey(folder, extension), (path) => writeFile(path, bytes, { mode: 0o600 }));
export const copy = (key, folder) => place(newKey(folder, key.split('.').at(-1)), (path) => copyFile(pathOf(key), path));
export const remove = (key) => rm(pathOf(key), { force: true });

export const candidateFolder = 'candidates';
export const companyFolder = (companyId) => `companies/${companyId}`;

/** Uploaded files wait here until the worker has read them. The whole folder goes when the upload is finished. */
export const incomingFolder = (uploadId) => `incoming/${uploadId}`;
export const receive = (key, stream) => place(key, (path) => pipeline(stream, createWriteStream(path, { mode: 0o600 })));
export const read = (key) => readFile(pathOf(key));
export const removeFolder = (key) => rm(pathOf(key), { recursive: true, force: true });
/** Uploads that never finished, for example because the server stopped in the middle. */
export async function removeOldIncoming(olderThanMs) {
  const folders = await readdir(pathOf('incoming')).catch((err) => { if (err.code === 'ENOENT') return []; throw err; });
  for (const name of folders) {
    const key = `incoming/${name}`;
    if (Date.now() - (await stat(pathOf(key))).mtimeMs > olderThanMs) await removeFolder(key);
  }
}
