import { randomUUID } from 'node:crypto';
import { withTenant } from '#src/db/tenant.js';
import { normalize, prepareReference } from '#src/engine/index.js';
import { AppError, invalidFields, notFound } from '#src/lib/app-error.js';
import { paged, toPage } from '#src/lib/paged.js';
import * as audit from '#src/modules/audit/service.js';
import * as repository from './repository.js';

/** Company (or none) → its prepared skill list. Building it takes a while, so it is kept until the version changes. */
const prepared = new Map();
const MAX_KEPT = 50;

/** Skills, aliases, relations and titles this caller may see, ready for the engine. */
export async function getReference(trx, ctx) {
  const key = ctx.companyId ?? 'shared';
  const skillDbVersion = await repository.version(trx, ctx.companyId);
  const kept = prepared.get(key);
  if (kept?.skillDbVersion === skillDbVersion) return kept;
  const reference = prepareReference({ ...(await repository.loadReference(trx, ctx.companyId)), skillDbVersion });
  prepared.delete(key);
  prepared.set(key, reference);
  if (prepared.size > MAX_KEPT) prepared.delete(prepared.keys().next().value);
  return reference;
}

/** Words from skill lists that we do not know yet. They hold no personal data (08 §3.11) and no link to the resume. */
export const recordUnknownTerms = (companyId, terms) =>
  (terms.length ? withTenant({ role: 'system', companyId }, (trx) => repository.countUnknown(trx, companyId ?? null, terms)) : undefined);

export const currentVersion = (trx, companyId) => repository.version(trx, companyId);
/** True when every id is a skill this caller can use. */
export const allExist = async (trx, ids) => !ids.length || (await repository.countActive(trx, ids)) === ids.length;

const toSkill = (row) => ({ id: row.id, name: row.name, type: row.type, scope: row.company_id ? 'company' : 'shared', aliases: row.aliases, status: row.status });
/** The Platform Owner also sees which skills one skill proves, like Express for Node.js. */
async function withImplied(trx, ctx, skills) {
  if (ctx.companyId) return skills;
  const relations = await repository.relationsOf(trx, skills.map((s) => s.id));
  return skills.map((s) => ({ ...s, implies: relations.filter((r) => r.skill_id === s.id).map((r) => ({ id: r.id, name: r.name })) }));
}
const read = async (trx, ctx, id) => (await withImplied(trx, ctx, [toSkill(await repository.find(trx, ctx, id))]))[0];

export const list = (ctx, { q, ...filters }) =>
  withTenant(ctx, async (trx) => {
    const page = toPage(await paged(repository.search(trx, ctx, { ...filters, q: q && normalize(q) }), filters), toSkill);
    return { ...page, items: await withImplied(trx, ctx, page.items) };
  });

const NAME_TAKEN = 'This name is already used by another skill.';
const explainTaken = (field) => (err) => { throw err.code === '23505' ? invalidFields({ [field]: NAME_TAKEN }) : err; };
/** The skill's own name is one of the words it is found by. Each word once. */
function wordsOf(name, aliases) {
  const names = [name, ...aliases].map((alias) => ({ alias, normalized: normalize(alias) }));
  if (names.some((n) => !n.normalized)) throw invalidFields({ name: 'Use letters or numbers in the name.' });
  return names.filter((n, i) => names.findIndex((m) => m.normalized === n.normalized) === i);
}

async function insert(trx, ctx, { name, type, aliases = [] }, source) {
  const names = wordsOf(name, aliases);
  const known = await repository.findByWords(trx, ctx, [names[0].normalized]);
  if (known) return toSkill(known);
  const id = randomUUID();
  await repository.insertSkill(trx, ctx, { id, name, normalized: names[0].normalized, type, aliases: names, source });
  await audit.record(trx, ctx, { action: 'skill.added', entityType: 'skill', entityId: id, after: { name, type } });
  return read(trx, ctx, id);
}
/**
 * Adds a skill for this company only (HR-01.3), or for everyone when the Platform Owner does it (PO-03.1).
 * A skill we already know under these words is returned as it is.
 */
export const add = (ctx, input) => withTenant(ctx, (trx) => insert(trx, ctx, input, ctx.companyId ? 'company' : 'own')).catch(explainTaken('name'));

/** The caller's own skill, locked. Shared ones belong to every company, so a company only reads them (SA-04.1). */
async function requireOwn(trx, ctx, id) {
  if (await repository.lock(trx, ctx, id)) return repository.find(trx, ctx, id);
  if (await repository.find(trx, ctx, id)) throw new AppError('NOT_ALLOWED', 'This skill is shared by all companies, so it cannot be changed here.');
  throw notFound();
}

