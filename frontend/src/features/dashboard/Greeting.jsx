import { useMe } from '../../api/auth.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { formatDay } from '../../lib/format.js';

const partOfDay = (hour) => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');

export function Greeting() {
  const { data: me } = useMe();
  const now = new Date();
  return <div className="intro"><PageTitle tab="Dashboard">Good {partOfDay(now.getHours())}, {me.fullName.split(' ')[0]}</PageTitle><p>{formatDay(now)}</p></div>;
}
