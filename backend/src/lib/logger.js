import pino from 'pino';
import { config } from '#src/config/index.js';

const secret = ['password', 'token', 'email', 'phone', 'fullName', 'clean_text', 'jd_text', 'recipient', 'body'];

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: { paths: secret.flatMap((k) => [k, `*.${k}`, `*.*.${k}`]), censor: '[redacted]' },
  serializers: {
    // Database errors carry row values in `detail`, so only these fields are logged.
    err: (err) => ({ type: err.name, code: err.code, message: err.message, stack: err.stack }),
  },
});
