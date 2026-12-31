import { z } from 'zod';
import { RETENTION_MAX, SMTP_PORTS } from '#src/constants/index.js';
import { email } from '#src/modules/auth/schemas.js';
import { weights } from '#src/modules/campaigns/schemas.js';

const smtp = z.strictObject({
  host: z.string('Enter the server.').trim().toLowerCase().regex(/^[a-z0-9.:-]{1,253}$/, 'Enter a server name, like smtp.example.com.'),
  port: z.coerce.number().refine((p) => SMTP_PORTS.includes(p), `Use port ${SMTP_PORTS.join(', ').replace(/, (\d+)$/, ' or $1')}.`),
  user: z.string().trim().max(254, 'This is too long.').default(''), password: z.string().max(500, 'This is too long.').optional(), from: email,
});
const MONTHS = `Use 1 to ${RETENTION_MAX} months.`;
const months = z.coerce.number(MONTHS).int(MONTHS).min(1, MONTHS).max(RETENTION_MAX, MONTHS);
export const retentionPreview = { query: z.strictObject({ months }) };
export const update = { body: z.strictObject({ defaultWeights: weights.optional(), retentionMonths: months.optional(), smtp: smtp.nullable().optional() }).refine((v) => Object.keys(v).length, 'Nothing to change.') };
export const testSmtp = { body: z.strictObject({ to: email }) };
