import { Link, useLocation, useParams } from 'react-router';
import { useJob } from '../../api/jobs.js';
import { useMyApplications } from '../../api/my-applications.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';

export function SentPage() {
  const { slug } = useParams();
  const { data: mine } = useMyApplications({ slug });
  // The list may still be on its way; the page before this one knows the new application.
  const applicationId = useLocation().state?.applicationId ?? mine?.items[0]?.id;
  return (
    <Loaded query={useJob(slug)}>
      {(job) => (
        <>
          <div className="panel__intro">
            <PageTitle focus>Application sent</PageTitle>
            <p>{job.companyName} has your application for <mark>{job.title}</mark>.</p>
          </div>
          <p>Someone there reads it next. When they move it to a new stage, you see it in My applications.</p>
          <div className="form__actions">
            <Link className="button button--primary" to={applicationId ? `/me/applications/${applicationId}` : '/me/applications'}>View my application</Link>
            <Link className="button button--secondary" to="/jobs">See open jobs</Link>
          </div>
        </>
      )}
    </Loaded>
  );
}
