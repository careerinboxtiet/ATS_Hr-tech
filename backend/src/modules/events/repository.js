export const send = (trx, payloads) => trx.raw(`select pg_notify('app_events', p) from unnest(?::text[]) p`, [payloads]);
