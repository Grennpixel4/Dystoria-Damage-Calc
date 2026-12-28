import {
  buildMove,
  buildPokemon,
  damage,
  fieldFor,
  type Matchup,
  type SideKey,
  STAT_IDS,
  type StatID,
  type Stats,
} from './engine';

export const EV_LIMIT = 510;
export interface Goal {
  kind: 'survive' | 'ko';
  /** Slot of the opponent's move to survive, or of the own move that should KO. */
  move: number;
  hits: number;
}
export interface Plan {
  evs: Partial<Stats>;
  /** EVs above the limit once added to the stats that stay as they are. */
  over: number;
  /** Damage of one hit in HP. */
  range: [number, number];
  maxHP: number;
}

/** The lowest EVs that work, assuming more never hurt. */
function least(works: (ev: number) => boolean) {
  if (!works(252)) return undefined;
  let [low, high] = [-1, 63];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (works(middle * 4)) high = middle;
    else low = middle;
  }
  return high * 4;
}

/** The fewest EVs that always reach the goal, or undefined when none do. */
export function findEvs({ pokemon, field }: Matchup, side: SideKey, goal: Goal): Plan | undefined {
  const foe: SideKey = side === 0 ? 1 : 0;
  const survive = goal.kind === 'survive';
  const from = survive ? foe : side;
  const state = pokemon[from].moves[goal.move];
  if (!state) return undefined;
  const p = pokemon[side];
  const move = buildMove(pokemon[from], state);
  const other = buildPokemon(pokemon[foe], field);
  const engineField = fieldFor(field, from);
  const hit = (evs: Partial<Stats>) => {
    const mine = buildPokemon({ ...p, evs: { ...p.evs, ...evs } }, field);
    return survive
      ? damage(move, other, mine, engineField)
      : damage(move, mine, other, engineField);
  };
  const works = (evs: Partial<Stats>) => {
    const result = hit(evs);
    if (!result) return false;
    // Counts hazards, recovery and other damage, like the sentence beside the result.
    const { n, chance } = result.kochance(false);
    if (survive) return n === 0 || n > goal.hits;
    return n > 0 && (n < goal.hits || (n === goal.hits && chance === 1));
  };

  const desc = hit({})?.rawDesc;
  const word = (survive ? desc?.defenseEVs : desc?.attackEVs)?.split(' ').at(-1)?.toLowerCase();
  const stat = STAT_IDS.find((s): s is StatID => s === word);
  let best: Partial<Stats> | undefined;
  const spent = (evs: Partial<Stats>) => Object.values(evs).reduce((a, b) => a + b, 0);
  const offer = (evs: Partial<Stats>) => {
    if (!best || spent(evs) <= spent(best)) best = evs;
  };
  if (!survive) {
    const ev = stat && least((n) => works({ [stat]: n }));
    if (stat && ev !== undefined) offer({ [stat]: ev });
  } else if (stat) {
    for (let hp = 0; hp <= 252; hp += 4) {
      const ev = least((n) => works({ hp, [stat]: n }));
      if (ev !== undefined) offer({ hp, [stat]: ev });
    }
  } else {
    const hp = least((n) => works({ hp: n }));
    if (hp !== undefined) offer({ hp });
  }
  if (!best) return undefined;
  const result = hit(best);
  return {
    evs: best,
    over: Math.max(0, spent({ ...p.evs, ...best }) - EV_LIMIT),
    range: result?.range() ?? [0, 0],
    maxHP: result?.defender.maxHP() ?? 1,
  };
}
