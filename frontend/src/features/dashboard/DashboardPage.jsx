import { useMe } from '../../api/auth.js';
import { CompanyDashboard } from './CompanyDashboard.jsx';
import { HrDashboard } from './HrDashboard.jsx';
import { Rail } from './Rail.jsx';

/** A SuperAdmin starts with the whole company, everyone else with their own campaigns. The side column is the same for both. */
export function DashboardPage() {
  const { data: me } = useMe();
  return (
    <div className="dash">
      <div className="dash__main">{me.role === 'superadmin' ? <CompanyDashboard /> : <HrDashboard />}</div>
      <Rail />
    </div>
  );
}
