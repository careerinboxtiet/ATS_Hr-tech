import { HEADINGS, headingKey } from '../config/headings.js';
import { NEGATIONS, STOP_WORDS } from '../config/words.js';
import { fuzzyMatch } from '../text/match.js';
import { normalize, stem, tokenize, words } from '../text/tokens.js';
import { sectionAt } from './sections.js';

const FOUND_IN = { experience: 'job', internship: 'internship', projects: 'project', certifications: 'certificate', skills: 'list', summary: 'summary', achievements: 'summary', other: 'summary', education: 'summary' };

/** Every skill mention in the tokens, longest and most certain match first (08 §3.11). Words are never used twice. */
export function matchSkills(ref, tokens) {
  const found = [];
  for (let i = 0; i < tokens.length;) {
    const match = withType(ref.exact.longest(tokens, i), 'exact') ?? withType(ref.stemmed.longest(tokens, i, (t) => stem(t.t)), 'stem') ?? withType(fuzzyMatch(ref, tokens, i), 'fuzzy');
    if (!match) { i++; continue; }
    const last = tokens[i + match.length - 1];
    found.push({ alias: match.value, skill: ref.skillById.get(match.value.skillId), matchType: match.matchType, start: tokens[i].start, end: last.end, raw: tokens[i].raw });
    i += match.length;
  }
  return found;
}
const withType = (match, matchType) => match && { ...match, matchType };

/** C, R and Go are also letters and words: outside a skills list they need another technical skill on the line. */
export function hasContext(match, onLine) {
  if (!match.alias.needsContext) return true;
  return onLine.some((o) => o !== match && !o.alias.needsContext && o.skill.type !== 'soft') && /^[\p{Lu}]/u.test(match.raw);
}

/** Only the nearest part of a very long sentence counts, so a file with one endless line is not read over and over. */
const isNegated = (text, start) => {
  const near = text.slice(Math.max(0, start - 300), start);
  const before = words(near.slice(Math.max(...['. ', ';', '•', '\n'].map((mark) => near.lastIndexOf(mark))) + 1)).join(' ');
  return NEGATIONS.some((n) => before.includes(n));
};

export function findSkills(ref, { text, searchable, lines, sections, experiences, studySpans }) {
  const rows = [];
  const covered = [];
  const employers = experiences.map((e) => e.employerSpan).filter(Boolean);
  // "B.Tech in Civil Engineering from Pune Institute of Technology" is not a list of skills.
  const studies = lines.filter((l) => studySpans.some(([start, end]) => l.start < end && l.end > start));
  const inside = (spans, m) => spans.some(([start, end]) => m.start >= start && m.end <= end);
  // Match whole sections, so a skill split over two lines is still found.
  for (const section of sections) {
    const place = FOUND_IN[section.key];
    if (!place) continue;
    const matches = matchSkills(ref, tokenize(searchable.slice(section.start, section.end), section.start));
    covered.push(...matches);
    for (const match of matches) {
      const line = lines.find((l) => match.start >= l.start && match.start < l.end);
      if (section.key !== 'skills' && match.alias.needsContext && !hasContext(match, matches.filter((o) => line && o.start >= line.start && o.start < line.end))) continue;
      if (inside(employers, match) || isNegated(text, match.start)) continue;
      if (section.key === 'education' && match.skill.type !== 'certificate' && studies.includes(line)) continue;
      const entry = experiences.find((e) => match.start >= e.start && match.start < e.end);
      rows.push({ skillId: match.skill.id, foundIn: place === 'job' && entry?.kind === 'internship' ? 'internship' : place, matchType: match.matchType, start: match.start, end: match.end });
    }
  }
  return { rows: rows.sort((a, b) => a.start - b.start), covered };
}

/** Entries of the skills section that no alias knows, without its headings and labels ("Tools: Git"). The Platform Owner reviews them, so nothing personal may get in. */
export function findUnknownTerms({ searchable, sections, covered, name }) {
  const own = new Set(words(name ?? ''));
  const terms = new Set();
  for (const section of sections.filter((s) => s.key === 'skills')) {
    let at = section.start;
    for (const part of searchable.slice(section.start, section.end).split(/([,|•;/\n\t:()]|\s+and\s+|\s+&\s+)/)) {
      const [start, end] = [at, at + part.length];
      at = end;
      const term = normalize(part);
      const tokens = term.split(' ');
      if (term.length < 2 || term.length > 40 || tokens.length > 4 || !/\p{L}/u.test(term) || /@|https?|www\./.test(part) || part.replace(/\D/g, '').length >= 3) continue;
      if (tokens.some((t) => own.has(t)) || tokens.every((t) => STOP_WORDS.has(t))) continue;
      if (searchable[end] === ':' || HEADINGS.has(headingKey(part))) continue;
      if (covered.some((c) => c.start < end && c.end > start)) continue;
      terms.add(term);
    }
  }
  return [...terms].sort();
}
