import type { Move, Pokemon, Result } from '@smogon/calc';
import assets from './assets.json';
import {
  BLANK_SET,
  buildMove,
  buildPokemon,
  damage,
  type FieldState,
  fieldAgainst,
  fieldFor,
  loadSet,
  type PokemonState,
  setNames,
  speciesNames,
  type TypeName,
} from './engine';
import leftOut from './nd-dystoria-ou.json';

export const ALL_FORMATS = 'All formats';
export const IMPORTED = 'Imported sets';
export const DYSTORIA = 'Dystoria';
export const ND_DYSTORIA_OU = 'National Dex OU Dystoria';
const NO_SET = 'No saved set';
// Longest first, so "National Dex UU Choice Band" is not filed under "National Dex".
const FORMATS = [
  'National Dex Doubles',
  'National Dex Monotype',
  'National Dex Ubers',
  'National Dex UU',
  'National Dex RU',
  'National Dex',
  'Almost Any Ability',
  'Balanced Hackmons',
  'Anything Goes',
  'Ubers UU',
  'Doubles OU',
  'BSS Reg I',
  'VGC 2025',
];
const formatOf = (set: string) =>
  set === BLANK_SET ? NO_SET : (FORMATS.find((f) => set.startsWith(f)) ?? set.split(' ')[0] ?? '');

export interface Opponent {
  pokemon: PokemonState;
  format: string;
  label: string;
}
let cached: Opponent[] | undefined;
/** Every saved set, plus a blank set for each Pokémon that has none. */
export function opponents() {
  cached ??= speciesNames.flatMap((species) => {
    const names = setNames(species);
    return (names.length > 1 ? names.filter((n) => n !== BLANK_SET) : names).map((set) => ({
      pokemon: loadSet(species, set),
      format: formatOf(set),
      label: `${species} ${set}`,
    }));
  });
  return cached;
}

export const importedOpponents = (sets: PokemonState[]): Opponent[] =>
  sets.map((pokemon) => ({
    pokemon,
    format: IMPORTED,
    label: `${pokemon.species} ${pokemon.set}`,
  }));

const dystoria = new Set(assets.dystoria);
/** Banned in the server's [ND] Dystoria OU, or not fully evolved. */
const notInOu = new Set<string>(leftOut);
/** The default skips blank sets, which are mostly unevolved Pokémon, except Dystoria's own. */
export function inFormat({ pokemon, format, label }: Opponent, wanted: string) {
  const ours = dystoria.has(pokemon.species);
  if (wanted === ALL_FORMATS) return ours || format !== NO_SET;
  if (wanted === ND_DYSTORIA_OU)
    return (format === 'National Dex' || format === DYSTORIA) && !notInOu.has(label);
  return wanted === DYSTORIA ? ours : format === wanted;
}
export const formats = () => [
  ALL_FORMATS,
  DYSTORIA,
  ND_DYSTORIA_OU,
  ...[...new Set(opponents().map((o) => o.format))]
    .filter((f) => f !== DYSTORIA)
    .sort((a, b) => a.localeCompare(b)),
];

export interface Hit {
  move: string;
  index: number;
  type: TypeName;
  /** Percent of the target's max HP. */
  min: number;
  max: number;
  /** KO chance is slow to work out, so rows ask for it only when shown. */
  ko: () => string;
}
export interface Row {
  opponent: Opponent;
  deal?: Hit;
  take?: Hit;
  /** My Speed minus theirs. */
  speed: number;
}

const percent = (n: number, hp: number) => Math.floor((n * 1000) / hp) / 10;

function strongest(
  moves: Move[],
  attacker: Pokemon,
  defender: Pokemon,
  field: ReturnType<typeof fieldFor>,
) {
  let hit: Hit | undefined;
  let any: Result | undefined;
  moves.forEach((move, index) => {
    const result = damage(move, attacker, defender, field);
    if (!result) return;
    any = result;
    const [low, high] = result.range();
    const max = percent(high, defender.maxHP());
    if (max <= (hit?.max ?? 0)) return;
    hit = {
      move: move.name,
      index,
      type: result.move.type,
      min: percent(low, defender.maxHP()),
      max,
      ko: () => result.kochance(false).text,
    };
  });
  return { hit, any };
}

export function atLevel(p: PokemonState, level: number): PokemonState {
  return p.level === level ? p : { ...p, level };
}

/** Prepares one attacker, then compares opponents one at a time so the work can be sliced. */
export function comparer(me: PokemonState, field: FieldState) {
  const myMoves = me.moves.map((m) => buildMove(me, m));
  const prepare = (used: FieldState) => ({
    used,
    mine: buildPokemon(me, used),
    out: fieldFor(used, 0),
    back: fieldFor(used, 1),
  });
  const prepared = new Map<string, ReturnType<typeof prepare>>();
  return (opponent: Opponent): Row => {
    const them = atLevel(opponent.pokemon, me.level);
    const against = fieldAgainst(field, me.ability, them.ability);
    const key = `${against.weather}|${against.terrain}`;
    const ready = prepared.get(key) ?? prepare(against);
    prepared.set(key, ready);
    const { used, mine, out, back } = ready;
    const theirs = buildPokemon(them, used);
    const deal = strongest(myMoves, mine, theirs, out);
    const take = strongest(
      them.moves.map((m) => buildMove(them, m)),
      theirs,
      mine,
      back,
    );
    const mySpeed = deal.any?.attacker.stats.spe ?? take.any?.defender.stats.spe ?? 0;
    const theirSpeed = take.any?.attacker.stats.spe ?? deal.any?.defender.stats.spe ?? 0;
    return { opponent, deal: deal.hit, take: take.hit, speed: mySpeed - theirSpeed };
  };
}
