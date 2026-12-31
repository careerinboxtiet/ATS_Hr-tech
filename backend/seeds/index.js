// Safe to run again: every insert skips rows that exist. Connects as ats_owner.
import knexFactory from 'knex';
import { NOTICE_VERSION } from '#src/constants/index.js';
import { hashPassword } from '#src/lib/password.js';
import { loadReferenceData } from './data/load.js';

const DEV_PASSWORD = 'password-for-dev';

/** Test personas from 02 §0. */
const COMPANIES = {
  acme: { name: 'Acme', people: [['sanjay@acme.test', 'Sanjay Gupta', 'superadmin'], ['meera@acme.test', 'Meera Iyer', 'head_hr'],
    ['asha@acme.test', 'Asha Rao', 'hr'], ['ravi@acme.test', 'Ravi Kumar', 'hr']] },
  beta: { name: 'Beta', people: [['nikhil@beta.test', 'Nikhil Shah', 'hr'], ['divya@beta.test', 'Divya Nair', 'superadmin']] },
};
const CANDIDATES = [['rahul@example.com', 'Rahul Verma'], ['priya@example.com', 'Priya Sharma'],
  // These apply in seeds/demo.js.
  ['rahul.docx@example.com', 'Rahul Verma'], ...['meena', 'farah', 'arjun', 'tenzin', 'pooja', 'divya', 'kavita', 'ananya', 'sneha'].map((n) => [`${n}@example.com`, n[0].toUpperCase() + n.slice(1)])];

const settings = {
  notice_version: { value: NOTICE_VERSION },
  skill_db_version: { value: 1 },
  default_weights: { hard_skills: 40, job_title: 15, experience: 15, education: 10, soft_skills: 10, keywords: 10 },
};

const knex = knexFactory({ client: 'pg', connection: process.env.DATABASE_MIGRATION_URL });

/** Adds what is missing. Skills that the Platform Owner changed since are left alone. */
async function seedReferenceData(trx) {
  const { skills, relations, titles } = loadReferenceData();
  const add = (table, rows) => trx(table).insert(rows).onConflict().ignore();
  await add('skills', skills.map((s) => ({ name: s.name, normalized_name: s.normalized, type: s.type, source: 'own' })));
  const idOf = new Map((await trx('skills').whereNull('company_id').where({ status: 'active' }).select('id', 'normalized_name')).map((r) => [r.normalized_name, r.id]));
  const known = new Map(skills.map((s) => [s.name, idOf.get(s.normalized)]));
  await add('skill_aliases', skills.flatMap((s) => (known.get(s.name) ? s.aliases.map((a) => (
    { skill_id: known.get(s.name), alias: a.alias, normalized_alias: a.normalized, allow_fuzzy: a.allowFuzzy, needs_context: a.needsContext })) : [])));
  await add('skill_relations', relations.filter((pair) => pair.every((n) => known.get(n))).map(([from, to]) => ({ skill_id: known.get(from), related_skill_id: known.get(to), relation: 'implies' })));
  await add('job_titles', titles.map((t) => ({ name: t.name, normalized_name: t.normalized, aliases: JSON.stringify(t.aliases), family: t.family })));
}

async function addUser(trx, email, fields) {
  await trx('users').insert({ email, email_verified_at: trx.fn.now(), ...fields }).onConflict(trx.raw('(lower(email))')).ignore();
  return (await trx('users').where({ email }).first('id')).id;
}

try {
  await knex.transaction(async (trx) => {
    for (const [setting_key, value] of Object.entries(settings)) {
      await trx('settings').insert({ setting_key, value }).onConflict().ignore();
    }
    await seedReferenceData(trx);
    if (process.env.NODE_ENV !== 'development') return;

    const password_hash = await hashPassword(DEV_PASSWORD);
    await addUser(trx, 'pooja@platform.test', { full_name: 'Pooja Menon', password_hash, is_platform_owner: true });
    for (const [slug, { name, people }] of Object.entries(COMPANIES)) {
      await trx('companies').insert({ slug, name }).onConflict('slug').ignore();
      const { id: company_id } = await trx('companies').where({ slug }).first('id');
      for (const [email, full_name, role] of people) {
        const user_id = await addUser(trx, email, { full_name, password_hash });
        await trx('company_members').insert({ company_id, user_id, role, status: 'active' }).onConflict('user_id').ignore();
      }
    }
    for (const [email, full_name] of CANDIDATES) {
      const user_id = await addUser(trx, email, { password_hash });
      await trx('candidate_profiles').insert({ user_id, full_name }).onConflict('user_id').ignore();
    }
    const emails = ['pooja@platform.test', ...Object.values(COMPANIES).flatMap((c) => c.people.map((p) => p[0])), ...CANDIDATES.map((c) => c[0])];
    console.log(`Dev accounts, password "${DEV_PASSWORD}":\n  ${emails.join('\n  ')}`);
  });
} finally {
  await knex.destroy();
}
