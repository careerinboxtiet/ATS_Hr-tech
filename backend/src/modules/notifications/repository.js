export const insert = (trx, rows) => trx('notifications').insert(rows);

const mine = (trx, ctx) => trx('notifications').where({ user_id: ctx.userId });
export const list = (trx, ctx, { unread }) => mine(trx, ctx).modify((q) => { if (unread) q.whereNull('read_at'); }).orderBy([{ column: 'created_at', order: 'desc' }, 'id']).select('*');
export const markRead = (trx, ctx, ids) => mine(trx, ctx).whereNull('read_at').modify((q) => { if (ids) q.whereIn('id', ids); }).update({ read_at: trx.fn.now() });
