import { z } from 'zod';

const key32 = z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64');
const port = z.coerce.number().int().min(1).max(65535);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Where people open the app. It may be under a path of a website, like https://hub.example.com/ats. */
  APP_URL: z.url().transform((v) => { const { origin, pathname } = new URL(v); return origin + pathname.replace(/\/+$/, ''); }),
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
  /** The most jobs of one kind at the same time. Lower it on a small server: each resume being read takes memory of its own. */
  WORKER_MAX_PARALLEL: z.coerce.number().int().min(1).default(4),

  PLATFORM_SMTP_HOST: z.string().min(1),
  PLATFORM_SMTP_PORT: port,
  PLATFORM_SMTP_USER: z.string().default(''),
  PLATFORM_SMTP_PASSWORD: z.string().default(''),
  PLATFORM_MAIL_FROM: z.string().min(3),
  /** For a mail catcher on the developer's own machine. */
  SMTP_ALLOW_PRIVATE_HOSTS: z.stringbool().default(false),

  /** Optional: the mail server of the one company named here. It is used instead of that company's settings page. */
  SEED_COMPANY_NAME: z.string().default(''),
  SMTP_HOST: z.string().trim().default(''),
  SMTP_PORT: port.default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  /** An address, or a name and an address: Satya <jobs@satya.example> */
  SMTP_FROM: z.string().trim().default(''),
}).refine((c) => !c.SMTP_HOST || c.SEED_COMPANY_NAME.trim(), { path: ['SEED_COMPANY_NAME'], message: 'must name the company that the SMTP_ settings are for' })
  .refine((c) => !c.SMTP_HOST || /^[^<>]*<[^<>@\s]+@[^<>@\s]+>$|^[^<>@\s]+@[^<>@\s]+$/.test(c.SMTP_FROM), { path: ['SMTP_FROM'], message: 'must be an email address, or Name <address>' })
  .refine((c) => c.NODE_ENV !== 'production' || !c.SMTP_ALLOW_PRIVATE_HOSTS, { path: ['SMTP_ALLOW_PRIVATE_HOSTS'], message: 'must be off in production' });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only, never the values.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  process.stderr.write(`Configuration problem. Check backend/.env against backend/.env.example:\n${problems}\n`);
  process.exit(1);
}

export const config = Object.freeze(parsed.data);
