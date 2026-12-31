import { randomUUID } from 'node:crypto';
import { CHECKS_PER_DAY, DEFAULT_TIMEZONE, ROLES } from '#src/constants/index.js';
import { withTenant } from '#src/db/tenant.js';
import { blank, parseJd } from '#src/engine/index.js';
import { enqueue } from '#src/jobs/queue.js';
import { AppError, notFound } from '#src/lib/app-error.js';
import { today } from '#src/lib/time.js';
import * as events from '#src/modules/events/service.js';
import * as resumes from '#src/modules/resumes/service.js';
import * as scores from '#src/modules/scores/service.js';
import * as skills from '#src/modules/skills/service.js';
import * as repository from './repository.js';

const left = async (trx, userId) => Math.max(0, CHECKS_PER_DAY - (await repository.countSince(trx, userId, DEFAULT_TIMEZONE)));
export const leftToday = (ctx) => withTenant(ctx, (trx) => left(trx, ctx.userId));

/** Starts a check of the candidate's current resume, with or without a pasted job description. */
export const create = (ctx, { jdText }) =>
  withTenant(ctx, async (trx) => {
    await repository.lockCandidate(trx, ctx.userId);
    if (!(await left(trx, ctx.userId))) {
      throw new AppError('CHECK_LIMIT_REACHED', `You've used today's ${CHECKS_PER_DAY} checks. Try again tomorrow.`, { details: { resetsAt: await repository.nextMidnight(trx, DEFAULT_TIMEZONE) } });
    }
    const parse = await resumes.currentParse(trx, ctx.userId);
    if (!parse) throw new AppError('PARSE_NOT_READY', 'Upload a resume first. If you just did, wait until we have read it.', { details: { status: null } });
    const id = randomUUID();
    await repository.insert(trx, { id, userId: ctx.userId, parseId: parse.id, jdText: jdText || null });
    await enqueue(trx, 'candidate.check', { checkId: id, userId: ctx.userId });
    return { checkId: id };
  });

/** Runs in the worker as the candidate. Safe to repeat: a finished check is skipped. */
export async function run({ checkId, userId, isLastTry }) {
  const ctx = { userId, role: ROLES.CANDIDATE };
  try {
    await withTenant(ctx, async (trx) => {
      const check = await repository.find(trx, checkId, { lock: true });
      if (!check || check.status !== 'pending') return;
      const parse = await resumes.loadParse(trx, check.parseId);
      const reference = await skills.getReference(trx, ctx);
      const job = check.jdText ? parseJd(check.jdText, reference) : null;
      const target = { owner: { owner_user_id: userId }, link: { check_id: checkId }, parseId: parse.id };
      const asOfDate = today(DEFAULT_TIMEZONE);
      await scores.save(trx, target, scores.calculate(parse, null, reference, asOfDate));
      if (job && !job.problem) await scores.save(trx, target, scores.calculate(parse, job, reference, asOfDate));
      await repository.finish(trx, checkId, { status: 'ready', jdProblem: job?.problem });
      await events.publish(trx, [{ type: 'check.ready', id: checkId, userIds: [userId] }]);
    });
  } catch (err) {
    if (isLastTry) await withTenant(ctx, (trx) => repository.finish(trx, checkId, { status: 'failed' }));
    throw err;
  }
}

export const get = (ctx, id) =>
  withTenant(ctx, async (trx) => {
    const check = await repository.find(trx, id);
    if (!check) throw notFound();
    const checksLeftToday = await left(trx, ctx.userId);
    if (check.status !== 'ready') return { id, status: check.status, checksLeftToday };
    const parse = await resumes.loadParse(trx, check.parseId);
    const { jdMatch, quality } = await scores.read(trx, { check_id: id });
    const visible = blank(parse.cleanText, parse.excluded);
    return {
      id, status: 'ready', createdAt: check.createdAt, quality, jdMatch, jdProblem: check.jdProblem, parseRate: parse.parseRate, fileName: parse.fileName, flags: parse.flags, resumeText: parse.cleanText,
      atsView: { sections: parse.sections.map((s) => ({ key: s.key, title: s.headingStart === null ? null : parse.cleanText.slice(s.headingStart, s.headingEnd).trim(), text: visible.slice(s.start, s.end).trim() })) },
      skillsTable: scores.skillsTable(jdMatch), checksLeftToday,
    };
  });

/** For the copy of someone's data (CA-07.1). */
export async function exportMine(trx, ctx) {
  const items = [];
  for (const check of await repository.listMine(trx, ctx.userId)) items.push({ checkedAt: check.createdAt, jobDescription: check.jdText, status: check.status, scores: await scores.read(trx, { check_id: check.id }) });
  return items;
}
