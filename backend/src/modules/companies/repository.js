export const insert = (trx, { id, name, slug, timezone }) => trx('companies').insert({ id, name, slug, timezone });

const companies = (trx) =>
  trx('companies as c').join('public_api.po_company_counts as n', 'n.company_id', 'c.id').select('n.campaigns', 'n.applicants', 'c.id', 'c.name', 'c.slug', 'c.status', 'c.timezone', 'c.created_at',
    trx.raw('(select count(*)::int from company_members m where m.company_id = c.id) as users'));

export const list = (trx, { status, q }) =>
  companies(trx)
    .modify((query) => {
      if (status) query.where('c.status', status);
      if (q) query.whereRaw('position(lower(?) in lower(c.name)) > 0', [q]);
    })
    .orderBy('c.name');

export const lock = (trx, id) => trx('companies').where({ id }).forUpdate().first('id', 'name', 'timezone', 'status');
export const update = (trx, id, changes) => trx('companies').where({ id }).update(changes);
export const staffOf = (trx, id) => trx('company_members').where({ company_id: id }).orderBy('user_id').pluck('user_id');

export const find = (trx, id) => companies(trx).where('c.id', id).first();
