import { z } from 'zod';
import { SKILL_TYPES } from '#src/constants/index.js';
import { idParam, paging, search, text } from '#src/lib/schema.js';

const type = z.enum(SKILL_TYPES, 'Choose a type.');
export const list = { query: z.strictObject({ q: search, type: type.optional(), scope: z.enum(['company', 'shared', 'all']).default('all'), ...paging }) };
const name = text(60, 'Enter the skill.');
const aliases = z.array(text(60)).max(20, 'Use at most 20 other names.');
export const add = { body: z.strictObject({ name, type, aliases: aliases.optional() }) };
export const update = { ...idParam, body: z.strictObject({ name: name.optional(), type: type.optional(), aliases: aliases.optional() }).refine((v) => Object.keys(v).length, 'Nothing to change.') };
export const updateShared = { ...idParam, body: z.strictObject({ name: name.optional(), type: type.optional(), aliases: aliases.optional(),
  relations: z.array(z.strictObject({ relatedSkillId: z.uuid(), relation: z.literal('implies') })).max(20, 'Use at most 20 skills.').optional() }).refine((v) => Object.keys(v).length, 'Nothing to change.') };
export const listTerms = { query: z.strictObject({ status: z.enum(['new', 'added', 'ignored']).optional(), ...paging }) };
export const resolveTerm = { ...idParam, body: z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('add_skill'), type, name: name.optional() }), z.strictObject({ action: z.literal('add_alias'), skillId: z.uuid('Choose a skill.') }), z.strictObject({ action: z.literal('ignore') })]) };
export const usage = idParam;
export const merge = { ...idParam, body: z.strictObject({ intoSkillId: z.uuid('Choose the skill to keep.') }) };
