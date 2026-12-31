import { z } from 'zod';

const key32 = z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64');
const port = z.coerce.number().int().min(1).max(65535);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_URL: z.url().transform((v) => new URL(v).origin),
  API_PORT: port.default(3000),
  DATABASE_URL: z.string().startsWith('postgres'),
  /** Only the worker needs it. The API runs without. */
  DATABASE_PURGE_URL: z.string().startsWith('postgres').optional(),
  FIELD_ENCRYPTION_KEYS: z.string().transform((list, ctx) =>
    list.split(',').map((entry) => {
      const [id, value] = entry.trim().split(/:(.*)/s);
      if (!/^\w+$/.test(id) || !key32.safeParse(value).success) {
        ctx.addIssue({ code: 'custom', message: 'must look like k1:<base64 32 bytes>,k0:<...>' });
        return z.NEVER;
      }
      return { id, key: Buffer.from(value, 'base64') };
    })),
  EMAIL_HASH_KEY: key32,
  SESSION_SECRET: key32,
  STORAGE_PATH: z.string().min(1).default('./storage'),

  PLATFORM_SMTP_HOST: z.string().min(1),
  PLATFORM_SMTP_PORT: port,
  PLATFORM_SMTP_USER: z.string().default(''),
  PLATFORM_SMTP_PASSWORD: z.string().default(''),
  PLATFORM_MAIL_FROM: z.string().min(3),
  /** For a mail catcher on the developer's own machine. */
  SMTP_ALLOW_PRIVATE_HOSTS: z.stringbool().default(false),
}).refine((c) => c.NODE_ENV !== 'production' || !c.SMTP_ALLOW_PRIVATE_HOSTS, { path: ['SMTP_ALLOW_PRIVATE_HOSTS'], message: 'must be off in production' });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only, never the values.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  process.stderr.write(`Configuration problem. Check backend/.env against backend/.env.example:\n${problems}\n`);
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
