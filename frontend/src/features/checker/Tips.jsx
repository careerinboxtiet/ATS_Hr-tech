import { Quote } from '../../components/Score.jsx';
import { ShowAll } from '../../components/ShowAll.jsx';
import { SCORE_LABELS } from '../../lib/scores.js';

/** The same advice for several lines is shown once, with the lines under it. The most useful comes first. */
export function Tips({ scores, text }) {
  const tips = new Map();
  for (const score of scores.filter(Boolean)) {
    for (const tip of score.tips) {
      const seen = tips.get(tip.text) ?? { ...tip, type: score.type, lines: [] };
      if (tip.location) seen.lines.push(tip.location);
      tips.set(tip.text, seen);
    }
  }
  const items = [...tips.values()].toSorted((a, b) => (b.gain ?? 0) - (a.gain ?? 0));
  if (!items.length) return <p>We have no tips for this resume.</p>;
  return <ShowAll className="tips" items={items} render={(tip) => <Tip tip={tip} text={text} />} />;
}

const Tip = ({ tip, text }) => (
  <div className="tip">
    <p className="tip__text">{tip.text}</p>
    {tip.gain && <p className="tip__gain"><strong>+{tip.gain}</strong> {SCORE_LABELS[tip.type]}{tip.lines.length > 1 && ' for each line'}</p>}
    {tip.lines.length > 0 && <ShowAll className="tip__lines" limit={2} items={tip.lines} render={(at) => <Quote text={text} location={at} />} />}
  </div>
);
