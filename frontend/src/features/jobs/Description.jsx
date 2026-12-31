const BULLET = /^\s*[-•*–]\s+/;

/** The job description as HR pasted it: short lines that end in a colon become headings, dashes become a list. Always plain text. */
export function Description({ text }) {
  const blocks = [];
  for (const line of (text ?? '').split('\n').map((l) => l.trimEnd())) {
    const kind = !line.trim() ? null : BULLET.test(line) ? 'list' : line.length <= 60 && line.endsWith(':') ? 'heading' : 'text';
    const last = blocks.at(-1);
    if (kind === 'list' && last?.kind === 'list') last.lines.push(line.replace(BULLET, ''));
    else if (kind) blocks.push({ kind, lines: [line.replace(BULLET, '')] });
  }
  return (
    <div className="prose">
      {blocks.map(({ kind, lines }, i) => {
        if (kind === 'list') return <ul key={i}>{lines.map((line, j) => <li key={j}>{line}</li>)}</ul>;
        return kind === 'heading' ? <h3 key={i}>{lines[0].slice(0, -1)}</h3> : <p key={i}>{lines[0]}</p>;
      })}
    </div>
  );
}
