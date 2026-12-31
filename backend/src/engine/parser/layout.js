import { HEADINGS, headingKey } from '../config/headings.js';
import { LIMITS } from '../config/limits.js';
import { isPlace } from '../config/places.js';
import { compare } from '../text/tokens.js';
import { DATE_ONLY } from './dates.js';

const right = (item) => item.x + item.w;
const chars = (items) => items.reduce((n, i) => n + i.str.replace(/\s/g, '').length, 0);
const isBlank = (item) => !item.str.trim();
/** One word space, whether the PDF wrote a space or only moved the pen. */
const separator = (gap, size) => (gap > LIMITS.gapWidth ? '\t' : gap > LIMITS.spaceFactor * size ? ' ' : '');

/**
 * Turns positioned text into lines in reading order (08 §3.5).
 * @returns {{ lines: Line[], flags: string[] }} a line is { items, page, y, size, bullet }
 */
export function readLayout(pages) {
  const flags = new Set();
  const read = pages.map((page) => readPage(page, flags));
  // A sidebar that runs over several pages is read to its end before the main column starts,
  // otherwise the job history on page 2 would continue the sidebar's last section.
  const lines = [];
  for (let i = 0; i < read.length; i++) {
    if (!read[i].split) { lines.push(...read[i].lines); continue; }
    let j = i;
    while (read[j + 1]?.split && Math.abs(read[j + 1].split.gap - read[i].split.gap) < 20) j++;
    const group = read.slice(i, j + 1).map((r) => r.split);
    lines.push(...group[0].before, ...group.flatMap((s, k) => [...(k ? s.before : []), ...s.left]), ...group.flatMap((s) => s.right), ...group.flatMap((s) => s.after));
    i = j;
  }
  return { lines, flags: [...flags] };
}

function readPage(page, flags) {
  const items = dropOverprints(page.items);
  const lines = readRegion(items, page, flags);
  for (const line of lines.split ? Object.values(lines.split).flat().filter((l) => l.items) : lines.lines) {
    // Browsers draw list bullets as small shapes instead of text.
    const first = line.items[0];
    line.bullet = (page.marks ?? []).some((m) => m.x + m.w <= first.x + 1 && first.x - m.x < 30
      && m.y + m.h / 2 < line.y + 0.2 * line.size && m.y + m.h / 2 > line.y - line.size);
  }
  return lines;
}

