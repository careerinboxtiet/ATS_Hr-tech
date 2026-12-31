import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { useCampaign } from '../../api/campaigns.js';
import { CopyLink } from '../../components/CopyLink.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { campaignState } from '../../lib/campaign.js';

/** The campaign's header and its tabs. The filters stay when moving between the list and the board. */
export function CampaignLayout() {
  const { id } = useParams();
  const { search } = useLocation();
  return (
    <Loaded query={useCampaign(id)}>
      {(campaign) => (
        <>
          <div className="heading-row">
            <div className="intro">
              <PageTitle>{campaign.title}</PageTitle>
              <p>{[campaignState(campaign), campaign.location].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="actions">
              {campaign.applyUrl && <CopyLink url={campaign.applyUrl} />}
              <Link className="button button--secondary" to={`/app/campaigns/${id}/edit`}>Edit</Link>
              {campaign.status !== 'draft' && <Link className="button button--secondary" to={`/app/campaigns/${id}/uploads/new`}>Upload resumes</Link>}
            </div>
          </div>
          <nav className="tabs" aria-label="Campaign">
            <NavLink to={{ pathname: `/app/campaigns/${id}/candidates`, search }}>Candidates {campaign.counts.applicants}</NavLink>
            <NavLink to={{ pathname: `/app/campaigns/${id}/board`, search }}>Board</NavLink>
            <NavLink to={`/app/campaigns/${id}/needs-attention`}>Needs attention {campaign.counts.needsAttention}</NavLink>
            <NavLink to={`/app/campaigns/${id}/details`}>Details</NavLink>
          </nav>
          <Outlet context={campaign} />
        </>
      )}
    </Loaded>
  );
}
