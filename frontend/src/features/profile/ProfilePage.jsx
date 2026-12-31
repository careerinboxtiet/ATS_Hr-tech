import { useMe, useSaveMe } from '../../api/auth.js';
import { useResume } from '../../api/resume.js';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';
import { useToast } from '../../components/Toast.jsx';
import { ResumeDetails } from '../resume/ResumeDetails.jsx';
import { ResumeFile } from '../resume/ResumeFile.jsx';
import { Privacy } from './Privacy.jsx';

const SECTIONS = { details: 'Your details', resume: 'Resume', privacy: 'Privacy' };

export function ProfilePage() {
  const section = useTab(SECTIONS, 'section');
  return (
    <>
      <PageTitle>Profile</PageTitle>
      <Tabs tabs={SECTIONS} param="section" label="Profile sections" />
      {section === 'details' ? <Details /> : section === 'resume' ? <Resume /> : <Privacy />}
    </>
  );
}

function Details() {
  const { data: me } = useMe();
  const save = useSaveMe();
  const toast = useToast();
  return (
    <Form mutation={{ ...save, mutate: ({ fullName, phone }, options) => save.mutate({ fullName, phone: phone.trim() || null }, options) }} onDone={() => toast('Details saved.')} submitLabel="Save details">
      <Field label="Full name" name="fullName" autoComplete="name" defaultValue={me.fullName} />
      <Field label="Phone" name="phone" type="tel" optional autoComplete="tel" defaultValue={me.phone ?? ''} />
      <Field label="Email" name="email" type="email" value={me.email} readOnly help="You log in with this address, so it can't be changed here." />
    </Form>
  );
}

function Resume() {
  const { data, error, isPending, refetch } = useResume();
  const toast = useToast();
  if (isPending) return <Skeleton />;
  if (!data) return <ErrorState error={error} onRetry={refetch} />;
  return (
    <>
      <ResumeFile />
      {data.current && (
        <>
          <div className="intro">
            <h2>Check your details</h2>
            <p>This is what we read from your resume. Correct anything that is wrong, because companies see these details.</p>
          </div>
          <ResumeDetails resume={data.current} onDone={() => toast('Details saved.')} />
        </>
      )}
    </>
  );
}
