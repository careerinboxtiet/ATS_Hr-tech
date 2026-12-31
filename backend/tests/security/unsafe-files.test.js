import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { READABLE, extractFile } from '#src/lib/extract.js';
import { MIME, sniff } from '#src/lib/file-type.js';
import { docx, zip } from '../golden/make.js';
import { people } from '../golden/people.js';
import { pdf } from '../helpers/files.js';
import { parse } from '../helpers/golden.js';

const dir = mkdtempSync(join(tmpdir(), 'ats-unsafe-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const read = (name, bytes, type = 'pdf', options) => { const path = join(dir, name); writeFileSync(path, bytes); return extractFile(path, MIME[type], options); };
const golden = (file) => readFileSync(new URL(`../golden/resumes/${file}`, import.meta.url));

/** A DOCX with one compressed part that is far larger once unpacked. */
function bomb(name, size, says = size) {
  const data = Buffer.alloc(size, 0x20);
  const packed = deflateRawSync(data);
  const header = Buffer.alloc(26);
  header.writeUInt16LE(20, 0); header.writeUInt16LE(8, 4); header.writeUInt32LE(crc32(data), 10); header.writeUInt32LE(packed.length, 14); header.writeUInt32LE(says, 18); header.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), header, Buffer.from(name), packed]);
  const central = Buffer.concat([Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), header, Buffer.alloc(14), Buffer.from(name)]);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(1, 4); end.writeUInt16LE(1, 6); end.writeUInt32LE(central.length, 8); end.writeUInt32LE(local.length, 12);
  return Buffer.concat([local, central, Buffer.from('PK\x05\x06', 'latin1'), end]);
}

describe('file type comes from the bytes', () => {
  it.each([
    ['a program named .pdf', Buffer.from('MZ\x90\x00 program', 'latin1'), 'other'], ['a web page named .docx', Buffer.from('<html><body>hi</body></html>'), 'other'],
    ['an empty file', Buffer.alloc(0), 'other'], ['an old Word file', Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600)]), 'old_doc'],
    ['a Word file with a password', Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(600), Buffer.from('EncryptedPackage', 'utf16le')]), 'locked'],
    ['a plain ZIP', zip({ 'notes.txt': 'hello' }), 'zip'], ['a real DOCX', docx(people.rahul), 'docx'], ['a real PDF', pdf(['x']), 'pdf'],
  ])('%s', (_, bytes, type) => expect(sniff(bytes)).toBe(type));
});

it('a good file is never called damaged when many are read at once', { timeout: 60_000 }, async () => {
  const path = join(dir, 'busy.docx');
  writeFileSync(path, docx({ ...people.rahul, summary: 'word '.repeat(14_000) }));
  const errors = [];
  let left = 96;
  await Promise.all(Array.from({ length: 16 }, async () => { while (left-- > 0) errors.push((await extractFile(path, MIME.docx)).error); }));
  expect(errors.filter(Boolean)).toEqual([]);
});

describe('unsafe files fail safely', { concurrent: true, timeout: 60_000 }, () => {
  it('password, cut off, 11 pages', async () => {
    expect(await read('locked.pdf', golden('66-rahul-locked.pdf'))).toMatchObject({ error: 'locked' });
    expect(await read('cut.pdf', golden('69-meena-damaged.pdf'))).toMatchObject({ error: 'damaged' });
    expect(await read('eleven.pdf', pdf(new Array(11).fill('page')))).toMatchObject({ error: 'too_many_pages' });
  });
  it('a DOCX with broken XML or a missing body', async () => {
    const files = { '[Content_Types].xml': '<Types/>', 'word/document.xml': '<w:document><w:body><w:p>' };
    expect(await read('broken.docx', zip(files), 'docx')).toHaveProperty('error');
    expect(await read('empty.docx', zip({ 'a.txt': 'word/document.xml' }), 'docx')).toMatchObject({ error: 'damaged' });
  });
  it('a DOCX that unpacks to 80 MB', async () => expect(await read('bomb.docx', bomb('word/document.xml', 80 * 1024 * 1024), 'docx')).toMatchObject({ error: 'damaged' }));
  it('a DOCX that says it is small and is not', async () => expect(await read('liar.docx', bomb('word/document.xml', 80 * 1024 * 1024, 5000), 'docx')).toMatchObject({ error: 'damaged' }));
  it('a DOCX with more text than ten pages hold', async () => {
    const long = docx({ ...people.rahul, summary: 'word '.repeat(20_000) });
    expect(await read('long.docx', long, 'docx')).toEqual({ error: 'too_many_pages' });
  });
  it('a huge header is refused too', async () => {
    const small = docx(people.rahul, { headerXml: `<w:hdr>${' '.repeat(50 * 1024 * 1024)}</w:hdr>` });
    expect(await read('header.docx', small, 'docx')).toMatchObject({ error: 'damaged' });
  });
  it('JavaScript inside a PDF is not run, and its text stays text', async () => {
    const words = 'Call me &lt;img src=x onerror=alert(1)&gt; because this is a long enough line of text for a resume page';
    const got = await read('script.pdf', pdf([words.replace(/[()]/g, '\\$&')], '/OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >>'));
    expect(got.pages[0].items.map((i) => i.str).join('')).toBe(words);
    expect(parse(got).cleanText).toContain('onerror=alert(1)');
  });
  it('a file that takes too long is stopped and the next one still works', async () => {
    const start = Date.now();
    expect(await read('slow.pdf', golden('01-rahul-right.pdf'), 'pdf', { timeoutMs: 50 })).toMatchObject({ error: 'timeout' });
    expect(Date.now() - start).toBeLessThan(5000);
    expect(await read('fine.pdf', golden('01-rahul-right.pdf'))).toHaveProperty('pages');
  });
  it('the reading process cannot open the settings file or write anything', () => {
    const run = (code) => spawnSync(process.execPath, ['--permission', ...READABLE, '--no-warnings', '-e', code], { encoding: 'utf8' });
    expect(run("require('fs').readFileSync('package.json')").stderr).toBe('');
    expect(run("require('fs').readFileSync('.env')").stderr).toContain('ERR_ACCESS_DENIED');
    expect(run("require('fs').writeFileSync('x.txt','x')").stderr).toContain('ERR_ACCESS_DENIED');
    expect(run("require('child_process').execSync('whoami')").stderr).toContain('ERR_ACCESS_DENIED');
  });
});
