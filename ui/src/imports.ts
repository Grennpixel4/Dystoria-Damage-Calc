import type { PokemonState } from './engine';
import { toForm } from './forms';
import { TEAM_SIZE, type Team } from './session';
import { formatSet, parseTeam } from './showdown';

export interface NamedTeam {
  name: string;
  members: PokemonState[];
}
export interface Imports {
  sets: PokemonState[];
  teams: NamedTeam[];
}
export interface Source {
  name: string;
  text: string;
}

/** Adds pasted sets under their own names. A set that is already saved is reused. */
export function addImports(saved: PokemonState[], pasted: PokemonState[]) {
  const all = [...saved];
  const byText = new Map(saved.map((p) => [formatSet(p), p]));
  const taken = new Set(saved.map((p) => `${p.species}|${p.set}`));
  const named = pasted.map((p) => {
    const text = formatSet(p);
    const known = byText.get(text);
    if (known) return known;
    const base = `Imported ${p.item || 'set'}`;
    let set = base;
    for (let n = 2; taken.has(`${p.species}|${set}`); n++) set = `${base} ${n}`;
    const added = { ...p, set };
    all.push(added);
    byText.set(text, added);
    taken.add(`${p.species}|${set}`);
    return added;
  });
  return { all, named };
}

/** Names are saved in "=== name ===" lines, where a leading [format] is dropped. */
const cleanName = (name: string) =>
  name
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\[[^\]]*\]\s*/, '');

/** Reads pasted text. Showdown's "=== [format] Name ===" lines each start a new team. */
export function readTeams(sources: Source[]) {
  const skipped: string[] = [];
  const teams = sources.flatMap(({ name, text }) => {
    const [before = '', ...rest] = text.split(/^===\s*(.*?)\s*===\s*$/m);
    const parts: Source[] = [{ name, text: before }];
    for (let i = 0; i < rest.length; i += 2) {
      parts.push({ name: cleanName(rest[i] ?? '') || name, text: rest[i + 1] ?? '' });
    }
    return parts.map((part) => {
      const parsed = parseTeam(part.text);
      skipped.push(...parsed.skipped);
      return { name: cleanName(part.name), members: parsed.team };
    });
  });
  return { teams: teams.filter((t) => t.members.length > 0), skipped };
}

const sameSets = (a: PokemonState[], b: PokemonState[]) =>
  a.length === b.length && a.every((p, i) => p === b[i]);

/** Saves every set, and each group of two or more as a team. `added` is what was pasted. */
export function addTeams(old: Imports, pasted: NamedTeam[]) {
  let { sets } = old;
  const teams = [...old.teams];
  const added = pasted.map(({ name, members }) => {
    const { all, named } = addImports(sets, members);
    sets = all;
    const team = { name, members: named.slice(0, TEAM_SIZE) };
    if (named.length < 2) return team;
    const known = teams.find((t) => sameSets(t.members, team.members));
    if (known) return known;
    const taken = (label: string) => teams.some((t) => t.name === label);
    let label = name || 'Team 1';
    for (let n = 2; taken(label); n++) label = `${name || 'Team'} ${n}`;
    const saved = { ...team, name: label };
    teams.push(saved);
    return saved;
  });
  return { imports: { sets, teams }, added };
}

/** The members back in the form they were loaded in. */
const settled = ({ members, original = [] }: Team) =>
  members.map((m, i) => toForm(m, original[i]?.species ?? m.species));

/** Whether a saved team's sets were changed. HP, boosts and form are not part of a set. */
export const isEdited = (team: Team) =>
  !!team.name &&
  !!team.original &&
  settled(team).some((m, i) => formatSet(m) !== formatSet(team.original?.[i] ?? m));

/** Takes a team out, along with the sets no other team uses. */
export function deleteTeam({ sets, teams }: Imports, name: string): Imports {
  const gone = teams.find((t) => t.name === name)?.members ?? [];
  const rest = teams.filter((t) => t.name !== name);
  const used = new Set(rest.flatMap((t) => t.members));
  return { sets: sets.filter((p) => used.has(p) || !gone.includes(p)), teams: rest };
}

/** Stores an edited team over its saved version. */
export function saveTeam(old: Imports, team: Team): Imports {
  const { name } = team;
  if (!name || !old.teams.some((t) => t.name === name)) return old;
  // Through text and back, so it holds what a reload would.
  const { team: members } = parseTeam(settled(team).map(formatSet).join('\n\n'));
  const { all, named } = addImports(deleteTeam(old, name).sets, members);
  return {
    sets: all,
    teams: old.teams.map((t) => (t.name === name ? { name, members: named } : t)),
  };
}

/** Undefined when the name is empty or belongs to another team. */
export function renameTeam({ sets, teams }: Imports, from: string, wanted: string) {
  const name = cleanName(wanted);
  if (!name || teams.some((t) => t.name === name && name !== from)) return undefined;
  return {
    name,
    imports: { sets, teams: teams.map((t) => (t.name === from ? { ...t, name } : t)) },
  };
}

const LINK = /^(?:https?:\/\/)?(?:www\.)?pokepast\.es\/([0-9a-f]{16})(?:\/\S*)?$/i;

/** The PokéPaste ids in text made up only of links, or undefined for anything else. */
export function pasteIds(text: string) {
  const ids = text
    .trim()
    .split(/\s+/)
    .map((word) => LINK.exec(word)?.[1]);
  return ids.every((id) => id !== undefined) ? ids : undefined;
}

export function fetchPastes(ids: string[]): Promise<Source[]> {
  return Promise.all(
    ids.map(async (id) => {
      const reply = await fetch(`https://pokepast.es/${id}/json`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!reply.ok) throw new Error(`PokéPaste answered ${reply.status}`);
      const { title, paste } = await reply.json();
      return { name: String(title ?? ''), text: String(paste ?? '') };
    }),
  );
}
