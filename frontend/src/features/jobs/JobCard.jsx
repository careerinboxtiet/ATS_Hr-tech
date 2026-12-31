import { Link } from 'react-router';
import { formatDate, formatExperience } from '../../lib/format.js';

export const JobCard = ({ job, level: Heading = 'h2' }) => (
  <article className="tile card">
    <Heading><Link className="card__link" to={`/jobs/${job.slug}`}>{job.title}</Link></Heading>
    <p>{[job.companyName, job.location].filter(Boolean).join(', ')}</p>
    {job.skills.length > 0 && <p className="card__skills">{job.skills.slice(0, 6).join(', ')}{job.skills.length > 6 && ` and ${job.skills.length - 6} more`}</p>}
    <p className="field__note">{[formatExperience(job.minMonths, job.maxMonths) ?? 'No experience needed', job.endDate && `Closes ${formatDate(job.endDate)}`].filter(Boolean).join(' · ')}</p>
  </article>
);
