import { useParams } from 'react-router';
import { useCampaign } from '../../api/campaigns.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { campaignState } from '../../lib/campaign.js';
import { CampaignForm } from './CampaignForm.jsx';

export function EditCampaignPage() {
  const { id } = useParams();
  return (
    <Loaded query={useCampaign(id)}>
      {(campaign) => (
        <>
          <div className="intro">
            <PageTitle tab={`Edit ${campaign.title}`}>{campaign.title}</PageTitle>
            <p>{campaign.status === 'draft' ? 'Draft. Nobody can apply until you publish it.' : `${campaignState(campaign)}. Changes to skills and rules do not touch scores until you re-score.`}</p>
          </div>
          <CampaignForm key={campaign.id} campaign={campaign} />
        </>
      )}
    </Loaded>
  );
}
