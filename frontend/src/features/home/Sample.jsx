import { useState } from 'react';
import { ScoreRing } from '../../components/Score.jsx';
import { PART_LABELS } from '../../lib/scores.js';
import { JOB, POINTS, RESUME, TOTAL } from './sample-data.js';

/** Choose a part of the score, and the words that earned it light up. The app does the same with a real resume. */
export function Sample() {
  const [chosen, choose] = useState('hard_skills');
  return (
    <figure className="desk">
      <figcaption className="visually-hidden">A sample resume and its score for a Node.js Developer job</figcaption>
      <div className="sheet">
        <p className="sheet__name">{RESUME.name}</p>
        {RESUME.sections.map(([title, lines]) => (
          <div key={title} className="sheet__part">
            <p className="sheet__title">{title}</p>
            {lines.map(([line, dates]) => <p key={line} className={dates && 'sheet__job'}><Marked text={line} chosen={chosen} />{dates && <Marked text={dates} chosen={chosen} />}</p>)}
          </div>
        ))}
      </div>
      <div className="points">
        <ScoreRing label="JD Match" total={TOTAL} />
        <div className="points__list" role="group" aria-label="Show what earned the points">
          {POINTS.map(([part, points, most]) => (
            <button key={part} type="button" aria-pressed={part === chosen} onClick={() => choose(part)}>
              <span>{PART_LABELS[part]}</span><span className="points__of"><strong>{points}</strong> of {most}</span>
            </button>
          ))}
        </div>
        <p role="status">{POINTS.find(([part]) => part === chosen)[3]}</p>
        <div className="points__job">
          <p><strong>The job: {JOB.title}</strong></p>
          <ul>{JOB.asks.map((ask) => <li key={ask}>{ask}</li>)}</ul>
        </div>
      </div>
    </figure>
  );
}

const Marked = ({ text, chosen }) => (
  <span>{text.split(/(\{[^}]+\})/).map((piece, i) => {
    const [, part, words] = piece.match(/^\{(\w+):(.+)\}$/) ?? [];
    return part ? <mark key={i} data-on={part === chosen}>{words}</mark> : piece;
  })}</span>
);
