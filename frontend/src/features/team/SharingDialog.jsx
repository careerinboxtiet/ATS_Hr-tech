import { useState } from 'react';
import { usePeople } from '../../api/company.js';
import { useSharing } from '../../api/campaigns.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { useToast } from '../../components/Toast.jsx';

/** Who looks after a campaign and who else can work in it (HH-02.1). */
export function SharingDialog({ campaign, onClose }) {
  const { owner, members } = campaign;
  const people = usePeople();
  // People who have left stay in the lists until someone takes them off.
  const known = (list) => [...people, ...list.filter((p) => !people.some(([id]) => id === p.id)).map((p) => [p.id, p.name])];
  const [ownerId, setOwnerId] = useState(owner.id);
  const [shared, setShared] = useState(members.map((m) => m.id));
  const save = useSharing(campaign);
  const toast = useToast();
  const mutate = (_, options) => save.mutate({ ownerId, userIds: shared.filter((id) => id !== ownerId) }, options);
  return (
    <Dialog open onClose={onClose} title="Who works on this campaign" size="panel">
      <Form mutation={{ ...save, mutate }} onDone={() => { onClose(); toast('Saved. New people have been told.'); }} submitLabel="Save" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="Owner" name="userId" options={known([owner])} value={ownerId} onChange={(e) => setOwnerId(e.target.value)} />
        <fieldset className="group group--tight">
          <legend className="field__label">Shared with</legend>
          {known(members).filter(([id]) => id !== ownerId).map(([id, name]) => (
            <label key={id} className="tickbox"><input type="checkbox" checked={shared.includes(id)} onChange={(e) => setShared(e.target.checked ? [...shared, id] : shared.filter((one) => one !== id))} />{name}</label>
          ))}
          <p className="field__note">They can do everything the owner can. Head HR and SuperAdmins see every campaign anyway.</p>
        </fieldset>
      </Form>
    </Dialog>
  );
}
