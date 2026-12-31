import { randomUUID } from 'node:crypto';
import busboy from 'busboy';
import { AppError, invalidFields } from './app-error.js';

const mb = (bytes) => `${Math.floor(bytes / 1024 / 1024)} MB`;
export const tooLarge = (limitBytes) => new AppError('FILE_TOO_LARGE', `This file is too large. The limit is ${mb(limitBytes)}.`, { details: { limitBytes } });

/**
 * Reads one uploaded file into memory.
 * ponytail: fine up to a few MB. Bulk uploads stream to disk instead (receiveBulk).
 * @returns {Promise<{ name: string, bytes: Buffer }>}
 */
export function receiveFile(req, { field = 'file', maxBytes }) {
  return new Promise((resolve, reject) => {
    const missing = () => invalidFields({ [field]: 'Choose a file.' });
    // Stop listening but let the rest of the upload drain, so the browser gets the answer instead of a broken connection.
    const fail = (err) => { req.unpipe(); req.resume(); reject(err); };
    let parser;
    try {
      parser = busboy({ headers: req.headers, defParamCharset: 'utf8', limits: { files: 1, fields: 5, fieldSize: 1000, parts: 7, fileSize: maxBytes } });
    } catch { return fail(missing()); }
    let found = null;
    parser.on('file', (name, stream, info) => {
      const chunks = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('limit', () => fail(tooLarge(maxBytes)));
      stream.on('error', fail);
      stream.on('close', () => { if (name === field && info.filename) found = { name: cleanName(info.filename), bytes: Buffer.concat(chunks) }; });
    });
    parser.on('error', () => fail(new AppError('VALIDATION_FAILED', "We couldn't read this upload. Try again.")));
    parser.on('close', () => (found ? resolve(found) : reject(missing())));
    req.on('aborted', () => reject(new AppError('VALIDATION_FAILED', 'The upload was stopped.')));
    req.pipe(parser);
  });
}

/**
 * Streams many files, or one ZIP, to disk. Text fields must come first: nothing is stored before `begin(fields)` accepts them.
 * A single file over its limit is marked and not kept, so it cannot stop the others.
 * @param {{ maxFiles: number, maxFileBytes: number, maxBytes: number, tooMany: () => Error, begin: (fields: object) => void, write: (key: string, stream: AsyncIterable<Buffer>) => Promise<any> }} options
 * @returns {Promise<{ fields: object, kind: 'files' | 'zip', files: { key: string, name: string, size: number }[] }>}
 */
export async function receiveBulk(req, { maxFiles, maxFileBytes, maxBytes, tooMany, begin, write }) {
  const fields = {};
  const files = [];
  const writes = [];
  let kind = null;
  let total = 0;
  const unreadable = () => new AppError('VALIDATION_FAILED', "We couldn't read this upload. Try again.");
  let parser;
  try {
    // A ZIP is one file, so the parser only knows the limit for the whole upload.
    parser = busboy({ headers: req.headers, defParamCharset: 'utf8', limits: { files: maxFiles, fields: 5, fieldSize: 2000, parts: maxFiles + 6, fileSize: maxBytes + 1 } });
  } catch { throw invalidFields({ files: 'Choose the resumes to upload.' }); }

  try {
    await new Promise((resolve, reject) => {
      parser.on('field', (name, value) => { fields[name] = value.replaceAll('\0', ''); });
      parser.on('filesLimit', () => reject(tooMany()));
      parser.on('partsLimit', () => reject(unreadable()));
      parser.on('file', (name, stream, info) => {
        stream.on('error', () => {}); // the write below reports it
        try {
          if (!files.length) begin(fields);
          if (!['files', 'zip'].includes(name) || (kind && (kind !== name || kind === 'zip'))) throw unreadable();
        } catch (err) { stream.resume(); return reject(err); }
        kind = name;
        const file = { key: randomUUID(), name: cleanName(info.filename ?? ''), size: 0 };
        files.push(file);
        const limited = async function* () {
          for await (const chunk of stream) {
            file.size += chunk.length;
            total += chunk.length;
            if (total > maxBytes) throw tooLarge(maxBytes);
            if (name === 'zip' || file.size <= maxFileBytes) yield chunk;
          }
        };
        const writing = write(file.key, limited());
        writes.push(writing);
        writing.catch(reject);
      });
      parser.on('error', () => reject(unreadable()));
      parser.on('close', () => Promise.all(writes).then(resolve, reject));
      req.on('aborted', () => reject(new AppError('VALIDATION_FAILED', 'The upload was stopped.')));
      req.pipe(parser);
    });
  } catch (err) {
    // The rest of the upload drains, so the browser gets the answer. Nothing may still be writing when the caller cleans up.
    req.unpipe();
    req.resume();
    parser.on('error', () => {});
    parser.destroy(err);
    await Promise.allSettled(writes);
    throw err;
  }
  if (!files.length) throw invalidFields({ files: 'Choose the resumes to upload.' });
  return { fields, kind, files };
}

/** The name is only ever shown, but it still goes into headers and lists. */
export const cleanName = (name) => name.split(/[\\/]/).at(-1).replace(/[\p{Cc}\p{Cf}"<>:|?*]/gu, '').trim().slice(-150) || 'resume';
