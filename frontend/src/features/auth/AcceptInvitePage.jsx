import { useNavigate, useSearchParams } from 'react-router';
import { useAcceptInvite, useInvite } from '../../api/auth.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';
import { PASSWORD_MIN, ROLE_HOME, ROLE_LABELS } from '../../lib/constants.js';

export function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const invite = useInvite(token);
  const accept = useAcceptInvite();
  const navigate = useNavigate();

  if (invite.isPending) return <><PageTitle>Opening your invite</PageTitle><Skeleton /></>;
  if (invite.error) {
    const badLink = invite.error.code === 'TOKEN_INVALID';
    return <><PageTitle>We can't open this invite</PageTitle>{badLink ? <p>{invite.error.message}</p> : <ErrorState error={invite.error} onRetry={invite.refetch} />}</>;
  }
  const { companyName, role, fullName } = invite.data;
  return (
    <>
      <div className="panel__intro">
        <PageTitle tab={`Join ${companyName}`}>Join <mark>{companyName}</mark></PageTitle>
        <p>Your role will be {ROLE_LABELS[role]}</p>
      </div>
      <Form mutation={accept} extra={{ token }} onDone={(me) => navigate(ROLE_HOME[me.role], { replace: true })} submitLabel="Join company" busyLabel="Joining…">
        <Field label="Full name" name="fullName" autoComplete="name" defaultValue={fullName ?? ''} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" help={`At least ${PASSWORD_MIN} characters`} />
      </Form>
    </>
  );
}
