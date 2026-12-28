import { describe, expect, it } from 'vitest';
import { calculateMatchup, gen, loadSet, newMatchup, speciesNames, updatePokemon } from './engine';
import { formsOf, toForm } from './forms';
import { changeForm, NO_TEAM, type Session, setTeam, switchTo } from './session';

const labels = (species: string, item = '') =>
  formsOf({ ...loadSet(species), item }).map((f) => f.label);

describe('forms', () => {
  it('offers in-battle forms, and Megas only with their item', () => {
    expect(labels('Palafin-Hero')).toEqual(['Zero', 'Hero']);
    expect(labels('Aegislash-Blade')).toEqual(['Shield', 'Blade', 'Both']);
    expect(labels('Charizard', 'Charizardite X')).toEqual(['Base', 'Mega X']);
    expect(labels('Charizard-Mega-Y', 'Charizardite Y')).toEqual(['Base', 'Mega Y']);
    expect(labels('Charizard', 'Leftovers')).toEqual([]);
    expect(labels('Garchomp', 'Charizardite X')).toEqual([]);
    expect(labels('Kyogre', 'Blue Orb')).toEqual(['Base', 'Primal']);
    expect(labels('Kyogre', 'Red Orb')).toEqual([]);
    expect(labels('Necrozma-Dusk-Mane', 'Ultranecrozium Z')).toContain('Ultra');
  });

  it('reaches every Mega and Primal, and only real Pokémon', () => {
    const reached = new Set<string>();
    for (const species of speciesNames)
      for (const item of ['', ...[...gen.items].map((i) => i.name as string)]) {
        if (item && !/ite( [XYZ])?$| Orb$|Necrozium|necrozium/.test(item)) continue;
        for (const f of formsOf({ ...blank, species, item })) reached.add(f.species);
      }
    for (const name of reached) expect(speciesNames, name).toContain(name);
    const missing = speciesNames.filter((n) => /-(Mega|Primal)/.test(n) && !reached.has(n));
    expect(missing).toEqual([]);
  });

  it('keeps the set and gives each form its own ability', () => {
    const base = updatePokemon(loadSet('Charizard'), {
      item: 'Charizardite X',
      ability: 'Solar Power',
      hpPercent: 40,
    });
    const mega = toForm(base, 'Charizard-Mega-X');
    expect(mega).toMatchObject({ ability: 'Tough Claws', hpPercent: 40, evs: base.evs });
    expect(mega.moves).toEqual(base.moves);
    expect(toForm(mega, 'Charizard')).toMatchObject({
      species: 'Charizard',
      ability: 'Solar Power',
    });
  });

  it('updates the team, keeps chosen weather and changes the damage', () => {
    const start: Session = { matchup: newMatchup('Mew', 'Blissey'), teams: [NO_TEAM, NO_TEAM] };
    let s = setTeam(start, 0, [loadSet('Palafin'), loadSet('Mew')]);
    s.matchup.field.weather = 'Rain';
    const before = calculateMatchup(s.matchup)[0].moves[0]?.max ?? 0;
    s = changeForm({ ...s, picked: { side: 0, index: 0 } }, 0, 'Palafin-Hero');
    expect(calculateMatchup(s.matchup)[0].moves[0]?.max).toBeGreaterThan(before);
    expect(s.matchup.field.weather).toBe('Rain');
    expect(s.picked).toEqual({ side: 0, index: 0 });
    expect(s.teams[0].active).toBe(0);
    s = switchTo(switchTo(s, 0, 1), 0, 0);
    expect(s.matchup.pokemon[0].species).toBe('Palafin-Hero');
  });

  it('brings and removes the weather of Primal Groudon', () => {
    const start: Session = { matchup: newMatchup('Groudon', 'Mew'), teams: [NO_TEAM, NO_TEAM] };
    // The stock Groudon set already lists the Primal ability.
    start.matchup.pokemon[0].ability = 'Drought';
    const primal = changeForm(start, 0, 'Groudon-Primal');
    expect(primal.matchup.field.weather).toBe('Harsh Sunshine');
    expect(changeForm(primal, 0, 'Groudon').matchup.field.weather).toBe('Sun');
  });
});

const blank = { ...loadSet('Mew'), moves: [{ name: 'Dragon Ascent', crit: false }] };
