import { Fragment, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useApplication } from '../../api/applications.js';
import { useCampaign } from '../../api/campaigns.js';
import { useLive } from '../../api/live.js';
import { useApplicants, useOpened } from '../../api/platform.js';
import { AccountMenu } from '../../components/AccountMenu.jsx';
import { Bell } from '../../components/Bell.jsx';
import { HeaderSearch } from '../../components/HeaderSearch.jsx';
import { Icon } from '../../components/Icon.jsx';
import { OfflineNote } from '../../components/states.jsx';
import { ThemeSelect } from '../../components/ThemeSelect.jsx';
import { Wordmark } from '../../components/Wordmark.jsx';
import { SECTIONS } from '../../lib/settings.js';

const DASHBOARD = ['/app', 'Dashboard', 'home'];
const CAMPAIGNS = ['/app/campaigns', 'Campaigns', 'briefcase'];
const TASKS = ['/app/tasks', 'Tasks', 'tasks'];
const TEAM = ['/app/team', 'Team', 'people'];
const MENUS = {
  hr: [DASHBOARD, CAMPAIGNS, TASKS],
  head_hr: [DASHBOARD, CAMPAIGNS, TASKS, TEAM],
  superadmin: [DASHBOARD, CAMPAIGNS, ['/app/candidates', 'Candidates', 'person'], TASKS, TEAM, ['/app/users', 'Users', 'card'], ['/app/skills', 'Skills', 'tag'], ['/app/audit-log', 'Audit log', 'clock'], ['/app/settings', 'Settings', 'settings']],
  platform_owner: [['/platform', 'Activity', 'home'], ['/platform/companies', 'Companies', 'building'], ['/platform/campaigns', 'Campaigns', 'briefcase'], ['/platform/skills', 'Shared skills', 'tag'], ['/platform/unknown-terms', 'Unknown words', 'search'], ['/platform/audit-log', 'Audit log', 'clock']],
};

/** Staff and platform screens: header, menu at the side, content. The candidate page needs the width, so there the menu shows icons only. */
export function WorkLayout() {
  const { data: me } = useMe();
  useLive();
  const { pathname } = useLocation();
  // Candidates and uploads belong to a campaign, so they are under Campaigns in the menu.
  const current = pathname.replace(/^\/(app|platform)\/(applications|uploads)\b.*/, '/$1/campaigns').split('/').slice(0, 3).join('/');
  const isReview = Boolean(useMatch('/:area/applications/:id'));
  const isPlatform = me.role === 'platform_owner';
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="washes work" data-narrow={isReview || undefined}>
      <a className="skip button button--secondary" href="#content">Skip to the content</a>
      <aside className="side" data-open={open || undefined}>
        <Wordmark />
        <button type="button" className="button button--secondary button--small side__toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><Icon name={open ? 'cross' : 'menu'} />Menu</button>
        <nav id="menu" className="side__menu" aria-label="Main">
          {MENUS[me.role].map(([to, text, icon]) => <Link key={to} to={to} title={text} aria-current={to === current ? 'page' : undefined}><Icon name={icon} /><span>{text}</span></Link>)}
        </nav>
      </aside>
      <header className="work__top">
        {isPlatform ? <PlatformBreadcrumb /> : <Breadcrumb />}
        {!isPlatform && <HeaderSearch />}
        <div className="page__account"><ThemeSelect /><Bell /><AccountMenu /></div>
      </header>
      <main id="content" className="work__main" tabIndex={-1}><OfflineNote /><Outlet /></main>
    </div>
  );
}

/** The names come from the same requests as the page itself, so nothing is asked twice. */
function Breadcrumb() {
  const inCampaign = useMatch('/app/campaigns/:id/*')?.params.id;
  const applicationId = useMatch('/app/applications/:id')?.params.id;
  const campaignId = inCampaign === 'new' ? undefined : inCampaign;
  const inUpload = useMatch('/app/uploads/:uploadId');
  const inSettings = useMatch('/app/settings/:section')?.params.section;
  const { data: campaign } = useCampaign(campaignId);
  const { data: detail } = useApplication(applicationId);
  const trail = [];
  if (inCampaign || applicationId || inUpload) trail.push(['/app/campaigns', 'Campaigns']);
  if (inCampaign === 'new') trail.push([null, 'New campaign']);
  if (inSettings) trail.push(['/app/settings', 'Settings'], [null, SECTIONS[inSettings]]);
  if (inUpload) trail.push([null, 'Uploaded resumes']);
  if (campaign) trail.push([null, campaign.title]);
  if (detail) trail.push([`/app/campaigns/${detail.campaign.id}/candidates`, detail.campaign.title], [null, detail.candidate.name]);
  return <Trail trail={trail} />;
}

function PlatformBreadcrumb() {
  const campaignId = useMatch('/platform/campaigns/:id')?.params.id;
  const applicationId = useMatch('/platform/applications/:id')?.params.id;
  const campaign = useApplicants(campaignId, '').data?.campaign;
  const opened = useOpened(applicationId ?? 'none');
  const trail = [];
  if (campaignId || applicationId) trail.push(['/platform/campaigns', 'Campaigns']);
  if (campaignId && campaign) trail.push([`/platform/campaigns?companyId=${campaign.company.id}`, campaign.company.name], [null, campaign.title]);
  if (opened) trail.push([null, opened.campaign.companyName], [`/platform/campaigns/${opened.campaign.id}`, opened.campaign.title]);
  if (applicationId) trail.push([null, 'Candidate']);
  return <Trail trail={trail} />;
}

/** @param trail [link or null, text] pairs. The last one is this page. */
function Trail({ trail }) {
  if (!trail.length) return <span />;
  return (
    <nav className="breadcrumb" aria-label="You are here">
      {trail.map(([to, text], i) => <Fragment key={i}>{i > 0 && <Icon name="chevron" />}{to ? <Link to={to}>{text}</Link> : <span aria-current={i === trail.length - 1 ? 'page' : undefined}>{text}</span>}</Fragment>)}
    </nav>
  );
}
