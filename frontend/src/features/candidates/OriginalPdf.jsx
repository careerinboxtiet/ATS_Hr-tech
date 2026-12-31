import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { resumeUrl, usePositions } from '../../api/applications.js';
import { ErrorState, Skeleton } from '../../components/states.jsx';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Loaded only when someone opens "Original": the PDF library is larger than the rest of the app together. */
export default function OriginalPdf({ applicationId, place }) {
  const [{ pages, error }, setState] = useState({});
  const { data } = usePositions(applicationId);
  useEffect(() => {
    const task = getDocument({ url: resumeUrl(applicationId, { view: true }), isEvalSupported: false });
    let current = true;
    task.promise.then(async (pdf) => Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1))))
      .then((all) => current && setState({ pages: all }), () => current && setState({ error: { message: "We couldn't show this file. Use Text view, or download it." } }));
    return () => { current = false; task.destroy(); };
  }, [applicationId]);
  if (error) return <ErrorState error={error} />;
  if (!pages) return <Skeleton lines={8} />;
  const boxes = place ? (data?.ranges ?? []).filter((r) => r.start < place.end && r.end > place.start) : [];
  return <div className="pdf">{pages.map((page) => <Page key={page.pageNumber} page={page} boxes={boxes.filter((b) => b.page === page.pageNumber)} isFirst={boxes[0]?.page === page.pageNumber} />)}</div>;
}

/** The page as a picture, with outlines over the words. Sizes are shares of the page, so they fit at every width. */
function Page({ page, boxes, isFirst }) {
  const canvas = useRef(null);
  const first = useRef(null);
  const { width, height } = page.getViewport({ scale: 1 });
  useEffect(() => {
    const viewport = page.getViewport({ scale: 2 });
    Object.assign(canvas.current, { width: viewport.width, height: viewport.height });
    const task = page.render({ canvas: canvas.current, viewport });
    task.promise.catch(() => {});
    return () => task.cancel();
  }, [page]);
  const at = boxes[0]?.start;
  useEffect(() => { if (isFirst) first.current?.scrollIntoView({ block: 'center' }); }, [at, isFirst]);
  const share = (n, of) => `${(n / of) * 100}%`;
  return (
    <div className="pdf__page">
      <canvas ref={canvas} role="img" aria-label={`Page ${page.pageNumber} of the resume. The Text view has the same words as text.`} />
      {boxes.map(({ start, box: [x, y, w, h] }, i) => <span key={start} ref={i === 0 ? first : undefined} className="pdf__box" style={{ left: share(x, width), top: share(y, height), width: share(w, width), height: share(h, height) }} />)}
    </div>
  );
}
