import { Link } from 'react-router';
import { useJobs } from '../../api/jobs.js';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { formatDate, formatExperience } from '../../lib/format.js';

/** Years of experience, sent as "jobs that suit someone with this much". */
const EXPERIENCE = [['', 'Any'], ['0', 'None yet'], ['1', '1 year'], ['2', '2 years'], ['3', '3 years'], ['5', '5 years'], ['8', '8 years'], ['12', '12 years or more']];

export function JobsPage() {
  const [params, change] = useFilters();
  const [q, location, exp, page] = ['q', 'location', 'exp', 'page'].map((name) => params.get(name) ?? '');
  const months = exp === '' ? undefined : Number(exp) * 12;
  const jobs = useJobs({ q, location, minExp: months, maxExp: months, page });
  const filtered = Boolean(q || location || exp);
  return (
    <>
      <PageTitle tab="Jobs">Open jobs</PageTitle>
      <search className="filters">
        <FilterInput label="Job title or skill" value={q} onChange={(v) => change({ q: v })} maxLength={100} />
        <FilterInput label="Location" value={location} onChange={(v) => change({ location: v })} maxLength={100} />
        <FilterSelect label="Your experience" value={exp} onChange={(v) => change({ exp: v })} options={EXPERIENCE} />
      </search>
      <Loaded query={jobs}>
        {({ items, ...paging }) => (items.length === 0
          ? (
            <EmptyState action={filtered && <Link className="button button--secondary" to="/jobs">Clear filters</Link>}>
              {filtered ? 'No open jobs match your search.' : 'There are no open jobs right now. Look again in a few days.'}
            </EmptyState>
          )
          : (
            <>
              <p role="status" className="visually-hidden">{paging.total} jobs found</p>
              <ul className="jobs">{items.map((job) => <li key={job.slug}><JobCard job={job} /></li>)}</ul>
              <Paging {...paging} />
            </>
          ))}
      </Loaded>
    </>
  );
}

const JobCard = ({ job }) => (
  <article className="tile card">
    <h2><Link className="card__link" to={`/jobs/${job.slug}`}>{job.title}</Link></h2>
    <p>{[job.companyName, job.location].filter(Boolean).join(', ')}</p>
    {job.skills.length > 0 && <p className="card__skills">{job.skills.slice(0, 6).join(', ')}{job.skills.length > 6 && ` and ${job.skills.length - 6} more`}</p>}
    <p className="field__note">{[formatExperience(job.minMonths, job.maxMonths) ?? 'No experience needed', job.endDate && `Closes ${formatDate(job.endDate)}`].filter(Boolean).join(' · ')}</p>
  </article>
);
