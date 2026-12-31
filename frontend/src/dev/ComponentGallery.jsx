import { useState } from 'react';
import { Button } from '../components/Button.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Field, Form } from '../components/Form.jsx';
import { Menu } from '../components/Menu.jsx';
import { PageTitle } from '../components/PageTitle.jsx';
import { Paging } from '../components/Paging.jsx';
import { StageChip } from '../components/StageChip.jsx';
import { EmptyState, ErrorState, Skeleton } from '../components/states.jsx';
import { Steps } from '../components/Steps.jsx';
import { useToast } from '../components/Toast.jsx';
import { STAGES } from '../lib/constants.js';

const failed = { mutate() {}, error: { fields: { email: 'Enter a valid email, like name@example.com.' } } };

/** Every base component and state. Change the theme in the header to see both. Development only. */
export function ComponentGallery() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const kinds = ['primary', 'secondary', 'plain', 'danger'];
  return (
    <>
      <PageTitle>Components</PageTitle>
      <h2>Buttons</h2>
      <div className="page__account">{kinds.map((kind) => <Button key={kind} kind={kind}>Save changes</Button>)}</div>
      <div className="page__account">{kinds.map((kind) => <Button key={kind} kind={kind} size="small" busy>Save changes</Button>)}</div>
      <h2>Form with an error</h2>
      <Form mutation={failed} submitLabel="Save">
        <Field label="Email" name="email" type="email" defaultValue="rahul@" />
        <Field label="Password" name="password" type="password" help="At least 10 characters" />
        <Field label="Phone" name="phone" type="tel" optional />
      </Form>
      <h2>Dialog and toast</h2>
      <div className="page__account">
        <Button kind="secondary" onClick={() => setOpen(true)}>Open dialog</Button>
        <Button kind="secondary" onClick={() => toast('Moved to Interview.', { label: 'Undo', onClick() {} })}>Show toast</Button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Withdraw this application?"
        actions={<><Button kind="plain" onClick={() => setOpen(false)}>Keep it</Button><Button kind="danger" onClick={() => setOpen(false)}>Withdraw</Button></>}>
        <p>You can't apply for this job again.</p>
      </Dialog>
      <h2>Stages, steps, menu and pages</h2>
      <div className="page__account">{STAGES.map((stage) => <StageChip key={stage} stage={stage} />)}</div>
      <Steps steps={{ job: 'Job', skills: 'Skills and rules', dates: 'Dates and link' }} current="skills" />
      <div className="page__account"><Menu label="Move to"><ul className="popover__list"><li><Button kind="plain" size="small">Interview</Button></li></ul></Menu></div>
      <Paging page={2} pageSize={50} total={128} />
      <h2>Loading</h2>
      <Skeleton />
      <h2>Empty</h2>
      <EmptyState action={<Button kind="secondary">Clear filters</Button>}>No candidates match these filters.</EmptyState>
      <h2>Error</h2>
      <ErrorState error={{ message: 'Something went wrong on our side. Try again.', requestId: '7f3c2a10' }} onRetry={() => {}} />
    </>
  );
}
