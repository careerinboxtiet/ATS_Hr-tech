import { Link, useParams } from 'react-router';
import { useApplicants, useCompanies, usePlatformCampaigns } from '../../api/platform.js';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { Match } from '../../components/Score.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { campaignState } from '../../lib/campaign.js';
import { SOURCE_LABELS } from '../../lib/constants.js';
import { formatDate } from '../../lib/format.js';

export function PlatformCampaignsPage() {
  const [params, change] = useFilters();
  const [companyId, status, q, page] = ['companyId', 'status', 'q', 'page'].map((name) => params.get(name) ?? '');
  const companies = useCompanies().data ?? [];
  return (
    <>
      <PageTitle>Campaigns</PageTitle>
      <search className="filters">
        <FilterInput label="Search title" value={q} maxLength={100} onChange={(v) => change({ q: v })} />
        <FilterSelect label="Company" value={companyId} onChange={(v) => change({ companyId: v })} options={[['', 'Any'], ...companies.map((c) => [c.id, c.name])]} />
        <FilterSelect label="Status" value={status} onChange={(v) => change({ status: v })} options={[['', 'Any'], ['active', 'Active'], ['draft', 'Draft'], ['closed', 'Closed']]} />
      </search>
      <Loaded query={usePlatformCampaigns({ companyId, status, q, page })} lines={8}>
        {({ items, ...paging }) => (items.length === 0 ? <EmptyState>{companyId || status || q ? 'No campaigns match these filters.' : 'No campaigns yet.'}</EmptyState> : (
          <>
            <table className="table table--cards">
              <thead><tr><th scope="col">Campaign</th><th scope="col">Company</th><th scope="col">Status</th><th scope="col" className="number">Applicants</th><th scope="col" className="number">Shortlisted</th><th scope="col" className="number">Selected</th><th scope="col">Owner</th></tr></thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <th scope="row"><Link className="card__link" to={`/platform/campaigns/${c.id}`}>{c.title}</Link>{c.location && <span className="table__sub">{c.location}</span>}</th>
                    <td data-label="Company">{c.company.name}</td>
                    <td data-label="Status">{campaignState(c)}</td>
                    <td data-label="Applicants" className="number">{c.counts.applicants}</td>
                    <td data-label="Shortlisted" className="number">{c.counts.shortlisted}</td>
                    <td data-label="Selected" className="number">{c.counts.selected}</td>
                    <td data-label="Owner">{c.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paging {...paging} />
          </>
        ))}
      </Loaded>
    </>
  );
}

/** Who applied, without names. Opening one asks for a reason first. */
export function PlatformApplicantsPage() {
  const [params] = useFilters();
  return (
    <Loaded query={useApplicants(useParams().id, params.get('page') ?? '')} lines={8}>
      {({ campaign, items, ...paging }) => (
        <>
          <div className="intro"><PageTitle>{campaign.title}</PageTitle><p>{campaign.company.name}, {campaignState(campaign)}. Names are hidden here. To open someone you say why, and the company can see that you did.</p></div>
          {items.length === 0 ? <EmptyState>No one has applied yet.</EmptyState> : (
            <>
              <table className="table table--cards">
                <thead><tr><th scope="col">Applicant</th><th scope="col">JD Match</th><th scope="col">Stage</th><th scope="col">Came from</th><th scope="col">Applied</th></tr></thead>
                <tbody>
                  {items.map((a, i) => (
                    <tr key={a.id}>
                      <th scope="row"><Link className="card__link" to={`/platform/applications/${a.id}`}>Applicant {(paging.page - 1) * paging.pageSize + i + 1}</Link></th>
                      <td data-label="JD Match"><Match score={a.jdMatch} /></td>
                      <td data-label="Stage"><StageChip stage={a.stage} /></td>
                      <td data-label="Came from">{SOURCE_LABELS[a.source]}</td>
                      <td data-label="Applied">{formatDate(a.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Paging {...paging} />
            </>
          )}
        </>
      )}
    </Loaded>
  );
}
