import { useNavigate } from 'react-router';
import { useCreateCampaign } from '../../api/campaigns.js';
import { Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Steps } from '../../components/Steps.jsx';
import { JobFields, STEPS } from './CampaignForm.jsx';

/** The first step makes the draft. The other steps edit it, so nothing typed can be lost. */
export function NewCampaignPage() {
  const create = useCreateCampaign();
  const navigate = useNavigate();
  const start = { ...create, mutate: ({ openings, department, location, ...rest }, options) => create.mutate({ ...rest, openings: Number(openings), department, location }, options) };
  return (
    <>
      <div className="intro">
        <PageTitle>New campaign</PageTitle>
        <p>Paste the job description. We read the skills, years and degree from it, and you check them next.</p>
      </div>
      <Steps steps={STEPS} current="job" open={() => false} />
      <Form mutation={start} onDone={({ id }) => navigate(`/app/campaigns/${id}/edit?step=skills`, { replace: true })} submitLabel="Continue" busyLabel="Reading…">
        <JobFields isNew />
      </Form>
    </>
  );
}
