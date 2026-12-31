import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { isWorking, useStartUpload, useUploads } from '../../api/bulk.js';
import { useCampaign } from '../../api/campaigns.js';
import { Button } from '../../components/Button.jsx';
import { FileDrop } from '../../components/FileDrop.jsx';
import { Icon } from '../../components/Icon.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { summaryOf } from '../../lib/bulk.js';
import { SOURCE_NOTE_MAX } from '../../lib/constants.js';
import { formatDateTime, plural } from '../../lib/format.js';

export function NewUploadPage() {
  const { id } = useParams();
  return (
    <Loaded query={useCampaign(id)}>
      {(campaign) => (
        <>
          <div className="intro">
            <Link className="back" to={`/app/campaigns/${id}/candidates`}><Icon name="chevron" />{campaign.title}</Link>
            <PageTitle>Upload resumes</PageTitle>
            <p>For people who did not use the apply link. They are scored with the same rules and join the same list.</p>
          </div>
          <Uploads campaignId={id} />
        </>
      )}
    </Loaded>
  );
}

const Uploads = ({ campaignId }) => (
  <Loaded query={useUploads(campaignId)}>
    {({ items, remaining }) => (
      <>
        {remaining > 0 ? <UploadForm campaignId={campaignId} remaining={remaining} /> : <p className="notice">This campaign has 500 uploaded resumes, which is the most it can have.</p>}
        {items.length > 0 && <Earlier items={items} />}
      </>
    )}
  </Loaded>
);

const megabytes = (files) => `${Math.max(0.1, files.reduce((sum, f) => sum + f.size, 0) / 1024 / 1024).toFixed(1)} MB`;

function UploadForm({ campaignId, remaining }) {
  const [source, setSource] = useState('');
  const [files, setFiles] = useState([]);
  const start = useStartUpload(campaignId);
  const navigate = useNavigate();
  const fieldId = useId();
  const hasSource = source.trim().length > 1;
  function choose(chosen) { start.reset(); setFiles(chosen); }
  return (
    <section className="form" aria-label="New upload">
      <div className="field">
        <label className="field__label" htmlFor={fieldId}>Where did these resumes come from?</label>
        <input id={fieldId} className="input" value={source} maxLength={SOURCE_NOTE_MAX} aria-describedby={`${fieldId}-note`} readOnly={start.isPending} onChange={(e) => setSource(e.target.value)} />
        <p id={`${fieldId}-note`} className="field__note">For example, "Job fair in Pune, 12 December". It is kept with every resume in this upload.</p>
      </div>
      {start.error && <div className="form__error" role="alert"><p>{start.error.fields ? Object.values(start.error.fields)[0] : start.error.message}</p></div>}
      {files.length > 0
        ? (
          <div className="tile">
            <div className="resume-file">
              <Icon name="file" />
              <div>
                <p className="resume-file__name">{files.length === 1 ? files[0].name : plural(files.length, 'file')}</p>
                <p className="field__note">{megabytes(files)}</p>
              </div>
              {!start.isPending && <Button kind="plain" size="small" onClick={() => choose([])}>Choose others</Button>}
            </div>
            {start.isPending && <p role="status">Sending the files. Keep this page open until they are all sent.</p>}
          </div>
        )
        : (
          <FileDrop
            label="Choose resumes" multiple accept=".pdf,.docx,.zip" onFiles={choose} disabled={!hasSource && 'Tell us where these resumes came from first.'}
            rules={`PDF or DOCX files up to 5 MB each, or one ZIP of them up to 200 MB. You can add ${remaining} more to this campaign.`}
          />
        )}
      {files.length > 0 && (
        <div className="form__actions">
          <Button busy={start.isPending} busyLabel="Uploading…" {...(!hasSource && { 'aria-disabled': true })}
            onClick={() => { if (hasSource) start.mutate({ sourceNote: source, files }, { onSuccess: (upload) => navigate(`/app/uploads/${upload.id}`) }); }}>Start upload</Button>
        </div>
      )}
    </section>
  );
}

const Earlier = ({ items }) => (
  <section className="section">
    <h2>Earlier uploads</h2>
    <ul className="lines">
      {items.map((u) => (
        <li key={u.id}>
          <Link to={`/app/uploads/${u.id}`}>{u.sourceNote}</Link>
          <span className="field__note">{isWorking(u) ? `${u.total - u.counts.queued} of ${u.total} read` : u.status === 'failed' ? 'Could not be opened' : summaryOf(u.counts)}, {formatDateTime(u.createdAt)}</span>
        </li>
      ))}
    </ul>
  </section>
);
