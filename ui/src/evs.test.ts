import { expect, it } from 'vitest';
import { calculateMatchup, type Matchup, newMatchup, updatePokemon } from './engine';
import { findEvs, type Goal } from './evs';

const matchup = newMatchup('Garchomp', 'Blissey');
matchup.pokemon[0] = updatePokemon(matchup.pokemon[0], {
  item: '',
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
});
const withEvs = (m: Matchup, evs: object): Matchup => ({
  ...m,
  pokemon: [{ ...m.pokemon[0], evs: { ...m.pokemon[0].evs, ...evs } }, m.pokemon[1]],
});
const ko = (m: Matchup, goal: Goal) =>
  calculateMatchup(m)[goal.kind === 'ko' ? 0 : 1].moves[goal.move]?.ko ?? '';
const setMove = (side: 0 | 1, name: string) => {
  const p = matchup.pokemon[side];
  matchup.pokemon[side] = { ...p, moves: [{ name, crit: false }, ...p.moves.slice(1)] };
};

it('finds the fewest attack EVs that always KO', () => {
  setMove(0, 'Earthquake');
  matchup.pokemon[1] = { ...matchup.pokemon[1], evs: { ...matchup.pokemon[1].evs, def: 0, hp: 0 } };
  let found = 0;
  for (const hits of [1, 2, 3]) {
    const goal: Goal = { kind: 'ko', move: 0, hits };
    const plan = findEvs(matchup, 0, goal);
    if (!plan) continue;
    found++;
    const atk = plan.evs.atk ?? 0;
    // A chance to KO sooner means the full number of hits always does.
    const always = (n: number) => {
      const [, sure, count] =
        /(guaranteed |chance to )(O|\d)HKO/.exec(ko(withEvs(matchup, { atk: n }), goal)) ?? [];
      const needed = count === 'O' ? 1 : Number(count);
      return sure === 'guaranteed ' ? needed <= hits : needed < hits;
    };
    expect(always(atk)).toBe(true);
    if (atk) expect(always(atk - 4)).toBe(false);
  }
  expect(found).toBeGreaterThan(0);
});

it('finds the cheapest bulk that always survives', () => {
  matchup.pokemon[1] = newMatchup('Garchomp', 'Weavile').pokemon[1];
  matchup.pokemon[1].item = '';
  // Neutral enough to live with some bulk.
  setMove(1, 'Knock Off');
  const goal: Goal = { kind: 'survive', move: 0, hits: 2 };
  const plan = findEvs(matchup, 0, goal);
  const lives = (hp: number, def: number) =>
    !/OHKO|2HKO/.test(ko(withEvs(matchup, { hp, def }), goal));
  const total = plan ? (plan.evs.hp ?? 0) + (plan.evs.def ?? 0) : Number.POSITIVE_INFINITY;
  if (plan) expect(lives(plan.evs.hp ?? 0, plan.evs.def ?? 0)).toBe(true);
  for (let hp = 0; hp <= 252; hp += 12)
    for (let def = 0; def <= 252 && hp + def < total; def += 12) expect(lives(hp, def)).toBe(false);
  expect(plan).toBeDefined();
});

it('reports EVs over the limit and goals out of reach', () => {
  setMove(1, 'Knock Off');
  const goal: Goal = { kind: 'survive', move: 0, hits: 2 };
  const need = findEvs(matchup, 0, goal);
  const full = withEvs(matchup, { atk: 252, spe: 252 });
  const spent = (need?.evs.hp ?? 0) + (need?.evs.def ?? 0);
  expect(findEvs(full, 0, goal)?.over).toBe(Math.max(0, spent + 504 - 510));
  setMove(0, 'Tackle');
  matchup.pokemon[1] = newMatchup('Garchomp', 'Skarmory').pokemon[1];
  expect(findEvs(matchup, 0, { kind: 'ko', move: 0, hits: 1 })).toBeUndefined();
});
