import { useDeferredValue, useId, useState } from 'react';
import { useAddSkill } from '../../api/campaigns.js';
import { useSkillSearch } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Icon } from '../../components/Icon.jsx';
import { SKILL_TYPE_LABELS } from '../../lib/campaign.js';

const GROUPS = [['required', 'Required skills', 'Move to preferred', 'preferred'], ['preferred', 'Preferred skills', 'Move to required', 'required']];

export function SkillPicker({ skills, onChange }) {
  const [message, setMessage] = useState('');
  const change = (skillId, values) => onChange(skills.map((s) => (s.skillId === skillId ? { ...s, ...values } : s)));
  const remove = (skill) => { onChange(skills.filter((s) => s.skillId !== skill.skillId)); setMessage(`${skill.name} removed.`); };
  function add(skill) {
    const known = skills.some((s) => s.skillId === skill.id);
    if (!known) onChange([...skills, { skillId: skill.id, name: skill.name, type: skill.type, importance: 'required', needsReview: false }]);
    setMessage(known ? `${skill.name} is already in the list.` : `${skill.name} added as a required skill.`);
  }
  return (
    <fieldset className="group">
      <legend><h2>Skills</h2></legend>
      {GROUPS.map(([importance, title, move, other]) => {
        const group = skills.filter((s) => s.importance === importance);
        return (
          <div key={importance} className="skill-group">
            <h3>{title}</h3>
            {group.length === 0 ? <p className="field__note">None yet{importance === 'required' && '. You need at least one to publish'}</p> : (
              <ul className="skill-rows">
                {group.map((s) => (
                  <li key={s.skillId} data-check={s.needsReview || undefined}>
                    <span className="skill-rows__name">{s.name}</span>
                    {s.needsReview && <Button kind="plain" size="small" onClick={() => change(s.skillId, { needsReview: false })}><span className="skill-rows__check"><Icon name="warning" />Please check</span></Button>}
                    <Button kind="plain" size="small" onClick={() => change(s.skillId, { importance: other, needsReview: false })}>{move}<span className="visually-hidden">: {s.name}</span></Button>
                    <button type="button" className="button button--plain button--small button--icon" aria-label={`Remove ${s.name}`} onClick={() => remove(s)}><Icon name="cross" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <AddSkill onAdd={add} />
      <p role="status" className="field__note">{message}</p>
    </fieldset>
  );
}

function AddSkill({ onAdd }) {
  const id = useId();
  const [text, setText] = useState('');
  const [type, setType] = useState('hard');
  const q = useDeferredValue(text.trim());
  const { data } = useSkillSearch(q);
  const create = useAddSkill();
  const found = q.length > 1 ? data?.items ?? [] : [];
  const isKnown = found.some((s) => [s.name, ...(s.aliases ?? [])].some((n) => n.toLowerCase() === q.toLowerCase()));
  const pick = (skill) => { onAdd(skill); setText(''); document.getElementById(id).focus(); };
  return (
    <div className="field add-skill">
      <label className="field__label" htmlFor={id}>Add a skill</label>
      {/* Enter would send the whole form, so here it picks the first result. */}
      <input id={id} className="input" type="search" autoComplete="off" maxLength={60} value={text} aria-describedby={`${id}-help`}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (found[0]) pick(found[0]); } }} />
      <p id={`${id}-help`} className="field__note">Type two letters or more, then choose from the list</p>
      {q.length > 1 && data && (
        <div className="add-skill__found">
          {found.map((s) => <Button key={s.id} kind="secondary" size="small" onClick={() => pick(s)}>{s.name}</Button>)}
          {!isKnown && (
            <div className="add-skill__new">
              <select className="select" aria-label="Type of the new skill" value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(SKILL_TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <Button kind="secondary" size="small" busy={create.isPending} busyLabel="Adding…" onClick={() => create.mutate({ name: q, type }, { onSuccess: pick })}>Add "{q}" as new skill</Button>
            </div>
          )}
        </div>
      )}
      {create.error && <p className="field__note field__note--error"><Icon name="warning" />{create.error.fields?.name ?? create.error.message}</p>}
    </div>
  );
}
