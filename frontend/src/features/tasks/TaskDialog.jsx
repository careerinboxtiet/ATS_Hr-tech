import { useMe } from '../../api/auth.js';
import { useCampaigns } from '../../api/campaigns.js';
import { usePeople } from '../../api/company.js';
import { useSaveTask } from '../../api/tasks.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { useToast } from '../../components/Toast.jsx';
import { TASK_TITLE_MAX } from '../../lib/constants.js';
import { fromLocalInput, toLocalInput } from '../../lib/format.js';

/** `task` changes that one. `candidate` ({ id, name }) makes the new one about them. */
export function TaskDialog({ task, candidate, onClose }) {
  const { data: me } = useMe();
  const people = usePeople();
  const save = useSaveTask();
  const toast = useToast();
  // ponytail: the 100 newest active campaigns. Swap the list for a search if a company runs more at once.
  const { data: campaigns } = useCampaigns({ status: 'active', pageSize: 100 });
  const mutate = ({ title, dueAt, assigneeId, campaignId }, options) => save.mutate({
    id: task?.id, title, dueAt: fromLocalInput(dueAt), ...(assigneeId && { assigneeId }), ...(campaignId && { campaignId }), ...(candidate && { applicationId: candidate.id }) }, options);
  return (
    <Dialog open onClose={onClose} title={task ? 'Change task' : 'New task'} size="panel">
      {candidate && <p>About {candidate.name}</p>}
      <Form mutation={{ ...save, mutate }} onDone={() => { onClose(); toast(task ? 'Task changed.' : 'Task added.'); }} submitLabel={task ? 'Save task' : 'Add task'} actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="What needs to be done" name="title" maxLength={TASK_TITLE_MAX} defaultValue={task?.title} />
        <Field label="Due" name="dueAt" type="datetime-local" defaultValue={task && toLocalInput(task.dueAt)} />
        {me.role !== 'hr' && <Field key={people.length} label="Who does it" name="assigneeId" options={withCurrent(people, task?.assignee)} defaultValue={task?.assignee.id ?? me.id} />}
        {!task && !candidate && <Field label="Campaign" name="campaignId" optional options={[['', 'None'], ...(campaigns?.items ?? []).map((c) => [c.id, c.title])]} />}
      </Form>
    </Dialog>
  );
}

/** Someone who no longer works here can still have a task. */
const withCurrent = (people, assignee) => (!assignee || people.some(([id]) => id === assignee.id) ? people : [...people, [assignee.id, assignee.name]]);
