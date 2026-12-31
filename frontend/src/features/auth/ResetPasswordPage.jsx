import { Link, useNavigate, useSearchParams } from 'react-router';
import { useResetPassword } from '../../api/auth.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { useToast } from '../../components/Toast.jsx';
import { PASSWORD_MIN } from '../../lib/constants.js';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  function done() {
    toast('Password saved. Log in with your new password.');
    navigate('/login', { replace: true });
  }
  return (
    <>
      <div className="panel__intro">
        <PageTitle>Choose a new password</PageTitle>
        <p>Saving it logs you out everywhere else</p>
      </div>
      <Form mutation={useResetPassword()} extra={{ token: params.get('token') ?? '' }} onDone={done} submitLabel="Save password">
        <Field label="New password" name="password" type="password" autoComplete="new-password" help={`At least ${PASSWORD_MIN} characters`} />
      </Form>
      <div className="panel__foot"><p>Link not working? <Link to="/forgot-password">Get a new one</Link></p></div>
    </>
  );
}
