import { useResendVerification } from '../../api/auth.js';
import { Button } from '../../components/Button.jsx';

export function ResendVerification({ email }) {
  const resend = useResendVerification();
  return (
    <div className="state">
      <Button kind="secondary" busy={resend.isPending} busyLabel="Sending…" onClick={() => resend.mutate({ email })}>Send the email again</Button>
      <p role="status">{resend.isSuccess && 'Sent. Only the newest link works.'}{resend.error?.message}</p>
    </div>
  );
}
