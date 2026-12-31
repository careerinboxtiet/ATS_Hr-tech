import { useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../../api/auth.js';
import { usePeople } from '../../api/company.js';
import { useTasks } from '../../api/tasks.js';
import { Button } from '../../components/Button.jsx';
import { FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { formatDateTime } from '../../lib/format.js';
import { TaskDialog } from './TaskDialog.jsx';
import { TaskTick } from './TaskTick.jsx';

const TABS = { pending: 'Pending', overdue: 'Overdue', done: 'Done' };
const NONE = { pending: 'Nothing left to do.', overdue: 'Nothing is overdue.', done: 'No finished tasks yet.' };

export function TasksPage() {
  const { data: me } = useMe();
  const isLeader = me.role !== 'hr';
  const people = usePeople();
  const tab = useTab(TABS);
  const [params, change] = useFilters();
  const [assignee, page] = ['assignee', 'page'].map((name) => params.get(name) ?? '');
  // null: closed, {}: a new one, otherwise the task to change.
  const [editing, setEditing] = useState(null);
  return (
    <>
      <div className="heading-row"><PageTitle>Tasks</PageTitle><Button onClick={() => setEditing({})}>New task</Button></div>
      <Tabs tabs={TABS} label="Tasks" />
      {isLeader && <div className="filters"><FilterSelect label="Who does it" value={assignee} onChange={(v) => change({ assignee: v })} options={[['', 'Everyone'], ...people]} /></div>}
      <Loaded query={useTasks({ tab, assignee, page })}>
        {({ items, ...paging }) => (items.length === 0 ? <EmptyState>{NONE[tab]}</EmptyState> : (
          <>
            <table className="table table--cards table--tasks">
              <thead><tr><th scope="col"><span className="visually-hidden">Done</span></th><th scope="col">Task</th><th scope="col">{tab === 'done' ? 'Finished' : 'Due'}</th>{isLeader && <th scope="col">Who does it</th>}<th scope="col">Added by</th><th scope="col"><span className="visually-hidden">Change</span></th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id}>
                    <td className="table__tick"><TaskTick task={t} /></td>
                    <th scope="row">{t.title}<About task={t} /></th>
                    <td data-label={tab === 'done' ? 'Finished' : 'Due'}><span className={t.state === 'overdue' ? 'late' : undefined}>{formatDateTime(t.completedAt ?? t.dueAt)}</span></td>
                    {isLeader && <td data-label="Who does it">{t.assignee.name}</td>}
                    <td data-label="Added by">{t.createdBy.id === me.id ? 'You' : t.createdBy.name}</td>
                    <td className="table__action">{t.canEdit && t.status !== 'done' && <Button kind="plain" size="small" onClick={() => setEditing(t)}>Edit<span className="visually-hidden"> {t.title}</span></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paging {...paging} />
          </>
        ))}
      </Loaded>
      {editing && <TaskDialog task={editing.id ? editing : undefined} onClose={() => setEditing(null)} />}
    </>
  );
}

const About = ({ task: { application, campaign } }) => ((application || campaign) && (
  <span className="table__sub">
    {application && <Link to={`/app/applications/${application.id}`}>{application.name}</Link>}{application && campaign && ', '}
    {campaign && <Link to={`/app/campaigns/${campaign.id}`}>{campaign.title}</Link>}
  </span>
));
