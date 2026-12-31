import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { AFTER_FILES, isWorking, useUpload } from '../../api/bulk.js';
import { Icon } from '../../components/Icon.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Paging } from '../../components/Paging.jsx';
import { Loaded } from '../../components/states.jsx';
import { formatDateTime, plural } from '../../lib/format.js';
import { ItemTable } from './ItemTable.jsx';

export function UploadPage() {
  const { uploadId } = useParams();
  const [params] = useSearchParams();
  return <Loaded query={useUpload(uploadId, params.get('page'))} lines={8}>{(upload) => <Upload upload={upload} />}</Loaded>;
}

function Upload({ upload }) {
  const cache = useQueryClient();
  const working = isWorking(upload);
  const { items: { items, ...paging }, counts, total } = upload;
  // The campaign's list and counts are old as soon as the last file is read.
  useEffect(() => { if (!working) for (const key of AFTER_FILES.filter((k) => k !== 'upload')) cache.invalidateQueries({ queryKey: [key] }); }, [working]);
  return (
    <>
      <div className="heading-row">
        <div className="intro">
          <Link className="back" to={`/app/campaigns/${upload.campaignId}/candidates`}><Icon name="chevron" />{upload.campaignTitle}</Link>
          <PageTitle>Uploaded resumes</PageTitle>
          <p>From: {upload.sourceNote}</p>
          <p>Uploaded {formatDateTime(upload.createdAt)}</p>
        </div>
        {!working && <div className="actions"><Link className="button button--secondary" to={`/app/campaigns/${upload.campaignId}/uploads/new`}>Upload more</Link></div>}
      </div>
      {upload.status === 'failed' ? <p className="form__error" role="alert">{upload.failureReason}</p> : (
        <>
          {working ? <Progress read={total - counts.queued} total={total} unpacking={upload.status === 'expanding'} /> : <p role="status">{plural(total, 'file')} read. {counts.done === total ? 'All were added.' : `${counts.done} added.`}</p>}
          <dl className="tally">
            {[['Added', counts.done], ['Duplicates', counts.duplicate], ['Need attention', counts.needsAttention], ['Failed', counts.failed], ...(counts.discarded ? [['Left out', counts.discarded]] : [])].map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
          </dl>
          {!upload.noticesSent && counts.done > 0 && <p className="notice">Your company has not set up its email yet, so these candidates have not been told that you have their resume. A SuperAdmin can set it up.</p>}
          {items.length > 0 && <><ItemTable items={items} /><div className="list-foot"><Paging {...paging} /></div></>}
        </>
      )}
    </>
  );
}

function Progress({ read, total, unpacking }) {
  const text = unpacking ? 'Opening the ZIP' : `${read} of ${total} resumes read`;
  // Spoken at each quarter, not at every file.
  const quarter = Math.floor((read / total) * 4) * 25;
  return (
    <div className="progress">
      <p>{text}. You can leave this page, reading goes on.</p>
      <div className="bar" aria-hidden="true"><span style={{ inlineSize: `${(read / total) * 100}%` }} /></div>
      <p role="status" className="visually-hidden">{unpacking ? text : `${quarter}% of the resumes are read`}</p>
    </div>
  );
}
