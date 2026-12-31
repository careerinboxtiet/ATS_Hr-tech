import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { useApplications } from '../../api/applications.js';
import { exportUrl, useRescore } from '../../api/campaigns.js';
import { Button } from '../../components/Button.jsx';
import { CopyLink } from '../../components/CopyLink.jsx';
import { useFilters } from '../../components/Filter.jsx';
import { Paging } from '../../components/Paging.jsx';
import { Match } from '../../components/Score.jsx';
import { StageChip } from '../../components/StageChip.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { formatDate, plural, shortDuration } from '../../lib/format.js';
import { candidateLink } from '../../lib/list-link.js';
import { FilterBar } from './FilterBar.jsx';
import { FILTERS, filtersOf } from './filters.js';
import { MoveTo } from './MoveTo.jsx';

export function RankedListPage() {
  const campaign = useOutletContext();
  const [params, change] = useFilters();
  const filters = filtersOf(params);
  const [rescoring, setRescoring] = useState(false);
  const list = useApplications(campaign.id, filters, { rescoring });
  const older = list.data?.olderRulesCount;
  useEffect(() => { if (older === 0) setRescoring(false); }, [older]);
  const filtered = FILTERS.some((name) => params.get(name));
  return (
    <>
      <FilterBar params={params} change={change} skills={campaign.currentVersion.skills} />
      <Loaded query={list} lines={8}>
        {(data) => (
          <>
            {data.olderRulesCount > 0 && <OlderRules campaignId={campaign.id} count={data.olderRulesCount} busy={rescoring} onStart={() => setRescoring(true)} />}
            {data.unscoredCount > 0 && <p role="status" className="field__note">{plural(data.unscoredCount, 'applicant is', 'applicants are')} waiting for a score. They join the list by themselves.</p>}
            <p role="status" className="visually-hidden">{plural(data.total, 'candidate')} in this list</p>
            {data.items.length === 0
              ? (filtered
                ? <EmptyState action={<Button kind="secondary" onClick={() => change(Object.fromEntries(FILTERS.map((n) => [n, ''])))}>Clear filters</Button>}>No candidates match these filters.</EmptyState>
                : <EmptyState action={campaign.applyUrl && <CopyLink url={campaign.applyUrl} />}>No one has applied yet. Share the apply link, or upload the resumes you have.</EmptyState>)
              : <Candidates key={JSON.stringify(filters)} campaign={campaign} data={data} filters={filters} />}
          </>
        )}
      </Loaded>
    </>
  );
}

const missingText = (skills) => {
  if (!skills.length) return 'None';
  const names = skills.map((s) => s.name);
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ');
};

function OlderRules({ campaignId, count, busy, onStart }) {
  const rescore = useRescore(campaignId);
  return (
    <div className="notice notice--row">
      <p role="status">{busy ? `Scoring again. ${count} left.` : 'Some scores use older rules.'}{rescore.error && ` ${rescore.error.message}`}</p>
      {!busy && <Button kind="secondary" size="small" busy={rescore.isPending} busyLabel="Starting…" onClick={() => rescore.mutate(undefined, { onSuccess: onStart })}>Re-score all</Button>}
    </div>
  );
}

function Candidates({ campaign, data: { items, ...paging }, filters }) {
  const [ticked, setTicked] = useState([]);
  const people = items.filter((a) => ticked.includes(a.id));
  const canMove = (a) => a.stage !== 'withdrawn' && !a.consentWithdrawn;
  const movable = items.filter(canMove);
  const tick = (id, on) => setTicked(on ? [...ticked, id] : ticked.filter((t) => t !== id));
  return (
    <>
      <div className="table-scroll">
        <table className="table table--cards table--ranked">
          <thead>
            <tr>
              <th scope="col"><label className="tick"><input type="checkbox" checked={people.length > 0 && people.length === movable.length} onChange={(e) => setTicked(e.target.checked ? movable.map((a) => a.id) : [])} /><span className="visually-hidden">Tick everyone on this page</span></label></th>
              <th scope="col">Name</th><th scope="col">JD Match</th><th scope="col" className="number">Quality</th><th scope="col" className="number">Read</th><th scope="col">Missing</th>
              <th scope="col" className="number">Experience</th><th scope="col" className="number">Notice</th><th scope="col">Stage</th><th scope="col">Applied</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a, i) => (
              <tr key={a.id} data-ticked={ticked.includes(a.id) || undefined}>
                <td className="table__tick">{canMove(a) && <label className="tick"><input type="checkbox" checked={ticked.includes(a.id)} onChange={(e) => tick(a.id, e.target.checked)} /><span className="visually-hidden">Tick {a.name}</span></label>}</td>
                <th scope="row"><Link className="card__link" to={candidateLink(a.id, filters, (paging.page - 1) * paging.pageSize + i)}>{a.name}</Link></th>
                <td data-label="JD Match">
                  <Match score={a.jdMatch} />
                  {a.olderRules && <span className="chip chip--older">Older rules</span>}
                </td>
                <td data-label="Quality" className="number">{a.quality ?? '–'}</td>
                <td data-label="Read" className="number">{a.parseRate == null ? '–' : `${a.parseRate}%`}</td>
                <td data-label="Missing" className="table__missing">{a.scored ? missingText(a.missingRequired) : '–'}</td>
                <td data-label="Experience" className="number">{shortDuration(a.experienceMonths)}</td>
                <td data-label="Notice" className="number">{a.noticePeriodDays == null ? '–' : a.noticePeriodDays === 0 ? 'Now' : `${a.noticePeriodDays}d`}</td>
                <td data-label="Stage"><StageChip stage={a.stage} />{a.consentWithdrawn && <span className="table__sub">Consent withdrawn</span>}</td>
                <td data-label="Applied">{formatDate(a.submittedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="list-foot"><p className="field__note">Scores help you decide. They don't decide for you.</p><a className="button button--secondary button--small" href={exportUrl(campaign.id, filters)} download>Export to Excel</a><Paging {...paging} /></div>
      {people.length > 0 && (
        <section className="bulk" aria-label="Ticked candidates">
          <p role="status">{people.length} selected</p>
          <MoveTo campaignId={campaign.id} people={people} onMoved={() => setTicked([])} />
          <Button kind="plain" size="small" onClick={() => setTicked([])}>Clear</Button>
        </section>
      )}
    </>
  );
}
