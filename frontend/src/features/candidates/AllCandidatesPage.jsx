import { Link } from 'react-router';
import { useAllCandidates, useTopCandidates } from '../../api/applications.js';
import { useCampaign, useCampaigns } from '../../api/campaigns.js';
import { useUsers } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { Match } from '../../components/Score.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { formatDate } from '../../lib/format.js';
import { StageMenu } from './FilterBar.jsx';
import { join, SORTS, split } from './filters.js';

const TABS = { all: 'All', top: 'Top candidates' };
const FILTERS = ['name', 'campaign', 'owner', 'stage', 'jd', 'source', 'from', 'to'];

/** Everyone in every campaign of the company (SA-02). */
export function AllCandidatesPage() {
  const tab = useTab(TABS);
  return (
    <>
      <PageTitle>Candidates</PageTitle>
      <Tabs tabs={TABS} label="Candidates" />
      {tab === 'top' ? <Top /> : <Everyone />}
    </>
  );
}

function Everyone() {
  const [params, change] = useFilters();
  const value = (name) => params.get(name) ?? '';
  const filters = Object.fromEntries([...FILTERS, 'sort', 'page'].map((name) => [name, value(name)]));
  const [from, to] = split(params.get('jd'));
  const users = useUsers().data ?? [];
  const campaigns = useCampaignOptions(value('campaign'));
  const clear = () => change(Object.fromEntries(FILTERS.map((name) => [name, ''])));
  const filtered = FILTERS.some(value);
  return (
    <>
      <search className="filters">
        <FilterInput label="Search name" value={value('name')} maxLength={100} onChange={(v) => change({ name: v })} />
        <FilterSelect label="Campaign" value={value('campaign')} onChange={(v) => change({ campaign: v })} options={[['', 'Any'], ...campaigns]} />
        <FilterSelect label="Owner" value={value('owner')} onChange={(v) => change({ owner: v })} options={[['', 'Anyone'], ...users.map((u) => [u.id, u.name])]} />
        <FilterInput label="JD Match, from" type="number" min="0" max="100" value={from} onChange={(v) => change({ jd: join(v, to) })} />
        <FilterSelect label="Came by" value={value('source')} onChange={(v) => change({ source: v })} options={[['', 'Any way'], ['link', 'Apply link'], ['bulk', 'Upload']]} />
        <FilterInput label="Applied from" type="date" value={value('from')} onChange={(v) => change({ from: v })} />
        <FilterInput label="Applied to" type="date" value={value('to')} onChange={(v) => change({ to: v })} />
        <FilterSelect label="Sort" value={value('sort') || 'applied_desc'} onChange={(v) => change({ sort: v === 'applied_desc' ? '' : v })} options={Object.entries(SORTS)} />
        <StageMenu value={value('stage')} onChange={(stage) => change({ stage })} />
        {filtered && <Button kind="plain" size="small" onClick={clear}>Clear all</Button>}
      </search>
      <Loaded query={useAllCandidates(filters)} lines={8}>
        {({ items, ...paging }) => (items.length === 0
          ? <EmptyState action={filtered && <Button kind="secondary" onClick={clear}>Clear filters</Button>}>{filtered ? 'No candidates match these filters.' : 'No one has applied to your company yet.'}</EmptyState>
          : <><p role="status" className="visually-hidden">{paging.total} in this list</p><Table items={items} withMoves /><div className="list-foot"><p className="field__note">A score belongs to one job. Two people from different jobs can't be compared by it.</p><Paging {...paging} /></div></>)}
      </Loaded>
    </>
  );
}

const Top = () => (
  <Loaded query={useTopCandidates()} lines={8}>
    {(items) => (items.length === 0 ? <EmptyState>No one has a score yet.</EmptyState> : (
      <>
        <p className="field__note">The best JD Match scores in open campaigns, each for its own job. They are not a ranking of people across jobs.</p>
        <Table items={items} />
      </>
    ))}
  </Loaded>
);

// ponytail: the 100 newest campaigns, and the one in the address. Swap the list for a search if a company has more.
function useCampaignOptions(current) {
  const list = (useCampaigns({ pageSize: 100 }).data?.items ?? []).map((c) => [c.id, c.title]);
  const { data: one } = useCampaign(current);
  return one && !list.some(([id]) => id === one.id) ? [[one.id, one.title], ...list] : list;
}

const Table = ({ items, withMoves }) => (
  <div className="table-scroll">
    <table className="table table--cards">
      <thead><tr><th scope="col">Name</th><th scope="col">Job</th><th scope="col">JD Match</th><th scope="col" className="number">Quality</th><th scope="col">Stage</th>{withMoves && <th scope="col">Last moved by</th>}<th scope="col">Applied</th></tr></thead>
      <tbody>
        {items.map((a) => (
          <tr key={a.id}>
            <th scope="row"><Link className="card__link" to={`/app/applications/${a.id}`}>{a.name}</Link></th>
            <td data-label="Job">{a.jobTitle}</td>
            <td data-label="JD Match"><Match score={a.jdMatch} /></td>
            <td data-label="Quality" className="number">{a.quality ?? '–'}</td>
            <td data-label="Stage"><StageChip stage={a.stage} /></td>
            {withMoves && <td data-label="Last moved by">{a.lastMovedBy ?? '–'}</td>}
            <td data-label="Applied">{formatDate(a.submittedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
