import yauzl from 'yauzl';
import { AppError, invalidFields } from './app-error.js';
import { cleanName } from './upload.js';

/** Files, folders and what macOS adds beside every file. */
const MAX_ENTRIES = 2000;
const ARCHIVE = /\.(zip|rar|7z|tar|t?gz|bz2|xz)$/i;
const JUNK = /(^|\/)(__MACOSX\/|\.[^/]*$|Thumbs\.db$|desktop\.ini$)/i;
const refuse = (message) => invalidFields({ files: message });

/**
 * Lists the files in an untrusted ZIP without unpacking anything (04 §8.4). One bad sign refuses the whole ZIP.
 * No name in a ZIP is ever used as a path: files are stored under names we make.
 * @returns {Promise<{ index: number, name: string, size: number }[]>}
 */
export async function listZip(path, { maxUnpacked }) {
  const files = [];
  let unpacked = 0;
  await eachEntry(path, (entry, index) => {
    if (index >= MAX_ENTRIES) throw refuse('This ZIP has too many files. Use a smaller one.');
    if (entry.isEncrypted()) throw refuse('This ZIP has a password. Remove it and try again.');
    // The upper half holds the Unix file type. 0o120000 is a link, which could point anywhere.
    if (((entry.externalFileAttributes >>> 16) & 0o170000) === 0o120000) throw refuse("This ZIP has links in place of files, so we didn't open it.");
    if (entry.fileName.endsWith('/') || JUNK.test(entry.fileName)) return;
    if (ARCHIVE.test(entry.fileName)) throw refuse('This ZIP has another ZIP inside it. Put all the resumes in one ZIP.');
    unpacked += entry.uncompressedSize;
    if (unpacked > maxUnpacked) throw refuse('The files in this ZIP are too large together. Split them into two ZIPs.');
    files.push({ index, name: cleanName(entry.fileName), size: entry.uncompressedSize });
  });
  if (!files.length) throw refuse('This ZIP has no files in it.');
  return files;
}

/** Unpacks the listed files. A stream fails as soon as a file is larger than the ZIP said, so the sizes checked above hold. */
export async function unzip(path, files, write) {
  const wanted = new Map(files.map((f) => [f.index, f]));
  await eachEntry(path, async (entry, index, zip) => {
    if (!wanted.has(index)) return;
    const stream = await zip.openReadStreamPromise(entry);
    // It can fail before `write` starts listening, and an error nobody hears stops the whole worker. `write` still gets it.
    stream.on('error', () => {});
    await write(wanted.get(index), stream);
  });
}

async function eachEntry(path, visit) {
  let zip;
  try {
    zip = await yauzl.openPromise(path, { autoClose: false, lazyEntries: true });
    let index = 0;
    for await (const entry of zip.eachEntry()) await visit(entry, index++, zip);
  } catch (err) {
    if (err instanceof AppError || err.syscall) throw err; // ours, or the disk's
    // yauzl itself refuses absolute paths, drive letters and "..".
    throw refuse(/^(invalid relative|absolute) path/.test(err.message) ? "This ZIP has unsafe file paths, so we didn't open it." : "We couldn't open this ZIP. Make it again and upload it.");
  } finally { zip?.close(); }
}
