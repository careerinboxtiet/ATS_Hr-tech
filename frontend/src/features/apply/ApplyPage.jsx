import { useParams } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useJob } from '../../api/jobs.js';
import { useMyApplications } from '../../api/my-applications.js';
import { useResume } from '../../api/resume.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { ResendVerification } from '../auth/ResendVerification.jsx';
import { ApplyAction } from '../jobs/JobPage.jsx';
import { ApplySteps } from './ApplySteps.jsx';

export function ApplyPage() {
  const { slug } = useParams();
  return <Loaded query={useJob(slug)}>{(job) => <Apply job={job} />}</Loaded>;
}

function Apply({ job }) {
  const { data: me } = useMe();
  const mine = useMyApplications({ slug: job.slug });
  const resume = useResume();
  return (
    <Loaded query={mine}>
      {({ items: [applied] }) => {
        if (applied || job.applyState !== 'open') return <><PageTitle>{job.title}</PageTitle><ApplyAction job={job} /></>;
        if (!me.emailVerified) return <VerifyFirst email={me.email} title={job.title} />;
        return <Loaded query={resume}>{(data) => <ApplySteps job={job} resume={data} />}</Loaded>;
      }}
    </Loaded>
  );
}

const VerifyFirst = ({ email, title }) => (
  <>
    <div className="panel__intro">
      <PageTitle>Confirm your email first</PageTitle>
      <p>We sent a link to <mark>{email}</mark>. Open it, then come back here to apply for {title}.</p>
    </div>
    <ResendVerification email={email} />
  </>
);
