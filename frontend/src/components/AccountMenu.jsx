import { useLogout, useMe } from '../api/auth.js';
import { ROLE_LABELS } from '../lib/constants.js';
import { Button } from './Button.jsx';
import { Menu } from './Menu.jsx';
import { useToast } from './Toast.jsx';

export function AccountMenu() {
  const { data: me } = useMe();
  const logout = useLogout();
  const toast = useToast();
  return (
    <Menu label={<span className="account-name">{me.fullName}</span>} kind="plain">
      <p className="popover__note">{me.email}<br />{[ROLE_LABELS[me.role], me.company?.name].filter(Boolean).join(', ')}</p>
      <Button kind="plain" size="small" busy={logout.isPending} busyLabel="Log out" onClick={() => logout.mutate(undefined, { onError: (err) => toast(err.message) })}>Log out</Button>
    </Menu>
  );
}
