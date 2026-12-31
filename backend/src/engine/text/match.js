import { ENGLISH_WORDS } from '../config/english-words.js';
import { by, distance, stem, words } from './tokens.js';

/** A token sequence may not jump over these: "React, Native" is two skills. */
const BREAK = /[,;|•\t():]|[.!?]\s|\n\s*•/;

/** Finds the longest known phrase starting at each token (08 §3.11). Built once per skill list. */
export class PhraseTrie {
  constructor() { this.root = new Map(); }

  add(tokens, value) {
    let node = this.root;
    for (const t of tokens) {
      if (!node.has(t)) node.set(t, new Map());
      node = node.get(t);
    }
    node.value ??= value; // the first one wins; callers add in a fixed order
  }

  /** @returns {{ value: any, length: number } | null} the longest phrase that starts at tokens[i] */
  longest(tokens, i, keyOf = (token) => token.t) {
    let node = this.root;
    let best = null;
    for (let j = i; j < tokens.length; j++) {
      if (j > i && BREAK.test(tokens[j].gap)) break;
      node = node.get(keyOf(tokens[j]));
      if (!node) break;
      if (node.value) best = { value: node.value, length: j - i + 1 };
    }
    return best;
  }
}

/** Builds the lookups for one version of the reference data. The caller may keep the result while the data is unchanged. */
export function prepareReference(refData) {
  const skillById = new Map(refData.skills.map((s) => [s.id, s]));
  const aliases = refData.aliases.filter((a) => skillById.has(a.skillId)).toSorted(by((a) => -a.normalized.length, (a) => a.normalized));
  const exact = new PhraseTrie();
  const stemmed = new PhraseTrie();
  const fuzzy = new Map(); // first letter + number of words → aliases
  for (const alias of aliases) {
    const tokens = alias.normalized.split(' ');
    exact.add(tokens, alias);
    if (skillById.get(alias.skillId).type === 'soft') stemmed.add(tokens.map(stem), alias);
    const joined = tokens.join('');
    if (alias.allowFuzzy && joined.length >= 5) {
      const key = joined[0] + tokens.length;
      fuzzy.set(key, [...(fuzzy.get(key) ?? []), { alias, joined }]);
    }
  }
  const titles = new PhraseTrie();
  const titleWords = new Set();
  for (const title of refData.titles.toSorted(by((t) => t.normalized, (t) => t.id))) {
    for (const name of [title.normalized, ...title.aliases]) {
      titles.add(name.split(' '), title);
      words(name).forEach((w) => titleWords.add(w));
    }
  }
  const relations = refData.relations.map((r) => ({ ...r, name: skillById.get(r.skillId)?.name }));
  return { skillById, exact, stemmed, fuzzy, titles, titleWords, relations, skillDbVersion: refData.skillDbVersion };
}

/** One typo for 5 to 8 letters, two from 9. Never for a real word (08 §3.11). */
export function fuzzyMatch(ref, tokens, i) {
  for (const length of [3, 2, 1]) {
    const window = tokens.slice(i, i + length);
    if (window.length < length || window.slice(1).some((t) => BREAK.test(t.gap))) continue;
    const joined = window.map((t) => t.t).join('');
    if (joined.length < 5 || ENGLISH_WORDS.has(joined)) continue;
    let best = null;
    for (const { alias, joined: wanted } of ref.fuzzy.get(joined[0] + length) ?? []) {
      const budget = wanted.length >= 9 ? 2 : 1;
      const d = distance(joined, wanted, budget);
      if (d <= budget && (!best || d < best.d)) best = { d, alias };
    }
    if (best) return { value: best.alias, length };
  }
  return null;
}

/** Longest job title inside a piece of text. */
export function findTitle(ref, tokens) {
  let best = null;
  for (let i = 0; i < tokens.length; i++) {
    const match = ref.titles.longest(tokens, i);
    if (match && (!best || match.length > best.length)) best = { ...match, at: i };
  }
  return best && { title: best.value, start: tokens[best.at].start, end: tokens[best.at + best.length - 1].end };
}
