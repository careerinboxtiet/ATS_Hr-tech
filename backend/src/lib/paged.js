import { DEFAULT_TIMEZONE } from '#src/constants/index.js';

/** Runs a list query for one page and counts the whole list. */
export async function paged(query, { page, pageSize }) {
  const total = await query.clone().clearSelect().clearOrder().count({ n: '*' }).first();
  const rows = await query.limit(pageSize).offset((page - 1) * pageSize);
  return { rows, page, pageSize, total: Number(total.n) };
}
export const toPage = ({ rows, ...rest }, map) => ({ items: rows.map(map), ...rest });

/** "Contains", ignoring case. The text is a value, so % and _ mean nothing special. */
export const contains = (query, column, text) => query.whereRaw('position(lower(?) in lower(??)) > 0', [text, column]);

/** From the start of one day to the end of another, both optional, where the company is, or in India without one. @returns SQL and its values */
export function rangeSql(column, { from, to }, companyId) {
  const endOf = (day) => `app.closes_at(${day}, coalesce((select timezone from companies where id = ?), '${DEFAULT_TIMEZONE}'))`;
  return [
    ['true', from && `${column} >= ${endOf('?::date - 1')}`, to && `${column} < ${endOf('?::date')}`].filter(Boolean).join(' and '),
    [...(from ? [from, companyId ?? null] : []), ...(to ? [to, companyId ?? null] : [])],
  ];
}
export const within = (query, column, range, companyId) => query.whereRaw(...rangeSql(column, range, companyId));
