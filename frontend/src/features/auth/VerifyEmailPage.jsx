import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMe, useResendVerification, useVerifyEmail } from '../../api/auth.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ROLE_HOME } from '../../lib/constants.js';
import { takeNext } from '../../lib/safe-next.js';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [next] = useState(takeNext);
  const navigate = useNavigate();
  const verify = useVerifyEmail();
  if (verify.error?.code === 'TOKEN_INVALID') return <BadLink message={verify.error.message} />;
  return (
    <>
      <div className="panel__intro">
        <PageTitle>Confirm your email</PageTitle>
        <p>Enter the password you chose when you signed up</p>
      </div>
      <Form mutation={verify} extra={{ token: params.get('token') ?? '' }} onDone={(me) => navigate(next ?? ROLE_HOME[me.role], { replace: true })} submitLabel="Confirm email" busyLabel="Confirming…">
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <div className="panel__foot"><p>Not your password, or you never signed up? <Link to="/forgot-password">Set a new one</Link></p></div>
    </>
  );
}

function BadLink({ message }) {
  const { data: me } = useMe();
  const resend = useResendVerification();
  return (
    <>
      <div className="panel__intro">
        <PageTitle focus>This link doesn't work</PageTitle>
        <p>{message}</p>
      </div>
      {resend.isSuccess
        ? <p role="status">If this address still needs confirming, a new link is on its way.</p>
        : (
          <Form mutation={resend} submitLabel="Send the email again" busyLabel="Sending…">
            <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={me?.email} />
          </Form>
        )}
      <div className="panel__foot"><p>Already confirmed? <Link to="/login">Log in</Link></p></div>
    </>
  );
}
