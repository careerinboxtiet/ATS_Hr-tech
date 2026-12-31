import { useState } from 'react';
import { useResume, useUploadResume } from '../../api/resume.js';
import { Button } from '../../components/Button.jsx';
import { FileDrop } from '../../components/FileDrop.jsx';
import { Icon } from '../../components/Icon.jsx';

const PROBLEMS = {
  scan: "We can't read this file. It looks like a scan or photo. Upload a PDF or DOCX with text you can select.",
  garbled: "We can't read the letters in this file. Save it again as PDF from the program you wrote it in, then upload it.",
  locked: 'This file is locked. Remove the password and try again.',
  damaged: "We couldn't open this file. Try saving it again as PDF.",
  too_many_pages: 'This file has too many pages to be a resume.',
};
const FAILED = "We couldn't read this file. Try again.";

/** The one resume a candidate has, with a way to replace it. The old one stays until the new one can be read. */
export function ResumeFile() {
  const { data } = useResume();
  const upload = useUploadResume();
  const [replacing, setReplacing] = useState(false);
  const { current, pending } = data;
  const reading = upload.isPending || pending?.status === 'queued';
  const problem = upload.error?.message ?? (pending && !reading && (PROBLEMS[pending.reason] ?? FAILED));

  return (
    <section className="tile" aria-label="Your resume">
      {current && (
        <div className="resume-file">
          <Icon name="file" />
          <div>
            <p className="resume-file__name">{current.fileName}</p>
            <p className="field__note">We could read {current.parseRate}% of the main details</p>
          </div>
          {!reading && !replacing && <Button kind="secondary" size="small" onClick={() => setReplacing(true)}>Replace resume</Button>}
        </div>
      )}
      <p role="status" className={reading ? undefined : 'visually-hidden'}>{reading && `Reading ${pending?.fileName ?? 'your resume'}…`}</p>
      {problem && !reading && (
        <div className="form__error" role="alert">
          <p>{problem}</p>
          {current && <p>We still use {current.fileName}.</p>}
        </div>
      )}
      {!reading && (!current || replacing || problem) && (
        <FileDrop label="Choose a file" accept=".pdf,.docx" rules="PDF or DOCX, up to 5 MB and 10 pages. You can also drop it here." onFiles={([file]) => { setReplacing(false); upload.mutate(file); }} />
      )}
    </section>
  );
}
