import { useState } from 'react';
import { useMe } from '../../api/auth.js';
import { useSaveSkill, useSkills } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { Icon } from '../../components/Icon.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { SKILL_TYPE_LABELS } from '../../lib/campaign.js';
import { MergeDialog } from './MergeDialog.jsx';
import { SkillSearch } from './SkillSearch.jsx';

const TYPES = Object.entries(SKILL_TYPE_LABELS);

/** A company's list, and for the Platform Owner the shared one behind all of them. Both only change their own. */
export function SkillsPage() {
  const isShared = useMe().data.role === 'platform_owner';
  const [params, change] = useFilters();
  const [q, type, scope, page] = ['q', 'type', 'scope', 'page'].map((name) => params.get(name) ?? '');
  // null: closed, {}: a new one, otherwise the skill to change.
  const [editing, setEditing] = useState(null);
  const [merging, setMerging] = useState(null);
  return (
    <>
      <div className="heading-row">
        <div className="intro"><PageTitle>{isShared ? 'Shared skills' : 'Skills'}</PageTitle><p>The skills we look for in resumes and job descriptions, with the other names people write for them. {isShared ? 'Every company uses this list, so a change counts for all of them at once.' : 'You can change the ones your company added.'}</p></div>
        <Button onClick={() => setEditing({})}>Add skill</Button>
      </div>
      <search className="filters">
        <FilterInput label="Search" value={q} maxLength={100} onChange={(v) => change({ q: v })} />
        <FilterSelect label="Type" value={type} onChange={(v) => change({ type: v })} options={[['', 'Any'], ...TYPES]} />
        {!isShared && <FilterSelect label="Added by" value={scope} onChange={(v) => change({ scope: v })} options={[['', 'Anyone'], ['company', 'Your company'], ['shared', 'Shared list']]} />}
      </search>
      <Loaded query={useSkills({ q, type, scope, page })} lines={8}>
        {({ items, ...paging }) => (items.length === 0 ? <EmptyState>{q || type || scope ? 'No skills match these filters.' : 'No skills yet.'}</EmptyState> : (
          <>
            <table className="table table--cards">
              <thead><tr><th scope="col">Skill</th><th scope="col">Type</th><th scope="col">Also written as</th><th scope="col">{isShared ? 'Also proves' : 'Added by'}</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.name}</th>
                    <td data-label="Type">{SKILL_TYPE_LABELS[s.type]}</td>
                    <td data-label="Also written as">{s.aliases.join(', ') || '–'}</td>
                    {isShared ? <td data-label="Also proves">{s.implies.map((i) => i.name).join(', ') || '–'}</td> : <td data-label="Added by">{s.scope === 'company' ? 'Your company' : 'Shared list'}</td>}
                    <td className="table__action">{(isShared || s.scope === 'company') && (
                      <>
                        <Button kind="plain" size="small" onClick={() => setEditing(s)}>Edit<span className="visually-hidden"> {s.name}</span></Button>
                        <Button kind="plain" size="small" onClick={() => setMerging(s)}>Merge<span className="visually-hidden"> {s.name} into another skill</span></Button>
                      </>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paging {...paging} />
          </>
        ))}
      </Loaded>
      {editing && <SkillDialog skill={editing.id ? editing : undefined} onClose={() => setEditing(null)} />}
      {merging && <MergeDialog skill={merging} onClose={() => setMerging(null)} />}
    </>
  );
}

function SkillDialog({ skill, onClose }) {
  const [implies, setImplies] = useState(skill?.implies);
  const save = useSaveSkill();
  const toast = useToast();
  const mutate = ({ name, type, aliases }, options) => save.mutate({ id: skill?.id, name, type, aliases: aliases.split('\n').map((a) => a.trim()).filter(Boolean),
    ...(implies && { relations: implies.map((s) => ({ relatedSkillId: s.id, relation: 'implies' })) }) }, options);
  // Adding a word we already know gives back that skill instead of a second one.
  const done = (saved, { name }) => { onClose(); toast(skill || saved.name === name.trim() ? `${saved.name} saved. Scores change when a campaign is scored again.` : `We already had this one, as ${saved.name}.`); };
  return (
    <Dialog open onClose={onClose} title={skill ? `Change ${skill.name}` : 'Add skill'} size="panel">
      <Form mutation={{ ...save, mutate }} onDone={done} submitLabel="Save skill" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="Name" name="name" maxLength={60} defaultValue={skill?.name} />
        <Field label="Type" name="type" options={TYPES} defaultValue={skill?.type} />
        <Field label="Also written as" name="aliases" optional rows={5} defaultValue={skill?.aliases.join('\n')} help="One on each line. A resume with any of these counts as having the skill." />
        {implies && (
          <>
            <div className="field">
              <span className="field__label">Also proves</span>
              {implies.length === 0 ? <p className="field__note">Nothing yet. Someone who knows Express also knows Node.js, for example.</p>
                : <ul className="chips">{implies.map((s) => <li key={s.id}><Button kind="secondary" size="small" onClick={() => setImplies(implies.filter((i) => i.id !== s.id))}>{s.name}<Icon name="cross" /><span className="visually-hidden">Remove</span></Button></li>)}</ul>}
            </div>
            <SkillSearch label="Add a skill it proves" without={[skill.id, ...implies.map((s) => s.id)]} onPick={(s) => setImplies([...implies, s])} />
          </>
        )}
      </Form>
    </Dialog>
  );
}
