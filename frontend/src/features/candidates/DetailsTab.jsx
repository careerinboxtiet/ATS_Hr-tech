import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { useToast } from '../../components/Toast.jsx';
import { ResumeDetails } from '../resume/ResumeDetails.jsx';
import { formatDate, formatDuration, formatLakh, formatMonth, plural } from '../../lib/format.js';

const FLAGS = {
  hidden_text: "This file has text readers can't see. Templates sometimes cause this.",
  tiny_text: 'This file has very small text. Templates sometimes cause this.',
  ocr_layer: 'This file is a scan with text added by software, so some words may be read wrongly.',
};
const FIELDS = { headline: 'Headline', linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portfolio' };
const KINDS = { job: null, internship: 'Internship', project: 'Project' };

export function DetailsTab({ detail: { application: a, candidate, resume }, readOnly }) {
  const notice = a.noticePeriodDays == null ? 'Not answered' : a.noticePeriodDays === 0 ? 'Available immediately' : plural(a.noticePeriodDays, 'day');
  const money = (value) => (value == null ? 'Not answered' : `${formatLakh(value)} a year`);
  const s = resume?.summary;
  const fields = (resume?.fields ?? []).filter((f) => FIELDS[f.key]);
  const contact = (key, value) => <Edited edited={resume?.fields.find((f) => f.key === key)?.edited}>{value ?? 'Not found in the resume'}</Edited>;
  const [correcting, setCorrecting] = useState(false);
  const toast = useToast();
  if (correcting) {
    return <ResumeDetails resume={resume} applicationId={a.id} submitLabel="Save corrections" actions={<Button kind="plain" onClick={() => setCorrecting(false)}>Cancel</Button>}
      onDone={() => { setCorrecting(false); toast('Saved. The score changes in a moment.'); }} />;
  }
  return (
    <div className="details">
      {a.consentWithdrawn && !candidate.deleted && <p className="notice">This candidate has taken back their consent. Do not contact them about this job.</p>}
      {a.flags.map((flag) => FLAGS[flag] && <p key={flag} className="info">{FLAGS[flag]}</p>)}
      {!readOnly && a.source === 'bulk' && a.stage !== 'withdrawn' && resume && <div className="actions"><Button kind="secondary" size="small" onClick={() => setCorrecting(true)}>Correct details</Button></div>}
      <Facts facts={[
        ['Name', contact('name', candidate.name)], ['Email', contact('email', candidate.email && <a href={`mailto:${candidate.email}`}>{candidate.email}</a>)], ['Phone', contact('phone', candidate.phone)],
        ['Notice period', notice], ['Current CTC', money(a.currentCtc)], ['Expected CTC', money(a.expectedCtc)], ['Applied', `${formatDate(a.submittedAt)}, ${a.source === 'link' ? 'by apply link' : 'added by upload'}`],
        ...(a.sourceNote ? [['Came from', a.sourceNote]] : []),
        ...fields.map((f) => [FIELDS[f.key], <Edited key={f.key} edited={f.edited}>{f.value}</Edited>]),
      ]} />
      {s && (
        <Facts facts={[
          ['Total experience', formatDuration(s.totalMonths)], ['Related experience', s.relatedMonths == null ? "We don't know this job title" : formatDuration(s.relatedMonths)],
          ['Internships', s.internshipMonths ? formatDuration(s.internshipMonths) : 'None'], ['Projects', s.projects || 'None'],
        ]} />
      )}
      {resume?.experiences.length > 0 && (
        <section><h2>Work and projects</h2>
          <ul className="lines lines--block">{resume.experiences.map((e) => (
            <li key={e.id}>
              <Edited edited={e.edited} original={e.edited && [e.edited.original?.title, e.edited.original?.employer, monthsOf(e.edited.original ?? {})].filter(Boolean).join(', ')}><strong>{[e.title, e.employer].filter(Boolean).join(', ') || 'No title found'}</strong></Edited>
              <span className="field__note">{[KINDS[e.kind], monthsOf(e)].filter(Boolean).join(', ')}</span>
            </li>
          ))}</ul>
        </section>
      )}
      {resume?.educations.length > 0 && (
        <section><h2>Education</h2>
          <ul className="lines lines--block">{resume.educations.map((e) => (
            <li key={e.id}>
              <Edited edited={e.edited} original={e.edited && [e.edited.original?.degree, e.edited.original?.fieldOfStudy].filter(Boolean).join(' in ')}><strong>{[e.degree, e.fieldOfStudy].filter(Boolean).join(' in ')}</strong></Edited>
              <span className="field__note">{[e.institute, e.inProgress ? 'not finished' : e.endYear, e.marksValue && `${e.marksValue}${e.marksType === 'percent' ? '%' : ' CGPA'}`].filter(Boolean).join(', ')}</span>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}

const monthsOf = ({ start, end, isCurrent }) => (start ? `${formatMonth(start)} to ${isCurrent ? 'now' : formatMonth(end) ?? 'not known'}` : null);
const Facts = ({ facts }) => <dl className="facts facts--tight">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;

/** A corrected value says who corrected it, and shows on request what we had read (HR-05.5). */
const Edited = ({ edited, original, children }) => (
  <>
    {children}
    {edited && (
      <details className="edited">
        <summary>Edited by {edited.by === 'hr' ? 'HR' : 'candidate'}. <span>See original</span></summary>
        <p>We read: {original ?? edited.original ?? 'nothing'}</p>
      </details>
    )}
  </>
);
