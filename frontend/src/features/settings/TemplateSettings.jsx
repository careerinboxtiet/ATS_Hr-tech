import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMe } from '../../api/auth.js';
import { useSaveTemplate, useTemplate, useTemplates } from '../../api/company.js';
import { Button } from '../../components/Button.jsx';
import { Field, Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EMAIL_LABELS, fillExample } from '../../lib/emails.js';

export function TemplateSettings() {
  const [params] = useSearchParams();
  return (
    <>
      <div className="intro"><PageTitle tab="Templates">Emails to candidates</PageTitle><p>The text each email starts with. HR can still change it before one goes out.</p></div>
      <Loaded query={useTemplates()}>
        {(list) => {
          const key = list.some((t) => t.key === params.get('email')) ? params.get('email') : list[0].key;
          return (
            <>
              <nav className="pills" aria-label="Which email">{list.map((t) => <Link key={t.key} to={`?email=${t.key}`} replace preventScrollReset aria-current={t.key === key ? 'page' : undefined}>{EMAIL_LABELS[t.key]}</Link>)}</nav>
              <Template key={key} name={key} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

const Template = ({ name }) => <Loaded query={useTemplate(name)} lines={6}>{(template) => <Editor key={template.subject + template.body} template={template} />}</Loaded>;

function Editor({ template }) {
  const [text, setText] = useState({ subject: template.subject, body: template.body });
  const { data: me } = useMe();
  const example = (one) => fillExample(one, { company_name: me.company.name, hr_name: me.fullName });
  const save = useSaveTemplate(template.key);
  const toast = useToast();
  const type = (event) => setText({ ...text, [event.target.name]: event.target.value });
  return (
    <div className="template">
      <Form mutation={save} onDone={() => toast('Email saved.')} submitLabel="Save email"
        actions={!template.isDefault && <Button kind="secondary" onClick={() => save.mutate(undefined, { onSuccess: () => toast('Back to the default text.') })}>Restore default</Button>}>
        <Field label="Subject" name="subject" maxLength={200} defaultValue={template.subject} onInput={type} />
        <Field label="Email" name="body" rows={12} maxLength={10_000} defaultValue={template.body} onInput={type} />
        <p className="field__note">These are filled in for each candidate: {template.allowedFields.map((f) => `{{${f}}}`).join(' ')}</p>
      </Form>
      <section className="section section--wide" aria-label="Example">
        <h2>How it looks</h2>
        <div className="mail mail--tall"><p className="mail__subject">{example(text.subject)}</p><p className="mail__body">{example(text.body)}</p></div>
      </section>
    </div>
  );
}
