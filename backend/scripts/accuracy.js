// How well the parser reads resumes whose right answers are known (12 §6): npm run accuracy -- --set tune|holdout|all [--final] [--details]
// Real resumes live outside the repository, in ACCURACY_DATA_PATH, with the same label format.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { mergedMonths, monthOf } from '#src/engine/parser/dates.js';
import { ENGINE_VERSION, PARSER_VERSION, parseResume } from '#src/engine/index.js';
import { extractFile } from '#src/lib/extract.js';
import { reference } from '../tests/helpers/reference.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values: args } = parseArgs({ options: { set: { type: 'string', default: 'tune' }, final: { type: 'boolean' }, details: { type: 'boolean' }, check: { type: 'boolean' }, 'save-baseline': { type: 'boolean' } } });
if (!['tune', 'holdout', 'all'].includes(args.set)) throw new Error('--set must be tune, holdout or all');
if (args.details && args.set !== 'tune') throw new Error('Per-file details are for the tune set only, so nobody tunes against the holdout');

const date = z.string().regex(/^\d{4}(-\d{2})?$|^present$/);
const text = z.string().nullable();
const Label = z.strictObject({
  id: z.string(), file: z.string(), origin: z.enum(['real', 'synthetic']), split: z.enum(['tune', 'holdout']), tags: z.array(z.string()), asOfDate: z.iso.date(),
  permission: z.strictObject({ ref: z.string(), expires: z.iso.date() }).optional(),
  expected: z.union([z.strictObject({ error: z.enum(['locked', 'damaged']) }), z.strictObject({ readable: z.literal(false) }), z.strictObject({
    readable: z.literal(true), flags: z.array(z.string()), name: text, email: text, phone: text, links: z.record(z.string(), z.boolean()),
    sections: z.array(z.strictObject({ key: z.string(), heading: z.string() })),
    experiences: z.array(z.strictObject({ title: text, employer: text, start: date, end: date, kind: z.enum(['job', 'internship']) })), projects: z.number().optional(),
    educations: z.array(z.strictObject({ degree: z.string(), degreeLevel: z.number() })), skills: z.array(z.string()),
  })]),
});

const golden = join(root, 'tests/golden');
const items = JSON.parse(readFileSync(join(golden, 'labels.json'), 'utf8')).map((l) => ({ ...Label.parse(l), path: join(golden, 'resumes', l.file) }));
const realDir = process.env.ACCURACY_DATA_PATH;
if (realDir) {
  const today = new Date().toISOString().slice(0, 10);
  for (const name of readdirSync(realDir).filter((f) => f.endsWith('.json')).sort()) {
    const l = Label.parse(JSON.parse(readFileSync(join(realDir, name), 'utf8')));
    if (l.origin === 'real' && (!l.permission || l.permission.expires < today)) { console.warn(`${l.id}: skipped, permission missing or expired`); continue; }
    items.push({ ...l, path: join(realDir, l.file) });
  }
}

const fold = (s) => s?.normalize('NFC').toLowerCase().replace(/\.(?=\s|\S)/g, ' ').replace(/\s+/g, ' ').trim() ?? null;
const tight = (s) => s?.toLowerCase().replace(/[^a-z0-9+]/g, '') ?? null;

/** Months of the labelled jobs, counted by the same rules as the parser, so only reading is measured. */
function labelledMonths(entries, asOfDate) {
  const toMonth = (d) => (d === 'present' ? monthOf(asOfDate) : Number(d.slice(0, 4)) * 12 + (d.length > 4 ? Number(d.slice(5)) - 1 : 0));
  return mergedMonths(entries.map((e) => ({ startMonth: toMonth(e.start), endMonth: toMonth(e.end), isCurrent: e.end === 'present', datePrecision: e.start.length === 4 || (e.end !== 'present' && e.end.length === 4) ? 'year' : 'month' })), asOfDate);
}

const TARGETS = { Email: 98, Phone: 98, 'Section detection': 90, Name: 90, 'Experience within 1 month': 85, Degree: 90, 'Skill precision': 95, 'Skill recall': 85,
  'Unreadable: scans flagged': 100, 'Unreadable: text files kept': 100, 'Locked or damaged found': null, Flags: null, Links: null, Title: null, Employer: null, 'Project count': null, 'False sections per resume': null };

