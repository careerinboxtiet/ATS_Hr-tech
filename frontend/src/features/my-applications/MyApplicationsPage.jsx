import { Link, useSearchParams } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useMyApplications } from '../../api/my-applications.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { formatDate } from '../../lib/format.js';
import { ResendVerification } from '../auth/ResendVerification.jsx';

export function MyApplicationsPage() {
  const [params] = useSearchParams();
  const { data: me } = useMe();
  return (
    <>
      <PageTitle>My applications</PageTitle>
      {!me.emailVerified && (
        <div className="notice">
          <p>Confirm your email before you apply for a job. The link is in the message we sent you.</p>
          <ResendVerification email={me.email} />
        </div>
      )}
      <Loaded query={useMyApplications({ page: params.get('page') })}>
        {({ items, ...paging }) => (items.length === 0
          ? <EmptyState action={<Link className="button button--primary" to="/jobs">See open jobs</Link>}>You have not applied for a job yet.</EmptyState>
          : (
            <>
              <ul className="jobs">{items.map((a) => <li key={a.id}><Application a={a} /></li>)}</ul>
              <Paging {...paging} />
            </>
          ))}
      </Loaded>
    </>
  );
}

const Application = ({ a }) => (
  <article className="tile card card--row">
    <div>
      <h2><Link className="card__link" to={`/me/applications/${a.id}`}>{a.jobTitle}</Link></h2>
      <p>{a.companyName}</p>
      <p className="field__note">Applied {formatDate(a.submittedAt)}</p>
    </div>
    <StageChip stage={a.stage} />
  </article>
);
