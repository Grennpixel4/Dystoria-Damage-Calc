import { describe, expect, it } from 'vitest';
import dystoriaSets from './dystoria-sets.json';
import {
  bestMove,
  calculateMatchup,
  critRange,
  fieldAgainst,
  hpLeft,
  loadSet,
  newMatchup,
  setNames,
  updatePokemon,
  withPokemon,
} from './engine';

describe('matchup', () => {
  it('matches the current site on its default matchup', () => {
    const matchup = newMatchup('Abomasnow', 'Abomasnow');
    const results = calculateMatchup(matchup);
    const best = bestMove(results);
    expect(matchup.field.weather).toBe('Snow');
    expect(results[best.side].moves[best.index]?.text).toBe(
      '252 SpA Abomasnow Blizzard vs. 0 HP / 0 SpD Abomasnow: 162-192 (50.4 - 59.8%) -- guaranteed 2HKO',
    );
  });

  it('knows Dystoria species, moves and abilities', () => {
    let matchup = newMatchup('Salachad', 'Abomasnow');
    const attacker = loadSet('Salachad');
    attacker.moves[0] = { name: 'Twincicles', crit: false };
    matchup = withPokemon(matchup, 0, updatePokemon(attacker, { ability: 'Shroud Call' }));
    expect(matchup.field.weather).toBe('Eerie Fog');
    expect(calculateMatchup(matchup)[0].moves[0]?.max).toBeGreaterThan(0);
  });

  it('lets only Primal weather replace Primal weather', () => {
    expect(newMatchup('Groudon-Primal', 'Pelipper').field.weather).toBe('Harsh Sunshine');
    expect(newMatchup('Pelipper', 'Groudon-Primal').field.weather).toBe('Harsh Sunshine');
    expect(newMatchup('Groudon-Primal', 'Kyogre-Primal').field.weather).toBe('Heavy Rain');
    const start = newMatchup('Groudon-Primal', 'Garchomp');
    const rainy = withPokemon(start, 1, updatePokemon(start.pokemon[1], { ability: 'Drizzle' }));
    expect(rainy.field.weather).toBe('Harsh Sunshine');
    const gone = withPokemon(rainy, 0, loadSet('Garchomp'));
    expect(gone.field.weather).toBe('Rain');
    const { field } = start;
    expect(fieldAgainst(field, 'Desolate Land', 'Drizzle')).toBe(field);
    expect(fieldAgainst(field, 'Desolate Land', 'Delta Stream').weather).toBe('Strong Winds');
  });

  it('loads every Dystoria set complete', () => {
    for (const [species, sets] of Object.entries(dystoriaSets))
      for (const [name, set] of Object.entries(sets)) {
        const p = loadSet(species, name);
        // Megas cannot Terastallize, so their sets name no type.
        const { teraType = p.teraType } = set as { teraType?: string };
        expect(setNames(species), species).toContain(name);
        expect([
          p.ability,
          p.item,
          p.nature,
          p.teraType,
          ...p.moves.map((m) => m.name).sort(),
        ]).toEqual([set.ability, set.item, set.nature, teraType, ...[...set.moves].sort()]);
      }
  });

  it.each([
    ['Tyranitar-Dystorian', /^Dystoria /],
    ['Mimikyu', /^National Dex Offensive Utility$/],
    ['Mewtwo', /^National Dex Ubers /],
  ])('defaults to a Dystoria or National Dex set: %s', (species, expected) => {
    expect(loadSet(species).set).toMatch(expected);
  });

  it('works out the HP left after a hit', () => {
    expect(hpLeft(198, 100)).toEqual([198, 198]);
    expect(hpLeft(198, 100, [133, 157])).toEqual([41, 65]);
    expect(hpLeft(198, 50, [90, 110])).toEqual([0, 9]);
    const matchup = newMatchup('Garchomp', 'Blissey');
    const [mine, theirs] = calculateMatchup(matchup);
    for (const m of mine.moves.filter((move) => move.max > 0)) {
      expect(Math.floor((m.range[0] * 1000) / theirs.maxHP) / 10).toBe(m.min);
      expect(Math.floor((m.range[1] * 1000) / theirs.maxHP) / 10).toBe(m.max);
    }
  });

  it('measures a critical hit beside the normal one', () => {
    const matchup = newMatchup('Garchomp', 'Blissey');
    const index = calculateMatchup(matchup)[0].moves.findIndex((m) => m.max > 0);
    const normal = calculateMatchup(matchup)[0].moves[index]?.range[1] ?? 0;
    expect(critRange(matchup, 0, index)?.[1]).toBeGreaterThan(normal * 1.4);
    matchup.pokemon[1].ability = 'Shell Armor';
    expect(critRange(matchup, 0, index)).toBeUndefined();
  });

  it('applies side conditions to the defender', () => {
    const matchup = newMatchup('Abomasnow', 'Abomasnow');
    const before = calculateMatchup(matchup)[0].moves[1]?.max ?? 0;
    matchup.field.sides[1] = { isLightScreen: true };
    const after = calculateMatchup(matchup);
    expect(after[0].moves[1]?.max).toBeLessThan(before);
    expect(after[1].moves[1]?.max).toBe(before);
  });

  it('calculates Pain Split from the HP difference', () => {
    const matchup = newMatchup('Swampert-Mega', 'Rotom-Mow');
    matchup.pokemon[1].moves[0] = { name: 'Pain Split', crit: false };
    const [target, user] = calculateMatchup(matchup);
    const expected = target.maxHP - Math.floor((target.maxHP + user.maxHP) / 2);
    expect(expected).toBeGreaterThan(0);
    expect(user.moves[0]?.rolls).toBe(String(expected));
  });

  it('counts the abilities of other Pokémon only in doubles', () => {
    const matchup = newMatchup('Garchomp', 'Blissey');
    matchup.pokemon[0].moves[0] = { name: 'Dragon Claw', crit: false };
    matchup.field.gameType = 'Doubles';
    const max = () => calculateMatchup(matchup)[0].moves[0]?.max ?? 0;
    const before = max();
    matchup.field.auras = { isSwordOfRuin: true };
    expect(max()).toBeGreaterThan(before);
    matchup.field.gameType = 'Singles';
    expect(max()).toBe(before);
  });

  it('uses the turn details: a failed move, Metronome and poison', () => {
    const matchup = newMatchup('Garchomp', 'Blissey');
    const [user, target] = matchup.pokemon;
    user.moves[0] = { name: 'Stomping Tantrum', crit: false };
    const result = () => calculateMatchup(matchup)[0].moves[0];
    user.item = '';
    const plain = result()?.max ?? 0;
    user.moves[0].failed = true;
    expect(result()?.max).toBeGreaterThan(plain * 1.9);
    user.moves[0].failed = false;
    user.item = 'Metronome';
    expect(result()?.max).toBe(plain);
    user.metronome = 5;
    expect(result()?.max).toBeGreaterThan(plain * 1.9);
    expect(result()?.ko).toContain('HKO');
    user.item = '';
    target.item = '';
    target.status = 'tox';
    const early = result()?.ko;
    target.toxicTurns = 8;
    expect(result()?.ko).not.toBe(early);
    expect(updatePokemon(target, { status: '' }).toxicTurns).toBe(1);
  });

  it('sets and clears orb status with the item', () => {
    const burned = updatePokemon(loadSet('Abomasnow'), { item: 'Flame Orb' });
    expect(burned.status).toBe('brn');
    expect(updatePokemon(burned, { item: 'Leftovers' }).status).toBe('');
  });
});