export const update = (ctx, id, input) =>
  withTenant(ctx, async (trx) => {
    const skill = await requireOwn(trx, ctx, id);
    const next = { name: input.name ?? skill.name, type: input.type ?? skill.type };
    const words = wordsOf(next.name, input.aliases ?? skill.aliases);
    await repository.update(trx, ctx, id, { ...next, normalized_name: words[0].normalized });
    await repository.replaceAliases(trx, ctx, id, words);
    if ((await repository.countAliases(trx, ctx, id)) !== words.length) throw invalidFields({ aliases: NAME_TAKEN });
    if (input.relations) await setRelations(trx, ctx, id, input.relations.map((r) => r.relatedSkillId));
    await audit.record(trx, ctx, { action: 'skill.updated', entityType: 'skill', entityId: id, before: { name: skill.name, type: skill.type, aliases: skill.aliases }, after: { ...next, aliases: words.slice(1).map((w) => w.alias) } });
    return read(trx, ctx, id);
  }).catch(explainTaken('name'));

async function setRelations(trx, ctx, id, relatedIds) {
  const wanted = [...new Set(relatedIds)];
  if (wanted.includes(id)) throw invalidFields({ relations: 'A skill cannot prove itself.' });
  for (const related of wanted) if (!await repository.find(trx, ctx, related)) throw invalidFields({ relations: 'One of these skills is no longer in the list.' });
  await repository.replaceRelations(trx, id, wanted);
}

export const usage = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    if (!await repository.find(trx, ctx, id)) throw notFound();
    if (!ctx.companyId) return await repository.usageEverywhere(trx, id) ?? { companies: 0, campaigns: 0 };
    return { campaigns: await repository.usage(trx, ctx, id) };
  });

/** Two names for one skill become one. Scores stay as they are until someone scores again (SA-04.4). @returns the skill that is kept */
export const merge = (ctx, id, { intoSkillId }) =>
  withTenant(ctx, async (trx) => {
    const skill = await requireOwn(trx, ctx, id);
    const into = intoSkillId !== id && await repository.find(trx, ctx, intoSkillId);
    if (!into) throw invalidFields({ intoSkillId: 'Choose another skill to keep.' });
    await repository.merge(trx, ctx, id, intoSkillId);
    if (!ctx.companyId) await repository.followMerge(trx, id, intoSkillId);
    await audit.record(trx, ctx, { action: 'skill.merged', entityType: 'skill', entityId: id, before: { name: skill.name }, after: { intoSkillId, name: into.name } });
    return read(trx, ctx, intoSkillId);
  });

const toTerm = (t) => ({ id: t.id, term: t.term, timesSeen: t.times_seen, companies: t.companies, lastSeenAt: t.last_seen_at, status: t.status });
export const listTerms = (ctx, filters) => withTenant(ctx, async (trx) => toPage(await paged(repository.listTerms(trx, filters), filters), toTerm));

/** The Platform Owner decides what a word from resumes is: a skill, another name for one, or nothing (PO-03.2). */
export const resolveTerm = (ctx, id, { action, type, name, skillId }) =>
  withTenant(ctx, async (trx) => {
    const found = await repository.lockTerm(trx, id);
    if (!found) throw notFound();
    if (found.status !== 'new') throw new AppError('ALREADY_HANDLED', 'This word has already been handled.');
    let skill = null;
    if (action === 'add_skill') skill = await insert(trx, ctx, { name: name ?? found.term, type, aliases: [found.term] }, 'unknown_term');
    if (action === 'add_alias') {
      const known = await requireOwn(trx, ctx, skillId);
      const words = wordsOf(known.name, [...known.aliases, found.term]);
      await repository.replaceAliases(trx, ctx, skillId, words);
      if ((await repository.countAliases(trx, ctx, skillId)) !== words.length) throw invalidFields({ skillId: NAME_TAKEN });
      await audit.record(trx, ctx, { action: 'skill.updated', entityType: 'skill', entityId: skillId, before: { aliases: known.aliases }, after: { aliases: words.slice(1).map((w) => w.alias) } });
      skill = await read(trx, ctx, skillId);
    }
    await repository.setTerm(trx, found.term, skill ? 'added' : 'ignored', skill?.id);
    return { id, term: found.term, status: skill ? 'added' : 'ignored', skill };
  }).catch(explainTaken('name'));
