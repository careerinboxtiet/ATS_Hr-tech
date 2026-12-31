import { useState } from 'react';
import { useResolveTerm, useUnknownTerms } from '../../api/platform.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { FilterSelect, useFilters } from '../../components/Filter.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { SKILL_TYPE_LABELS } from '../../lib/campaign.js';
import { formatDate } from '../../lib/format.js';
import { SkillSearch } from '../skills/SkillSearch.jsx';

const STATUS = [['new', 'To decide'], ['added', 'Added'], ['ignored', 'Ignored']];

/** Words from the skills sections of resumes that we do not know, the most frequent first (PO-03.2). */
export function UnknownTermsPage() {
  const [params, change] = useFilters();
  const status = params.get('status') ?? 'new';
  // { term, as: 'skill' | 'alias' }
  const [adding, setAdding] = useState(null);
  const resolve = useResolveTerm();
  const toast = useToast();
  return (
    <>
      <div className="intro"><PageTitle>Unknown words</PageTitle><p>Words people list as skills that we don't know yet. Until you add one, it counts for nobody's score.</p></div>
      <search className="filters"><FilterSelect label="Show" value={status} onChange={(v) => change({ status: v === 'new' ? '' : v })} options={STATUS} /></search>
      {resolve.error && <p className="form__error" role="alert">{resolve.error.message}</p>}
      <Loaded query={useUnknownTerms({ status, page: params.get('page') ?? '' })} lines={8}>
        {({ items, ...paging }) => (items.length === 0 ? <EmptyState>{status === 'new' ? 'Nothing to decide. New words appear here as resumes come in.' : 'Nothing here yet.'}</EmptyState> : (
          <>
            <table className="table table--cards">
              <thead><tr><th scope="col">Word</th><th scope="col" className="number">Resumes</th><th scope="col" className="number">Companies</th><th scope="col">Last seen</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id}>
                    <th scope="row">{t.term}</th>
                    <td data-label="Resumes" className="number">{t.timesSeen}</td>
                    <td data-label="Companies" className="number">{t.companies}</td>
                    <td data-label="Last seen">{formatDate(t.lastSeenAt)}</td>
                    <td className="table__action">{t.status === 'new' && (
                      <>
                        <Button kind="plain" size="small" onClick={() => setAdding({ term: t, as: 'skill' })}>New skill<span className="visually-hidden"> from {t.term}</span></Button>
                        <Button kind="plain" size="small" onClick={() => setAdding({ term: t, as: 'alias' })}>Same as…<span className="visually-hidden">: {t.term}</span></Button>
                        <Button kind="plain" size="small" onClick={() => resolve.mutate({ id: t.id, action: 'ignore' }, { onSuccess: () => toast(`${t.term} ignored.`) })}>Ignore<span className="visually-hidden"> {t.term}</span></Button>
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
      {adding && <AddDialog {...adding} onClose={() => setAdding(null)} />}
    </>
  );
}

function AddDialog({ term, as, onClose }) {
  const resolve = useResolveTerm();
  const toast = useToast();
  const send = (body, options) => resolve.mutate({ id: term.id, ...body }, options);
  const done = ({ skill }) => { onClose(); toast(as === 'skill' ? `${skill.name} is in the shared list.` : `${term.term} now counts as ${skill.name}.`); };
  if (as === 'skill') {
    return (
      <Dialog open onClose={onClose} title={`Add ${term.term} as a skill`} size="panel">
        <Form mutation={{ ...resolve, mutate: ({ name, type }, options) => send({ action: 'add_skill', name, type }, options) }} onDone={done} submitLabel="Add skill" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
          <Field label="Name" name="name" maxLength={60} defaultValue={term.term} help={`How it is written on screens. "${term.term}" always counts as well.`} />
          <Field label="Type" name="type" options={Object.entries(SKILL_TYPE_LABELS)} />
        </Form>
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onClose} title={`${term.term} is another name for…`} size="panel" actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
      <SkillSearch label="Skill" onPick={(skill) => send({ action: 'add_alias', skillId: skill.id }, { onSuccess: done })} />
      {resolve.error && <p className="form__error" role="alert">{resolve.error.fields ? Object.values(resolve.error.fields)[0] : resolve.error.message}</p>}
    </Dialog>
  );
}
