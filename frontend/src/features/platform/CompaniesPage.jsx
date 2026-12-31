import { useState } from 'react';
import { Link } from 'react-router';
import { useCompanies, useSaveCompany } from '../../api/platform.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { FilterInput, FilterSelect, useFilters } from '../../components/Filter.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { Menu } from '../../components/Menu.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { formatDate } from '../../lib/format.js';

const STATUS = { active: 'Active', suspended: 'Suspended' };
/** Browsers still list India under its old name. */
const ZONES = [...new Set(['Asia/Kolkata', 'UTC', ...Intl.supportedValuesOf('timeZone').filter((z) => z !== 'Asia/Calcutta')])].map((z) => [z, z.replaceAll('_', ' ')]);

export function CompaniesPage() {
  const [params, change] = useFilters();
  const [q, status] = ['q', 'status'].map((name) => params.get(name) ?? '');
  const [editing, setEditing] = useState(null);
  const add = <Button onClick={() => setEditing({})}>New company</Button>;
  return (
    <>
      <div className="heading-row"><PageTitle>Companies</PageTitle>{add}</div>
      <search className="filters">
        <FilterInput label="Search name" value={q} maxLength={100} onChange={(v) => change({ q: v })} />
        <FilterSelect label="Status" value={status} onChange={(v) => change({ status: v })} options={[['', 'Any'], ...Object.entries(STATUS)]} />
      </search>
      <Loaded query={useCompanies({ q, status })} lines={6}>
        {(items) => (items.length === 0 ? <EmptyState>{q || status ? 'No companies match these filters.' : 'No companies yet. Add the first one with its SuperAdmin.'}</EmptyState> : (
          <table className="table table--cards">
            <thead><tr><th scope="col">Company</th><th scope="col">Status</th><th scope="col" className="number">Users</th><th scope="col" className="number">Campaigns</th><th scope="col" className="number">Applicants</th><th scope="col">Since</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>{items.map((c) => <CompanyRow key={c.id} company={c} onEdit={() => setEditing(c)} />)}</tbody>
          </table>
        ))}
      </Loaded>
      {editing && <CompanyDialog company={editing.id ? editing : undefined} onClose={() => setEditing(null)} />}
    </>
  );
}

function CompanyRow({ company: c, onEdit }) {
  const save = useSaveCompany();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const setStatus = (status, text) => save.mutate({ id: c.id, status }, { onSuccess: () => { setAsking(false); toast(text); } });
  return (
    <tr>
      <th scope="row"><Link to={`/platform/campaigns?companyId=${c.id}`}>{c.name}</Link><span className="table__sub">{c.slug}, {c.timezone}</span></th>
      <td data-label="Status">{STATUS[c.status]}</td>
      <td data-label="Users" className="number">{c.users}</td>
      <td data-label="Campaigns" className="number">{c.campaigns}</td>
      <td data-label="Applicants" className="number">{c.applicants}</td>
      <td data-label="Since">{formatDate(c.createdAt)}</td>
      <td className="table__action">
        <Menu label="Change" name={`Change ${c.name}`}>
          {(close) => (
            <ul className="popover__list">
              <li><Button kind="plain" size="small" onClick={() => { close(); onEdit(); }}>Edit</Button></li>
              <li>{c.status === 'active'
                ? <Button kind="plain" size="small" onClick={() => { close(); save.reset(); setAsking(true); }}>Suspend</Button>
                : <Button kind="plain" size="small" onClick={() => { close(); setStatus('active', `${c.name} is active again.`); }}>Reactivate</Button>}</li>
            </ul>
          )}
        </Menu>
        {save.error && !asking && <p className="form__error" role="alert">{save.error.message}</p>}
        <Dialog open={asking} onClose={() => setAsking(false)} title={`Suspend ${c.name}?`} actions={(
          <>
            <Button kind="secondary" onClick={() => setAsking(false)}>Cancel</Button>
            <Button kind="danger" busy={save.isPending} busyLabel="Working…" onClick={() => setStatus('suspended', `${c.name} is suspended.`)}>Suspend</Button>
          </>
        )}>
          <p>Everyone who works there is logged out at once and can't log in, and their jobs stop taking applications. Nothing is deleted, and you can reactivate the company later.</p>
          {save.error && <p className="form__error" role="alert">{save.error.message}</p>}
        </Dialog>
      </td>
    </tr>
  );
}

function CompanyDialog({ company, onClose }) {
  const save = useSaveCompany();
  const toast = useToast();
  const mutate = ({ name, timezone, slug, fullName, 'superAdmin.fullName': adminName, 'superAdmin.email': email }, options) =>
    save.mutate(company ? { id: company.id, name, timezone } : { name, timezone, slug, superAdmin: { fullName: adminName, email } }, options);
  return (
    <Dialog open onClose={onClose} title={company ? `Change ${company.name}` : 'New company'} size="panel">
      <Form mutation={{ ...save, mutate }} submitLabel={company ? 'Save company' : 'Create and invite'} onDone={(saved, values) => { onClose(); toast(company ? `${saved.name} saved.` : `${saved.name} created. We sent an invite to ${values['superAdmin.email']}.`); }} actions={<Button kind="secondary" onClick={onClose}>Cancel</Button>}>
        <Field label="Company name" name="name" maxLength={120} autoComplete="off" defaultValue={company?.name} help="Candidates see this name on jobs and in emails." />
        {!company && <Field label="Short name" name="slug" maxLength={60} autoComplete="off" help="Small letters, numbers and dashes, like acme-foods. It can't be changed later." />}
        <Field label="Time zone" name="timezone" options={ZONES} defaultValue={company?.timezone ?? 'Asia/Kolkata'} help="Decides when a job closes and when a day starts." />
        {!company && (
          <fieldset className="group">
            <legend>First SuperAdmin</legend>
            <Field label="Full name" name="superAdmin.fullName" autoComplete="off" />
            <Field label="Work email" name="superAdmin.email" type="email" autoComplete="off" help="They get a link to set a password, and invite the others." />
          </fieldset>
        )}
      </Form>
    </Dialog>
  );
}
