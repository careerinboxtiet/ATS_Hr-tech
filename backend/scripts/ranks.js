/** Reads "resume,rank" lines and refuses a sheet that is not a full 1 to n order. */
export function readRanks(csv, names, file) {
  const ranks = new Map(csv.trim().split(/\r?\n/).slice(1).map((line) => { const at = line.lastIndexOf(','); return [line.slice(0, at).replaceAll('"', '').trim(), Number(line.slice(at + 1))]; }));
  const order = names.map((name) => ranks.get(name)).sort((a, b) => a - b);
  if (order.some((rank, i) => rank !== i + 1)) throw new Error(`${file}: every resume needs its own place, from 1 to ${names.length}`);
  return ranks;
}

/** 1 when two orders are the same, -1 when they are opposite. Without ties the short formula is exact. */
export const spearman = (a, b) => 1 - (6 * a.reduce((sum, rank, i) => sum + (rank - b[i]) ** 2, 0)) / (a.length * (a.length ** 2 - 1));
