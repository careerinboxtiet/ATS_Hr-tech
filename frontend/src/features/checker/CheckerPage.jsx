import { useNavigate } from 'react-router';
import { useStartCheck } from '../../api/checks.js';
import { useResume } from '../../api/resume.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';
import { CHECKS_PER_DAY } from '../../lib/constants.js';
import { ResumeFile } from '../resume/ResumeFile.jsx';

export function CheckerPage() {
  const { data, error, isPending, refetch } = useResume();
  const start = useStartCheck();
  const navigate = useNavigate();
  return (
    <>
      <div className="intro">
        <PageTitle>Resume checker</PageTitle>
        <p>See what hiring software reads in your resume, and what to change before you apply. No company sees your checks.</p>
      </div>
      {isPending ? <Skeleton /> : !data ? <ErrorState error={error} onRetry={refetch} /> : (
        <>
          <ResumeFile />
          {data.current && (
            <Form mutation={start} onDone={({ checkId }) => navigate(`/me/checker/${checkId}`)} submitLabel="Check my resume" busyLabel="Starting…">
              <Field label="Job description" name="jdText" optional rows={8} maxLength={20_000} help="Paste one to see your JD Match and the skills it asks for." />
              <p className="field__note">{data.checksLeftToday} of {CHECKS_PER_DAY} checks left today</p>
            </Form>
          )}
        </>
      )}
    </>
  );
}
