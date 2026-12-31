import { useState } from 'react';
import { useMe } from '../../api/auth.js';
import { useChangeUser, useInviteAgain, useInviteUser, useUsers } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { Menu } from '../../components/Menu.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { ROLE_LABELS, STAFF_ROLES } from '../../lib/constants.js';
import { formatDateTime } from '../../lib/format.js';
import { ReassignDialog } from '../team/ReassignDialog.jsx';

const STATUS = { active: 'Active', invited: 'Invited', deactivated: 'Deactivated' };
const CAN = { hr: 'Works on their own campaigns and the ones shared with them.', head_hr: 'Sees every campaign, gives out tasks and moves campaigns between people.', superadmin: 'Everything, with people, skills, settings and the audit log.' };

export function UsersPage() {
  const [inviting, setInviting] = useState(false);
  return (
    <>
      <div className="heading-row">
        <div className="intro"><PageTitle>Users</PageTitle><p>Everyone who works in this company account.</p></div>
        <Button onClick={() => setInviting(true)}>Invite user</Button>
      </div>
      <Loaded query={useUsers()}>
        {(users) => (
          <table className="table table--cards">
            <thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col" className="number">Active campaigns</th><th scope="col">Last login</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>{users.map((user) => <UserRow key={user.id} user={user} />)}</tbody>
          </table>
        )}
      </Loaded>
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </>
  );
}

function UserRow({ user: u }) {
  const { data: me } = useMe();
  const change = useChangeUser();
  const again = useInviteAgain();
  const toast = useToast();
  // 'deactivate' asks first, 'reassign' follows when campaigns are left without someone.
  const [dialog, setDialog] = useState(null);
  const error = change.error ?? again.error;
  const save = (values, text) => change.mutate({ id: u.id, ...values }, { onSuccess: ({ campaignsToReassign }) => { toast(text); setDialog(campaignsToReassign.length ? 'reassign' : null); } });
  return (
    <tr>
      <th scope="row">{u.name}{u.id === me.id && ' (you)'}<span className="table__sub">{u.email}</span></th>
      <td data-label="Role">{ROLE_LABELS[u.role]}</td>
      <td data-label="Status">{STATUS[u.status]}</td>
      <td data-label="Active campaigns" className="number">{u.activeCampaigns}</td>
      <td data-label="Last login">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Not yet'}</td>
      <td className="table__action">
        <Menu label="Change" name={`Change ${u.name}`}>
          {(close) => {
            const act = (run) => () => { close(); change.reset(); again.reset(); run(); };
            return (
              <ul className="popover__list">
                {u.status !== 'deactivated' && STAFF_ROLES.filter((role) => role !== u.role).map((role) => <li key={role}><Button kind="plain" size="small" onClick={act(() => save({ role }, `${u.name} is now ${ROLE_LABELS[role]}.`))}>Make {ROLE_LABELS[role]}</Button></li>)}
                {u.status === 'invited' && <li><Button kind="plain" size="small" onClick={act(() => again.mutate(u.id, { onSuccess: () => toast(`New invite sent to ${u.email}.`) }))}>Send the invite again</Button></li>}
                <li>{u.status === 'deactivated'
                  ? <Button kind="plain" size="small" onClick={act(() => save({ status: 'active' }, `${u.name} can log in again.`))}>Reactivate</Button>
                  : <Button kind="plain" size="small" onClick={act(() => setDialog('deactivate'))}>Deactivate</Button>}</li>
              </ul>
            );
          }}
        </Menu>
        {error && dialog !== 'deactivate' && <p className="form__error" role="alert">{error.message}</p>}
        <Dialog open={dialog === 'deactivate'} onClose={() => setDialog((now) => (now === 'deactivate' ? null : now))} title={`Deactivate ${u.name}?`} actions={(
          <>
            <Button kind="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button kind="danger" busy={change.isPending} busyLabel="Working…" onClick={() => save({ status: 'deactivated' }, `${u.name} can no longer log in.`)}>Deactivate</Button>
          </>
        )}>
          <p>They are logged out everywhere at once and can't log in. What they did stays, and you can reactivate them later.</p>
          {error && <p className="form__error" role="alert">{error.message}</p>}
        </Dialog>
        {dialog === 'reassign' && <ReassignDialog from={u} intro={`${u.name} can no longer log in, so nobody looks after these campaigns now.`} onClose={() => setDialog(null)} />}
      </td>
    </tr>
  );
}

function InviteDialog({ onClose }) {
  const invite = useInviteUser();
  const toast = useToast();
  const [role, setRole] = useState('hr');
  return (
    <Dialog open onClose={onClose} title="Invite user" size="panel">
      <Form mutation={invite} onDone={({ email }) => { onClose(); toast(`Invite sent to ${email}. The link works for 7 days.`); }} submitLabel="Send invite" busyLabel="Sending…" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="Full name" name="fullName" autoComplete="off" />
        <Field label="Work email" name="email" type="email" autoComplete="off" />
        <Field label="Role" name="role" options={STAFF_ROLES.toReversed().map((key) => [key, ROLE_LABELS[key]])} value={role} onChange={(e) => setRole(e.target.value)} help={CAN[role]} />
      </Form>
    </Dialog>
  );
}
