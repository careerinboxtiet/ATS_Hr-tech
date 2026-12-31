import { randomUUID } from 'node:crypto';

/** Saves a score with its parts and evidence. `owner` is { company_id } or { owner_user_id }. */
export async function insert(trx, { owner, link, parseId, score, inputHash }) {
  const id = randomUUID();
  await trx('scores').insert({
    id, ...owner, ...link, parse_id: parseId, type: score.type, total: score.total, input_hash: inputHash, as_of_date: score.asOfDate,
    parser_version: score.versions.parser, engine_version: score.versions.engine, skill_db_version: score.versions.skillDb,
    missing_required: JSON.stringify(score.missingRequired), tips: JSON.stringify(score.tips), hard_skill_points: score.parts.find((p) => p.key === 'hard_skills')?.points ?? null,
  });
  const parts = score.parts.map((p, ordinal) => ({ id: randomUUID(), ordinal, ...p }));
  await trx('score_parts').insert(parts.map((p) => ({
    id: p.id, score_id: id, ...owner, part_key: p.key, weight: p.weight, was_used: p.used, not_used_reason: p.notUsedReason ?? null,
    raw_points: p.ratio.got, raw_max: p.ratio.of, points: p.points, max_points: p.max, ordinal: p.ordinal })));
  const evidence = parts.flatMap((p) => p.evidence?.map(({ skillId, reason, credit, points, locations = [], ...detail }, ordinal) => ({
    score_part_id: p.id, ...owner, skill_id: skillId ?? null, reason_key: reason, credit: credit ?? null, points: points ?? null, ordinal,
    start_offset: locations[0]?.start ?? null, end_offset: locations[0]?.end ?? null, detail: JSON.stringify({ ...detail, locations }) })) ?? []);
  if (evidence.length) await trx.batchInsert('score_evidence', evidence, 200);
  return id;
}

/** The complete stored scores for a check or an application, in the engine's own shape (06 §3.5). */
export async function find(trx, where) {
  const scores = await trx('scores').where(where).select('*', trx.raw('as_of_date::text as as_of'));
  if (!scores.length) return {};
  const parts = await trx('score_parts').whereIn('score_id', scores.map((s) => s.id)).orderBy('ordinal');
  const evidence = await trx('score_evidence').whereIn('score_part_id', parts.map((p) => p.id)).orderBy('ordinal');
  return Object.fromEntries(scores.map((s) => [s.type, {
    id: s.id, type: s.type, total: s.total, asOfDate: s.as_of, campaignVersionId: s.campaign_version_id, inputHash: s.input_hash,
    versions: { parser: s.parser_version, engine: s.engine_version, skillDb: s.skill_db_version }, missingRequired: s.missing_required, tips: s.tips,
    parts: parts.filter((p) => p.score_id === s.id).map((p) => ({
      key: p.part_key, used: p.was_used, weight: Number(p.weight), points: Number(p.points), max: Number(p.max_points), ratio: { got: Number(p.raw_points), of: Number(p.raw_max) },
      ...(p.not_used_reason && { notUsedReason: p.not_used_reason }),
      evidence: evidence.filter((e) => e.score_part_id === p.id).map((e) => ({
        ...(e.skill_id && { skillId: e.skill_id }), reason: e.reason_key, credit: e.credit === null ? null : Number(e.credit), points: e.points === null ? null : Number(e.points), ...e.detail })),
    })),
  }]));
}

export const listCurrent = (trx, applicationId) => trx('scores').where({ application_id: applicationId, is_current: true }).select('type', 'input_hash', 'campaign_version_id');
export const retire = (trx, applicationId, types) => trx('scores').where({ application_id: applicationId, is_current: true }).whereIn('type', types).update({ is_current: false });
