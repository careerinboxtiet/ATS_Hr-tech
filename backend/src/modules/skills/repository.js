/** Shared version and the company's own, as "12.3". */
export async function version(trx, companyId) {
  const shared = await trx('settings').whereNull('company_id').where({ setting_key: 'skill_db_version' }).first('value');
  const own = companyId && await trx('companies').where({ id: companyId }).first('skill_version');
  return `${shared.value.value}.${own?.skill_version ?? 0}`;
}

/** Shared rows and those of one company, or shared ones only. Row-level security gives the Platform Owner every company's. */
const inScope = (companyId, column = 'company_id') => (q) => { q.whereNull(column); if (companyId) q.orWhere(column, companyId); };

/** Company rows first, so they win. */
export async function loadReference(trx, companyId) {
  const order = (q, id) => q.where(inScope(companyId)).orderByRaw('company_id is null').orderBy(id);
  const skills = await order(trx('skills').where({ status: 'active' }).select('id', 'name', 'type'), 'id');
  const aliases = await order(trx('skill_aliases').select('skill_id', 'normalized_alias', 'allow_fuzzy', 'needs_context'), 'id');
  const relations = await trx('skill_relations').select('skill_id', 'related_skill_id').orderBy('id');
  const titles = await order(trx('job_titles').select('id', 'name', 'normalized_name', 'aliases', 'family'), 'id');
  return {
    skills,
    aliases: aliases.map((a) => ({ skillId: a.skill_id, normalized: a.normalized_alias, allowFuzzy: a.allow_fuzzy, needsContext: a.needs_context })),
    relations: relations.map((r) => ({ skillId: r.skill_id, impliesSkillId: r.related_skill_id })),
    titles: titles.map((t) => ({ id: t.id, name: t.name, normalized: t.normalized_name, aliases: t.aliases, family: t.family })),
  };
}

export const countUnknown = (trx, companyId, terms) =>
  trx.raw(`insert into unknown_terms (company_id, term) select ?::uuid, unnest(?::text[])
           on conflict (coalesce(company_id, '00000000-0000-0000-0000-000000000000'), term)
           do update set times_seen = unknown_terms.times_seen + 1, last_seen_at = now()`, [companyId, terms]);

/** Other names of the skill in the outer query. A company's own word for a shared skill is nobody else's, the Platform Owner included. */
const aliases = (trx, ctx) => trx('skill_aliases as a').whereRaw('a.skill_id = s.id').where(inScope(ctx.companyId, 'a.company_id'));
const visible = (trx, ctx) => trx('skills as s').where('s.status', 'active').where(inScope(ctx.companyId, 's.company_id')).select('s.id', 's.name', 's.type', 's.status', 's.company_id',
  trx.raw('array(?) as aliases', [aliases(trx, ctx).whereRaw('a.normalized_alias <> s.normalized_name').orderBy('a.alias').select('a.alias')]));

/** Best match first: the same words, then names that start with them, then the rest by name. */
export const search = (trx, ctx, { q, type, scope }) => visible(trx, ctx).modify((query) => {
  if (type) query.where('s.type', type);
  if (scope === 'company') query.where('s.company_id', ctx.companyId);
  if (scope === 'shared') query.whereNull('s.company_id');
  if (!q) { query.orderBy('s.name'); return; }
  query.where((w) => w.whereRaw('position(? in s.normalized_name) > 0', [q])
    .orWhereExists(aliases(trx, ctx).whereRaw('position(? in a.normalized_alias) > 0', [q])))
    .orderByRaw('exists (?) desc, starts_with(s.normalized_name, ?) desc, s.name', [aliases(trx, ctx).where('a.normalized_alias', q).select(trx.raw('1')), q]);
});

export const find = (trx, ctx, id) => visible(trx, ctx).where('s.id', id).first();
/** A company's own meaning of a word wins over the shared one, as in matching. */
export const findByWords = (trx, ctx, words) =>
  visible(trx, ctx).whereExists(aliases(trx, ctx).whereIn('a.normalized_alias', words)).orderByRaw('s.company_id is null').first();
export const countActive = (trx, ids) => trx('skills').whereIn('id', ids).where({ status: 'active' }).count({ n: '*' }).first().then((r) => Number(r.n));

const inOrder = (query) => query.orderBy('title').select('id', 'title', 'status');
/** Campaigns whose current rules ask for this skill, also under the name of one that was merged into it. */
export const usage = (trx, ctx, id) =>
  inOrder(trx('campaigns').where({ company_id: ctx.companyId }).whereIn('current_version_id', trx('campaign_skills as cs').join('skills as s', 's.id', 'cs.skill_id').whereRaw('coalesce(s.merged_into_id, s.id) = ?', [id]).select('cs.version_id')));

