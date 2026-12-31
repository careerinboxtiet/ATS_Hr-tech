import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildScoreInput, inputHash } from '#src/engine/index.js';
import { findDateRanges, mergedMonths, monthsOf } from '#src/engine/parser/dates.js';
import { maskIds } from '#src/engine/parser/mask-ids.js';
import { normalize } from '#src/engine/text/tokens.js';
import { FAKE_IDS } from '../../golden/cases.js';
import { extract, jd, jobFor, parse, quality, readable, score } from '../../helpers/golden.js';
import { AS_OF, reference } from '../../helpers/reference.js';

const range = (text) => findDateRanges(text, AS_OF)[0];
const month = (y, m) => y * 12 + m - 1;

describe('dates (08 §3.10)', () => {
  it.each([
    ['Jan 2022 - Mar 2023', month(2022, 1), month(2023, 3), 'month'], ['January 2022 – Present', month(2022, 1), month(2026, 12), 'month'],
    ['01/2022 to 03/2023', month(2022, 1), month(2023, 3), 'month'], ["Jan'22 – Mar'23", month(2022, 1), month(2023, 3), 'month'],
    ['2019 - 2021', month(2019, 1), month(2021, 1), 'year'], ['2020-21', month(2020, 1), month(2021, 1), 'year'],
    ['15 Jan 2022 till date', month(2022, 1), month(2026, 12), 'month'], ['since June 2024', month(2024, 6), month(2026, 12), 'month'],
    ['2022-01 – 2022-06', month(2022, 1), month(2022, 6), 'month'], ['Jun 2021 - Current', month(2021, 6), month(2026, 12), 'month'],
  ])('%s', (text, startMonth, endMonth, datePrecision) => expect(range(text)).toMatchObject({ startMonth, endMonth, datePrecision }));
  it.each(['Phone 98765 43210', 'Won 2 awards', 'Sector 2020', 'Version 10.12.4'])('no range in "%s"', (text) => expect(range(text)).toBeUndefined());
  it('counts both end months, merges overlaps and ignores impossible ranges', () => {
    const r = (text) => range(text);
    expect(monthsOf(r('Jan 2022 - Jan 2022'), AS_OF)).toBe(1);
    expect(monthsOf(r('2019 - 2021'), AS_OF)).toBe(24);
    expect(monthsOf(r('2019 - 2019'), AS_OF)).toBe(6);
    expect(monthsOf(r('Mar 2023 - Jan 2022'), AS_OF)).toBe(0);
    expect(monthsOf(r('Jan 2027 - Mar 2028'), AS_OF)).toBe(0);
    expect(mergedMonths([r('Jan 2020 - Dec 2020'), r('Jul 2020 - Jun 2021')], AS_OF)).toBe(18);
  });
});

describe('identity numbers (INV-09)', () => {
  it('removes Aadhaar and PAN, keeps other numbers', () => {
    const text = maskIds(`A ${FAKE_IDS.aadhaar[0]} B ${FAKE_IDS.pan} C ${FAKE_IDS.notAadhaar}`);
    expect(text).not.toContain(FAKE_IDS.aadhaar[0]);
    expect(text).not.toContain(FAKE_IDS.pan);
    expect(text).toContain(FAKE_IDS.notAadhaar);
  });
  it('never reaches the stored text of a resume', async () => {
    for (const label of readable.filter((l) => l.tags.includes('id_numbers'))) {
      const { cleanText } = parse(await extract(label.file));
      for (const id of [...FAKE_IDS.aadhaar, FAKE_IDS.pan]) expect(cleanText).not.toContain(id);
    }
  });
});

describe('job descriptions (08 §4)', () => {
  it('reads required and preferred skills, years and degree', () => {
    const node = jd('nodejs-developer');
    const names = (importance) => node.skills.filter((s) => s.importance === importance).map((s) => s.name);
    expect(node).toMatchObject({ title: 'Node.js Developer', minMonths: 36, maxMonths: 60, degreeRequired: true, problem: null });
    expect(names('required')).toEqual(expect.arrayContaining(['Node.js', 'Express', 'JavaScript', 'PostgreSQL', 'MySQL', 'Git']));
    expect(names('preferred')).toEqual(expect.arrayContaining(['Docker', 'React', 'Communication']));
    expect(node.degreeRule).toMatchObject({ minLevel: 4, orEquivalentExperience: true });
  });
  it('knows a fresher job, a minimum and a job without a degree', () => {
    expect(jd('fresher-java-trainee')).toMatchObject({ isFresherJob: true, minMonths: 0, maxMonths: 12 });
    expect(jd('accountant')).toMatchObject({ minMonths: 60, maxMonths: null });
    expect(jd('sales-executive')).toMatchObject({ minMonths: 24, titleFamily: expect.any(String) });
  });
});

