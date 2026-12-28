import { expect, it } from 'vitest';
import { calculateMatchup, fieldAgainst, newMatchup, WEATHER } from './engine';
import {
  ALL_FORMATS,
  atLevel,
  comparer,
  DYSTORIA,
  formats,
  inFormat,
  ND_DYSTORIA_OU,
  opponents,
} from './scan';
import { fieldForAll, openOpponent } from './session';

it('lists every saved set and every Dystoria species', () => {
  expect(opponents().length).toBeGreaterThan(4700);
  for (const cap of ['Ababo', 'Syclant', 'Flox', 'Crucibelle-Mega']) {
    expect(opponents().some((o) => o.pokemon.species === cap)).toBe(false);
  }
  expect(formats()).not.toContain('CAP');
  expect(new Set(opponents().map((o) => o.label)).size).toBe(opponents().length);
  const names = opponents()
    .filter((o) => inFormat(o, DYSTORIA))
    .map((o) => o.pokemon.species);
  expect(names).toContain('Salachad');
  expect(names).toContain('Tyranitar-Dystorian');
  expect(names).not.toContain('Garchomp');
  for (const f of formats())
    expect(
      opponents().some((o) => inFormat(o, f)),
      f,
    ).toBe(true);
  const usual = opponents().filter((o) => inFormat(o, ALL_FORMATS));
  expect(usual.some((o) => o.pokemon.species === 'Salachad')).toBe(true);
  expect(usual.some((o) => o.label === 'Deino Blank set')).toBe(false);
});

it('mixes National Dex and Dystoria sets that are legal in National Dex OU Dystoria', () => {
  const list = opponents().filter((o) => inFormat(o, ND_DYSTORIA_OU));
  const names = new Set(list.map((o) => o.pokemon.species));
  for (const name of [
    'Salachad',
    'Grimslash',
    'Tyranitar-Dystorian',
    'Charizard-Mega-Y',
    'Floette-Mega',
  ])
    expect(names, name).toContain(name);
  // Three bans, one unevolved Pokémon and one with only National Dex Ubers sets.
  for (const name of ['Shemurai', 'Skelaymore', 'Hitmonchan-Dystorian', 'Mentamite', 'Mewtwo'])
    expect(names, name).not.toContain(name);
  expect(list.some((o) => / National Dex (UU|RU|Ubers|Doubles|Monotype)/.test(o.label))).toBe(
    false,
  );
});

it.each([
  ['Garchomp', 100],
  ['Maushold', 50],
  ['Dusknoir', 100],
  ['Charizard-Mega-Y', 100],
  ['Iron Valiant', 100],
  ['Groudon-Primal', 100],
])('gives the numbers One vs One shows once opened: %s Lv. %i', (name, level) => {
  const matchup = newMatchup(name, 'Mimikyu');
  matchup.pokemon = [atLevel(matchup.pokemon[0], level), matchup.pokemon[1]];
  matchup.field = { ...matchup.field, sides: [{ isReflect: true }, { isSR: true }] };
  const compare = comparer(matchup.pokemon[0], matchup.field);
  for (const o of opponents().filter((o, i) => i % 7 === 0 || WEATHER[o.pokemon.ability])) {
    const row = compare(o);
    const opened = openOpponent(
      {
        matchup,
        teams: [
          { members: [], active: -1 },
          { members: [], active: -1 },
        ],
      },
      atLevel(o.pokemon, level),
    );
    const [mine, theirs] = calculateMatchup(opened.matchup);
    const top = (moves: typeof mine.moves) => Math.max(...moves.map((m) => m.max));
    expect(row.deal?.max ?? 0, o.label).toBe(top(mine.moves));
    expect(row.take?.max ?? 0, o.label).toBe(top(theirs.moves));
    if (row.deal) expect(row.deal.min, o.label).toBe(mine.moves[row.deal.index]?.min);
    expect(Math.sign(row.speed), o.label).toBe(Math.sign(mine.speed - theirs.speed));
  }
});

it("leaves the last opponent's weather and terrain out of One vs All", () => {
  const { field, pokemon } = newMatchup('Mimikyu', 'Tyranitar-Dystorian');
  const [mine, theirs] = pokemon.map((p) => p.ability) as [string, string];
  expect(field.weather).toBe('Rain');
  expect(fieldForAll(field, mine, theirs, {}).weather).toBeUndefined();
  expect(fieldForAll(field, 'Drought', theirs, {}).weather).toBe('Sun');
  // Mine, or chosen by the user.
  expect(fieldForAll(field, theirs, mine, {})).toBe(field);
  expect(fieldForAll(field, mine, theirs, { weather: true })).toBe(field);
  const sand = { ...field, weather: 'Sand' as const };
  expect(fieldForAll(sand, mine, theirs, {})).toBe(sand);
  const none = { ...field, weather: undefined };
  expect(fieldForAll(none, 'Drought', mine, {})).toBe(none);
  const grassy = { ...none, terrain: 'Grassy' as const };
  expect(fieldForAll(grassy, mine, 'Grassy Surge', {}).terrain).toBeUndefined();
});

it("uses each opponent's own weather and terrain unless the user chose one", () => {
  const { field } = newMatchup('Garchomp', 'Garchomp');
  expect(fieldAgainst(field, 'Rough Skin', 'Drizzle').weather).toBe('Rain');
  expect(fieldAgainst(field, 'Rough Skin', 'Grassy Surge').terrain).toBe('Grassy');
  expect(fieldAgainst(field, 'Rough Skin', 'Rough Skin')).toBe(field);
  const sun = { ...field, weather: 'Sun' as const };
  expect(fieldAgainst(sun, 'Drought', 'Drizzle').weather).toBe('Rain');
  expect(fieldAgainst(sun, 'Drought', 'Rough Skin')).toBe(sun);
  expect(fieldAgainst(sun, 'Rough Skin', 'Drizzle')).toBe(sun);
});
