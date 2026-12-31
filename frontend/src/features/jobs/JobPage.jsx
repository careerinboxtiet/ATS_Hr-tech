import { Link, useParams } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useJob } from '../../api/jobs.js';
import { useMyApplications } from '../../api/my-applications.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { formatDate, formatExperience } from '../../lib/format.js';
import { Description } from './Description.jsx';

export function JobPage() {
  const { slug } = useParams();
  return <Loaded query={useJob(slug)}>{(job) => <Job job={job} />}</Loaded>;
}

function Job({ job }) {
  const facts = {
    Company: job.companyName, Location: job.location, Department: job.department,
    Experience: formatExperience(job.minMonths, job.maxMonths) ?? (job.isFresherJob ? 'For people starting out' : 'None asked for'), Closes: job.endDate && formatDate(job.endDate),
  };
  return (
    <>
      {job.linkOnly && <meta name="robots" content="noindex" />}
      <div className="heading-row">
        <PageTitle>{job.title}</PageTitle>
        <div className="apply-bar"><ApplyAction job={job} /></div>
      </div>
      <dl className="facts">
        {Object.entries(facts).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {[['Skills you need', job.skills.required], ['Good to have', job.skills.preferred]].map(([title, names]) => names.length > 0 && (
        <section key={title} className="section">
          <h2>{title}</h2>
          <ul className="chips">{names.map((name) => <li key={name} className="chip">{name}</li>)}</ul>
        </section>
      ))}
      <section className="section"><h2>About the job</h2><Description text={job.description} /></section>
    </>
  );
}

/** Apply, or the one line that says why not. */
export function ApplyAction({ job }) {
  const { data: me } = useMe();
  const isCandidate = me?.role === 'candidate';
  const { data: mine } = useMyApplications({ slug: job.slug }, isCandidate);
  const applied = mine?.items[0];
  if (applied) return <><p>You applied for this job on {formatDate(applied.submittedAt)}.</p><Link className="button button--secondary" to={`/me/applications/${applied.id}`}>View application</Link></>;
  if (job.applyState === 'closed') return <><p>Applications for this job are closed.</p><Link className="button button--secondary" to="/jobs">See open jobs</Link></>;
  if (job.applyState === 'not_started') return <p>Applications open on {formatDate(job.startDate)}.</p>;
  if (me && !isCandidate) return <p>Log in as a candidate to apply.</p>;
  return <Link className="button button--primary" to={`/jobs/${job.slug}/apply`}>Apply</Link>;
}
