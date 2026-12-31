import { useState } from 'react';
import { useRetentionPreview, useSaveSettings, useSettings } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { RETENTION_MAX } from '../../lib/constants.js';
import { plural } from '../../lib/format.js';

export const PrivacySettings = () => (
  <>
    <div className="intro"><PageTitle tab="Privacy">How long you keep candidates</PageTitle><p>We erase people you rejected, or who withdrew, this long after that happened: their resume, scores, notes and emails. It happens at night and can't be undone.</p></div>
    <Loaded query={useSettings()} lines={3}>{({ retentionMonths }) => <Editor key={retentionMonths} saved={retentionMonths} />}</Loaded>
  </>
);

/** The number of people who would go is asked for first. With none, there is nothing to confirm (SA-05.4). */
function Editor({ saved }) {
  const [asking, setAsking] = useState(null);
  const preview = useRetentionPreview();
  const save = useSaveSettings();
  const toast = useToast();
  const apply = (months) => save.mutate({ retentionMonths: months }, { onSuccess: () => { setAsking(null); toast(`You now keep candidates for ${plural(months, 'month')}.`); } });
  return (
    <>
      <Form mutation={preview} submitLabel="Save" onDone={({ toPurgeAtNextRun: people }, values) => { const months = Number(values.months); if (people > 0 && months !== saved) setAsking({ people, months }); else apply(months); }}>
        <Field label="Months" name="months" type="number" min={1} max={RETENTION_MAX} defaultValue={saved} help={`Between 1 and ${RETENTION_MAX}. People who are still in a stage are never erased by this.`} />
      </Form>
      {save.error && !asking && <p className="form__error" role="alert">{save.error.message}</p>}
      {asking && (
        <Dialog open onClose={() => setAsking(null)} title={`Erase ${plural(asking.people, 'candidate')} tonight?`} actions={(
          <>
            <Button kind="secondary" onClick={() => setAsking(null)}>Cancel</Button>
            <Button kind="danger" busy={save.isPending} busyLabel="Saving…" onClick={() => apply(asking.months)}>Save and erase</Button>
          </>
        )}>
          <p>With {plural(asking.months, 'month')}, {plural(asking.people, 'rejected or withdrawn candidate is', 'rejected or withdrawn candidates are')} past the limit. We erase them the next night, for good.</p>
          {save.error && <p className="form__error" role="alert">{save.error.message}</p>}
        </Dialog>
      )}
    </>
  );
}
