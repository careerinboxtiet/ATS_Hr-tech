import { describe, expect, it } from 'vitest';
import { fillTemplate, unknownFields } from '#src/email/templates.js';
import { buildScoreInput, parseJd, parseResume, scoreQuality, studySpansOf } from '#src/engine/index.js';
import { AS_OF, reference } from '../helpers/reference.js';

// Resumes are read in the one worker and job descriptions in the API, so text that takes minutes would stop every company.
// Each of these once did, or is close to something that did. Processor time, so a busy computer does not fail the test.
const LIMIT_MS = 4000;
const cost = (fn) => { const before = process.cpuUsage(); fn(); const { user, system } = process.cpuUsage(before); return (user + system) / 1000; };
const fill = (unit, length) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
const UNITS = ['a', '1', '%', '.', '-', ' ', '\t', '\n', 'a.', 'a-', '1.', '1-', '1 ', 'a@', 'www.', 'a.in', 'ltd.', '+91 ', '9.1/10 ', '2020 - ', '1 year ', 'B.Tech ', 'high school ', 'node.js ', 'node.js,'];
const p = (text) => ({ text, style: null, bold: false, isList: false, part: 'body' });

describe('text made to be slow', { timeout: 120_000 }, () => {
  it.each(UNITS)('a resume full of %j', (unit) => {
    const extracted = { kind: 'docx', pages: [], docx: { links: [], paragraphs: ['Rahul Verma', 'EXPERIENCE', 'Developer, Acme Ltd    Jan 2020 - Present', fill(unit, 60_000), 'SKILLS', fill(unit, 20_000)].map(p) } };
    expect(cost(() => {
      const parsed = parseResume(extracted, reference, AS_OF);
      if (parsed.status === 'parsed') scoreQuality(buildScoreInput({ ...parsed, studySpans: studySpansOf(parsed.educations) }, null, reference, AS_OF));
    })).toBeLessThan(LIMIT_MS);
  });
  it.each(UNITS)('a job description full of %j', (unit) => expect(cost(() => parseJd(fill(unit, 20_000), reference))).toBeLessThan(LIMIT_MS));
  it.each(['{{', '{{ ', '{{}', '{{a}}', ' '])('an email template full of %j', (unit) => {
    for (const body of [fill(unit, 10_000), `{{${fill(' ', 9900)}`]) expect(cost(() => { unknownFields(body); fillTemplate({ subject: 'x', body }, {}); })).toBeLessThan(500);
  });
});

it('finds the same fields as before', () => {
  expect(unknownFields('{{job_title}} {{ company_name }} {{nope}} {{ }}')).toEqual(['nope', '']);
  expect(fillTemplate({ subject: 'S {{ job_title }}', body: 'Hi {{candidate_name}}\nDate: {{interview_date}}' }, { job_title: 'J', candidate_name: 'R' })).toMatchObject({ subject: 'S J', text: 'Hi R' });
});
