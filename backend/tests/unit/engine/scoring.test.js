import { describe, expect, it } from 'vitest';
import { inputHash, scoreJdMatch, scoreQuality } from '#src/engine/index.js';
import { input, job, parse, qualityInput, row } from './fixtures.js';

const part = (score, key) => score.parts.find((p) => p.key === key);
const withRow = (...rows) => ({ skills: [...parse().skills, ...rows] });

describe('JD Match, worked example (MVP-Tech-Doc §4.8)', () => {
  const score = scoreJdMatch(input());

  it('scores 68 with the published part points', () => {
    expect(score.total).toBe(68);
    expect(Object.fromEntries(score.parts.filter((p) => p.used).map((p) => [p.key, p.points])))
      .toEqual({ hard_skills: 30.37, job_title: 11.67, experience: 13.89, soft_skills: 5.56, keywords: 6.67 });
    expect(part(score, 'hard_skills')).toMatchObject({ max: 44.44, ratio: { got: 8.2, of: 12 } });
    expect(part(score, 'education')).toMatchObject({ used: false, points: 0, max: 0, notUsedReason: 'not_required' });
    expect(score.missingRequired).toEqual([{ skillId: 'git', name: 'Git' }]);
  });
  it('PostgreSQL proven in a job: 71', () => expect(scoreJdMatch(input({ parse: withRow(row('pg', 'job', 50)) })).total).toBe(71));
  it('Git proven in a job, PostgreSQL still listed: 76', () => expect(scoreJdMatch(input({ parse: withRow(row('git', 'job', 50)) })).total).toBe(76));

  it('AC-CA-04-5 tips show the real gain', () => {
    const tip = (key, name) => score.tips.find((t) => t.key === key && t.skill === name);
    expect(tip('listed_only', 'PostgreSQL')).toMatchObject({ gain: 3, location: { start: 80, end: 84 } });
    expect(tip('missing_required', 'Git').gain).toBe(8);
    expect(score.tips.map((t) => t.gain)).toEqual(score.tips.map((t) => t.gain).toSorted((a, b) => b - a));
  });
  it('every skill tip is conditional on knowing the skill', () => {
    for (const tip of score.tips.filter((t) => t.skill)) expect(tip.text).toMatch(/If you (know|used) it/);
  });
});

describe('JD Match rules', () => {
  it('repeating a skill adds nothing', () => {
    expect(scoreJdMatch(input({ parse: withRow(row('node', 'job', 91), row('node', 'job', 95)) })).total).toBe(68);
  });
  it('an implied skill earns 0.8 of the credit, follows one link only, and is not missing', () => {
    const relations = [{ skillId: 'express', impliesSkillId: 'node' }, { skillId: 'x', impliesSkillId: 'express' }, { skillId: 'node', impliesSkillId: 'git' }];
    const skills = [row('express', 'job', 1)];
    const evidence = part(scoreJdMatch(input({ parse: { skills }, relations })), 'hard_skills').evidence;
    expect(evidence.find((e) => e.name === 'Node.js')).toMatchObject({ reason: 'implied', credit: 0.8, impliedBy: 'Express' });
    expect(evidence.find((e) => e.name === 'Git').reason).toBe('missing');
  });
  it('a removed part gives its weight to the rest', () => {
    const only = (changes, key, reason) => {
      const score = scoreJdMatch(input({ job: changes }));
      expect(part(score, key)).toMatchObject({ used: false, max: 0, notUsedReason: reason });
      expect(score.parts.reduce((sum, p) => sum + p.max, 0)).toBeCloseTo(100, 1);
    };
    only({ titleKnown: false }, 'job_title', 'unknown_title');
    only({ minMonths: 0 }, 'experience', 'none_asked');
    only({ keywords: [] }, 'keywords', 'none_asked');
    only({ skills: job().skills.filter((s) => s.type !== 'soft') }, 'soft_skills', 'none_asked');
    only({ weights: { ...job().weights, keywords: 0, hard_skills: 50 } }, 'keywords', 'weight_zero');
  });
  it('titles: same, family, half the words, none; seniority is ignored', () => {
    const ratio = (experience, changes) => part(scoreJdMatch(input({ parse: { experiences: [{ ...parse().experiences[0], titleId: null, titleFamily: null, ...experience }] }, job: changes })), 'job_title').ratio.got;
    expect(ratio({ titleId: 'node_dev' })).toBe(1);
    expect(ratio({ title: 'Senior Node.js Developer' })).toBe(1);
    expect(ratio({ titleId: 'other', titleFamily: 'backend_developer' })).toBe(0.7);
    expect(ratio({ title: 'PHP Developer' })).toBe(0.4);
    expect(ratio({ title: 'Accountant' })).toBe(0);
  });
  it('experience above the maximum loses nothing', () => {
    const months = { fullTime: 200, internship: 0, projects: 0 };
    expect(part(scoreJdMatch(input({ parse: { months }, job: { maxMonths: 60 } })), 'experience').ratio.got).toBe(1);
  });
  it('fresher job: 3 months of internship and 1 project is 0.75 (§10.4)', () => {
    const months = { fullTime: 0, internship: 3, projects: 1 };
    expect(part(scoreJdMatch(input({ parse: { months }, job: { isFresherJob: true, minMonths: 0, maxMonths: 12 } })), 'experience').ratio.got).toBe(0.75);
  });
  it('education: level, field, equivalent experience, degree in progress', () => {
    const ratio = (education, rule, changes) => part(scoreJdMatch(input({
      parse: { educations: education ? [{ ordinal: 0, degree: 'B.Tech', degreeLevel: 4, fieldOfStudy: 'Computer Science', inProgress: false, start: 0, end: 5, ...education }] : [] },
      job: { degreeRequired: true, degreeRule: { minLevel: 4, fields: [], orEquivalentExperience: false, ...rule }, ...changes },
    })), 'education').ratio.got;
    expect(ratio({})).toBe(1);
    expect(ratio({}, { fields: ['Computer Science'] })).toBe(1);
    expect(ratio({}, { fields: ['Commerce'] })).toBe(0.5);
    expect(ratio({ degreeLevel: 3 })).toBe(0);
    expect(ratio(null)).toBe(0);
    expect(ratio(null, { orEquivalentExperience: true })).toBe(0);
    expect(ratio(null, { orEquivalentExperience: true }, { minMonths: 24 })).toBe(1);
    expect(ratio({ inProgress: true })).toBe(0);
    expect(ratio({ inProgress: true }, {}, { isFresherJob: true, minMonths: 0, maxMonths: 12 })).toBe(1);
  });
});

