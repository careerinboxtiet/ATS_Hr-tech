import { lazy, Suspense, useEffect, useRef } from 'react';
import { resumeUrl } from '../../api/applications.js';
import { Icon } from '../../components/Icon.jsx';
import { Skeleton } from '../../components/states.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';

const VIEWS = { text: 'Text', original: 'Original' };
const OriginalPdf = lazy(() => import('./OriginalPdf.jsx'));

/** `readOnly` is the Platform Owner's look at someone: the text, and never the file itself. */
export function ResumePane({ applicationId, resume, deleted, shown, onShown, readOnly }) {
  const view = useTab(VIEWS, 'view');
  if (!resume) return <section className="review__resume tile" aria-label="Resume"><p>{deleted ? 'This candidate deleted their account, so their resume can no longer be opened.' : `We could not read this resume.${readOnly ? '' : ' Download it to see it.'}`}</p></section>;
  const place = shown?.locations[shown.index];
  const step = (by) => onShown({ ...shown, index: (shown.index + by + shown.locations.length) % shown.locations.length });
  return (
    <section className="review__resume tile" aria-label="Resume">
      <div className="review__bar">
        {readOnly ? <h2>Resume</h2> : <Tabs tabs={VIEWS} param="view" label="How to show the resume" />}
        {shown && (
          <div className="places">
            <span role="status">{shown.index + 1} of {shown.locations.length}</span>
            {shown.locations.length > 1 && (
              <>
                <button type="button" className="button button--secondary button--small button--icon" aria-label="Previous place" onClick={() => step(-1)}><Icon name="up" /></button>
                <button type="button" className="button button--secondary button--small button--icon" aria-label="Next place" onClick={() => step(1)}><Icon name="down" /></button>
              </>
            )}
            <button type="button" className="button button--plain button--small button--icon" aria-label="Remove the highlight" onClick={() => onShown(null)}><Icon name="cross" /></button>
          </div>
        )}
      </div>
      {readOnly || view === 'text' ? <ResumeText resume={resume} place={place} /> : resume.mimeType === 'application/pdf'
        ? <Suspense fallback={<Skeleton lines={8} />}><OriginalPdf applicationId={applicationId} place={place} /></Suspense>
        : <p>This file is a Word document, so it can't be shown here. Highlights are available in Text view. <a href={resumeUrl(applicationId)}>Download the file</a></p>}
    </section>
  );
}

/** Plain text in pieces: headings and the highlighted words are elements, and nothing from a resume is ever read as HTML. */
function ResumeText({ resume: { text, sections }, place }) {
  const mark = useRef(null);
  useEffect(() => { mark.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [place]);
  const headings = sections.filter((s) => s.headingStart != null && s.headingEnd > s.headingStart);
  const cuts = [...new Set([0, text.length, ...headings.flatMap((h) => [h.headingStart, h.headingEnd]), ...(place ? [place.start, place.end] : [])])].filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b);
  return (
    <div className="resume-text">
      {cuts.slice(0, -1).map((start, i) => {
        const piece = text.slice(start, cuts[i + 1]);
        const isPlace = place && start >= place.start && start < place.end;
        const isHeading = headings.some((h) => start >= h.headingStart && start < h.headingEnd);
        if (isPlace) return <mark key={start} ref={start === place.start ? mark : undefined} className="mark--found">{piece}</mark>;
        return isHeading ? <strong key={start}>{piece}</strong> : piece;
      })}
    </div>
  );
}
