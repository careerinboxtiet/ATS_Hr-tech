import { Link } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useDashboard } from '../../api/company.js';
import { useTasks } from '../../api/tasks.js';
import { Loaded } from '../../components/states.jsx';
import { ROLE_LABELS } from '../../lib/constants.js';
import { formatDateTime } from '../../lib/format.js';
import { TaskTick } from '../tasks/TaskTick.jsx';

/** Who is here, what they planned for this week and what happened last. A SuperAdmin's own pins are here too. */
export function Rail() {
  const { data: me } = useMe();
  const tasks = useTasks({ due: 'week', assignee: me.id, pageSize: 6 });
  const mine = useDashboard('hr');
  return (
    <aside className="rail" aria-label="Your week">
      <section><h2>{me.fullName}</h2><p className="field__note">{ROLE_LABELS[me.role]}, {me.company.name}</p></section>
      {me.role === 'superadmin' && mine.data?.pinned.length > 0 && (
        <section><h2>Pinned</h2><ul className="rail__list">{mine.data.pinned.map((c) => <li key={c.id}><Link to={`/app/campaigns/${c.id}`}>{c.title}</Link></li>)}</ul></section>
      )}
      <section>
        <h2>Tasks this week</h2>
        <Loaded query={tasks} lines={3}>
          {({ items, total }) => (items.length === 0
            ? <p className="field__note">Nothing due. <Link to="/app/tasks">All tasks</Link></p>
            : (
              <>
                <ul className="rail__list">{items.map((t) => <li key={t.id} className="rail__task"><TaskTick task={t} /><div>{t.title}<span className={`field__note${t.state === 'overdue' ? ' late' : ''}`}>{t.state === 'overdue' && 'Overdue, '}{formatDateTime(t.dueAt)}</span></div></li>)}</ul>
                <Link to="/app/tasks">{total > items.length ? `All ${total} tasks` : 'All tasks'}</Link>
              </>
            ))}
        </Loaded>
      </section>
      <section>
        <h2>Recent activity</h2>
        <Loaded query={mine} lines={4}>
          {({ recentActivity }) => (recentActivity.length === 0
            ? <p className="field__note">Nothing yet.</p>
            : <ul className="rail__list">{recentActivity.map((a, i) => <li key={i}><Link to={a.link}>{a.text}</Link><span className="field__note">{formatDateTime(a.at)}</span></li>)}</ul>)}
        </Loaded>
      </section>
    </aside>
  );
}