describe('Resume Quality', () => {
  it('worked example (§5) scores 78', () => {
    const score = scoreQuality(qualityInput());
    expect(Object.fromEntries(score.parts.map((p) => [p.key, p.points])))
      .toEqual({ parse_format: 20, sections: 17, measurable_results: 12.5, action_verbs: 10.71, length: 10, contact: 8 });
    expect(score.total).toBe(78);
  });
  it('without any bullet or sentence, both bullet parts are 0 and the tip says why', () => {
    const score = scoreQuality(qualityInput({ bullets: [] }));
    expect(part(score, 'measurable_results').points + part(score, 'action_verbs').points).toBe(0);
    expect(score.tips.find((t) => t.key === 'no_bullets').gain).toBeNull();
  });
  it('page rules: DOCX counts 500 words as a page, one page over earns 3, under 150 words earns 0', () => {
    const pages = (changes) => part(scoreQuality(qualityInput(changes)), 'length').points - 4;
    expect(pages({ isDocx: true, pageCount: null, wordCount: 1000 })).toBe(6);
    expect(pages({ isDocx: true, pageCount: null, wordCount: 1001 })).toBe(3);
    expect(pages({ pageCount: 4 })).toBe(0);
    expect(pages({ wordCount: 149 })).toBe(0);
    expect(pages({ isFresher: true, pageCount: 2 })).toBe(3);
    expect(pages({ pageCount: 3, months: { fullTime: 120, internship: 0, projects: 0 } })).toBe(6);
  });
  it('dates, years, versions and long numbers are not results; team sizes are', () => {
    const got = (line) => part(scoreQuality(qualityInput({ cleanTextForMatch: `• ${line}`, bullets: [{ section: 'experience', start: 0, end: line.length + 2, isBullet: true }] })), 'measurable_results').ratio.got;
    for (const line of ['Joined in 2021 with new customers', 'Moved users to Java 1.8.0 days ago', 'Called 9876543210 customers', 'Since Jan 2022 sales work']) expect(got(line), line).toBe(0);
    for (const line of ['Led a team of six people', 'Grew sales by ₹12 lakh', 'Cut cost by 30%', 'Closed 40 deals', 'Served 10,000+ users', 'Made pages 3x faster']) expect(got(line), line).toBe(1);
  });
});

describe('AC-3.1 same input, same score', () => {
  const shuffled = (list, seed) => list.map((v, i) => [((i + 1) * seed * 7919) % 1009, v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  it('100 runs with every list shuffled give the same result and hash', () => {
    const base = input({ relations: [{ skillId: 'express', impliesSkillId: 'node' }, { skillId: 'docker', impliesSkillId: 'git' }] });
    const [first, quality, hash] = [scoreJdMatch(base), scoreQuality(qualityInput()), inputHash(base)];
    for (let i = 1; i <= 100; i++) {
      const mixed = {
        ...base, relations: shuffled(base.relations, i),
        parse: { ...base.parse, skills: shuffled(base.parse.skills, i), experiences: shuffled(base.parse.experiences, i) },
        job: { ...base.job, skills: shuffled(base.job.skills, i) },
      };
      expect(scoreJdMatch(mixed)).toEqual(first);
      expect(inputHash(mixed)).toBe(hash);
      const q = qualityInput();
      expect(scoreQuality({ ...q, parse: { ...q.parse, bullets: shuffled(q.parse.bullets, i) } })).toEqual(quality);
    }
  });
});
