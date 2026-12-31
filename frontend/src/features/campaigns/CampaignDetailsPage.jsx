import { useState } from 'react';
import { useOutletContext } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useCloseCampaign } from '../../api/campaigns.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { campaignState, degreeOf, experienceOf, MODE_LABELS, WEIGHT_LABELS } from '../../lib/campaign.js';
import { WEIGHT_KEYS } from '../../lib/constants.js';
import { formatDateTime } from '../../lib/format.js';
import { SharingDialog } from '../team/SharingDialog.jsx';
import { Description } from '../jobs/Description.jsx';

const Facts = ({ facts }) => (
  <dl className="facts">{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);

export function CampaignDetailsPage() {
  const campaign = useOutletContext();
  const { data: me } = useMe();
  const [sharing, setSharing] = useState(false);
  const { currentVersion: v, versions, members } = campaign;
  const names = (importance) => v.skills.filter((s) => s.importance === importance).map((s) => s.name).join(', ');
  return (
    <>
      <Facts facts={[
        ['Status', campaignState(campaign)], ['Apply link', campaign.applyUrl && <a href={campaign.applyUrl}>{campaign.applyUrl}</a>],
        ['Who can find it', campaign.visibility === 'public' ? 'Everyone, in the list of open jobs' : 'Only people who have the link'], ['Department', campaign.department], ['Openings', campaign.openings],
        ['Owner', campaign.owner.name], ['Shared with', members.map((m) => m.name).join(', ')], ['Notice period', MODE_LABELS[campaign.noticePeriodMode]], ['CTC', MODE_LABELS[campaign.ctcMode]],
      ]} />
      {me.role !== 'hr' && <div className="actions"><Button kind="secondary" onClick={() => setSharing(true)}>Change who works on it</Button></div>}
      {sharing && <SharingDialog campaign={campaign} onClose={() => setSharing(false)} />}
      <section className="section">
        <h2>Scoring rules</h2>
        <Facts facts={[
          ['Required skills', names('required')], ['Preferred skills', names('preferred')], ['Experience', experienceOf(v)], ['Degree', degreeOf(v)], ['Other keywords', v.keywords.join(', ')],
          ['Weights', WEIGHT_KEYS.map((key) => `${WEIGHT_LABELS[key]} ${v.weights[key]}`).join(', ')],
        ]} />
      </section>
      <section className="section">
        <h2>Versions of the rules</h2>
        <ul className="lines">{versions.map((one) => <li key={one.id}><span>Version {one.versionNo}{one.id === v.id && ', used now'}</span><span className="field__note">{[one.createdBy, formatDateTime(one.createdAt)].filter(Boolean).join(', ')}</span></li>)}</ul>
      </section>
      <section className="section"><h2>Job description</h2><Description text={campaign.jdText} /></section>
      {campaign.status === 'active' && <CloseCampaign id={campaign.id} />}
    </>
  );
}

function CloseCampaign({ id }) {
  const [open, setOpen] = useState(false);
  const close = useCloseCampaign(id);
  const toast = useToast();
  return (
    <section className="section">
      <h2>Stop taking applications</h2>
      <p>The job page then says that applications are closed. You can open it again with a later closing date.</p>
      <Button kind="danger" onClick={() => setOpen(true)}>Close campaign</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Close this campaign now?" actions={(
        <>
          <Button kind="secondary" onClick={() => setOpen(false)}>Keep it open</Button>
          <Button kind="danger" busy={close.isPending} busyLabel="Closing…" onClick={() => close.mutate(undefined, { onSuccess: () => { setOpen(false); toast('Campaign closed.'); } })}>Close campaign</Button>
        </>
      )}>
        <p>Nobody new can apply. Candidates who already applied stay where they are.</p>
        {close.error && <p className="form__error" role="alert">{close.error.message}</p>}
      </Dialog>
    </section>
  );
}
