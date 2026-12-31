// Creates a Platform Owner and prints a one-hour link to set the password.
// Usage: npm run create-owner -- owner@example.com "Full Name"
import { createHash, randomBytes } from 'node:crypto';
import knexFactory from 'knex';

const [email, fullName] = process.argv.slice(2);
if (!email?.includes('@') || !fullName) {
  console.error('Usage: npm run create-owner -- owner@example.com "Full Name"');
  process.exit(1);
}
const knex = knexFactory({ client: 'pg', connection: process.env.DATABASE_MIGRATION_URL });
try {
  const token = randomBytes(32).toString('base64url');
  await knex.transaction(async (trx) => {
    const [user] = await trx('users')
      .insert({ email: email.trim().toLowerCase(), full_name: fullName, is_platform_owner: true }).returning('id');
    await trx('user_tokens').insert({
      user_id: user.id, purpose: 'reset_password',
      token_hash: createHash('sha256').update(token).digest('hex'),
      expires_at: trx.raw("now() + interval '1 hour'"),
    });
  });
  console.log(`Set the password here within an hour:\n${process.env.APP_URL}/reset-password?token=${token}`);
} catch (err) {
  console.error(err.code === '23505' ? 'That email already has an account.' : err.message);
  process.exitCode = 1;
} finally {
  await knex.destroy();
}
