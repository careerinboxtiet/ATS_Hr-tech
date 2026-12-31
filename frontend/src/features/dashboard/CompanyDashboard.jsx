import { useState } from 'react';
import { Link } from 'react-router';
import { useDashboard, useSendNotices } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { FilterInput, useFilters } from '../../components/Filter.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { campaignState } from '../../lib/campaign.js';
import { formatDate, plural } from '../../lib/format.js';
import { toQuery } from '../../lib/query.js';
import { Count, Figures } from './Figures.jsx';
import { Greeting } from './Greeting.jsx';

/** Each number opens the list it was counted from, for the same dates (SA-01.3). */
export function CompanyDashboard() {
  const [params, change] = useFilters();
  const range = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const people = (filters) => `/app/candidates${toQuery({ ...range, ...filters })}`;
  const campaigns = (filters) => `/app/campaigns${toQuery({ ...range, ...filters })}`;
  const STAGES = [['Not reviewed', 'unreviewed', 'applied'], ['Shortlisted', 'shortlisted', 'shortlisted'], ['Selected', 'selected', 'selected'], ['Rejected', 'rejected', 'rejected']];
  const counts = (row, filters) => [['Applicants', row.applicants, people(filters)], ...STAGES.map(([label, key, stage]) => [label, row[key], people({ ...filters, stage })])];
  return (
    <>
      <div className="heading-row">
        <Greeting />
        <search className="filters filters--dates">
          <FilterInput label="From" type="date" value={range.from} max={range.to || undefined} onChange={(from) => change({ from })} />
          <FilterInput label="To" type="date" value={range.to} min={range.from || undefined} onChange={(to) => change({ to })} />
          {(range.from || range.to) && <Button kind="plain" size="small" onClick={() => change({ from: '', to: '' })}>All dates</Button>}
        </search>
      </div>
      <Loaded query={useDashboard('company', range)} lines={8}>
        {({ totals: t, byCampaign, byHr, ...email }) => (
          <>
            <EmailNotes {...email} />
            <section className="section section--wide" aria-labelledby="totals">
              <h2 id="totals">{rangeText(range)}</h2>
              <Figures figures={[['Campaigns', t.campaigns, campaigns({})], ['Active', t.active, campaigns({ status: 'active' })], ['Closed', t.closed, campaigns({ status: 'closed' })], ...counts(t, {})]} />
              <p className="field__note">Campaigns by the day they were created, applicants by the day they applied. People who withdrew are not counted.</p>
            </section>
            {byCampaign.length === 0 ? <EmptyState>Nothing happened in these dates.</EmptyState> : (
              <>
                <Counts title="By campaign" first="Campaign" rows={byCampaign.map((c) => ({ id: c.id, counts: counts(c, { campaign: c.id }),
                  name: <><Link to={`/app/campaigns/${c.id}`}>{c.title}</Link><span className="table__sub">{campaignState(c)}, {c.owner.name}</span></> }))} />
                <Counts title="By owner" first="Person" rows={byHr.map((p) => ({ id: p.user.id, counts: [['Campaigns', p.campaigns, campaigns({ owner: p.user.id })], ...counts(p, { owner: p.user.id })], name: p.user.name }))} />
              </>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}

const rangeText = ({ from, to }) => (from && to ? `${formatDate(from)} to ${formatDate(to)}` : from ? `Since ${formatDate(from)}` : to ? `Until ${formatDate(to)}` : 'All dates');

const FIRST = 10;
function Counts({ title, first, rows }) {
  const [all, setAll] = useState(false);
  return (
    <section className="section section--wide">
      <h2>{title}</h2>
      <div className="table-scroll">
        <table className="table table--cards">
          <thead><tr><th scope="col">{first}</th>{rows[0].counts.map(([label]) => <th key={label} scope="col" className="number">{label}</th>)}</tr></thead>
          <tbody>{(all ? rows : rows.slice(0, FIRST)).map((row) => <tr key={row.id}><th scope="row">{row.name}</th>{row.counts.map(([label, value, to]) => <td key={label} data-label={label} className="number"><Count to={to}>{value}</Count></td>)}</tr>)}</tbody>
        </table>
      </div>
      {rows.length > FIRST && !all && <div className="actions"><Button kind="secondary" size="small" onClick={() => setAll(true)}>Show all {rows.length}</Button></div>}
    </section>
  );
}

function EmailNotes({ smtpMissing, failedEmails, waitingNotices }) {
  const send = useSendNotices();
  const toast = useToast();
  return (
    <>
      {smtpMissing && <div className="notice notice--row"><p>Email is not set up. Candidates are not receiving emails.</p><Link className="button button--secondary button--small" to="/app/settings/email">Set up email</Link></div>}
      {!smtpMissing && failedEmails > 0 && <div className="notice notice--row"><p>{plural(failedEmails, 'email')} could not be sent in the last 7 days. Whoever sent them has been told.</p><Link className="button button--secondary button--small" to="/app/settings/email">Check the settings</Link></div>}
      {!smtpMissing && waitingNotices > 0 && (
        <div className="notice notice--row">
          <p>{plural(waitingNotices, 'person', 'people')} from uploaded resumes {waitingNotices === 1 ? 'has' : 'have'} not been told that you hold their data.{send.error && ` ${send.error.message}`}</p>
          <Button kind="secondary" size="small" busy={send.isPending} busyLabel="Sending…" onClick={() => send.mutate(undefined, { onSuccess: ({ queued }) => toast(`${plural(queued, 'privacy notice')} on the way.`) })}>Send privacy notices</Button>
        </div>
      )}
    </>
  );
}
