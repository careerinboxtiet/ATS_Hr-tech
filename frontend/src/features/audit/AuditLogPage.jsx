import { useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useCampaigns } from '../../api/campaigns.js';
import { useAuditLog, useUsers } from '../../api/company.js';
import { useCompanies } from '../../api/platform.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { ACTION_LABELS, actionText } from '../../lib/audit.js';
import { ROLE_LABELS } from '../../lib/constants.js';
import { formatDateTime } from '../../lib/format.js';

const FILTERS = ['companyId', 'actor', 'action', 'campaign', 'from', 'to'];
const LINKS = { campaign: (id) => `/app/campaigns/${id}`, application: (id) => `/app/applications/${id}` };

/** A candidate's own account belongs to them, so the company sees only that it was the candidate. */
const whoOf = ({ name, role }) => name ?? ROLE_LABELS[role] ?? 'The app';

/** Who did what and when. Nobody can change it, us included (SA-07). */
export function AuditLogPage() {
  const [params, change] = useFilters();
  const filters = Object.fromEntries([...FILTERS, 'page'].map((name) => [name, params.get(name) ?? '']));
  const isPlatform = useMe().data.role === 'platform_owner';
  const companies = useCompanies({}, { enabled: isPlatform }).data ?? [];
  const users = useUsers({ enabled: !isPlatform }).data ?? [];
  const campaigns = useCampaigns({ pageSize: 100 }, { enabled: !isPlatform }).data?.items ?? [];
  const [shown, setShown] = useState(null);
  const names = new Map([...users.map((u) => [u.id, u.name]), ...campaigns.map((c) => [c.id, c.title])]);
  return (
    <>
      <div className="intro"><PageTitle>Audit log</PageTitle><p>Who did what and when. Nobody can change or delete these entries.</p></div>
      <search className="filters">
        {isPlatform ? <FilterSelect label="Company" value={filters.companyId} onChange={(v) => change({ companyId: v })} options={[['', 'Any'], ...companies.map((c) => [c.id, c.name])]} />
          : <FilterSelect label="Person" value={filters.actor} onChange={(v) => change({ actor: v })} options={[['', 'Anyone'], ...users.map((u) => [u.id, u.name])]} />}
        <FilterSelect label="Action" value={filters.action} onChange={(v) => change({ action: v })} options={[['', 'Any'], ...Object.entries(ACTION_LABELS).sort(([, a], [, b]) => a.localeCompare(b))]} />
        {!isPlatform && <FilterSelect label="Campaign" value={filters.campaign} onChange={(v) => change({ campaign: v })} options={[['', 'Any'], ...campaigns.map((c) => [c.id, c.title])]} />}
        <FilterInput label="From" type="date" value={filters.from} onChange={(v) => change({ from: v })} />
        <FilterInput label="To" type="date" value={filters.to} onChange={(v) => change({ to: v })} />
      </search>
      <Loaded query={useAuditLog(filters)} lines={8}>
        {({ items, ...paging }) => (items.length === 0 ? <EmptyState>Nothing in the log matches these filters.</EmptyState> : (
          <>
            <table className="table table--cards">
              <thead><tr><th scope="col">What</th><th scope="col">Who</th>{isPlatform && <th scope="col">Company</th>}<th scope="col">About</th><th scope="col">When</th><th scope="col"><span className="visually-hidden">Details</span></th></tr></thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id}>
                    <th scope="row">{actionText(e.action)}</th>
                    <td data-label="Who">{whoOf(e.actor)}{e.actor.name && <span className="table__sub">{ROLE_LABELS[e.actor.role]}</span>}</td>
                    {isPlatform && <td data-label="Company">{e.company?.name ?? '–'}</td>}
                    <td data-label="About">{e.entityName && e.entityId !== e.actor.id ? (!isPlatform && LINKS[e.entityType] ? <Link to={LINKS[e.entityType](e.entityId)}>{e.entityName}</Link> : e.entityName) : '–'}</td>
                    <td data-label="When">{formatDateTime(e.at)}</td>
                    <td className="table__action">{(e.before || e.after || e.reason) && <Button kind="plain" size="small" onClick={() => setShown(e)}>Details<span className="visually-hidden">: {actionText(e.action)}, {formatDateTime(e.at)}</span></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paging {...paging} />
          </>
        ))}
      </Loaded>
      {shown && <Details entry={shown} names={names} onClose={() => setShown(null)} />}
    </>
  );
}

const Details = ({ entry: e, names, onClose }) => (
  <Dialog open onClose={onClose} title={actionText(e.action)} size="panel">
    <p>{[whoOf(e.actor), formatDateTime(e.at)].join(', ')}</p>
    {e.reason && <section className="usage"><h3>Reason</h3><p>{e.reason}</p></section>}
    <Values title="Before" values={e.before} names={names} />
    <Values title="After" values={e.after} names={names} />
    <div className="actions"><Button kind="secondary" onClick={onClose}>Close</Button></div>
  </Dialog>
);

/** The log holds ids and keys. Names are put in where this page knows them. */
function Values({ title, values, names }) {
  if (!values || !Object.keys(values).length) return null;
  const show = (value) => (Array.isArray(value) ? value.map(show).join(', ') || 'none' : value === null ? 'none' : typeof value === 'object' ? JSON.stringify(value) : names.get(value) ?? String(value));
  return (
    <section className="usage">
      <h3>{title}</h3>
      <dl className="facts facts--tight">{Object.entries(values).map(([key, value]) => <div key={key}><dt>{wordsOf(key)}</dt><dd>{show(value)}</dd></div>)}</dl>
    </section>
  );
}
/** "ownerId" → "Owner" */
const wordsOf = (key) => { const text = key.replace(/Ids?$/, '').replace(/([A-Z])/g, ' $1').toLowerCase(); return text[0].toUpperCase() + text.slice(1); };
