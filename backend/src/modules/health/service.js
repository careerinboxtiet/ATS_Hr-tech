import { withTenant } from '#src/db/tenant.js';
import * as repository from './repository.js';

export const checkApi = () => withTenant({}, repository.queueReady).catch(() => false);
export const checkWorker = () => withTenant({}, repository.workerAlive).catch(() => false);
export const beat = () => withTenant({ role: 'system' }, repository.beat);
