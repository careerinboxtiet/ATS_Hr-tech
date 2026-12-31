import { Link, useSearchParams } from 'react-router';
import { useCampaigns } from '../../api/campaigns.js';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { usePeople } from '../../api/company.js';
import { useMe } from '../../api/auth.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { campaignState } from '../../lib/campaign.js';

const STATUS = [['', 'All'], ['active', 'Active'], ['draft', 'Drafts'], ['closed', 'Closed']];
const create = <Link className="button button--primary" to="/app/campaigns/new">New campaign</Link>;

export function CampaignsPage() {
  const [params, change] = useFilters();
  const { data: me } = useMe();
  const people = usePeople();
  const [status, q, page, owner, from, to] = ['status', 'q', 'page', 'owner', 'from', 'to'].map((name) => params.get(name) ?? '');
  const filtered = Boolean(status || q || owner || from || to);
  return (
    <>
      <div className="heading-row"><PageTitle>Campaigns</PageTitle>{create}</div>
      <div className="filters">
        <StatusLinks current={status} />
        <FilterInput label="Search title" value={q} onChange={(v) => change({ q: v })} maxLength={100} />
        {me.role !== 'hr' && <FilterSelect label="Owner" value={owner} onChange={(v) => change({ owner: v })} options={[['', 'Anyone'], ...people]} />}
        {(from || to) && <><FilterInput label="Created from" type="date" value={from} onChange={(v) => change({ from: v })} /><FilterInput label="to" type="date" value={to} onChange={(v) => change({ to: v })} /></>}
      </div>
      <Loaded query={useCampaigns({ status, q, page, owner, from, to })}>
        {({ items, ...paging }) => (items.length === 0
          ? (filtered
            ? <EmptyState action={<Link className="button button--secondary" to="/app/campaigns">Clear filters</Link>}>No campaigns match these filters.</EmptyState>
            : <EmptyState action={create}>No campaigns yet. Create your first one to start receiving applications.</EmptyState>)
          : (
            <>
              <CampaignTable items={items} />
              <Paging {...paging} />
            </>
          ))}
      </Loaded>
    </>
  );
}

function StatusLinks({ current }) {
  const [params] = useSearchParams();
  const to = (key) => { const next = new URLSearchParams(params); next.delete('page'); if (key) next.set('status', key); else next.delete('status'); return `?${next}`; };
  return <nav className="pills" aria-label="Campaign status">{STATUS.map(([key, text]) => <Link key={key} to={to(key)} replace preventScrollReset aria-current={key === current ? 'page' : undefined}>{text}</Link>)}</nav>;
}

const CampaignTable = ({ items }) => (
  <table className="table table--cards">
    <thead><tr><th scope="col">Campaign</th><th scope="col">Status</th><th scope="col" className="number">Applicants</th><th scope="col" className="number">New today</th><th scope="col" className="number">Shortlisted</th><th scope="col">Owner</th></tr></thead>
    <tbody>
      {items.map((c) => (
        <tr key={c.id}>
          <th scope="row">
            <Link className="card__link" to={c.status === 'draft' ? `/app/campaigns/${c.id}/edit` : `/app/campaigns/${c.id}/candidates`}>{c.title}</Link>
            <span className="table__sub">{[c.department, c.location].filter(Boolean).join(', ')}</span>
          </th>
          <td data-label="Status">{campaignState(c)}</td>
          <td data-label="Applicants" className="number">{c.counts.applicants}</td>
          <td data-label="New today" className="number">{c.counts.newToday}</td>
          <td data-label="Shortlisted" className="number">{c.counts.shortlisted}</td>
          <td data-label="Owner">{c.owner.name}</td>
        </tr>
      ))}
    </tbody>
  </table>
);
