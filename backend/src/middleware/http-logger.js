import pinoHttp from 'pino-http';
import { logger } from '#src/lib/logger.js';

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req) => req.id,
  serializers: {
    // Path only: query strings can hold invite tokens, headers hold the session cookie.
    req: (req) => ({ id: req.id, method: req.method, path: req.url.split('?')[0] }),
    res: (res) => ({ status: res.statusCode }),
  },
  autoLogging: { ignore: (req) => req.url.startsWith('/api/v1/health') },
});
