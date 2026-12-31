import { z } from 'zod';
import { text } from '#src/lib/schema.js';

export const send = { body: z.strictObject({
  userIds: z.union([z.literal('all'), z.array(z.uuid()).min(1).max(200)], 'Choose at least one person.'), title: text(200, 'Enter a subject.'), body: text(5000, 'Write the message.'), alsoEmail: z.boolean().default(false),
}) };
