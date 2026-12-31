export const consents = (trx, userId) =>
  trx('consents as k').leftJoin('public_api.my_applications as a', 'a.id', 'k.application_id').where('k.user_id', userId).orderBy('k.given_at', 'desc')
    .select('k.id', 'k.purpose', 'k.notice_version', 'k.given_at', 'k.withdrawn_at', 'k.application_id', 'a.company_name', 'a.job_title', 'a.stage');
export const closeAccount = (trx) => trx.raw('select * from app.close_my_account()').then((r) => r.rows[0]);
