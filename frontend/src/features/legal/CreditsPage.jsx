import { PageTitle } from '../../components/PageTitle.jsx';

const SOFTWARE = [
  ['React, React Router, TanStack Query and Vite', 'the pages you see', 'MIT'], ['pdf.js', 'reading and showing PDF files', 'Apache 2.0'], ['Mammoth', 'reading Word files', 'BSD 2-Clause'],
  ['Express, Knex, Zod and pg-boss', 'the server', 'MIT'], ['PostgreSQL', 'the database', 'PostgreSQL License'], ['libphonenumber', 'phone numbers', 'MIT'],
];

/** Only what is really in the app. A data set we import later needs its credit here before it goes live (01 §9). */
export const CreditsPage = () => (
  <>
    <div className="intro"><PageTitle>Credits</PageTitle><p>ATS Score Finder is built on open work by other people.</p></div>
    <section className="section">
      <h2>Data</h2>
      <p>Our lists of skills and job titles are our own. They contain no data from O*NET, ESCO or other public lists.</p>
    </section>
    <section className="section section--wide">
      <h2>Software</h2>
      <table className="table table--cards">
        <thead><tr><th scope="col">Name</th><th scope="col">Used for</th><th scope="col">License</th></tr></thead>
        <tbody>{SOFTWARE.map(([name, use, license]) => <tr key={name}><th scope="row">{name}</th><td data-label="Used for">{use}</td><td data-label="License">{license}</td></tr>)}</tbody>
      </table>
    </section>
  </>
);
