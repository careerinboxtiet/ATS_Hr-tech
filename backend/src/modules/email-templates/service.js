import { EDITABLE_TEMPLATES, TEMPLATE_FIELDS } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { COMPANY_TEMPLATES, unknownFields } from '#src/email/templates.js';
import { invalidFields } from '#src/lib/app-error.js';
import * as audit from '#src/modules/audit/service.js';
import * as repository from './repository.js';

/** The company's own text, or the default one. */
export const textOf = async (trx, ctx, key) => (await repository.find(trx, ctx, key)) ?? COMPANY_TEMPLATES[key];

/** Refuses `{{salary}}`: a field we cannot fill would reach the candidate as a gap (HR-10.3). */
export function checkFields(texts) {
  for (const [field, text] of Object.entries(texts)) {
    const [wrong] = unknownFields(text ?? '');
    if (wrong !== undefined) throw invalidFields({ [field]: `There is no field called ${wrong || '{{ }}'}.` });
  }
}

const read = async (trx, ctx, key) => {
  const own = await repository.find(trx, ctx, key);
  return { key, ...(own ?? COMPANY_TEMPLATES[key]), isDefault: !own, allowedFields: TEMPLATE_FIELDS };
};

export const list = (ctx) =>
  withTenant(ctx, async (trx) => {
    const own = new Map((await repository.list(trx, ctx)).map((t) => [t.template_key, t]));
    return EDITABLE_TEMPLATES.map((key) => ({ key, subject: (own.get(key) ?? COMPANY_TEMPLATES[key]).subject, isDefault: !own.has(key) }));
  });
export const get = (ctx, key) => withTenant(ctx, (trx) => read(trx, ctx, key));

export const update = (ctx, key, input) => {
  checkFields(input);
  return withTenant(ctx, async (trx) => {
    await repository.save(trx, ctx, key, input);
    await audit.record(trx, ctx, { action: 'template.updated', entityType: 'email_template', after: { key } });
    return read(trx, ctx, key);
  });
};

export const reset = (ctx, key) =>
  withTenant(ctx, async (trx) => {
    if (await repository.remove(trx, ctx, key)) await audit.record(trx, ctx, { action: 'template.reset', entityType: 'email_template', after: { key } });
  });
