import { Link, useSearchParams } from 'react-router';
import { useLogin } from '../../api/auth.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { toQuery } from '../../lib/query.js';

export function LoginPage() {
  const [params] = useSearchParams();
  return (
    <>
      <div className="panel__intro">
        <PageTitle>Log in</PageTitle>
        <p>Every score shows <mark>the words in the resume</mark> behind it</p>
      </div>
      <Form mutation={useLogin()} submitLabel="Log in" busyLabel="Logging in…">
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </Form>
      <div className="panel__foot">
        <Link to="/forgot-password">Forgot your password?</Link>
        <p>Applying for a job? <Link to={`/signup${toQuery({ next: params.get('next') })}`}>Create an account</Link></p>
      </div>
    </>
  );
}