/** The same over all companies, as numbers. */
export const usageEverywhere = (trx, id) => trx('public_api.po_skill_usage').where({ skill_id: id }).first('companies', 'campaigns');

// `company_id: ctx.companyId` means the caller's own skills: a company's, or the shared ones for the Platform Owner, who has no company.
export const lock = (trx, ctx, id) => trx('skills').where({ id, company_id: ctx.companyId, status: 'active' }).forUpdate().first('id');
export const update = (trx, ctx, id, changes) => trx('skills').where({ id, company_id: ctx.companyId }).update(changes);
export async function replaceAliases(trx, ctx, id, aliases) {
  await trx('skill_aliases').where({ skill_id: id, company_id: ctx.companyId }).whereNotIn('normalized_alias', aliases.map((a) => a.normalized)).del();
  await trx('skill_aliases').insert(aliases.map((a) => ({ skill_id: id, company_id: ctx.companyId, alias: a.alias, normalized_alias: a.normalized })))
    // Its own words may stay. A word of another skill is a clash, and the caller explains it.
    .onConflict(trx.raw(`(coalesce(company_id, '00000000-0000-0000-0000-000000000000'), normalized_alias)`)).merge(['alias']).whereRaw('skill_aliases.skill_id = excluded.skill_id');
}
export const countAliases = (trx, ctx, id) => trx('skill_aliases').where({ skill_id: id, company_id: ctx.companyId }).count({ n: '*' }).first().then((r) => Number(r.n));
/** Skills merged into the old one earlier follow it, so there is never more than one step to the skill in use. */
export async function merge(trx, ctx, id, intoId) {
  await trx('skill_aliases').where({ skill_id: id, company_id: ctx.companyId }).update({ skill_id: intoId });
  await trx('skills').where({ company_id: ctx.companyId }).where((q) => q.where({ id }).orWhere({ merged_into_id: id })).update({ status: 'merged', merged_into_id: intoId });
}


export const relationsOf = (trx, ids) =>
  trx('skill_relations as r').join('skills as s', 's.id', 'r.related_skill_id').whereIn('r.skill_id', ids).orderBy('s.name').select('r.skill_id', 's.id', 's.name');
export async function replaceRelations(trx, id, relatedIds) {
  await trx('skill_relations').where({ skill_id: id }).whereNotIn('related_skill_id', relatedIds).del();
  if (relatedIds.length) await trx('skill_relations').insert(relatedIds.map((related) => ({ skill_id: id, related_skill_id: related, relation: 'implies' }))).onConflict().ignore();
}
/** What pointed at the old shared skill, in every company, points at the one that is kept. */
export async function followMerge(trx, id, intoId) {
  await trx.raw('select app.follow_merge(?, ?)', [id, intoId]);
  await trx.raw(`insert into skill_relations (skill_id, related_skill_id, relation)
    select distinct replace(skill_id::text, :id, :into)::uuid, replace(related_skill_id::text, :id, :into)::uuid, relation from skill_relations
    where :id::uuid in (skill_id, related_skill_id) and :into::uuid not in (skill_id, related_skill_id) on conflict do nothing`, { id, into: intoId });
  await trx('skill_relations').where({ skill_id: id }).orWhere({ related_skill_id: id }).del();
}

export async function insertSkill(trx, ctx, { id, name, normalized, type, aliases, source }) {
  await trx('skills').insert({ id, company_id: ctx.companyId, name, normalized_name: normalized, type, source });
  await trx('skill_aliases').insert(aliases.map((a) => ({ skill_id: id, company_id: ctx.companyId, alias: a.alias, normalized_alias: a.normalized })));
}

/** One row per word, however many companies met it (G-17). */
export const listTerms = (trx, { status }) =>
  trx.from(trx('unknown_terms').groupBy('term').select(trx.raw(`(array_agg(id order by created_at, id))[1] as id, term, sum(times_seen)::int as times_seen, count(company_id)::int as companies, max(last_seen_at) as last_seen_at,
    case when bool_or(status = 'new') then 'new' else min(status) end as status`)).as('t'))
    .modify((q) => { if (status) q.where('t.status', status); }).orderBy([{ column: 'times_seen', order: 'desc' }, 'term']).select('*');
export const lockTerm = async (trx, id) => {
  const found = await trx('unknown_terms').where({ id }).first('term');
  if (!found) return null;
  const rows = await trx('unknown_terms').where({ term: found.term }).forUpdate().select('status');
  return { term: found.term, status: rows.some((r) => r.status === 'new') ? 'new' : rows[0].status };
};
export const setTerm = (trx, term, status, skillId = null) => trx('unknown_terms').where({ term }).update({ status, resolved_skill_id: skillId });
