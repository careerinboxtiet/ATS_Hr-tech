import { z } from 'zod';
import { idParam } from '#src/lib/schema.js';

export const withdraw = { ...idParam, body: z.strictObject({ confirm: z.literal(true, 'Confirm that you want to take back your consent.') }) };
export const deleteAccount = { body: z.strictObject({ confirm: z.literal(true, 'Confirm that you want to delete your account.'), password: z.string('Enter your password.').min(1, 'Enter your password.').max(200, 'This is too long.') }) };
