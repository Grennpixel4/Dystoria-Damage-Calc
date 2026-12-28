import {
  calculate,
  Field,
  Generations,
  Move,
  Pokemon,
  type Result,
  type State,
  toID,
} from '@smogon/calc';
// Same file the current site loads: `var SETDEX_SV = {…};`
import setsSource from '../../src/js/data/sets/gen9.js?raw';
import dystoriaSets from './dystoria-sets.json';

export type TypeName = NonNullable<State.Pokemon['teraType']>;
export type StatID = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type Stats = Record<StatID, number>;
export type SideKey = 0 | 1;
type Status = NonNullable<State.Pokemon['status']>;
type SideFlag = Exclude<keyof State.Side, 'spikes' | 'isSwitching'>;

type Aura = (typeof AURAS)[number]['key'];

export const gen = Generations.get(9);
export const STAT_IDS: StatID[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const NO_MOVE = '(No Move)';

const byName = (a: string, b: string) => a.localeCompare(b);
export const speciesNames = [...gen.species].map((s) => s.name as string).sort(byName);
// Left over from Smogon's Create-A-Pokemon project; no Pokémon here has them.
const CAP = [
  'Paleo Wave',
  'Polar Flare',
  'Shadow Strike',
  'Mountaineer',
  'Persistent',
  'Rebound',
  'Crucibellite',
  'Vile Vial',
];
const notCap = (name: string) => !CAP.includes(name);
export const moveNames = [...gen.moves]
  .map((m) => m.name as string)
  .filter((n) => n !== NO_MOVE && notCap(n))
  .sort(byName);
export const itemNames = [...gen.items]
  .map((i) => i.name as string)
  .filter(notCap)
  .sort(byName);
export const abilityNames = [...gen.abilities]
  .map((a) => a.name as string)
  .filter(notCap)
  .sort(byName);
export const natures = [...gen.natures].sort((a, b) => byName(a.name, b.name));
export const typeNames = [...gen.types].map((t) => t.name).filter((t) => t !== '???');

export const getSpecies = (name: string) => {
  const species = gen.species.get(toID(name));
  if (!species) throw new Error(`Unknown species: ${name}`);
  return species;
};
export const getMove = (name: string) => gen.moves.get(toID(name));
export const getNature = (name: string) => gen.natures.get(toID(name));

type SetStat = 'hp' | 'at' | 'df' | 'sa' | 'sd' | 'sp';
interface RawSet {
  level?: number;
  ability?: string;
  item?: string;
  nature?: string;
  teraType?: TypeName;
  gender?: 'M' | 'F' | 'N';
  ivs?: Partial<Record<SetStat, number>>;
  evs?: Partial<Record<SetStat, number>>;
  moves?: string[];
}
const SET_STATS: Record<StatID, SetStat> = {
  hp: 'hp',
  atk: 'at',
  def: 'df',
  spa: 'sa',
  spd: 'sd',
  spe: 'sp',
};
const setdex: Record<string, Record<string, RawSet>> = JSON.parse(
  setsSource.slice(setsSource.indexOf('{'), setsSource.lastIndexOf('}') + 1),
);
// Kept apart from gen9.js, which the Update Sets workflow regenerates.
Object.assign(setdex, dystoriaSets);
export const BLANK_SET = 'Blank set';
// National Dex Doubles stays unranked: the main format is singles.
const SET_PRIORITY = [
  /^Dystoria /,
  /^National Dex (?!UU |RU |Ubers |Monotype |Doubles )/,
  /^National Dex (UU|RU|Ubers) /,
  /^National Dex Monotype /,
];
const setRank = (set: string) => {
  const rank = SET_PRIORITY.findIndex((format) => format.test(set));
  return rank < 0 ? SET_PRIORITY.length : rank;
};
/** Sets for our main format first; the first one is the default. */
export const setNames = (species: string) => [
  ...Object.keys(setdex[species] ?? {})
    .filter((set) => !set.startsWith('CAP'))
    .sort((a, b) => setRank(a) - setRank(b)),
  BLANK_SET,
];

export interface MoveState {
  name: string;
  crit: boolean;
  hits?: number;
  /** The user's previous move failed, which doubles some moves' power. */
  failed?: boolean;
}
export interface PokemonState {
  species: string;
  set: string;
  level: number;
  gender?: 'M' | 'F' | 'N';
  ability: string;
  abilityOn: boolean;
  /** Abilities of the forms it has left, so switching back restores them. */
  formAbilities?: Record<string, string>;
  alliesFainted: number;
  item: string;
  /** Times the same move was already used in a row while holding a Metronome. */
  metronome: number;
  nature: string;
  status: Status;
  toxicTurns: number;
  teraType: TypeName;
  tera: boolean;
  ivs: Stats;
  evs: Stats;
  boosts: Stats;
  hpPercent: number;
  moves: MoveState[];
}
export interface FieldState {
  gameType: State.Field['gameType'];
  weather?: State.Field['weather'];
  terrain?: State.Field['terrain'];
  isGravity: boolean;
  isMagicRoom: boolean;
  isWonderRoom: boolean;
  /** Abilities of the other Pokémon in a double battle. */
  auras: Partial<Record<Aura, boolean>>;
  sides: [State.Side, State.Side];
}
export interface Matchup {
  pokemon: [PokemonState, PokemonState];
  field: FieldState;
}

const allStats = (value: (stat: StatID) => number) =>
  Object.fromEntries(STAT_IDS.map((s) => [s, value(s)])) as Stats;

export const DOUBLED_AFTER_FAILING = ['Stomping Tantrum', 'Temper Flare'];

/** Highest hit count the user can pick, or undefined when the count is fixed. */
export function maxHits(name: string) {
  const move = getMove(name);
  if (Array.isArray(move?.multihit)) return move.multihit[1];
  return move?.multiaccuracy ? (move.multihit as number) : undefined;
}
function defaultHits(name: string, ability: string, item: string) {
  const max = maxHits(name);
  if (!max) return undefined;
  if (getMove(name)?.multiaccuracy) return max;
  return Math.min(max, ability === 'Skill Link' ? 5 : item === 'Loaded Dice' ? 4 : 3);
}
export const makeMove = (name: string, ability: string, item: string): MoveState => ({
  name,
  crit: !!getMove(name)?.willCrit,
  hits: defaultHits(name, ability, item),
});

const ON_BY_DEFAULT = [
  'Intimidate',
  'Slow Start',
  'Teraform Zero',
  'Intrepid Sword',
  'Dauntless Shield',
];
const OFF_BY_DEFAULT = [
  'Flash Fire',
  'Minus',
  'Plus',
  'Unburden',
  'Analytic',
  'Stakeout',
  'Electromorphosis',
  'Tavern Brawler',
  'Unsettle',
];
export const isToggleAbility = (a: string) =>
  ON_BY_DEFAULT.includes(a) || OFF_BY_DEFAULT.includes(a);
export const maxFainted = (a: string) =>
  a === 'Fear the Reaper' ? 10 : a === 'Supreme Overlord' ? 5 : 0;

const defaultTera = (species: string, first: TypeName): TypeName => {
  if (species.startsWith('Ogerpon-Cornerstone')) return 'Rock';
  if (species.startsWith('Ogerpon-Hearthflame')) return 'Fire';
  if (species.startsWith('Ogerpon-Wellspring')) return 'Water';
  if (species.startsWith('Ogerpon')) return 'Grass';
  return species.startsWith('Terapagos') ? 'Stellar' : first;
};

export function loadSet(name: string, setName = setNames(name)[0] ?? BLANK_SET): PokemonState {
  const species = getSpecies(name);
  const set = setdex[name]?.[setName] ?? {};
  const known = (list: string[], value?: string) =>
    value && list.includes(value) ? value : undefined;
  const ability = known(abilityNames, set.ability) ?? species.abilities?.[0] ?? '';
  const item = known(itemNames, set.item) ?? '';
  // Damaging moves first, like the current site.
  const isStatus = (move: string) =>
    Number(getMove(move)?.category === 'Status' || !getMove(move)?.category);
  const moves = (set.moves ?? [])
    .filter((move) => moveNames.includes(move))
    .sort((a, b) => isStatus(a) - isStatus(b));
  return {
    species: name,
    set: setName,
    level: set.level ?? 100,
    gender: set.gender ?? species.gender,
    ability,
    abilityOn: ON_BY_DEFAULT.includes(ability),
    alliesFainted: 0,
    item,
    metronome: 0,
    nature: set.nature ?? 'Hardy',
    status: item === 'Flame Orb' ? 'brn' : item === 'Toxic Orb' ? 'tox' : '',
    toxicTurns: 1,
    teraType: set.teraType ?? defaultTera(name, species.types[0]),
    tera: /^Ogerpon.*Tera$|^Terapagos-Stellar$/.test(name),
    ivs: allStats((s) => set.ivs?.[SET_STATS[s]] ?? 31),
    evs: allStats((s) => set.evs?.[SET_STATS[s]] ?? 0),
    boosts: allStats(() => 0),
    hpPercent: 100,
    moves: [0, 1, 2, 3].map((i) => makeMove(moves[i] ?? NO_MOVE, ability, item)),
  };
}

/** The nature after pressing + or − on a stat. Pressing the active one again makes it neutral. */
export function pressNature(p: PokemonState, stat: StatID, press: 'plus' | 'minus'): string {
  const other = press === 'plus' ? 'minus' : 'plus';
  const old = getNature(p.nature);
  const active = old?.plus === old?.minus ? undefined : old;
  if (active?.[press] === stat) return 'Hardy';
  // Pressing the opposite sign on a stat swaps the two.
  let partner = active?.[other] === stat ? active[press] : active?.[other];
  if (!partner) {
    // A nature needs both halves, so the first press fills in the likely other one.
    const uses = (category: string) =>
      p.moves.filter((m) => getMove(m.name)?.category === category).length;
    const { atk, spa } = getSpecies(p.species).baseStats;
    const physical = uses('Physical') - uses('Special') || atk - spa;
    const [used, unused]: StatID[] = physical >= 0 ? ['atk', 'spa'] : ['spa', 'atk'];
    const likely = press === 'plus' ? [unused, used] : [used, 'spe' as const];
    partner = likely.find((s) => s !== stat);
  }
  const want = { [press]: stat, [other]: partner };
  return natures.find((n) => n.plus === want.plus && n.minus === want.minus)?.name ?? p.nature;
}

/** Applies a change plus the knock-on defaults the current site applies for abilities and items. */
export function updatePokemon(old: PokemonState, patch: Partial<PokemonState>): PokemonState {
  const next = { ...old, ...patch };
  if (next.ability !== old.ability) {
    next.abilityOn = ON_BY_DEFAULT.includes(next.ability);
    next.alliesFainted = 0;
  }
  if (next.item !== old.item) {
    next.metronome = 0;
    if (next.item === 'Flame Orb') next.status = 'brn';
    else if (next.item === 'Toxic Orb') next.status = 'tox';
    else if (old.item === 'Flame Orb' && old.status === 'brn') next.status = '';
    else if (old.item === 'Toxic Orb' && old.status === 'tox') next.status = '';
  }
  if (next.status !== old.status) next.toxicTurns = 1;
  if (next.item !== old.item || next.ability !== old.ability) {
    next.moves = next.moves.map((m) => ({
      ...m,
      hits: defaultHits(m.name, next.ability, next.item),
    }));
  }
  return next;
}

export const WEATHER: Record<string, State.Field['weather']> = {
  'Shroud Call': 'Eerie Fog',
  Drought: 'Sun',
  'Orichalcum Pulse': 'Sun',
  Drizzle: 'Rain',
  'Sand Stream': 'Sand',
  'Snow Warning': 'Snow',
  'Desolate Land': 'Harsh Sunshine',
  'Primordial Sea': 'Heavy Rain',
  'Delta Stream': 'Strong Winds',
};
type Weather = State.Field['weather'];
const PRIMAL: Weather[] = ['Harsh Sunshine', 'Heavy Rain', 'Strong Winds'];
/** The later weather replaces the earlier one, but only Primal weather replaces Primal weather. */
const laterWeather = (later: Weather, earlier: Weather) =>
  PRIMAL.includes(earlier) && !PRIMAL.includes(later) ? earlier : (later ?? earlier);
export const TERRAIN: Record<string, State.Field['terrain']> = {
  'Electric Surge': 'Electric',
  'Hadron Engine': 'Electric',
  'Grassy Surge': 'Grassy',
  'Misty Surge': 'Misty',
  'Psychic Surge': 'Psychic',
};

/** The field against a One vs All opponent: its ability replaces mine, not what the user chose. */
export function fieldAgainst(field: FieldState, mine: string, theirs: string): FieldState {
  const { weather, terrain } = field;
  const next = {
    weather:
      !weather || weather === WEATHER[mine] ? laterWeather(WEATHER[theirs], weather) : weather,
    terrain: (!terrain || terrain === TERRAIN[mine] ? TERRAIN[theirs] : undefined) ?? terrain,
  };
  return next.weather === weather && next.terrain === terrain ? field : { ...field, ...next };
}

/** Replaces one Pokémon and, when its ability changed, resets weather and terrain to match. */
export function withPokemon(matchup: Matchup, side: SideKey, next: PokemonState): Matchup {
  const pokemon = [...matchup.pokemon] as Matchup['pokemon'];
  pokemon[side] = next;
  let { field } = matchup;
  if (next.ability !== matchup.pokemon[side].ability) {
    const other = pokemon[side === 0 ? 1 : 0].ability;
    field = {
      ...field,
      weather: laterWeather(WEATHER[next.ability], WEATHER[other]),
      terrain: TERRAIN[next.ability] ?? TERRAIN[other],
    };
  }
  return { pokemon, field };
}

export function newMatchup(first: string, second: string): Matchup {
  const pokemon: Matchup['pokemon'] = [loadSet(first), loadSet(second)];
  const [a, b] = pokemon.map((p) => p.ability) as [string, string];
  return {
    pokemon,
    field: {
      gameType: 'Singles',
      weather: laterWeather(WEATHER[b], WEATHER[a]),
      terrain: TERRAIN[b] ?? TERRAIN[a],
      isGravity: false,
      isMagicRoom: false,
      isWonderRoom: false,
      auras: {},
      sides: [{}, {}],
    },
  };
}

function paradoxBoost(p: PokemonState, field: FieldState) {
  const active =
    (p.ability === 'Protosynthesis' && (p.item === 'Booster Energy' || field.weather === 'Sun')) ||
    (p.ability === 'Quark Drive' && (p.item === 'Booster Energy' || field.terrain === 'Electric'));
  return active ? ('auto' as const) : undefined;
}

export function buildPokemon(p: PokemonState, field: FieldState) {
  const options = {
    level: p.level,
    gender: p.gender,
    ability: p.ability,
    abilityOn: p.abilityOn,
    alliesFainted: p.alliesFainted,
    boostedStat: paradoxBoost(p, field),
    item: p.item,
    nature: p.nature,
    status: p.status,
    toxicCounter: p.status === 'tox' ? p.toxicTurns : 0,
    teraType: p.tera ? p.teraType : undefined,
    ivs: p.ivs,
    evs: p.evs,
    boosts: p.boosts,
  };
  const full = new Pokemon(gen, p.species, options);
  if (p.hpPercent >= 100) return full;
  const curHP = Math.max(1, Math.floor((full.maxHP() * p.hpPercent) / 100));
  return new Pokemon(gen, p.species, { ...options, curHP });
}

export interface MoveResult {
  move: MoveState;
  type: TypeName;
  category: string;
  /** Percent of the target's max HP. */
  min: number;
  max: number;
  /** Lowest and highest damage in HP. */
  range: [number, number];
  rolls: string;
  ko: string;
  text: string;
}
export interface SideResult {
  stats: Stats;
  speed: number;
  maxHP: number;
  moves: MoveResult[];
}

const rollText = (damage: Result['damage']): string => {
  if (typeof damage === 'number') return String(damage);
  if (typeof damage[0] === 'number') return damage.join(', ');
  return (damage as number[][]).map((hit, i) => `Hit ${i + 1}: ${hit.join(', ')}`).join('\n');
};

const MOVE_OVERRIDES: Record<string, { category?: 'Special'; basePower?: number }> = {
  // The engine returns before its Pain Split formula if the move is still a status move.
  'Pain Split': { category: 'Special' },
  // Lowest of its random powers, as on the current site.
  Present: { basePower: 40 },
};

/** The engine's field as seen by the Pokémon attacking from `side`. */
export function fieldFor({ sides, auras, ...shared }: FieldState, side: SideKey) {
  return new Field({
    ...shared,
    ...(shared.gameType === 'Doubles' ? auras : {}),
    attackerSide: sides[side],
    defenderSide: sides[side === 0 ? 1 : 0],
  });
}

export const buildMove = (user: PokemonState, m: MoveState) =>
  new Move(gen, m.name, {
    ability: user.ability,
    item: user.item,
    isCrit: m.crit,
    isStellarFirstUse: user.tera && user.teraType === 'Stellar',
    hits: m.hits,
    previousMoveFailed: m.failed,
    timesUsedWithMetronome: (user.item === 'Metronome' && user.metronome) || undefined,
    overrides: MOVE_OVERRIDES[m.name],
  });

function run(attacker: Pokemon, defender: Pokemon, move: Move, field: Field) {
  const result = calculate(gen, attacker, defender, move, field);
  // With a count set, the engine only checks for a KO in one hit.
  result.move.timesUsedWithMetronome = undefined;
  return result;
}

/** One move's result, or undefined for empty slots and status moves. */
export function damage(move: Move, attacker: Pokemon, defender: Pokemon, field: Field) {
  if (move.name === NO_MOVE || move.category === 'Status') return undefined;
  return run(attacker, defender, move, field);
}

export function calculateMatchup({ pokemon, field }: Matchup): [SideResult, SideResult] {
  const built = pokemon.map((p) => buildPokemon(p, field)) as [Pokemon, Pokemon];
  const runSide = (side: SideKey): SideResult => {
    const attacker = built[side];
    const defender = built[side === 0 ? 1 : 0];
    const state = pokemon[side];
    const engineField = fieldFor(field, side);
    const results = state.moves.map((m) =>
      run(attacker, defender, buildMove(state, m), engineField),
    );
    return {
      stats: attacker.rawStats,
      speed: results[0]?.attacker.stats.spe ?? attacker.stats.spe,
      maxHP: attacker.maxHP(),
      moves: results.map((result, i) => {
        // Read the engine's own text so rounding always matches the sentence shown beside it.
        const [, min, max] = /^([\d.]+) - ([\d.]+)%/.exec(result.moveDesc('%')) ?? [];
        const text = result.fullDesc('%', false);
        return {
          move: state.moves[i] as MoveState,
          type: result.move.type,
          category: result.move.category,
          min: Number(min ?? 0),
          max: Number(max ?? 0),
          range: result.range(),
          rolls: rollText(result.damage),
          ko: Number(max ?? 0) > 0 ? result.kochance(false).text : '',
          text,
        };
      }),
    };
  };
  return [runSide(0), runSide(1)];
}

/** The least and most HP a Pokémon can have after a hit. */
export function hpLeft(maxHP: number, percent: number, range: [number, number] = [0, 0]) {
  const now = Math.max(1, Math.floor((maxHP * percent) / 100));
  return [Math.max(0, now - range[1]), Math.max(0, now - range[0])] as const;
}

/** The HP a critical hit takes, or undefined when it would do the same damage. */
export function critRange({ pokemon, field }: Matchup, side: SideKey, index: number) {
  const user = pokemon[side];
  const target = pokemon[side === 0 ? 1 : 0];
  const move = user.moves[index];
  if (!move || move.crit) return undefined;
  const [normal, crit] = [move, { ...move, crit: true }].map((m) =>
    damage(
      buildMove(user, m),
      buildPokemon(user, field),
      buildPokemon(target, field),
      fieldFor(field, side),
    )?.range(),
  );
  return crit && crit[1] > (normal?.[1] ?? 0) ? crit : undefined;
}

/** The faster Pokémon's strongest move, which is what the current site highlights first. */
export function bestMove(results: [SideResult, SideResult]): { side: SideKey; index: number } {
  const side: SideKey = results[1].speed > results[0].speed ? 1 : 0;
  const { moves } = results[side];
  const index = moves.reduce((best, m, i) => (m.max > (moves[best]?.max ?? 0) ? i : best), 0);
  return { side, index };
}

export const AURAS = [
  { key: 'isSwordOfRuin', label: 'Sword of Ruin' },
  { key: 'isBeadsOfRuin', label: 'Beads of Ruin' },
  { key: 'isTabletsOfRuin', label: 'Tablets of Ruin' },
  { key: 'isVesselOfRuin', label: 'Vessel of Ruin' },
  { key: 'isFairyAura', label: 'Fairy Aura' },
  { key: 'isDarkAura', label: 'Dark Aura' },
] as const satisfies { key: keyof State.Field; label: string }[];

export const SIDE_CONDITIONS: { key: SideFlag; label: string; common?: boolean }[] = [
  { key: 'isSR', label: 'Stealth Rock', common: true },
  { key: 'isReflect', label: 'Reflect', common: true },
  { key: 'isLightScreen', label: 'Light Screen', common: true },
  { key: 'isAuroraVeil', label: 'Aurora Veil', common: true },
  { key: 'isTailwind', label: 'Tailwind', common: true },
  { key: 'isProtected', label: 'Protect', common: true },
  { key: 'isHelpingHand', label: 'Helping Hand' },
  { key: 'isFriendGuard', label: 'Friend Guard' },
  { key: 'isSeeded', label: 'Leech Seed' },
  { key: 'isSaltCured', label: 'Salt Cure' },
  { key: 'isNightmared', label: 'Nightmare' },
  { key: 'isForesight', label: 'Foresight' },
  { key: 'isCharge', label: 'Charge' },
  { key: 'isFlowerGift', label: 'Flower Gift' },
  { key: 'isPowerTrick', label: 'Power Trick' },
  { key: 'isSteelySpirit', label: 'Steely Spirit' },
  { key: 'isBattery', label: 'Battery' },
  { key: 'isPowerSpot', label: 'Power Spot' },
  { key: 'isRoyalDecree', label: 'Royal Decree' },
];
