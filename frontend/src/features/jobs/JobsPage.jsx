import { Link } from 'react-router';
import { useJobs } from '../../api/jobs.js';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { Sample } from '../home/Sample.jsx';
import { JobCard } from './JobCard.jsx';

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
      {/* Nothing to search in: no search. Someone who is typing keeps it. */}
      {(filtered || jobs.isPlaceholderData || jobs.data?.total > 0) && <search className="filters">
        <FilterInput label="Job title or skill" value={q} onChange={(v) => change({ q: v })} maxLength={100} />
        <FilterInput label="Location" value={location} onChange={(v) => change({ location: v })} maxLength={100} />
        <FilterSelect label="Your experience" value={exp} onChange={(v) => change({ exp: v })} options={EXPERIENCE} />
      </search>}
      <Loaded query={jobs}>
        {({ items, ...paging }) => (items.length === 0 ? <NoJobs filtered={filtered} /> : (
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

const NoJobs = ({ filtered }) => (filtered
  ? <EmptyState action={<Link className="button button--secondary" to="/jobs">Clear filters</Link>}>No open jobs match your search.</EmptyState>
  : (
    <>
      <EmptyState action={<Link className="button button--primary" to="/me/checker">Check my resume</Link>}>
        No jobs are open right now. Until one opens, you can check how your resume reads and what to change.
      </EmptyState>
      <Sample />
    </>
  ));
