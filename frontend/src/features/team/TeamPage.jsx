import { useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useTeam } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { ROLE_LABELS } from '../../lib/constants.js';
import { Count } from '../dashboard/Figures.jsx';
import { MessageDialog } from './MessageDialog.jsx';
import { ReassignDialog } from './ReassignDialog.jsx';

/** Who has how much to do, by name. It says nothing about how well anyone does (HH-01.2). */
export function TeamPage() {
  const { data: me } = useMe();
  const isAdmin = me.role === 'superadmin';
  const [reassigning, setReassigning] = useState(null);
  const [messaging, setMessaging] = useState(null);
  return (
    <>
      <div className="heading-row">
        <div className="intro"><PageTitle>Team</PageTitle><p>Who has how much to do now. Hand a campaign to someone else when a person is away or has too much.</p></div>
        {isAdmin && <Button onClick={() => setMessaging([])}>Message HR</Button>}
      </div>
      <Loaded query={useTeam()}>
        {(team) => (team.length === 0 ? <EmptyState>No HR people yet. {isAdmin && <Link to="/app/users">Invite someone</Link>}</EmptyState> : (
          <table className="table table--cards">
            <thead><tr><th scope="col">Person</th><th scope="col" className="number">Active campaigns</th><th scope="col" className="number">Not reviewed</th><th scope="col" className="number">Tasks to do</th><th scope="col" className="number">Overdue tasks</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>
              {team.map(({ user, ...n }) => (
                <tr key={user.id}>
                  <th scope="row">{user.name}<span className="table__sub">{ROLE_LABELS[user.role]}</span></th>
                  <td data-label="Active campaigns" className="number"><Count to={`/app/campaigns?status=active&owner=${user.id}`}>{n.activeCampaigns}</Count></td>
                  <td data-label="Not reviewed" className="number">{isAdmin ? <Count to={`/app/candidates?stage=applied&owner=${user.id}`}>{n.unreviewed}</Count> : n.unreviewed}</td>
                  <td data-label="Tasks to do" className="number"><Count to={`/app/tasks?assignee=${user.id}`}>{n.pendingTasks}</Count></td>
                  <td data-label="Overdue tasks" className="number"><Count to={`/app/tasks?tab=overdue&assignee=${user.id}`}>{n.overdueTasks}</Count></td>
                  <td className="table__action">
                    <Button kind="secondary" size="small" onClick={() => setReassigning(user)}>Reassign<span className="visually-hidden"> campaigns of {user.name}</span></Button>
                    {isAdmin && <Button kind="plain" size="small" onClick={() => setMessaging([user.id])}>Message<span className="visually-hidden"> {user.name}</span></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </Loaded>
      {reassigning && <ReassignDialog from={reassigning} onClose={() => setReassigning(null)} />}
      {messaging && <MessageDialog to={messaging} onClose={() => setMessaging(null)} />}
    </>
  );
}
