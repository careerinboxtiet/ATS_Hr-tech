import { Link, useSearchParams } from 'react-router';
import { useCampaigns, usePin } from '../../api/campaigns.js';
import { useDashboard } from '../../api/company.js';
import { Icon } from '../../components/Icon.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { campaignState } from '../../lib/campaign.js';
import { plural } from '../../lib/format.js';
import { Figures } from './Figures.jsx';
import { Greeting } from './Greeting.jsx';

const create = <Link className="button button--primary" to="/app/campaigns/new">New campaign</Link>;

export const HrDashboard = () => (
  <>
    <div className="heading-row"><Greeting />{create}</div>
    <Loaded query={useDashboard('hr')} lines={6}>
      {({ tiles, pinned }) => (
        <>
          <Figures figures={[['Active campaigns', tiles.activeCampaigns, '/app/campaigns?status=active'], ['Applicants', tiles.applicants], ['Shortlisted', tiles.shortlisted], ['Selected', tiles.selected]]} />
          <MyCampaigns pinned={pinned} />
        </>
      )}
    </Loaded>
  </>
);

const SHOW = { pinned: 'Pinned', active: 'Active', draft: 'Drafts', closed: 'Closed' };
const NONE = { pinned: 'Nothing pinned. Use the pin on a campaign to keep it here.', active: 'No active campaigns. Create one to start receiving applications.', draft: 'No drafts.', closed: 'No closed campaigns.' };

function MyCampaigns({ pinned }) {
  const [params] = useSearchParams();
  const show = SHOW[params.get('show')] ? params.get('show') : pinned.length ? 'pinned' : 'active';
  const list = useCampaigns({ status: show === 'pinned' ? 'active' : show, pageSize: 12 });
  return (
    <section className="section section--wide" aria-labelledby="my-campaigns">
      <div className="heading-row">
        <h2 id="my-campaigns">Campaigns</h2>
        <nav className="pills pills--end" aria-label="Which campaigns">{Object.entries(SHOW).map(([key, text]) => <Link key={key} to={`?show=${key}`} replace preventScrollReset aria-current={key === show ? 'page' : undefined}>{text}</Link>)}</nav>
      </div>
      {show === 'pinned' ? <Cards items={pinned} empty={NONE.pinned} /> : (
        <Loaded query={list}>
          {({ items, total }) => <><Cards items={items} empty={NONE[show]} />{total > items.length && <Link to={`/app/campaigns?status=${show}`}>See all {total}</Link>}</>}
        </Loaded>
      )}
    </section>
  );
}

const Cards = ({ items, empty }) => (items.length === 0 ? <EmptyState>{empty}</EmptyState> : <ul className="cards">{items.map((c) => <li key={c.id}><CampaignCard campaign={c} /></li>)}</ul>);

const daysLeft = (n) => (n == null ? null : n === 0 ? 'last day' : `${plural(n, 'day')} left`);

function CampaignCard({ campaign: c }) {
  const pin = usePin();
  return (
    <article className="tile card campaign">
      <h3><Link className="card__link" to={c.status === 'draft' ? `/app/campaigns/${c.id}/edit` : `/app/campaigns/${c.id}/candidates`}>{c.title}</Link></h3>
      <button type="button" className="button button--plain button--small button--icon campaign__pin" aria-pressed={c.pinned} aria-label={`Pin ${c.title}`} title={c.pinned ? 'Unpin' : 'Pin'} onClick={() => pin.mutate({ id: c.id, pinned: !c.pinned })}><Icon name="pin" /></button>
      <p className="field__note">{[c.location, c.status === 'active' ? daysLeft(c.daysLeft) : campaignState(c)].filter(Boolean).join(', ') || 'No closing date'}</p>
      <p className="campaign__count"><strong>{c.counts.applicants}</strong> {c.counts.applicants === 1 ? 'applicant' : 'applicants'}{c.counts.newToday > 0 && <span className="campaign__new">{c.counts.newToday} new today</span>}</p>
    </article>
  );
}
