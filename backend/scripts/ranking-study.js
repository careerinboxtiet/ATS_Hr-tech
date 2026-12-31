// Two HR people rank the same resumes without seeing a score, and we compare (12 §6.10).
//   npm run ranking -- --out <folder> [--job nodejs-developer] [--resumes <folder of permitted resumes>]
//   npm run ranking -- --out <folder> --compare asha.csv ravi.csv
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildScoreInput, parseJd, parseResume, scoreJdMatch } from '#src/engine/index.js';
import { extractFile } from '#src/lib/extract.js';
import { AS_OF, reference } from '../tests/helpers/reference.js';
import { readRanks, spearman } from './ranks.js';

const golden = fileURLToPath(new URL('../tests/golden/', import.meta.url));
const { values: { out, job, resumes, compare }, positionals: files } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, job: { type: 'string', default: 'nodejs-developer' }, resumes: { type: 'string' }, compare: { type: 'boolean' } } });
if (!out) throw new Error('Say where the study folder is: --out <folder>, outside this repository');

if (!compare) {
  if (existsSync(out)) throw new Error(`${out} exists already. Choose a new folder.`);
  const from = resumes ?? join(golden, 'resumes');
  // Of the made-up resumes, one for each person, because nobody can rank the same person twice.
  const seen = new Set();
  const chosen = readdirSync(from).filter((f) => ['.pdf', '.docx'].includes(extname(f))).sort().filter((f) => { const who = resumes ? f : f.split('-')[1]; return !seen.has(who) && seen.add(who); });
  mkdirSync(join(out, 'resumes'), { recursive: true });
  // The order says nothing about the score: it is the alphabet.
  chosen.forEach((f) => cpSync(join(from, f), join(out, 'resumes', f)));
  cpSync(join(golden, `jds/${job}.txt`), join(out, 'job.txt'));
  writeFileSync(join(out, 'ranking.csv'), `resume,rank\n${chosen.map((f) => `${f},`).join('\n')}\n`);
  console.log(`${chosen.length} resumes are in ${out}. Give each HR person a copy of the folder. They read job.txt, then write 1 (best) to ${chosen.length} in ranking.csv, without talking to each other.`);
} else {
  if (files.length !== 2) throw new Error('Give the two filled-in CSV files after --compare');
  const jd = parseJd(readFileSync(join(out, 'job.txt'), 'utf8'), reference);
  const scored = [];
  for (const name of readdirSync(join(out, 'resumes')).sort()) {
    const read = await extractFile(join(out, 'resumes', name), name.endsWith('.pdf') ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    const parsed = read.error ? null : parseResume(read, reference, AS_OF);
    if (parsed?.status !== 'parsed') { console.warn(`${name}: we cannot read it, so it is left out`); continue; }
    scored.push([name, scoreJdMatch(buildScoreInput(parsed, jd, reference, AS_OF)).total]);
  }
  const names = scored.map(([name]) => name);
  const ours = new Map(scored.toSorted((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name], i) => [name, i + 1]));
  const [one, two] = files.map((f) => readRanks(readFileSync(f, 'utf8'), names, basename(f)));
  const rho = (a, b) => spearman(names.map((n) => a.get(n)), names.map((n) => b.get(n))).toFixed(2);
  console.log(`Spearman's rho, where 1 is the same order and 0 is no relation:\n  the two HR people  ${rho(one, two)}\n  JD Match and ${basename(files[0])}  ${rho(ours, one)}\n  JD Match and ${basename(files[1])}  ${rho(ours, two)}`);
  const review = names.filter((n) => [one, two].every((hr) => Math.abs(hr.get(n) - ours.get(n)) >= 5));
  console.log(review.length ? '\nLook at these. We are 5 or more places away from both people:' : '\nNo resume is 5 or more places away from both people.');
  for (const n of review) console.log(`  ${n}: ours ${ours.get(n)} (JD Match ${scored.find(([name]) => name === n)[1]}), HR ${one.get(n)} and ${two.get(n)}`);
}
