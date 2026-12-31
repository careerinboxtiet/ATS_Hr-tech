import { Link } from 'react-router';
import { useActivity } from '../../api/platform.js';
import { Button } from '../../components/Button.jsx';
import { FilterInput, useFilters } from '../../components/Filter.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { Figures } from '../dashboard/Figures.jsx';

const FIGURES = [['Campaigns created', 'campaignsCreated'], ['Applicants', 'applicants'], ['Stage changes', 'stageMoves'], ['Emails sent', 'emailsSent']];

/** What happened in every company, in numbers only (G-16). */
export function PlatformPage() {
  const [params, change] = useFilters();
  const range = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  return (
    <>
      <div className="heading-row">
        <PageTitle>Activity</PageTitle>
        <search className="filters filters--dates">
          <FilterInput label="From" type="date" value={range.from} max={range.to || undefined} onChange={(from) => change({ from })} />
          <FilterInput label="To" type="date" value={range.to} min={range.from || undefined} onChange={(to) => change({ to })} />
          {(range.from || range.to) && <Button kind="plain" size="small" onClick={() => change({ from: '', to: '' })}>All dates</Button>}
        </search>
      </div>
      <Loaded query={useActivity(range)} lines={8}>
        {({ totals, byCompany }) => (byCompany.length === 0 ? <EmptyState action={<Link className="button button--primary" to="/platform/companies">Add a company</Link>}>No companies yet.</EmptyState> : (
          <>
            <Figures figures={[['Companies', byCompany.length, '/platform/companies'], ...FIGURES.map(([label, key]) => [label, totals[key]])]} />
            <section className="section section--wide">
              <h2>By company</h2>
              <table className="table table--cards">
                <thead><tr><th scope="col">Company</th>{FIGURES.map(([label]) => <th key={label} scope="col" className="number">{label}</th>)}</tr></thead>
                <tbody>
                  {byCompany.map((c) => (
                    <tr key={c.id}>
                      <th scope="row"><Link to={`/platform/campaigns?companyId=${c.id}`}>{c.name}</Link>{c.status === 'suspended' && <span className="table__sub">Suspended</span>}</th>
                      {FIGURES.map(([label, key]) => <td key={key} data-label={label} className="number">{c[key]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="field__note">Each day is counted in the company's own time zone.</p>
            </section>
          </>
        ))}
      </Loaded>
    </>
  );
}
