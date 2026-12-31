import { Button } from '../../components/Button.jsx';
import { FilterInput, FilterSelect } from '../../components/Filter.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Menu } from '../../components/Menu.jsx';
import { STAGE_LABELS, STAGES } from '../../lib/constants.js';
import { describeFilter, FILTERS, join, SORTS, split } from './filters.js';

/** Several stages at once, as "applied,screened". */
export function StageMenu({ value, onChange }) {
  const stages = value.split(',').filter(Boolean);
  const toggle = (stage, on) => onChange(STAGES.filter((s) => (s === stage ? on : stages.includes(s))).join(','));
  return (
    <Menu label={stages.length ? `Stage: ${stages.length}` : 'Stage'}>
      <fieldset className="popover__list">
        <legend className="visually-hidden">Stage</legend>
        {STAGES.map((s) => <label key={s} className="tickbox"><input type="checkbox" checked={stages.includes(s)} onChange={(e) => toggle(s, e.target.checked)} />{STAGE_LABELS[s]}</label>)}
      </fieldset>
    </Menu>
  );
}

/** Main filters in view, the others behind a button, and a chip for each one in use (Design §6). */
export function FilterBar({ params, change, skills, onBoard }) {
  const value = (name) => params.get(name) ?? '';
  const range = (name, label, { scale = 1, max } = {}) => {
    const [from, to] = split(params.get(name)).map((n) => (n === '' ? '' : Number(n) / scale));
    const set = (a, b) => change({ [name]: join(...[a, b].map((n) => (n === '' || n === undefined || Number.isNaN(Number(n)) ? '' : Math.round(Number(n) * scale)))) });
    return (
      <div className="range">
        <FilterInput label={`${label}, from`} type="number" min="0" max={max} value={from} onChange={(v) => set(v, to)} />
        <FilterInput label="to" aria-label={`${label}, to`} type="number" min="0" max={max} value={to} onChange={(v) => set(from, v)} />
      </div>
    );
  };
  const options = skills.map((s) => [s.skillId, s.name]);
  const active = FILTERS.filter((name) => value(name) && !(onBoard && name === 'stage'));
  const clear = () => change(Object.fromEntries(FILTERS.map((name) => [name, ''])));
  return (
    <>
      <search className="filters">
        <FilterInput label="Search name" value={value('name')} maxLength={100} onChange={(v) => change({ name: v })} />
        <FilterInput label="JD Match, from" type="number" min="0" max="100" value={split(params.get('jd'))[0]} onChange={(v) => change({ jd: join(v, split(params.get('jd'))[1]) })} />
        <FilterSelect label="Has skill" value={value('skill')} onChange={(v) => change({ skill: v })} options={[['', 'Any'], ...options]} />
        <FilterSelect label="Missing" value={value('missing')} onChange={(v) => change({ missing: v })} options={[['', 'Any'], ['none', 'Nothing required'], ...options]} />
        {!onBoard && (
          <StageMenu value={value('stage')} onChange={(stage) => change({ stage })} />
        )}
        <Menu label="More filters">
          <div className="popover__form">
            {range('q_score', 'Resume Quality', { max: 100 })}
            {range('parse', 'Read, in %', { max: 100 })}
            {range('exp', 'Experience, in years', { scale: 12 })}
            {range('notice', 'Notice, in days')}
            {range('ctc', 'Expected CTC, in lakh', { scale: 100_000 })}
            <FilterSelect label="Came by" value={value('source')} onChange={(v) => change({ source: v })} options={[['', 'Any way'], ['link', 'Apply link'], ['bulk', 'Upload']]} />
          </div>
        </Menu>
        {!onBoard && <FilterSelect label="Sort" value={value('sort') || 'jd_desc'} onChange={(v) => change({ sort: v === 'jd_desc' ? '' : v })} options={Object.entries(SORTS)} />}
      </search>
      {active.length > 0 && (
        <ul className="chips" aria-label="Filters in use">
          {active.map((name) => {
            const text = describeFilter(name, value(name), skills);
            return <li key={name}><button type="button" className="chip chip--button" onClick={() => change({ [name]: '' })}>{text}<Icon name="cross" /><span className="visually-hidden">, remove</span></button></li>;
          })}
          <li><Button kind="plain" size="small" onClick={clear}>Clear all</Button></li>
        </ul>
      )}
    </>
  );
}
