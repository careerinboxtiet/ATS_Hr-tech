import { z } from 'zod';
import { filters } from '#src/modules/applications/schemas.js';
import { idParam } from '#src/lib/schema.js';

export const ranked = { ...idParam, query: z.strictObject(filters) };
