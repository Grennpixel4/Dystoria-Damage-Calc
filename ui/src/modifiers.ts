import type { Result } from '@smogon/calc';
import {
  AURAS,
  buildMove,
  buildPokemon,
  damage,
  fieldFor,
  getMove,
  type Matchup,
  SIDE_CONDITIONS,
  type SideKey,
} from './engine';

export interface Modifier {
  label: string;
  /** Left out when the damage is too low to measure it well. */
  factor?: number;
  helps: boolean;
}

const NO_ABILITY = 'Honey Gather';
/** Already counted in the STAB factor. */
const STAB_ABILITIES = ['Adaptability', 'Protean', 'Libero'];
const COMMON = [0.25, 0.5, 0.67, 0.75, 1.1, 1.2, 1.25, 1.3, 1.33, 1.5, 1.6, 2, 2.25, 2.5, 3, 4];
const STATUS = {
  slp: 'Asleep',
  psn: 'Poisoned',
  brn: 'Burned',
  frz: 'Frozen',
  par: 'Paralyzed',
  tox: 'Badly poisoned',
};

function average(rolls: Result['damage']): number {
  if (typeof rolls === 'number') return rolls;
  const values = rolls.map((r) => (typeof r === 'number' ? r : average(r)));
  const sum = values.reduce((a, b) => a + b, 0);
  return typeof rolls[0] === 'number' ? sum / values.length : sum;
}

/** Rounding in each roll blurs the ratio, so it snaps to the game's usual factors. */
function factorOf(ratio: number) {
  const near = COMMON.reduce((a, b) => (Math.abs(b - ratio) < Math.abs(a - ratio) ? b : a));
  return Math.abs(near - ratio) / near < 0.035 ? near : Number(ratio.toFixed(2));
}

const typing = (d: Result['rawDesc']) => (d.typeEffectiveness ?? 1) * (d.stab ?? 1);

/** What changed one hit: each active effect is taken away in turn and the damage compared. */
export function modifiers(matchup: Matchup, side: SideKey, index: number): Modifier[] {
  const foe: SideKey = side === 0 ? 1 : 0;
  const hit = ({ pokemon, field }: Matchup) => {
    const user = pokemon[side];
    const move = user.moves[index];
    return (
      move &&
      damage(
        buildMove(user, move),
        buildPokemon(user, field),
        buildPokemon(pokemon[foe], field),
        fieldFor(field, side),
      )
    );
  };
  const result = hit(matchup);
  if (!result) return [];
  const desc = result.rawDesc;
  const list: Modifier[] = [];
  const add = (label: string, factor: number | undefined) => {
    if (factor !== undefined && factor !== 1) list.push({ label, factor, helps: factor > 1 });
  };

  const { typeEffectiveness: effect } = desc;
  const stabAbility = STAB_ABILITIES.includes(desc.attackerAbility ?? '');
  if (effect !== undefined)
    add(effect > 1 ? 'Super effective' : effect ? 'Resisted' : 'No effect', effect);
  const full = average(result.damage);
  if (full > 0) {
    add(stabAbility ? `STAB (${desc.attackerAbility})` : 'STAB', desc.stab);
    add('Critical hit', desc.isCritical ? 1.5 : undefined);
    add('Hits both foes', desc.isSpread ? 0.75 : undefined);
  }

  const without = (label: string, change: (m: Matchup) => void) => {
    const copy = structuredClone(matchup);
    change(copy);
    const other = hit(copy);
    const bare = average(other?.damage ?? 0);
    if (bare === full) return;
    // Effects that change the move's type would repeat the matchup and STAB tags.
    const tagged = full && bare && other ? typing(desc) / typing(other.rawDesc) : 1;
    const ratio = full / bare / tagged;
    if (Math.abs(ratio - 1) < 0.03) return;
    const factor = Math.min(bare, full) < 40 ? undefined : factorOf(ratio);
    list.push({ label, factor, helps: ratio > 1 });
  };
  const stat = (evs?: string) => evs?.split(' ').at(-1) ?? '';
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
  if (desc.attackBoost)
    without(`${signed(desc.attackBoost)} ${stat(desc.attackEVs)}`, (m) => {
      const { boosts } = m.pokemon[result.move.name === 'Foul Play' ? foe : side];
      boosts.atk = boosts.def = boosts.spa = 0;
    });
  if (desc.defenseBoost)
    without(`${signed(desc.defenseBoost)} ${stat(desc.defenseEVs)}`, (m) => {
      const { boosts } = m.pokemon[foe];
      boosts.def = boosts.spd = 0;
    });
  for (const who of [side, foe]) {
    const { ability, item, status } = matchup.pokemon[who];
    if (ability && !(who === side && stabAbility))
      without(ability, (m) => {
        m.pokemon[who].ability = NO_ABILITY;
      });
    if (item)
      without(item, (m) => {
        m.pokemon[who].item = '';
      });
    if (status)
      without(STATUS[status], (m) => {
        m.pokemon[who].status = '';
      });
  }
  const { field } = matchup;
  if (field.weather)
    without(field.weather, (m) => {
      m.field.weather = undefined;
    });
  if (field.terrain)
    without(`${field.terrain} Terrain`, (m) => {
      m.field.terrain = undefined;
    });
  for (const [key, label] of [
    ['isGravity', 'Gravity'],
    ['isMagicRoom', 'Magic Room'],
    ['isWonderRoom', 'Wonder Room'],
  ] as const)
    if (field[key])
      without(label, (m) => {
        m.field[key] = false;
      });
  for (const { key, label } of AURAS)
    if (field.auras[key])
      without(label, (m) => {
        m.field.auras[key] = false;
      });
  for (const who of [side, foe])
    for (const { key, label } of SIDE_CONDITIONS)
      if (field.sides[who][key])
        without(label, (m) => {
          m.field.sides[who][key] = false;
        });

  const power = desc.moveBP && Math.round(desc.moveBP);
  if (power && power !== getMove(result.move.name)?.basePower)
    list.push({
      label: `${power} BP`,
      helps: power > (getMove(result.move.name)?.basePower ?? 0),
    });
  return list;
}
