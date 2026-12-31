import { readFileSync } from 'node:fs';
import { normalize } from '#src/engine/text/tokens.js';

const lines = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

/** Reads the shared skill and title lists. Throws on a repeated alias, because it would make matching ambiguous. */
export function loadReferenceData() {
  const problems = [];
  const skills = [];
  const owner = new Map();
  let type;
  for (const line of lines('skills.txt')) {
    const heading = line.match(/^\[(\w+)\]/);
    if (heading) { type = heading[1]; continue; }
    const [name, rest = ''] = line.split(/\s=\s/);
    const aliases = [name, ...rest.split(/,\s*/)].filter(Boolean).map((text) => {
      const alias = text.replace(/[~?]$/, '');
      return { alias, normalized: normalize(alias), allowFuzzy: text.endsWith('~'), needsContext: text.endsWith('?') };
    });
    const skill = { name: aliases[0].alias, normalized: aliases[0].normalized, type, aliases: aliases.filter((a, i) => aliases.findIndex((b) => b.normalized === a.normalized) === i) };
    for (const { normalized } of skill.aliases) {
      if (owner.has(normalized)) problems.push(`"${normalized}" is an alias of both ${owner.get(normalized)} and ${skill.name}`);
      owner.set(normalized, skill.name);
    }
    skills.push(skill);
  }
  const known = new Set(skills.map((s) => s.name));
  const relations = lines('skill-relations.txt').map((line) => line.split(' > '));
  for (const [from, to] of relations) if (!known.has(from) || !known.has(to)) problems.push(`Unknown skill in relation: ${from} > ${to}`);

  const titles = [];
  const titleOwner = new Map();
  for (const line of lines('job-titles.txt')) {
    const [, family, rest] = line.match(/^(\w+): (.*)$/);
    for (const entry of rest.split(' ; ')) {
      const [name, ...aliases] = entry.split(' | ');
      const title = { name, normalized: normalize(name), family, aliases: [...new Set(aliases.map(normalize))].filter((a) => a !== normalize(name)) };
      for (const alias of [title.normalized, ...title.aliases]) {
        if (titleOwner.has(alias)) problems.push(`Title "${alias}" is in both ${titleOwner.get(alias)} and ${name}`);
        titleOwner.set(alias, name);
      }
      titles.push(title);
    }
  }
  if (problems.length) throw new Error(`Reference data has problems:\n  ${problems.join('\n  ')}`);
  return { skills, relations, titles };
}