describe('whole resumes', () => {
  const ten = readable.filter((_, i) => i % 6 === 0).slice(0, 10);
  const files = new Map();
  beforeAll(async () => { for (const l of readable) files.set(l.id, await extract(l.file)); }, 60_000);

  it('same file, same result, in any order of its lists, 100 times', () => {
    for (const { id } of ten) {
      const job = jd(jobFor(id));
      const parsed = parse(files.get(id));
      expect(parse(files.get(id))).toEqual(parsed);
      const input = buildScoreInput(parsed, job, reference, AS_OF);
      const [first, hash] = [JSON.stringify(score(parsed, job)), inputHash(input, '1')];
      for (let i = 0; i < 100; i++) {
        const shuffle = (list) => list.map((v, k) => [((k + 1) * 7919 * (i + 3)) % 101, v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
        const mixed = { ...parsed, skills: shuffle(parsed.skills), experiences: shuffle(parsed.experiences), educations: shuffle(parsed.educations), bullets: shuffle(parsed.bullets) };
        const mixedJob = { ...job, skills: shuffle(job.skills) };
        expect(inputHash(buildScoreInput(mixed, mixedJob, reference, AS_OF), '1')).toBe(hash);
        if (i % 20 === 0) expect(JSON.stringify(score(mixed, mixedJob))).toBe(first);
      }
    }
  });

  it('every piece of evidence points at the words it names', () => {
    let checked = 0;
    for (const { id } of readable) {
      const parsed = parse(files.get(id));
      for (const p of score(parsed, jd(jobFor(id))).parts) for (const e of p.evidence) {
        for (const { start, end } of e.locations) {
          expect(start).toBeGreaterThanOrEqual(0);
          expect(end).toBeLessThanOrEqual(parsed.cleanText.length);
          if (p.key !== 'hard_skills' && p.key !== 'soft_skills') continue;
          const skill = e.impliedBy ?? e.name;
          const words = normalize(parsed.cleanText.slice(start, end));
          const known = [...reference.skillById.values()].find((s) => s.name === skill);
          expect(parsed.skills.some((s) => s.skillId === known.id && s.start === start && s.end === end), `${id}: "${words}" for ${skill}`).toBe(true);
          checked++;
        }
      }
      for (const f of parsed.fields.filter((x) => x.start !== null && x.key === 'email')) expect(parsed.cleanText.slice(f.start, f.end).toLowerCase()).toBe(f.value.toLowerCase());
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('fairness: name, gender words, address, institute and graduation year change nothing (INV-06)', () => {
    const swap = (extracted, from, to) => {
      const text = JSON.stringify(extracted);
      expect(text).toContain(from);
      return JSON.parse(text.replaceAll(from, to));
    };
    const cases = [['01-rahul-right', 'Rahul Verma', ['Fatima Sheikh', 'Venkatesh', 'K. S. Mary']], ['01-rahul-right', 'Pune, Maharashtra', ['Patna, Bihar']], ['01-rahul-right', 'Deccan Institute of Technology', ['Little Known College of Arts']],
      ['02-meena-right', 'Meena Krishnan', ['Joseph Dsouza']], ['24-venkatesh-inline', 'Venkatesh', ['Harpreet Kaur']], ['43-pooja-inline', 'Lake View Road', ['Station Road']], ['45-suresh-stacked', 'Male', ['Female']]];
    for (const [id, from, list] of cases) {
      const label = readable.find((l) => l.id === id);
      expect(label, id).toBeDefined();
      const job = jd(jobFor(id));
      const plain = (parsed) => score(parsed, job);
      const base = plain(parse(files.get(id)));
      const shape = ({ total, parts }) => ({ total, parts: parts.map((p) => [p.key, p.points, p.evidence.map((e) => [e.name, e.reason, e.credit])]) });
      for (const to of list) expect(shape(plain(parse(swap(files.get(id), from, to)))), `${from} → ${to}`).toEqual(shape(base));
    }
    const year = readable.find((l) => l.id === '02-meena-right');
    const moved = JSON.parse(JSON.stringify(files.get(year.id)).replace(/"2020"/g, '"2015"'));
    expect(score(parse(moved), jd('sales-executive')).total).toBe(score(parse(files.get(year.id)), jd('sales-executive')).total);
  });

  it('the clock and the time zone change nothing', () => {
    const { id } = ten[0];
    const run = () => JSON.stringify([parse(files.get(id)), quality(parse(files.get(id))), score(parse(files.get(id)), jd(jobFor(id)))]);
    const now = run();
    vi.useFakeTimers();
    for (const day of ['1999-01-01', '2031-07-15']) { vi.setSystemTime(new Date(day)); expect(run()).toBe(now); }
    vi.useRealTimers();
    const code = `import { extract, parse, score, jd } from './tests/helpers/golden.js'; import { createHash } from 'node:crypto';
      console.log(createHash('sha256').update(JSON.stringify(score(parse(await extract('${ten[0].file}')), jd('nodejs-developer')))).digest('hex'))`;
    const inZone = (TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' });
    expect(inZone('America/Los_Angeles')).toBe(inZone('Asia/Kolkata'));
  }, 60_000);
});

it('the engine is pure: no clock, chance, files, network or locale', () => {
  for (const path of readdirSync('src/engine', { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && !f.startsWith('extract/'))) {
    const code = readFileSync(`src/engine/${path}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code, path).not.toMatch(/new Date\(|Date\.now|Math\.random|toLocale|localeCompare|Intl\.|process\.|fetch\(|node:(fs|http|net|os)/);
  }
});
