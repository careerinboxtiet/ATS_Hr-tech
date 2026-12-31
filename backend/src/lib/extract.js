import { fork } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { config } from '#src/config/index.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TIMEOUT_MS = 30_000;
const MAX_OUTPUT = 5 * 1024 * 1024;
// About twice what ten full pages hold. A Word file has no page count, so this is its limit.
const MAX_TEXT = 80_000;
// Only what reading a file needs: not .env, and not the other uploads.
export const READABLE = ['src/engine', 'node_modules', 'package.json'].map((path) => `--allow-fs-read=${resolve(root, path)}`);

const number = z.number().finite();
const colour = z.tuple([number, number, number]).nullable();
const box = { x: number, y: number, w: number, h: number };
const extracted = z.object({
  kind: z.enum(['pdf', 'docx']),
  pages: z.array(z.object({
    n: number, width: number.positive(), height: number.positive(), imageCoverage: number,
    items: z.array(z.object({ ...box, str: z.string(), fontSize: number, fontName: z.string(), bold: z.boolean(), italic: z.boolean(), fill: colour, bg: colour, invisible: z.boolean() })),
    links: z.array(z.object({ url: z.string() })),
    marks: z.array(z.object(box)),
  })).max(10),
  docx: z.object({
    paragraphs: z.array(z.object({ text: z.string(), style: z.string().nullable(), bold: z.boolean(), isList: z.boolean(), part: z.enum(['body', 'header', 'footer']) })),
    links: z.array(z.object({ url: z.string() })),
  }).optional(),
  error: z.enum(['locked', 'damaged', 'too_many_pages']).optional(),
});

const textLength = ({ pages, docx }) =>
  [...pages.flatMap((p) => p.items.map((i) => i.str)), ...(docx?.paragraphs ?? []).map((p) => p.text)].reduce((n, text) => n + text.length, 0);

/**
 * Reads an untrusted file in a throwaway process. Always resolves: a crash, a hang or odd output becomes an `error`.
 * @returns {Promise<{ error: string } | z.infer<typeof extracted>>}
 */
export function extractFile(path, mimeType, { timeoutMs = TIMEOUT_MS } = {}) {
  const file = resolve(path);
  return new Promise((done) => {
    const child = fork(resolve(root, 'src/engine/extract/child.js'), [], {
      env: { NODE_ENV: config.NODE_ENV },
      execArgv: ['--max-old-space-size=256', '--permission', ...READABLE, `--allow-fs-read=${file}`, '--no-warnings'],
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const finish = (result) => { clearTimeout(timer); child.kill('SIGKILL'); done(result); };
    const timer = setTimeout(() => finish({ error: 'timeout' }), timeoutMs);
    child.once('message', (message) => {
      if (JSON.stringify(message).length > MAX_OUTPUT) return finish({ error: 'damaged' });
      const result = extracted.safeParse(message);
      if (!result.success) return finish({ error: 'damaged' });
      finish(textLength(result.data) > MAX_TEXT ? { error: 'too_many_pages' } : result.data);
    });
    child.once('error', () => finish({ error: 'damaged' }));
    // Not 'exit': on a busy Linux server that can come before the answer. This one comes after it, and after a crash too.
    child.once('disconnect', () => finish({ error: 'damaged' }));
    child.send({ path: file, mimeType }, (err) => { if (err) finish({ error: 'damaged' }); });
  });
}
