import { describe, lineAt, NOT_USED, PART_LABELS, SCORE_LABELS, skillState } from '../lib/scores.js';
import { Icon } from './Icon.jsx';
import { ShowAll } from './ShowAll.jsx';
import { SkillChip } from './SkillChip.jsx';

/** One colour for every score: a colour would read as a verdict. */
export const ScoreRing = ({ label, total }) => (
  <div className="ring" role="img" aria-label={total == null ? `${label}, not scored` : `${label}, ${total} out of 100`}>
    <svg viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r="32" />
      {total > 0 && <circle className="ring__arc" cx="36" cy="36" r="32" pathLength="100" strokeDasharray={`${total} 100`} />}
    </svg>
    <span className="ring__total">{total ?? '–'}</span>
    <span className="ring__label">{total == null ? 'Not scored' : label}</span>
  </div>
);

/** JD Match in a table: the number, then how far along it is. */
export const Match = ({ score }) => (score == null
  ? <span className="field__note">– Not scored</span>
  : <span className="match"><strong>{score}</strong><span className="bar" aria-hidden="true"><span style={{ inlineSize: `${score}%` }} /></span></span>);

/** A score with everything behind it. `text` is the resume, used to quote the words that counted. */
export const ScoreCard = ({ score, text, onShow, children }) => (
  <section className="tile score" aria-label={SCORE_LABELS[score.type]}>
    <div className="score__head"><ScoreRing label={SCORE_LABELS[score.type]} total={score.total} />{children}</div>
    <ScoreParts score={score} text={text} onShow={onShow} />
  </section>
);

export const ScoreParts = ({ score, text, onShow }) => (
  <div className="parts">
    {score.parts.map((part) => (part.used
      ? (
        <details key={part.key} className="part">
          <summary>
            <span className="part__name"><Icon name="chevron" />{PART_LABELS[part.key]}</span>
            <span className="part__points">{part.points.toFixed(1)} of {part.max.toFixed(1)}</span>
            <span className="bar"><span style={{ inlineSize: `${(part.points / part.max) * 100}%` }} /></span>
          </summary>
          <EvidenceList evidence={part.evidence} text={text} onShow={onShow} />
        </details>
      )
      : <p key={part.key} className="part part--unused">{PART_LABELS[part.key]}: {NOT_USED[part.notUsedReason]}</p>))}
  </div>
);

const EvidenceList = ({ evidence, text, onShow }) => (evidence.length === 0
  ? <p className="evidence">Nothing found in the resume.</p>
  : <ShowAll className="evidence" items={evidence} render={(e) => <Evidence e={e} text={text} onShow={onShow} />} />);

/** What the resume says. With `onShow` it becomes a button that finds the words in the resume pane. */
function Evidence({ e, text, onShow }) {
  const state = skillState(e);
  const label = state ? <SkillChip name={e.name} state={state} impliedBy={e.impliedBy} /> : <span className="evidence__text"><Icon name={e.credit === 0 ? 'dash' : 'tick'} />{describe(e)}</span>;
  if (!e.locations?.length) return label;
  if (onShow) return <button type="button" className="evidence__show" onClick={() => onShow(e.locations)}>{label}<span className="visually-hidden">. Show in resume</span></button>;
  const isLine = /^(bullet|keyword)_/.test(e.reason) || state;
  return <>{label}{isLine && <Quote text={text} location={e.locations[0]} />}</>;
}

/** The product's mark: the resume's own words, with the part that counted highlighted. */
export function Quote({ text, location }) {
  const { before, at, after } = lineAt(text, location);
  return <q className="quote">{before}{before || after.trim() ? <mark>{at}</mark> : at}{after}</q>;
}
