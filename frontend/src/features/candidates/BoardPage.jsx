import { Link, useOutletContext } from 'react-router';
import { useApplications } from '../../api/applications.js';
import { useFilters } from '../../components/Filter.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { ErrorState, Skeleton } from '../../components/states.jsx';
import { STAFF_STAGES } from '../../lib/constants.js';
import { daysSince, plural } from '../../lib/format.js';
import { candidateLink } from '../../lib/list-link.js';
import { FilterBar } from './FilterBar.jsx';
import { filtersOf } from './filters.js';
import { MoveTo } from './MoveTo.jsx';

export function BoardPage() {
  const campaign = useOutletContext();
  const [params, change] = useFilters();
  const { sort: _, page: __, stage: ___, ...filters } = filtersOf(params);
  return (
    <>
      <FilterBar params={params} change={change} skills={campaign.currentVersion.skills} onBoard />
      <div className="board" role="group" aria-label="Stages" tabIndex={0}>{STAFF_STAGES.map((stage) => <Column key={stage} stage={stage} campaignId={campaign.id} filters={filters} />)}</div>
    </>
  );
}

function Column({ stage, campaignId, filters }) {
  const query = { ...filters, stage };
  const { data, error, refetch } = useApplications(campaignId, query);
  return (
    <section className="column" aria-label={stage}>
      <h2><StageChip stage={stage} /><span className="column__count">{data?.total}</span></h2>
      {!data ? (error ? <ErrorState error={error} onRetry={refetch} /> : <Skeleton lines={2} />) : (
        <ul>
          {data.items.map((a, i) => (
            <li key={a.id} className="board-card">
              <Link to={candidateLink(a.id, query, i)}>{a.name}</Link>
              <p>{a.scored ? <>JD Match <strong>{a.jdMatch}</strong></> : 'Not scored'}{a.scored && a.missingRequired.length > 0 && `, ${a.missingRequired.length} missing`}</p>
              <p className="field__note">{daysSince(a.stageChangedAt) === 0 ? 'Here since today' : `Here for ${plural(daysSince(a.stageChangedAt), 'day')}`}</p>
              <MoveTo campaignId={campaignId} people={[a]} />
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && <Link className="field__note" to={`../candidates?${new URLSearchParams(query)}`}>See all {data.total}</Link>}
      {data?.total === 0 && <p className="field__note">No one here</p>}
    </section>
  );
}
