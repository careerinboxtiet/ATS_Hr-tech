import { useState } from 'react';
import { useCampaigns, useReassign } from '../../api/campaigns.js';
import { usePeople } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { campaignState } from '../../lib/campaign.js';
import { plural } from '../../lib/format.js';

/** Gives one person's campaigns to someone else, all of them or only some (HH-02). `intro` says why the dialog opened. */
export function ReassignDialog({ from, intro, onClose }) {
  const list = useCampaigns({ owner: from.id, pageSize: 100 });
  const people = usePeople().filter(([id]) => id !== from.id);
  const reassign = useReassign();
  const toast = useToast();
  const [kept, setKept] = useState([]);
  function mutate({ userId, campaignIds }, options) {
    reassign.mutate({ userId, campaignIds }, { onSuccess: () => { options.onSuccess(); toast(`${plural(campaignIds.length, 'campaign')} handed over.`); } });
  }
  return (
    <Dialog open onClose={onClose} title={`Campaigns of ${from.name}`} size="panel">
      {intro && <p>{intro}</p>}
      <Loaded query={list}>
        {({ items }) => {
          const open = items.filter((c) => c.status !== 'closed');
          if (!open.length) return <><p>{from.name} looks after no open campaigns.</p><div className="actions"><Button kind="secondary" onClick={onClose}>Close</Button></div></>;
          const campaignIds = open.map((c) => c.id).filter((id) => !kept.includes(id));
          return (
            <Form extra={{ campaignIds }} blocked={campaignIds.length ? undefined : 'Tick at least one campaign.'} mutation={{ ...reassign, mutate }} onDone={onClose} submitLabel="Hand over" actions={<Button kind="secondary" onClick={onClose}>Not now</Button>}>
              <fieldset className="group group--tight">
                <legend className="field__label">Campaigns</legend>
                {open.map((c) => <label key={c.id} className="tickbox"><input type="checkbox" checked={!kept.includes(c.id)} onChange={(e) => setKept(e.target.checked ? kept.filter((id) => id !== c.id) : [...kept, c.id])} />{c.title}<span className="field__note">{campaignState(c)}</span></label>)}
              </fieldset>
              <Field key={people.length} label="New owner" name="userId" options={[['', 'Choose a person'], ...people]} help={`They are told about it. ${from.name} can still open a campaign only if it is also shared with them.`} />
            </Form>
          );
        }}
      </Loaded>
    </Dialog>
  );
}
