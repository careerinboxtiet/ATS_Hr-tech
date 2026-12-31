import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useApply } from '../../api/my-applications.js';
import { useConfirmResume } from '../../api/resume.js';
import { Button } from '../../components/Button.jsx';
import { Field, Form, Tick } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Steps } from '../../components/Steps.jsx';
import { formatLakh } from '../../lib/format.js';
import { ResumeDetails } from '../resume/ResumeDetails.jsx';
import { ResumeFile } from '../resume/ResumeFile.jsx';

const STEPS = { resume: 'Resume', details: 'Check details', questions: 'Questions', review: 'Review and send' };
const NOTICE = [['', 'Choose one'], ['0', 'Available immediately'], ['15', '15 days'], ['30', '30 days'], ['45', '45 days'], ['60', '60 days'], ['90', '90 days']];
const QUESTIONS = [
  ['noticePeriodDays', 'noticePeriodMode', 'Notice period', 'Choose your notice period.'],
  ['currentCtc', 'ctcMode', 'Current CTC', 'Enter your current CTC.'],
  ['expectedCtc', 'ctcMode', 'Expected CTC', 'Enter the CTC you expect.'],
];

export function ApplySteps({ job, resume }) {
  const [params, setParams] = useSearchParams();
  const [answers, setAnswers] = useState({});
  const asked = QUESTIONS.filter(([, mode]) => job[mode] !== 'hidden');
  const steps = Object.fromEntries(Object.entries(STEPS).filter(([key]) => key !== 'questions' || asked.length));
  const order = Object.keys(steps);
  const unanswered = asked.some(([name, mode]) => job[mode] === 'required' && !answers[name]);

  // As far as this person can go now. A reload forgets the answers, so it returns to the questions.
  const furthest = !resume.current ? 'resume' : !resume.confirmed ? 'details' : unanswered ? 'questions' : 'review';
  const wanted = order.includes(params.get('step')) ? params.get('step') : 'resume';
  const step = order.indexOf(wanted) > order.indexOf(furthest) ? furthest : wanted;
  const go = (key) => setParams({ step: key });
  const next = () => go(order[order.indexOf(step) + 1]);
  const back = <Button kind="secondary" onClick={() => go(order[order.indexOf(step) - 1])}>Back</Button>;

  return (
    <>
      <div className="panel__intro">
        <p>Apply for <Link to={`/jobs/${job.slug}`}>{job.title}</Link> at {job.companyName}</p>
        <PageTitle key={step} tab={`Apply for ${job.title}`} focus={params.has('step')}>{steps[step]}</PageTitle>
      </div>
      <Steps steps={steps} current={step} open={(key) => order.indexOf(key) <= order.indexOf(furthest)} />
      {step === 'resume' && <ResumeStep resume={resume} onNext={next} />}
      {step === 'details' && <DetailsStep resume={resume} onNext={next} back={back} />}
      {step === 'questions' && <Questions job={job} asked={asked} answers={answers} onDone={(values) => { setAnswers(values); next(); }} back={back} />}
      {step === 'review' && <Review job={job} resume={resume.current} asked={asked} answers={answers} back={back} />}
    </>
  );
}

const ResumeStep = ({ resume, onNext }) => (
  <>
    <p>{resume.current ? 'Send the resume you have here, or replace it with a newer one.' : 'Choose the resume you want to send. We read it, and you check what we found.'}</p>
    <ResumeFile />
    {resume.current && <Button onClick={onNext}>Next</Button>}
  </>
);

function DetailsStep({ resume, onNext, back }) {
  const confirm = useConfirmResume();
  return (
    <>
      <p>This is what we read from your resume. Correct anything that is wrong, because the company sees these details.</p>
      <ResumeDetails resume={resume.current} submitLabel="These details are right" actions={back} onDone={() => confirm.mutate(undefined, { onSuccess: onNext })} />
      {confirm.error && <p className="form__error" role="alert">{confirm.error.message}</p>}
    </>
  );
}

/** The server checks these again when the application is sent. */
function Questions({ job, asked, answers, onDone, back }) {
  const [error, setError] = useState(null);
  function check(values, { onSuccess }) {
    const fields = Object.fromEntries(asked.filter(([name, mode]) => job[mode] === 'required' && !values[name]).map(([name, , , message]) => [name, message]));
    if (Object.keys(fields).length) return setError({ fields });
    return onSuccess(values);
  }
  return (
    <Form mutation={{ mutate: check, error, isPending: false }} onDone={onDone} submitLabel="Next" actions={back}>
      {asked.map(([name, mode, label]) => (name === 'noticePeriodDays'
        ? <Field key={name} label={label} name={name} optional={job[mode] === 'optional'} options={NOTICE} defaultValue={answers[name]} />
        : <Field key={name} label={`${label}, in lakh a year`} name={name} type="number" inputMode="decimal" min="0" step="any" optional={job[mode] === 'optional'} defaultValue={answers[name]} help="Write 6.5 for ₹6,50,000" />))}
    </Form>
  );
}

const amount = (lakh) => (lakh ? Math.round(Number(lakh) * 100_000) : undefined);
const answerText = (name, value) => (!value ? 'Not answered' : name === 'noticePeriodDays' ? NOTICE.find(([key]) => key === value)[1] : `${formatLakh(amount(value))} a year`);

function Review({ job, resume, asked, answers, back }) {
  const apply = useApply();
  const navigate = useNavigate();
  const valueOf = (key) => resume.fields.find((f) => f.key === key)?.value;
  const facts = [
    ['Resume', resume.fileName], ['Name', valueOf('name')], ['Phone', valueOf('phone')], ...asked.map(([name, , label]) => [label, answerText(name, answers[name])]),
  ].filter(([, value]) => value);
  const send = { ...apply, mutate: ({ consent }, options) => apply.mutate({
    campaignSlug: job.slug, noticeVersion: job.noticeVersion, consent: consent === 'on',
    noticePeriodDays: answers.noticePeriodDays ? Number(answers.noticePeriodDays) : undefined, currentCtc: amount(answers.currentCtc), expectedCtc: amount(answers.expectedCtc),
  }, options) };
  return (
    <Form mutation={send} onDone={({ applicationId }) => navigate(`/jobs/${job.slug}/apply/sent`, { replace: true, state: { applicationId } })} submitLabel="Send application" busyLabel="Sending…" actions={back}>
      <dl className="facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <section className="section">
        <h2>What happens to your details</h2>
        <p>{job.companyName} gets a copy of your resume, the details above and your score for this job, and uses them to decide on this job. People decide, not the score. You can withdraw later, but you can't apply for this job twice.</p>
        <p><Link to="/privacy" target="_blank" rel="noreferrer">Read the whole privacy notice<span className="visually-hidden"> in a new tab</span></Link></p>
      </section>
      <Tick name="consent" label={`I agree that ${job.companyName} may use these details for this job`} />
    </Form>
  );
}
