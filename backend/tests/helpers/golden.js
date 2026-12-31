import { readFileSync } from 'node:fs';
import { extractDocx } from '#src/engine/extract/docx.js';
import { extractPdf } from '#src/engine/extract/pdf.js';
import { buildScoreInput, parseJd, parseResume, scoreJdMatch, scoreQuality } from '#src/engine/index.js';
import { AS_OF, reference } from './reference.js';

const here = (path) => new URL(`../golden/${path}`, import.meta.url);
export const labels = JSON.parse(readFileSync(here('labels.json'), 'utf8'));
export const readable = labels.filter((l) => l.expected.readable);

/** Reads the file in this process. The separate process has its own tests (tests/security). */
export const extract = (file) => (file.endsWith('.docx') ? extractDocx : extractPdf)(readFileSync(here(`resumes/${file}`)));
export const jd = (name) => parseJd(readFileSync(here(`jds/${name}.txt`), 'utf8'), reference);

const JOB_FOR = { rahul: 'nodejs-developer', nikhil: 'nodejs-developer', arjun: 'nodejs-developer', imran: 'nodejs-developer', meena: 'sales-executive', ramesh: 'sales-executive', tenzin: 'sales-executive', sneha: 'fresher-java-trainee', kavita: 'fresher-java-trainee', venkatesh: 'accountant', pooja: 'accountant' };
export const jobFor = (id) => JOB_FOR[id.split('-')[1]] ?? 'sales-executive';

export const parse = (extracted) => parseResume(extracted, reference, AS_OF);
export const score = (parsed, job) => scoreJdMatch(buildScoreInput(parsed, job, reference, AS_OF));
export const quality = (parsed) => scoreQuality(buildScoreInput(parsed, null, reference, AS_OF));
