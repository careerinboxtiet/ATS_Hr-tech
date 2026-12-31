import { createHash } from 'node:crypto';
import { by } from '../text/tokens.js';

const KIND = { required: 0, preferred: 1 };

/** Same input in any order gives the same score (08 §8.1). */
export function sortInput(input) {
  const { parse, job, relations = [] } = input;
  return {
    ...input,
    relations: relations.toSorted(by((r) => r.skillId, (r) => r.impliesSkillId)),
    parse: {
      ...parse,
      sectionsPresent: parse.sectionsPresent.toSorted(),
      flags: parse.flags.toSorted(),
      skills: parse.skills.toSorted(by((s) => s.start, (s) => s.skillId, (s) => s.foundIn)),
      experiences: parse.experiences.toSorted(by((e) => e.ordinal)),
      educations: parse.educations.toSorted(by((e) => e.ordinal)),
      bullets: parse.bullets.toSorted(by((b) => b.start)),
    },
    job: job && { ...job, keywords: [...new Set(job.keywords)], skills: job.skills.toSorted(by((s) => KIND[s.importance], (s) => s.name, (s) => s.skillId)) },
  };
}

const canonical = (value) =>
  Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
    : value && typeof value === 'object'
      ? `{${Object.keys(value).filter((k) => value[k] !== undefined).toSorted().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
      : JSON.stringify(value);

/** Equal hashes mean equal scores, so an unchanged resume and job need no new score row. */
export const inputHash = (input, engineVersion) =>
  createHash('sha256').update(canonical(sortInput(input)) + engineVersion).digest('hex');
