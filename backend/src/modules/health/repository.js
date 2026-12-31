export const queueReady = async (trx) => (await trx.raw('select 1 from pgboss.version')).rowCount === 1;

export const beat = (trx) =>
  trx.raw(`insert into settings (setting_key) values ('worker_heartbeat')
           on conflict (coalesce(company_id, '00000000-0000-0000-0000-000000000000'), setting_key)
           do update set updated_at = now()`);

export const workerAlive = async (trx) =>
  Boolean(await trx('settings').where({ setting_key: 'worker_heartbeat' }).whereNull('company_id')
    .whereRaw("updated_at > now() - interval '3 minutes'").first('id'));
