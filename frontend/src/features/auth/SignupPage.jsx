import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useSignup } from '../../api/auth.js';
import { Button } from '../../components/Button.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { PASSWORD_MIN } from '../../lib/constants.js';
import { rememberNext } from '../../lib/safe-next.js';
import { toQuery } from '../../lib/query.js';
import { ResendVerification } from './ResendVerification.jsx';

export function SignupPage() {
  const signup = useSignup();
  const [sentTo, setSentTo] = useState(null);
  const [params] = useSearchParams();
  const next = params.get('next');
  if (sentTo) return <CheckEmail email={sentTo} onChange={() => setSentTo(null)} />;
  return (
    <>
      <div className="panel__intro">
        <PageTitle>Create your account</PageTitle>
        <p>Apply for jobs and see how your resume matches each one, with the reasons</p>
      </div>
      <Form mutation={signup} onDone={(_, { email }) => { rememberNext(next); setSentTo(email); }} submitLabel="Create account" busyLabel="Creating account…">
        <Field label="Full name" name="fullName" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" help={`At least ${PASSWORD_MIN} characters`} />
        <p className="field__note">By creating an account, you agree that we store your details and read the resumes you upload to show you your results.</p>
      </Form>
      <div className="panel__foot"><p>Already have an account? <Link to={`/login${toQuery({ next })}`}>Log in</Link></p></div>
    </>
  );
}

// The same words whether or not the address already had an account.
const CheckEmail = ({ email, onChange }) => (
  <>
    <div className="panel__intro">
      <PageTitle focus>Check your email</PageTitle>
      <p>We sent a message to <mark>{email}</mark>. Open the link in it to continue. If it isn't there in a few minutes, look in your spam folder.</p>
    </div>
    <ResendVerification email={email} />
    <div className="panel__foot"><Button kind="plain" onClick={onChange}>Use a different email</Button></div>
  </>
);