/** Some designs print the same text twice to fake bold. */
function dropOverprints(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.str}|${Math.round(item.x)}|${Math.round(item.y)}`;
    return isBlank(item) || (!seen.has(key) && seen.add(key));
  });
}

export function groupLines(items) {
  const lines = [];
  for (const item of items.toSorted((a, b) => a.y - b.y || a.x - b.x || compare(a.str, b.str))) {
    // Large and small text can share a baseline, so look back a few lines, not only at the last one.
    const line = lines.slice(-3).find((l) => Math.abs(item.y - l.y) < LIMITS.lineYFactor * Math.min(item.fontSize, l.size) && !isBlank(item));
    if (line) line.items.push(item);
    else if (!isBlank(item)) lines.push({ items: [item], y: item.y, size: item.fontSize });
    else lines.at(-1)?.items.push(item);
  }
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    while (isBlank(line.items[0])) line.items.shift();
    while (isBlank(line.items.at(-1))) line.items.pop();
    line.size = Math.max(...line.items.filter((i) => !isBlank(i)).map((i) => i.fontSize));
  }
  return lines;
}

function readRegion(items, page, flags, depth = 0) {
  const lines = groupLines(items);
  for (const line of lines) {
    line.page = page.n;
    if (hasOverlap(line.items)) flags.add('order_unclear');
  }
  const gap = depth < 2 ? findGap(lines, page.width) : null;
  if (!gap || !isColumn(lines, gap)) return { lines };

  if (depth === 0) flags.add('two_columns');
  const side = (l) => (right(l.items.at(-1)) <= gap.end ? 'left' : l.items[0].x >= gap.start ? 'right' : l.items.some((i) => i.x < gap.start && right(i) > gap.end) ? 'full' : 'both');
  const firstRight = lines.findIndex((l) => ['right', 'both'].includes(side(l)));
  const lastRight = lines.findLastIndex((l) => ['right', 'both'].includes(side(l)));
  const middle = lines.slice(firstRight, lastRight + 1);
  // A long line of the left column can poke into the gap. It still belongs to the left.
  const belongsLeft = (l, item) => (side(l) === 'full' ? true : item.x < gap.start);
  const column = (keep) => {
    const region = readRegion(middle.flatMap((l) => l.items.filter((i) => keep(l, i))), page, flags, depth + 1);
    return region.split ? [...region.split.before, ...region.split.left, ...region.split.right, ...region.split.after] : region.lines;
  };
  // Left lines below the last right one still belong to the left column when they start where it starts.
  const leftEdge = Math.min(...middle.flatMap((l) => l.items).map((i) => i.x));
  const below = lines.slice(lastRight + 1);
  const cut = below.findIndex((l) => side(l) === 'full' && Math.abs(l.items[0].x - leftEdge) > 5);
  const split = {
    gap: gap.start, before: lines.slice(0, firstRight),
    left: [...column(belongsLeft), ...below.slice(0, cut === -1 ? undefined : cut)],
    right: column((l, i) => !belongsLeft(l, i)), after: cut === -1 ? [] : below.slice(cut),
  };
  return depth === 0 ? { split } : { lines: [...split.before, ...split.left, ...split.right, ...split.after] };
}

function hasOverlap(items) {
  const real = items.filter((i) => !isBlank(i));
  return real.some((item, i) => {
    const next = real[i + 1];
    return next && right(item) - next.x > 0.5 * Math.min(item.w, next.w) && Math.min(item.w, next.w) > 1;
  });
}

/** The widest empty strip that most lines respect and that has enough text on both sides. */
function findGap(lines, width) {
  if (lines.length < 4) return null;
  const cells = Math.ceil(width);
  const used = new Array(cells).fill(0);
  for (const line of lines) {
    const covered = new Set();
    for (const item of line.items) if (!isBlank(item)) for (let x = Math.max(0, Math.floor(item.x)); x < Math.min(cells, right(item)); x++) covered.add(x);
    covered.forEach((x) => { used[x]++; });
  }
  const all = lines.flatMap((l) => l.items);
  const total = chars(all);
  const enough = LIMITS.headedSideShare * total;
  let best = null;
  for (let x = 0; x < cells; x++) {
    let end = x;
    while (end < cells && used[end] <= (1 - LIMITS.gapLineShare) * lines.length) end++;
    if (end - x >= LIMITS.gapWidth) {
      // Inside a mostly empty strip, the real gap is its emptiest part.
      const low = Math.min(...used.slice(x, end));
      for (let s = x; s < end; s++) {
        let e = s;
        while (e < end && used[e] === low) e++;
        const [left, rest] = [chars(all.filter((i) => right(i) <= s + 1)), chars(all.filter((i) => i.x >= e - 1))];
        if (e - s >= LIMITS.gapWidth && left >= enough && rest >= enough && (!best || e - s > best.end - best.start)) best = { start: s, end: e };
        if (e > s) s = e;
      }
    }
    x = Math.max(x, end);
  }
  return best;
}

/** Dates or places on the right, or a table, belong to the line on their left and are not a column. */
function isColumn(lines, gap) {
  const text = (items) => items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  const sides = lines.map((l) => ({ left: text(l.items.filter((i) => i.x < gap.start)), right: text(l.items.filter((i) => i.x >= gap.end - 1)) }));
  const rights = sides.map((s) => s.right).filter(Boolean);
  const lefts = sides.map((s) => s.left).filter(Boolean);
  const headed = (list) => list.some((t) => HEADINGS.has(headingKey(t)));
  // A short sidebar next to a long job history has little text, so it must show a heading to count as a column.
  const [a, b] = [lefts, rights].map((list) => list.join('').replace(/\s/g, '').length);
  if (Math.min(a, b) / (a + b) < LIMITS.sideTextShare && !(headed(lefts) && headed(rights))) return false;
  if (headed(rights)) return true;
  if (rights.filter((r) => DATE_ONLY.test(r) || isPlace(r)).length / rights.length >= LIMITS.dateSideShare) return false;
  const rows = sides.filter((s) => s.left && s.right).length;
  // Cells of a table stand on exactly the same line as the cell to their left. Two columns drift apart.
  const level = lines.filter((l) => { const [x, y] = [l.items.filter((i) => i.x < gap.start && !isBlank(i)), l.items.filter((i) => i.x >= gap.end - 1 && !isBlank(i))]; return x.length && y.some((i) => Math.abs(i.y - x[0].y) < 0.3); }).length;
  if (level >= LIMITS.levelShare * rights.length) return false;
  return rows / lines.length < LIMITS.tableRowShare;
}

/** The pieces of a line with the white space between them. */
export function* linePieces(line) {
  let previous = null;
  let space = false;
  for (const item of line.items) {
    if (isBlank(item)) { space = true; continue; }
    const gap = previous ? item.x - right(previous) : 0;
    yield { item, before: previous ? separator(gap, item.fontSize) || (space ? ' ' : '') : '' };
    previous = item;
    space = false;
  }
}
