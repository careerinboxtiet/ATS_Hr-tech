import { useState } from 'react';
import { DETAIL_KEYS, useSaveDetails } from '../../api/resume.js';
import { Field, Form } from '../../components/Form.jsx';
import { formatMonth } from '../../lib/format.js';

const LABELS = { name: 'Name', email: 'Email', phone: 'Phone', headline: 'Headline', linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portfolio' };
const TYPES = { email: 'email', phone: 'tel' };
const KINDS = { job: 'Job', internship: 'Internship', project: 'Project' };
const monthValue = (m) => (m ? `${m.year}-${String(m.month).padStart(2, '0')}` : '');
const low = (item) => item.confidence === 'low' && !item.edited;

/** What we read from the resume, open for corrections by the candidate, or by HR for an uploaded one (`applicationId`). Skills are missing on purpose: they count only when the resume shows them. */
export function ResumeDetails({ resume, submitLabel = 'Save details', actions, applicationId, onDone }) {
  const save = useSaveDetails(resume, applicationId);
  return (
    <Form key={resume.parseId} mutation={save} onDone={onDone} submitLabel={submitLabel} actions={actions}>
      <fieldset className="group">
        <legend>{applicationId ? 'Contact' : 'About you'}</legend>
        <div className="grid">
          {DETAIL_KEYS.map((key) => {
            const field = resume.fields.find((f) => f.key === key);
            return (
              <Field key={key} label={LABELS[key]} name={`fields.${key}`} type={TYPES[key]} optional={!['name', 'email', 'phone'].includes(key)} defaultValue={field?.value ?? ''}
                check={field && low(field)} help={!field ? 'Not found in the resume' : field.edited && readAs(field.edited.original)} />
            );
          })}
        </div>
      </fieldset>
      {resume.experiences.length > 0 && (
        <fieldset className="group">
          <legend>Work and projects</legend>
          {resume.experiences.map((e) => <Experience key={e.id} e={e} />)}
        </fieldset>
      )}
      {resume.educations.length > 0 && (
        <fieldset className="group">
          <legend>Education</legend>
          {resume.educations.map((e) => {
            const name = (field) => `educations.${e.id}.${field}`;
            return (
              <div key={e.id} className="grid entry">
                <Field label="Degree" name={name('degree')} defaultValue={e.degree ?? ''} check={low(e)} help={readAs(e.edited?.original?.degree)} />
                <Field label="Field of study" name={name('fieldOfStudy')} optional defaultValue={e.fieldOfStudy ?? ''} />
                <Field label="Institute" name={name('institute')} optional defaultValue={e.institute ?? ''} />
              </div>
            );
          })}
        </fieldset>
      )}
      <p className="field__note">{applicationId ? 'Skills count only when the resume shows them, so they cannot be typed in.' : 'Skills come from your resume. To add one, update your resume and upload it again.'}</p>
    </Form>
  );
}

const readAs = (original) => (original ? `We read: ${original}` : undefined);

function Experience({ e }) {
  const [isCurrent, setIsCurrent] = useState(e.isCurrent);
  const name = (field) => `experiences.${e.id}.${field}`;
  const was = e.edited?.original;
  // The browser's own month picker. Where there is none it is a text box, so the format shows as a hint.
  const month = { type: 'month', placeholder: '2024-07', min: '1950-01' };
  return (
    <div className="entry">
      <p className="entry__kind">{KINDS[e.kind]}</p>
      <div className="grid">
        <Field label="Title" name={name('title')} defaultValue={e.title ?? ''} check={low(e)} help={readAs(was?.title)} />
        {e.kind !== 'project' && <Field label="Employer" name={name('employer')} optional defaultValue={e.employer ?? ''} check={low(e)} help={readAs(was?.employer)} />}
        <Field label="Start" name={name('start')} {...month} defaultValue={monthValue(e.start)} help={readAs(formatMonth(was?.start))} />
        {!isCurrent && <Field label="End" name={name('end')} {...month} defaultValue={monthValue(e.end)} help={readAs(formatMonth(was?.end))} />}
      </div>
      <label className="tickbox"><input type="checkbox" name={name('isCurrent')} checked={isCurrent} onChange={(event) => setIsCurrent(event.target.checked)} />{e.kind === 'project' ? 'Still working on it' : 'I work here now'}</label>
    </div>
  );
}