async function measure(item) {
  const { expected: want, asOfDate } = item;
  const rows = []; // [metric, correct, total]
  const notes = [];
  const add = (metric, ok, note) => { rows.push([metric, ok ? 1 : 0, 1]); if (!ok) notes.push(`${metric}: ${note()}`); };
  const file = await extractFile(item.path, item.file.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf');
  if (want.error) { add('Locked or damaged found', file.error === want.error, () => `got ${file.error ?? 'a readable file'}, want ${want.error}`); return { item, rows, notes }; }
  const got = file.error ? { status: file.error } : parseResume(file, reference, asOfDate);
  if (!want.readable) { add('Unreadable: scans flagged', got.status === 'unreadable', () => got.status); return { item, rows, notes }; }
  add('Unreadable: text files kept', got.status === 'parsed', () => `${got.status} ${got.reason ?? ''}`);
  if (got.status !== 'parsed') return { item, rows, notes };

  const field = (key) => got.fields.find((f) => f.key === key)?.value ?? null;
  const same = (metric, a, b) => add(metric, a === b, () => `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
  same('Email', field('email')?.toLowerCase() ?? null, want.email?.toLowerCase() ?? null);
  same('Phone', field('phone'), want.phone);
  same('Name', fold(field('name')), fold(want.name));
  same('Flags', got.flags.join(), [...want.flags].sort().join());
  for (const [key, there] of Object.entries(want.links)) same('Links', `${key} ${Boolean(field(key))}`, `${key} ${there}`);

  const found = got.sections.filter((s) => s.headingStart !== null).map((s) => ({ key: s.key, heading: fold(got.cleanText.slice(s.headingStart, s.headingEnd)).replace(/\s*:$/, '') }));
  const missing = want.sections.filter((w) => !found.some((f) => f.key === w.key && f.heading === fold(w.heading)));
  rows.push(['Section detection', want.sections.length - missing.length, want.sections.length]);
  const extra = found.filter((f) => f.key !== 'header' && !want.sections.some((w) => w.key === f.key && fold(w.heading) === f.heading));
  rows.push(['False sections per resume', extra.length, 1]);
  if (missing.length || extra.length) notes.push(`Sections: missing ${missing.map((m) => `${m.key}/${m.heading}`)}; extra ${extra.map((m) => `${m.key}/${m.heading}`)}`);

  const jobs = want.experiences.filter((e) => e.kind === 'job');
  if (jobs.length) { const m = labelledMonths(jobs, asOfDate); add('Experience within 1 month', Math.abs(m - got.months.fullTime) <= 1, () => `got ${got.months.fullTime}, want ${m}`); }
  const entries = got.experiences.filter((e) => e.kind !== 'project');
  for (const e of want.experiences) {
    add('Title', entries.some((g) => fold(g.title) === fold(e.title)), () => `${e.title} not in ${JSON.stringify(entries.map((g) => g.title))}`);
    add('Employer', entries.some((g) => fold(g.employer) === fold(e.employer) && fold(g.title) === fold(e.title)), () => `${e.employer} not in ${JSON.stringify(entries.map((g) => g.employer))}`);
  }
  if (want.projects !== undefined) same('Project count', got.experiences.length - entries.length, want.projects);
  if (want.educations.length) {
    const top = (list) => list.toSorted((a, b) => b.degreeLevel - a.degreeLevel)[0];
    const [g, w] = [top(got.educations.filter((e) => e.degreeLevel !== null)), top(want.educations)];
    add('Degree', g && g.degreeLevel === w.degreeLevel && tight(g.degree) === tight(w.degree), () => `got ${g?.degree} (${g?.degreeLevel}), want ${w.degree} (${w.degreeLevel})`);
  }
  const names = new Set(got.skills.map((s) => reference.skillById.get(s.skillId).name));
  const wanted = new Set(want.skills);
  const [wrong, missed] = [[...names].filter((n) => !wanted.has(n)), [...wanted].filter((n) => !names.has(n))];
  rows.push(['Skill precision', names.size - wrong.length, names.size], ['Skill recall', wanted.size - missed.length, wanted.size]);
  if (wrong.length || missed.length) notes.push(`Skills: wrong ${JSON.stringify(wrong)}; missed ${JSON.stringify(missed)}`);
  return { item, rows, notes };
}

/** 95% Wilson interval, in percent. */
function wilson(k, n) {
  const z2 = 1.96 ** 2;
  const mid = (k / n + z2 / (2 * n)) / (1 + z2 / n);
  const half = (1.96 * Math.sqrt(((k / n) * (1 - k / n)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, mid - half) * 100, Math.min(1, mid + half) * 100];
}
const totals = (results) => {
  const sums = {};
  for (const { rows } of results) for (const [m, k, n] of rows) { sums[m] ??= [0, 0]; sums[m][0] += k; sums[m][1] += n; }
  return sums;
};
const percent = ([k, n]) => (k / n) * 100;

const chosen = items.filter((i) => args.set === 'all' || i.split === args.set);
const results = new Array(chosen.length);
let next = 0;
await Promise.all(Array.from({ length: Math.min(6, Math.max(2, availableParallelism() - 2)) }, async () => { while (next < chosen.length) { const i = next++; results[i] = await measure(chosen[i]); } }));

const refHash = createHash('sha256').update(readFileSync(join(root, 'seeds/data/skills.txt'))).digest('hex').slice(0, 8);
const count = (origin) => chosen.filter((i) => i.origin === origin).length;
const out = [`Accuracy report: ${args.set}, parser ${PARSER_VERSION}, engine ${ENGINE_VERSION}, skill list ${refHash}`, `Files: ${count('real')} real, ${count('synthetic')} synthetic`, ''];
const summary = {};
for (const [title, group] of [['Combined', results], ['Real', results.filter((r) => r.item.origin === 'real')], ['Synthetic', results.filter((r) => r.item.origin === 'synthetic')]]) {
  if (!group.length || (title !== 'Combined' && group.length === results.length)) continue;
  const sums = totals(group);
  out.push(title, `${'Metric'.padEnd(30)}${'n'.padEnd(6)}${'correct'.padEnd(9)}${'%'.padEnd(8)}${'95% interval'.padEnd(16)}${'target'.padEnd(8)}result`);
  for (const [metric, target] of Object.entries(TARGETS)) {
    if (!sums[metric]) continue;
    const [k, n] = sums[metric];
    if (metric === 'False sections per resume') { out.push(`${metric.padEnd(30)}${String(n).padEnd(6)}${(k / n).toFixed(2)}`); continue; }
    const p = percent(sums[metric]);
    if (title === 'Combined') summary[metric] = Number(p.toFixed(1));
    out.push(`${metric.padEnd(30)}${String(n).padEnd(6)}${String(k).padEnd(9)}${p.toFixed(1).padEnd(8)}${`(${wilson(k, n).map((v) => v.toFixed(1)).join('–')})`.padEnd(16)}${String(target ?? '-').padEnd(8)}${target === null ? '' : p >= target ? 'pass' : 'FAIL'}`);
  }
  out.push('');
}
out.push('By tag');
for (const tag of [...new Set(chosen.flatMap((i) => i.tags))].sort()) {
  const group = results.filter((r) => r.item.tags.includes(tag));
  const sums = totals(group);
  const low = Object.keys(TARGETS).filter((m) => m !== 'False sections per resume' && sums[m] && percent(sums[m]) < 100).map((m) => `${m.toLowerCase()} ${percent(sums[m]).toFixed(1)}`);
  out.push(`${tag.padEnd(28)}${group.length} files: ${low.join(', ') || 'all correct'}`);
}
// Values may be shown for made-up people only (12 §6.5).
if (args.details) for (const r of results) if (r.notes.length) out.push('', r.item.id, ...r.notes.map((n) => `  ${r.item.origin === 'real' ? n.split(':')[0] : n}`));
const report = out.join('\n');
console.log(report);

const baselineFile = join(root, 'tests/golden/accuracy-baseline.json');
if (args['save-baseline']) writeFileSync(baselineFile, `${JSON.stringify(summary, null, 2)}\n`);
if (args.check) {
  const drops = Object.entries(JSON.parse(readFileSync(baselineFile, 'utf8'))).filter(([m, was]) => (summary[m] ?? 0) < was - 2);
  if (drops.length) { console.error(`\nWorse than the baseline: ${drops.map(([m, was]) => `${m} ${was} → ${summary[m]}`).join(', ')}`); process.exitCode = 1; }
}
if (args.final) {
  const day = new Date().toISOString().slice(0, 10);
  mkdirSync(join(root, 'reports'), { recursive: true });
  writeFileSync(join(root, `reports/accuracy-${day}-${args.set}.md`), `\`\`\`text\n${report}\n\`\`\`\n`);
  const historyFile = join(root, 'tests/accuracy-history.json');
  const history = existsSync(historyFile) ? JSON.parse(readFileSync(historyFile, 'utf8')) : [];
  history.push({ day, set: args.set, parser: PARSER_VERSION, engine: ENGINE_VERSION, real: count('real'), synthetic: count('synthetic'), reportHash: createHash('sha256').update(report).digest('hex'), ...summary });
  writeFileSync(historyFile, `${JSON.stringify(history, null, 2)}\n`);
}
