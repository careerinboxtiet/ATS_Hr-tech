import { knex } from './knex.js';

/**
 * The only way to reach the database. Opens a transaction and tells PostgreSQL who is asking,
 * so row-level security can filter every row (lock 2).
 * @param {{ userId?: string, companyId?: string, role?: string }} ctx
 * @param {(trx: import('knex').Knex.Transaction) => Promise<any>} fn
 */
export function withTenant(ctx, fn) {
  return knex.transaction(async (trx) => {
    // `true` keeps the values inside this transaction. Connections are pooled, so never session-wide.
    await trx.raw(
      `select set_config('app.user_id', ?, true), set_config('app.company_id', ?, true), set_config('app.role', ?, true)`,
      [ctx.userId ?? '', ctx.companyId ?? '', ctx.role ?? ''],
    );
    return fn(trx);
  });
}

/**
 * Lock 1: every company query passes through here. The test-only switch removes it, to prove that
 * row-level security still holds on its own (AC-X-2).
 */
export function inCompany(query, ctx, column = 'company_id') {
  if (process.env.NODE_ENV === 'test' && process.env.REPO_DROP_COMPANY_FILTER === '1') return query;
  return query.where(column, ctx.companyId);
}
