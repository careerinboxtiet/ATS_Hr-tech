import { Link } from 'react-router';
import { useJobs } from '../../api/jobs.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Match } from '../../components/Score.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { PART_LABELS } from '../../lib/scores.js';
import { JobCard } from '../jobs/JobCard.jsx';
import { Sample } from './Sample.jsx';
import { POINTS, RANKED } from './sample-data.js';

const CHECKER = '/signup?next=/me/checker';

/** What a visitor sees first. Everything it says is something the app does. */
export const HomePage = () => (
  <div className="home">
    <meta name="description" content="Compare a resume with a job description and see the words behind every point." />
    <section className="hero">
      <div className="hero__text">
        <PageTitle tab="See how a resume fits the job">See how a resume fits the job, <mark>line by line</mark></PageTitle>
        <p>ATS Score Finder compares a resume with the job description and shows the words behind every point. Check your own before you apply, or read hundreds as a hiring team.</p>
        <div className="hero__actions">
          <Link className="button button--primary" to={CHECKER}>Check my resume</Link>
          <Link className="button button--secondary" to="/jobs">See open jobs</Link>
        </div>
      </div>
      <Sample />
    </section>
    <LatestJobs />
    <How />
    <Counts />
    <Hiring />
    <section className="home__close">
      <div className="home__intro">
        <h2>Read your resume the way the hiring team will</h2>
        <p>Paste a job description to see your JD Match, the skills you are missing and what to change. No company sees your checks.</p>
      </div>
      <Link className="button button--primary" to={CHECKER}>Check my resume</Link>
    </section>
  </div>
);

function LatestJobs() {
  const { data } = useJobs({});
  if (!data?.items.length) return null;
  return (
    <section className="home__section">
      <div className="heading-row"><h2>Open now</h2><Link to="/jobs">See all open jobs</Link></div>
      <ul className="jobs">{data.items.slice(0, 3).map((job) => <li key={job.slug}><JobCard job={job} level="h3" /></li>)}</ul>
    </section>
  );
}

const STEPS = [
  ['Start from the job description', 'The skills, experience and degree it asks for are picked out. HR checks the list before publishing.'],
  ['Collect the resumes', 'People apply through a link, or HR uploads up to 500 PDF and Word files at once.'],
  ['Read the match', 'Each resume gets a JD Match out of 100. Open any point to see the words it came from.'],
  ['Let people decide', 'A score never shortlists or rejects anyone. Only a person on the hiring team can.'],
];
const How = () => (
  <section className="home__section">
    <h2>From a job description to a shortlist</h2>
    <ol className="how">{STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
  </section>
);

const UNSEEN = ['Name', 'Gender', 'Age', 'Photo', 'Address', 'Graduation year'];
const Counts = () => (
  <section className="counts">
    <div className="home__section">
      <div className="home__intro">
        <h2>What the 100 points are made of</h2>
        <p>These are the usual shares. HR can set others for each job, and the job’s own shares are what count.</p>
      </div>
      <ul className="shares">
        {POINTS.map(([part, , most]) => <li key={part} style={{ '--share': most }}><span>{PART_LABELS[part]}</span><strong>{most}</strong></li>)}
      </ul>
    </div>
    <div className="unseen">
      <h3>Never part of a JD Match</h3>
      <ul>{UNSEEN.map((what) => <li key={what}>{what}</li>)}</ul>
    </div>
  </section>
);

/** Always in the dark theme, so the working side of the app reads as another room. */
const Hiring = () => (
  <section className="hiring" data-theme="glass-dark">
    <div className="hiring__text">
      <h2>For hiring teams, every application in one ranked list</h2>
      <ul>
        <li>Filter by score, skill, experience or notice period</li>
        <li>Follow each person from applied to selected</li>
        <li>Share notes and tasks with your team</li>
        <li>Send emails from your company’s own address</li>
      </ul>
      <Link className="button button--secondary" to="/login">Log in</Link>
    </div>
    <table className="ranked">
      <caption>Sample list for a Node.js Developer job</caption>
      <thead><tr><th scope="col">Name</th><th scope="col">JD Match</th><th scope="col">Missing</th><th scope="col">Stage</th></tr></thead>
      <tbody>
        {RANKED.map(({ name, score, missing, stage }) => (
          <tr key={name}><th scope="row">{name}</th><td><Match score={score} /></td><td>{missing}</td><td><StageChip stage={stage} /></td></tr>
        ))}
      </tbody>
    </table>
  </section>
);
