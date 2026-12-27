import { toID } from '@smogon/calc';
import {
  abilityNames,
  BLANK_SET,
  itemNames,
  loadSet,
  makeMove,
  moveNames,
  NO_MOVE,
  natures,
  type PokemonState,
  STAT_IDS,
  type StatID,
  speciesNames,
  typeNames,
  updatePokemon,
} from './engine';

export const PASTED_SET = 'Pasted set';
const STATS: Record<StatID, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};
const lookup = (names: string[]) => new Map(names.map((n) => [toID(n) as string, n]));
const species = lookup(speciesNames);
const items = lookup(itemNames);
const abilities = lookup(abilityNames);
const moves = lookup(moveNames);
const natureNames = lookup(natures.map((n) => n.name));
const types = lookup(typeNames);

function parseStats(text: string, max: number) {
  const out: Partial<Record<StatID, number>> = {};
  for (const [, amount, name] of text.matchAll(/(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)\b/gi)) {
    out[name?.toLowerCase() as StatID] = Math.min(max, Number(amount));
  }
  return out;
}

/** Reads one Pokémon in Showdown's export format. */
function parseSet(text: string): { pokemon: PokemonState; skipped: string[] } | undefined {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const [head = '', itemText = ''] = (lines[0] ?? '').split(/\s+@\s+/);
  const gender = /\((M|F)\)\s*$/.exec(head)?.[1] as 'M' | 'F' | undefined;
  const name = head.replace(/\s*\((M|F)\)\s*$/, '');
  const found =
    species.get(toID(/\(([^()]+)\)\s*$/.exec(name)?.[1] ?? '')) ?? species.get(toID(name));
  if (!found) return undefined;

  const skipped: string[] = [];
  const known = (names: Map<string, string>, value: string) => {
    const match = names.get(toID(value));
    if (!match && value) skipped.push(value);
    return match;
  };
  const patch: Partial<PokemonState> = { set: PASTED_SET, item: known(items, itemText) ?? '' };
  if (gender) patch.gender = gender;
  const base = loadSet(found, BLANK_SET);
  const picked: string[] = [];
  for (const line of lines.slice(1)) {
    const [, key = '', value = ''] = /^([^:]+):\s*(.+)$/.exec(line) ?? [];
    if (line.startsWith('-')) {
      const move = known(moves, line.replace(/^-\s*/, '').split(/\s+\/\s+/)[0] ?? '');
      if (move) picked.push(move);
    } else if (key === 'Ability') patch.ability = known(abilities, value) ?? base.ability;
    else if (key === 'Level')
      patch.level = Math.min(100, Math.max(1, Number.parseInt(value) || 100));
    else if (key === 'Tera Type')
      patch.teraType = (known(types, value) ?? base.teraType) as PokemonState['teraType'];
    else if (key === 'EVs') patch.evs = { ...base.evs, ...parseStats(value, 252) };
    else if (key === 'IVs') patch.ivs = { ...base.ivs, ...parseStats(value, 31) };
    else if (/\sNature$/.test(line))
      patch.nature = known(natureNames, line.replace(/\s+Nature$/, '')) ?? base.nature;
  }
  const pokemon = updatePokemon(base, patch);
  pokemon.moves = [0, 1, 2, 3].map((i) =>
    makeMove(picked[i] ?? NO_MOVE, pokemon.ability, pokemon.item),
  );
  return { pokemon, skipped };
}

/** Reads a Showdown set or team. `skipped` lists names the calculator lacks. */
export function parseTeam(text: string) {
  const team: PokemonState[] = [];
  const skipped: string[] = [];
  for (const block of text.trim().split(/\r?\n\s*\r?\n/)) {
    const lines = block.trim().replace(/^===.*===\s*/, '');
    if (!lines) continue;
    const parsed = parseSet(lines);
    if (parsed) team.push(parsed.pokemon);
    else
      skipped.push(
        lines
          .split(/\r?\n/)[0]
          ?.split(/\s+@\s+/)[0]
          ?.slice(0, 40) ?? '',
      );
    skipped.push(...(parsed?.skipped ?? []));
  }
  return { team, skipped };
}

export function formatSet(p: PokemonState) {
  const stats = (values: PokemonState['evs'], usual: number) =>
    STAT_IDS.filter((s) => values[s] !== usual)
      .map((s) => `${values[s]} ${STATS[s]}`)
      .join(' / ');
  const evs = stats(p.evs, 0);
  const ivs = stats(p.ivs, 31);
  return [
    `${p.species}${p.gender === 'M' || p.gender === 'F' ? ` (${p.gender})` : ''}${p.item ? ` @ ${p.item}` : ''}`,
    `Ability: ${p.ability}`,
    p.level !== 100 && `Level: ${p.level}`,
    `Tera Type: ${p.teraType}`,
    evs && `EVs: ${evs}`,
    `${p.nature} Nature`,
    ivs && `IVs: ${ivs}`,
    ...p.moves.filter((m) => m.name !== NO_MOVE).map((m) => `- ${m.name}`),
  ]
    .filter(Boolean)
    .join('\n');
}
