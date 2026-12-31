import { useState } from 'react';
import { useMergeSkill, useSkillUsage } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Skeleton } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { plural } from '../../lib/format.js';
import { SkillSearch } from './SkillSearch.jsx';

/** Two names for one skill become one. The campaigns that use each are shown first (SA-04.2). */
export function MergeDialog({ skill, onClose }) {
  const [into, setInto] = useState(null);
  const merge = useMergeSkill(skill.id);
  const toast = useToast();
  return (
    <Dialog open onClose={onClose} title={`Merge ${skill.name} into another skill`} size="panel">
      <p>{skill.name} disappears, and its names go to the skill you keep. This can't be undone.</p>
      <Usage skill={skill} />
      {into ? (
        <>
          <Usage skill={into} />
          <p>Campaigns that ask for {skill.name} will ask for {into.name}. Scores stay as they are until a campaign is scored again.</p>
        </>
      ) : (
        <SkillSearch label="Skill to keep" without={[skill.id]} onPick={setInto} />
      )}
      {merge.error && <p className="form__error" role="alert">{merge.error.message}</p>}
      <div className="actions">
        {into && <Button kind="danger" busy={merge.isPending} busyLabel="Merging…" onClick={() => merge.mutate({ intoSkillId: into.id }, { onSuccess: () => { onClose(); toast(`${skill.name} is now part of ${into.name}.`); } })}>Merge into {into.name}</Button>}
        {into && <Button kind="secondary" onClick={() => setInto(null)}>Choose another</Button>}
        <Button kind={into ? 'plain' : 'secondary'} onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}

function Usage({ skill }) {
  const { data } = useSkillUsage(skill.id);
  return (
    <section className="usage">
      <h3>Campaigns that use {skill.name}</h3>
      {!data ? <Skeleton lines={2} /> : typeof data.campaigns === 'number' ? <p>{data.campaigns ? `${plural(data.campaigns, 'campaign')} in ${plural(data.companies, 'company', 'companies')}` : 'None'}</p> : data.campaigns.length === 0 ? <p className="field__note">None</p> : <ul>{data.campaigns.map((c) => <li key={c.id}>{c.title}</li>)}</ul>}
    </section>
  );
}
