import { loadReferenceData } from '../../seeds/data/load.js';
import { prepareReference } from '#src/engine/index.js';

/** The shared skills and titles without a database. Ids are names, so tests read well. */
const { skills, relations, titles } = loadReferenceData();
export const refData = {
  skills: skills.map((s) => ({ id: s.name, name: s.name, type: s.type })),
  aliases: skills.flatMap((s) => s.aliases.map((a) => ({ ...a, skillId: s.name }))),
  relations: relations.map(([from, to]) => ({ skillId: from, impliesSkillId: to })),
  titles: titles.map((t) => ({ id: t.name, ...t })),
  skillDbVersion: '1.0',
};
export const reference = prepareReference(refData);
export const AS_OF = '2026-12-22';
