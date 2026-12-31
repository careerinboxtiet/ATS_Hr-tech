// Used by the knex CLI only. Migrations run as ats_owner, never as the app's own role.
export default {
  client: 'pg',
  connection: process.env.DATABASE_MIGRATION_URL,
  migrations: { directory: './migrations', loadExtensions: ['.js'] },
};
