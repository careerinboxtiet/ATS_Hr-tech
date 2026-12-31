import { z } from 'zod';
import { dateRange, paging } from '#src/lib/schema.js';

const filters = { action: z.string().max(60).optional(), ...dateRange, ...paging };
export const list = { query: z.strictObject({ actor: z.uuid().optional(), campaign: z.uuid().optional(), ...filters }) };
export const listAll = { query: z.strictObject({ companyId: z.uuid().optional(), ...filters }) };
