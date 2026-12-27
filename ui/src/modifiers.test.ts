import type { ComboboxItemGroup } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { newMatchup, speciesNames } from './engine';
import { legalFor, loadLegal } from './legal';
import { modifiers } from './modifiers';
import { rankOptions } from './search';

function setup(move: string) {
  const matchup = newMatchup('Garchomp', 'Blissey');
  const [user, target] = matchup.pokemon;
  Object.assign(user, { ability: 'Rough Skin', item: '', status: '' });
  Object.assign(target, { ability: 'Healer', item: '', status: '' });
  user.moves[0] = { name: move, crit: false };
  matchup.field.weather = matchup.field.terrain = undefined;
  const tags = () =>
    modifiers(matchup, 0, 0).map((m) => (m.factor ? `${m.label} ×${m.factor}` : m.label));
  return { matchup, user, target, tags };
}

describe('modifiers', () => {
  it('lists nothing for a plain hit or a status move', () => {
    expect(setup('Crunch').tags()).toEqual([]);
    expect(setup('Swords Dance').tags()).toEqual([]);
  });

  it('names each effect with its factor', () => {
    const { matchup, user, tags } = setup('Close Combat');
    user.item = 'Life Orb';
    user.boosts.atk = 2;
    user.status = 'brn';
    matchup.field.sides[1] = { isReflect: true };
    matchup.field.sides[0] = { isHelpingHand: true, isReflect: true };
    expect(tags()).toEqual([
      'Super effective ×2',
      '+2 Atk ×2',
      'Life Orb ×1.3',
      'Burned ×0.5',
      'Helping Hand ×1.5',
      'Reflect ×0.5',
    ]);
  });

  it('shows STAB, weather, critical hits and spread moves', () => {
    const { matchup, user, tags } = setup('Earthquake');
    matchup.field.gameType = 'Doubles';
    user.moves[0] = { name: 'Earthquake', crit: true };
    expect(tags()).toEqual(['STAB ×1.5', 'Critical hit ×1.5', 'Hits both foes ×0.75']);
    user.moves[0] = { name: 'Earthquake', crit: false };
    matchup.field.gameType = 'Singles';
    user.ability = 'Adaptability';
    expect(tags()).toEqual(['STAB (Adaptability) ×2']);
    user.ability = 'Rough Skin';
    user.moves[0] = { name: 'Flamethrower', crit: false };
    matchup.field.weather = 'Sun';
    // Too little damage to tell factors apart.
    expect(tags()).toEqual(['Sun']);
    user.moves[0] = { name: 'Fire Fang', crit: false };
    expect(tags()).toEqual(['Sun ×1.5']);
  });

  it('does not repeat the matchup for effects that change the type', () => {
    const { matchup, user, tags } = setup('Weather Ball');
    user.boosts.spa = 6;
    matchup.field.weather = 'Sun';
    expect(tags()).toEqual(['+6 SpA ×4', 'Sun ×3', '100 BP']);
    matchup.field.weather = undefined;
    user.moves[0] = { name: 'Hyper Voice', crit: false };
    user.ability = 'Pixilate';
    expect(tags()).toEqual(['+6 SpA', 'Pixilate ×1.2']);
  });

  it('explains why a move does nothing', () => {
    const { target, tags } = setup('Earthquake');
    target.ability = 'Levitate';
    expect(tags()).toContain('Levitate');
    expect(setup('Shadow Ball').tags()).toEqual(['No effect']);
  });
});

describe('legality', () => {
  it('knows what a Pokémon can have', async () => {
    const data = await loadLegal();
    const legal = legalFor(data, 'Garchomp');
    expect(legal?.abilities).toEqual(['Sand Veil', 'Rough Skin']);
    expect(legal?.learns('Earthquake')).toBe(true);
    expect(legal?.learns('Moonblast')).toBe(false);
    expect(legalFor(data, 'Ninjinsen')?.learns('Sacred Sword')).toBe(true);
    const missing = speciesNames.filter((name) => !legalFor(data, name)?.abilities.length);
    expect(missing).toEqual([]);
  });

  it('keeps own abilities above the rest while searching', () => {
    const own = ['Sand Veil', 'Rough Skin'].map((value) => ({ value, label: value }));
    const rest = ['Sand Force', 'Sand Rush'].map((value) => ({ value, label: value }));
    const options = [
      { group: 'own', items: own },
      { group: 'rest', items: rest },
    ];
    const names = (search: string, limit = 50) =>
      (rankOptions({ options, search, limit }) as ComboboxItemGroup<{ value: string }>[]).map(
        (g) => [g.group, ...g.items.map((i) => i.value)],
      );
    expect(names('sand')).toEqual([
      ['own', 'Sand Veil'],
      ['rest', 'Sand Force', 'Sand Rush'],
    ]);
    expect(names('', 3)).toEqual([
      ['own', 'Sand Veil', 'Rough Skin'],
      ['rest', 'Sand Force'],
    ]);
  });
});
