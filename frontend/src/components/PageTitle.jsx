import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/** The page's h1 and its browser tab text. After moving to another page it takes focus, so
 * screen readers read it. `focus` does the same for a new step on the same page. */
export function PageTitle({ tab, focus, children }) {
  const heading = useRef(null);
  const { key, pathname } = useLocation();
  // The path, not the key: changing a tab or a filter must leave focus where it is.
  useEffect(() => { if (focus || key !== 'default') heading.current.focus(); }, [focus, pathname]);
  return (
    <>
      <title>{`${tab ?? children} · ATS Score Finder`}</title>
      <h1 ref={heading} tabIndex={-1}>{children}</h1>
    </>
  );
}
