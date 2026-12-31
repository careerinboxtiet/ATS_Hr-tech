import { ENGINE_VERSION, buildScoreInput, inputHash, scoreJdMatch, scoreQuality } from '#src/engine/index.js';
import * as repository from './repository.js';

/** Scores a parse, with a job or without one. Pure calculation: nothing is saved. */
export function calculate(parse, job, reference, asOfDate) {
  const input = buildScoreInput(parse, job, reference, asOfDate);
  return { score: job ? scoreJdMatch(input) : scoreQuality(input), inputHash: inputHash(input, ENGINE_VERSION) };
}

export const save = (trx, target, { score, inputHash: hash }) => repository.insert(trx, { ...target, score, inputHash: hash });

/**
 * Saves the scores that changed and marks the ones they replace. The rules version counts too: with the same input but
 * newer rules, the old row would keep saying "Older rules". @returns the saved scores
 */
export async function saveCurrent(trx, target, calculated) {
  const { application_id: applicationId, campaign_version_id: versionId } = target.link;
  const current = await repository.listCurrent(trx, applicationId);
  const changed = calculated.filter(({ score, inputHash: hash }) => !current.some((c) => c.type === score.type && c.input_hash === hash && c.campaign_version_id === versionId));
  if (changed.length) await repository.retire(trx, applicationId, changed.map((c) => c.score.type));
  for (const one of changed) await save(trx, target, one);
  return changed.map((c) => c.score);
}

const publicShape = (score) => { if (!score) return null; const { inputHash: _, campaignVersionId, ...rest } = score; return rest; };
/** @returns {{ jdMatch: object | null, quality: object | null }} */
export async function read(trx, where) {
  const { jd_match, quality } = await repository.find(trx, where);
  return { jdMatch: publicShape(jd_match), quality: publicShape(quality) };
}
export const readCurrent = (trx, applicationId) => read(trx, { application_id: applicationId, is_current: true });

const STATE = { missing: 'missing', listed_only: 'listed_only', implied: 'implied' };
/** One row per skill the job asks for: proven in work, only listed, implied by another skill, or missing (HR-05.3). */
export const skillsTable = (jdMatch) => (jdMatch?.parts ?? []).filter((p) => p.key === 'hard_skills' || p.key === 'soft_skills').flatMap((p) => p.evidence)
  .map((e) => ({ skillId: e.skillId, name: e.name, importance: e.importance, state: STATE[e.reason] ?? 'proven', ...(e.impliedBy && { impliedBy: e.impliedBy }), locations: e.locations }));
