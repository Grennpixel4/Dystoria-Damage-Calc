import { expect, it } from 'vitest';
import { calculateMatchup, loadSet, newMatchup, updatePokemon } from './engine';
import {
  addImports,
  addTeams,
  deleteTeam,
  isEdited,
  pasteIds,
  readTeams,
  renameTeam,
  saveTeam,
} from './imports';
import { comparer, importedOpponents } from './scan';
import { changeForm, editPokemon, setTeam, switchTo } from './session';
import { formatSet, parseTeam } from './showdown';
import { loadSession } from './storage';

const { team } = parseTeam(`Garchomp @ Choice Scarf
- Earthquake

Garchomp @ Choice Scarf
- Outrage

Garchomp @ Choice Scarf
- Earthquake

Pelipper
- Surf`);

it('names imported sets and skips repeats', () => {
  const first = addImports([], team);
  expect(first.all.map((p) => `${p.species} ${p.set}`)).toEqual([
    'Garchomp Imported Choice Scarf',
    'Garchomp Imported Choice Scarf 2',
    'Pelipper Imported set',
  ]);
  expect(first.named).toHaveLength(4);
  expect(first.named[2]).toBe(first.named[0]);
  expect(addImports(first.all, team).all).toEqual(first.all);
});

it('gets the same sets back from the text it saves', () => {
  const { all } = addImports([], [...team, loadSet('Tyranitar-Dystorian')]);
  const text = all.map(formatSet).join('\n\n');
  expect(addImports([], parseTeam(text).team).all).toEqual(all);
});

it('splits, names and saves several teams', () => {
  const duo = (a: string, b: string) => `${a}\n- Surf\n\n${b}\n- Surf`;
  const { teams } = readTeams([
    { name: 'Rain', text: duo('Pelipper', 'Mew') },
    { name: '', text: `=== [gen9ou] Folder/Sun ===\r\n\r\n${duo('Mew', 'Torkoal')}` },
    { name: '', text: `${duo('Mew', 'Blissey')}\n\n=== Rain ===\n\n${duo('Blissey', 'Mew')}` },
    { name: 'One set', text: 'Garchomp\n- Earthquake' },
  ]);
  const empty = { sets: [], teams: [] };
  const { imports, added } = addTeams(empty, teams);
  expect(imports.teams.map((t) => t.name)).toEqual(['Rain', 'Folder/Sun', 'Team 1', 'Rain 2']);
  expect(imports.sets).toHaveLength(5);
  expect(added).toHaveLength(5);
  // Pasting the same teams again adds nothing.
  expect(addTeams(imports, teams).imports).toEqual(imports);
});

it('compares against imported sets', () => {
  const matchup = newMatchup('Mimikyu', 'Garchomp');
  const list = importedOpponents(addImports([], team).all);
  const rows = list.map(comparer(matchup.pokemon[0], matchup.field));
  matchup.pokemon[1] = list[0]?.pokemon ?? matchup.pokemon[1];
  const best = Math.max(...calculateMatchup(matchup)[0].moves.map((m) => m.max));
  expect(rows).toHaveLength(3);
  expect(rows[0]?.deal?.max).toBe(best);
});

it('reads PokéPaste links only when the text is nothing else', () => {
  const id = '5c46f9ec443664cb';
  expect(pasteIds(`https://pokepast.es/${id}`)).toEqual([id]);
  expect(pasteIds(` pokepast.es/${id}/raw\nhttp://pokepast.es/${id} `)).toEqual([id, id]);
  expect(pasteIds('https://pokepast.es/5c46')).toBeUndefined();
  expect(pasteIds(`https://example.com/pokepast.es/${id}`)).toBeUndefined();
  expect(pasteIds(`Garchomp\n- Earthquake\nhttps://pokepast.es/${id}`)).toBeUndefined();
  expect(pasteIds('')).toBeUndefined();
});

it('saves, renames and deletes one team', () => {
  const { teams } = readTeams([
    { name: '[gen9] Rain', text: 'Charizard @ Charizardite X\n- Surf\n\nMew\n- Surf' },
    { name: 'Sun', text: 'Mew\n- Surf\n\nTorkoal\n- Surf' },
  ]);
  const { imports } = addTeams({ sets: [], teams: [] }, teams);
  const [rain] = imports.teams;
  if (!rain) throw new Error('no team');
  expect(rain.name).toBe('Rain');
  let s = setTeam(loadSession(), 0, rain.members, rain.name);
  expect(isEdited(s.teams[0])).toBe(false);
  // A form or HP change is part of the battle, not of the set.
  s = changeForm(s, 0, 'Charizard-Mega-X');
  s = editPokemon(s, 0, (p) => ({ ...p, hpPercent: 50 }));
  expect(isEdited(s.teams[0])).toBe(false);
  s = switchTo(s, 0, 1);
  s = editPokemon(s, 0, (p) => updatePokemon(p, { item: 'Leftovers' }));
  expect(isEdited(s.teams[0])).toBe(true);

  const saved = saveTeam(imports, s.teams[0]);
  expect(saved.teams[0]?.members.map((m) => `${m.species} ${m.item} ${m.hpPercent}`)).toEqual([
    'Charizard Charizardite X 100',
    'Mew Leftovers 100',
  ]);
  // Sun still uses the old Mew.
  expect(saved.teams[1]).toBe(imports.teams[1]);
  expect(saved.sets).toHaveLength(4);

  expect(renameTeam(saved, 'Rain', 'Sun')).toBeUndefined();
  expect(renameTeam(saved, 'Rain', '  ')).toBeUndefined();
  expect(renameTeam(saved, 'Rain', '[x]  Big   Rain')?.name).toBe('Big Rain');
  const left = deleteTeam(saved, 'Rain');
  expect(left.teams.map((t) => t.name)).toEqual(['Sun']);
  expect(left.sets.map((p) => p.species)).toEqual(['Mew', 'Torkoal']);
});
