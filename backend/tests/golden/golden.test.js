import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rereadSkills, studySpansOf } from '#src/engine/index.js';
import { extract, jd, jobFor, labels, parse, quality, readable, score } from '../helpers/golden.js';
import { reference } from '../helpers/reference.js';

// Locks today's behaviour (12 §4). After a deliberate change: npm run golden:update, then explain each changed file in the pull request.
const update = process.env.GOLDEN_UPDATE === 'yes';
const file = (id) => new URL(`expected/${id}.json`, import.meta.url);

describe('golden resumes', () => {
  it.each(labels.map((l) => [l.id, l]))('%s', async (id, label) => {
    const extracted = await extract(label.file);
    const parsed = extracted.error ? { status: 'failed', reason: extracted.error } : parse(extracted);
    const { positionMap, ...kept } = parsed;
    const result = parsed.status === 'parsed' ? { parse: kept, quality: quality(parsed), job: jobFor(id), jdMatch: score(parsed, jd(jobFor(id))) } : { parse: kept };
    const now = JSON.parse(JSON.stringify(result));
    if (update) writeFileSync(file(id), `${JSON.stringify(now, null, 1)}\n`);
    expect(existsSync(file(id)), `no expected file for ${id}`).toBe(true);
    expect(now).toEqual(JSON.parse(readFileSync(file(id), 'utf8')));
  });
});

it('finding skills again in a stored parse gives the same skills', async () => {
  for (const label of readable) {
    const parsed = parse(await extract(label.file));
    expect(rereadSkills({ ...parsed, studySpans: studySpansOf(parsed.educations) }, reference), label.id).toEqual(parsed.skills);
  }
});
