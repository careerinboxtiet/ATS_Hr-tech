// Writes a ZIP of made-up resumes for trying bulk upload by hand and in browser tests: node scripts/make-corpus.js <file.zip> [20|500]
import { writeFileSync } from 'node:fs';
import { CORPUS_500, corpus } from '../tests/helpers/files.js';
import { zip } from '../tests/golden/make.js';

const [, , file, size = '20'] = process.argv;
if (!file) throw new Error('Say where to write the ZIP.');
// A new tag each time makes new people, so one campaign can take several of these.
const tag = Date.now().toString(36);
writeFileSync(file, zip(corpus(size === '500' ? CORPUS_500 : { good: 15, sameEmail: 1, sameFile: 1, scanned: 1, noEmail: 1, fake: 1 }, tag)));
