import { describe, expect, it } from 'vitest';
import nicknames from '../scripts/dystoria-nicknames.json';
import {
  BLANK_SET,
  itemNames,
  loadSet,
  moveNames,
  newMatchup,
  pressNature,
  type StatID,
  setNames,
  speciesNames,
  updatePokemon,
} from './engine';
import { matcher, rank } from './search';
import {
  clearTeam,
  editPokemon,
  NO_TEAM,
  type Session,
  setTeam,
  swapSides,
  switchTo,
} from './session';
import { formatSet, PASTED_SET, parseTeam } from './showdown';

describe('search', () => {
  it.each([
    [speciesNames, 'mew', 'Mew'],
    [speciesNames, 'garb', 'Garbodor'],
    [speciesNames, 'gar', 'Gengar'],
    [speciesNames, 'lando t', 'Landorus-Therian'],
    [speciesNames, 'dys tyr', 'Tyranitar-Dystorian'],
    [speciesNames, 'zard', 'Charizard'],
    [itemNames, 'hdb', 'Heavy-Duty Boots'],
    [moveNames, 'uturn', 'U-turn'],
    [speciesNames, 'zardy', 'Charizard-Mega-Y'],
    [speciesNames, 'mega ttar', 'Tyranitar-Mega'],
    [moveNames, 'sd', 'Swords Dance'],
    [itemNames, 'specs', 'Choice Specs'],
  ])('ranks the best match first (%#)', (names, query, best) => {
    expect(rank(names, query)[0]).toBe(best);
  });
  it('puts every Dystoria nickname first', () => {
    for (const [name, list] of Object.entries(nicknames)) {
      for (const nick of list.split(' ')) expect(rank(speciesNames, nick)[0], nick).toBe(name);
    }
  });
  it('filters One vs All by shorthand', () => {
    const matches = matcher('chomp scarf');
    expect(matches('Garchomp Monotype Choice Scarf (Ground)')).toBe(true);
    expect(matches('Garchomp OU TankChomp')).toBe(false);
  });
  it('returns nothing for nonsense', () => expect(rank(speciesNames, 'zzzz')).toEqual([]));
});

const parseSet = (text: string) => {
  const { team, skipped } = parseTeam(text);
  return { pokemon: team[0], skipped };
};

describe('Showdown sets', () => {
  it('reads nickname, gender, item, spreads and moves', () => {
    const parsed = parseSet(`Ghosty (Dragapult) (F) @ Choice Specs
Ability: Infiltrator
Level: 50
Shiny: Yes
Tera Type: Ghost
EVs: 4 Def / 252 SpA / 252 Spe
Timid Nature
IVs: 0 Atk
- Shadow Ball
- Draco Meteor
- Not A Move
- U-turn

Mimikyu @ Life Orb`);
    expect(parsed.skipped).toEqual(['Not A Move']);
    expect(parsed.pokemon).toMatchObject({
      species: 'Dragapult',
      gender: 'F',
      item: 'Choice Specs',
      ability: 'Infiltrator',
      level: 50,
      teraType: 'Ghost',
      nature: 'Timid',
      evs: { hp: 0, atk: 0, def: 4, spa: 252, spd: 0, spe: 252 },
      ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 },
    });
    expect(parsed.pokemon?.moves.map((m) => m.name).slice(0, 3)).toEqual([
      'Shadow Ball',
      'Draco Meteor',
      'U-turn',
    ]);
  });

  it('gives back every species it copies', () => {
    for (const name of speciesNames) {
      const original = loadSet(name, setNames(name)[0] ?? BLANK_SET);
      const parsed = parseSet(formatSet(original));
      expect(parsed.skipped, name).toEqual([]);
      expect(parsed.pokemon, name).toEqual({
        ...original,
        set: PASTED_SET,
        tera: parsed.pokemon?.tera,
      });
    }
  });

  it('rejects text that is not a set', () =>
    expect(parseTeam('hello there')).toEqual({ team: [], skipped: ['hello there'] }));
});

describe('nature signs', () => {
  const press = (nature: string, stat: StatID, sign: 'plus' | 'minus', moves = ['Earthquake']) =>
    pressNature(
      { ...loadSet('Garchomp'), nature, moves: moves.map((name) => ({ name, crit: false })) },
      stat,
      sign,
    );

  it('fills in the other half from the moves', () => {
    expect(press('Hardy', 'spe', 'plus')).toBe('Jolly');
    expect(press('Hardy', 'spe', 'plus', ['Draco Meteor'])).toBe('Timid');
    expect(press('Serious', 'atk', 'plus')).toBe('Adamant');
    expect(press('Hardy', 'spa', 'plus')).toBe('Modest');
    expect(press('Hardy', 'spa', 'minus')).toBe('Adamant');
    expect(press('Hardy', 'atk', 'minus')).toBe('Timid');
  });

  it('changes one half, swaps, and clears', () => {
    expect(press('Jolly', 'atk', 'plus')).toBe('Adamant');
    expect(press('Jolly', 'def', 'minus')).toBe('Hasty');
    expect(press('Jolly', 'spa', 'plus')).toBe('Quiet');
    expect(press('Jolly', 'spe', 'plus')).toBe('Hardy');
    expect(press('Jolly', 'spa', 'minus')).toBe('Hardy');
  });
});

describe('teams', () => {
  const paste = `=== [gen9ou] Rain ===

Pelipper @ Damp Rock
Ability: Drizzle
- Surf

Missingmon @ Leftovers
- Tackle

Tyranitar-Dystorian
Ability: Drizzle

Garchomp @ Loaded Dice
Ability: Rough Skin
- Earthquake`;
  const { team, skipped } = parseTeam(paste);
  const start: Session = {
    matchup: newMatchup('Mimikyu', 'Dragapult'),
    teams: [NO_TEAM, NO_TEAM],
    picked: { side: 1, index: 2 },
  };
  const loaded = setTeam(start, 0, team);
  const active = (s: Session) => s.matchup.pokemon[0].species;

  it('reads every Pokémon it knows and names the rest', () => {
    expect(team.map((p) => p.species)).toEqual(['Pelipper', 'Tyranitar-Dystorian', 'Garchomp']);
    expect(skipped).toEqual(['Missingmon']);
  });

  it('sends out the first member and keeps the opposing move choice', () => {
    expect(active(loaded)).toBe('Pelipper');
    expect(loaded.matchup.field.weather).toBe('Rain');
    expect(loaded.picked).toEqual({ side: 1, index: 2 });
  });

  it('drops ability weather on a switch but keeps weather the user chose', () => {
    expect(switchTo(loaded, 0, 2).matchup.field.weather).toBeUndefined();
    const sunny = structuredClone(loaded);
    sunny.matchup.field.weather = 'Sun';
    expect(switchTo(sunny, 0, 2).matchup.field.weather).toBe('Sun');
  });

  it('keeps edits after switching away and back', () => {
    const edited = editPokemon(loaded, 0, (p) => updatePokemon(p, { hpPercent: 40 }));
    const back = switchTo(switchTo(edited, 0, 2), 0, 0);
    expect(back.matchup.pokemon[0].hpPercent).toBe(40);
  });

  it('leaves the team alone when another species is picked', () => {
    const other = editPokemon(loaded, 0, () => loadSet('Mew'));
    expect(other.teams[0].active).toBe(-1);
    expect(active(switchTo(other, 0, 0))).toBe('Pelipper');
  });

  it('swaps and clears teams', () => {
    expect(swapSides(loaded).teams[1].members).toHaveLength(3);
    expect(clearTeam(loaded, 0).teams[0]).toEqual(NO_TEAM);
  });
});
