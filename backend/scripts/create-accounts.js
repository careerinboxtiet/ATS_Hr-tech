// Creates the company and staff accounts named by the SEED_ settings in .env, or sets their passwords again.
// Usage: npm run create-accounts
import knexFactory from 'knex';
import { hashPassword } from '#src/lib/password.js';
import { slugOf } from '#src/lib/slug.js';

const env = process.env;
const company = env.SEED_COMPANY_NAME?.trim();
const accounts = [['SEED_SUPERADMIN', 'superadmin'], ['SEED_SUPERADMIN2', 'superadmin'], ['SEED_HR', 'hr']]
  .map(([key, role]) => ({ role, email: env[`${key}_EMAIL`]?.trim().toLowerCase(), password: env[`${key}_PASSWORD`] }))
  .filter((a) => a.email && a.password);
if (!company || !accounts.length) {
  console.error('Set SEED_COMPANY_NAME and at least one SEED_..._EMAIL and SEED_..._PASSWORD in .env.');
  process.exit(1);
}
const slug = slugOf(company);
const nameOf = (email) => email.split('@')[0].replace(/[._-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

const knex = knexFactory({ client: 'pg', connection: env.DATABASE_MIGRATION_URL });
try {
  await knex.transaction(async (trx) => {
    await trx('companies').insert({ slug, name: company }).onConflict('slug').ignore();
    const { id: company_id } = await trx('companies').where({ slug }).first('id');
    for (const { email, password, role } of accounts) {
      const password_hash = await hashPassword(password);
      const [{ id: user_id }] = await trx('users')
        .insert({ email, full_name: nameOf(email), password_hash, email_verified_at: trx.fn.now() })
        .onConflict(trx.raw('(lower(email))')).merge(['password_hash']).returning('id');
      await trx('company_members').insert({ company_id, user_id, role, status: 'active' }).onConflict('user_id').ignore();
      // Someone who already belongs elsewhere is not moved, and nothing is saved.
      const member = await trx('company_members').where({ user_id }).first('company_id', 'role', 'status');
      if (member.company_id !== company_id || member.role !== role || member.status !== 'active') throw new Error(`${email} already has an account with another company, role or status.`);
    }
  });
  console.log(`${company}:\n${accounts.map((a) => `  ${a.email} (${a.role})`).join('\n')}`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await knex.destroy();
}
