import { useState } from 'react';
import { Link } from 'react-router';
import { useForgotPassword } from '../../api/auth.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';

export function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [sentTo, setSentTo] = useState(null);
  return (
    <>
      {sentTo ? (
        <div className="panel__intro">
          <PageTitle key="sent" focus>Check your email</PageTitle>
          <p role="status">If <mark>{sentTo}</mark> has an account, a link to choose a new password is on its way. It works for 1 hour.</p>
        </div>
      ) : (
        <>
          <div className="panel__intro">
            <PageTitle key="ask">Reset your password</PageTitle>
            <p>We'll email you a link to choose a new one</p>
          </div>
          <Form mutation={forgot} onDone={(_, { email }) => setSentTo(email)} submitLabel="Send link" busyLabel="Sending…">
            <Field label="Email" name="email" type="email" autoComplete="username" />
          </Form>
        </>
      )}
      <div className="panel__foot"><Link to="/login">Back to log in</Link></div>
    </>
  );
}
