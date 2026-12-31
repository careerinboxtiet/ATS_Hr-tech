import { Link } from 'react-router';
import { useMarkRead, useNotifications, useUnreadCount } from '../api/notifications.js';
import { formatDateTime } from '../lib/format.js';
import { Button } from './Button.jsx';
import { Icon } from './Icon.jsx';
import { Menu } from './Menu.jsx';
import { Loaded } from './states.jsx';

/** New notifications arrive by themselves (api/live.js); this shows them. */
export function Bell() {
  const unread = useUnreadCount();
  const read = useMarkRead();
  return (
    <>
      <Menu kind="plain" arrow={false} name={unread ? `Notifications, ${unread} unread` : 'Notifications'} label={<><Icon name="bell" />{unread > 0 && <span className="count">{unread > 99 ? '99+' : unread}</span>}</>}>
        {(close) => (
          <div className="bell">
            <div className="bell__top">
              <h2>Notifications</h2>
              {unread > 0 && <Button kind="plain" size="small" busy={read.isPending} busyLabel="Mark all as read" onClick={() => read.mutate({ all: true })}>Mark all as read</Button>}
            </div>
            <Loaded query={useNotifications()} lines={3}>
              {({ items }) => (items.length === 0
                ? <p className="popover__note">Nothing yet. We tell you here when something needs you.</p>
                : <ul className="bell__list">{items.map((n) => <li key={n.id} data-unread={!n.readAt || undefined}><Notification item={n} onRead={() => { if (!n.readAt) read.mutate({ ids: [n.id] }); }} onLeave={close} /></li>)}</ul>)}
            </Loaded>
          </div>
        )}
      </Menu>
      <span role="status" className="visually-hidden">{unread > 0 && `${unread} unread`}</span>
    </>
  );
}

const Notification = ({ item: n, onRead, onLeave }) => (
  <>
    {n.link ? <Link to={n.link} onClick={() => { onRead(); onLeave(); }}>{n.title}</Link> : <strong>{n.title}</strong>}
    {n.body && <p className="note__body">{n.body}</p>}
    <span className="field__note">{formatDateTime(n.createdAt)}{!n.readAt && ', unread'}</span>
    {!n.link && !n.readAt && <Button kind="plain" size="small" onClick={onRead}>Mark as read</Button>}
  </>
);
