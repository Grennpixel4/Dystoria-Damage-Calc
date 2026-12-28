import {
  type FieldState,
  fieldAgainst,
  type Matchup,
  type PokemonState,
  type SideKey,
  TERRAIN,
  WEATHER,
  withPokemon,
} from './engine';
import { toForm } from './forms';

export interface Selection {
  side: SideKey;
  index: number;
}
export interface Team {
  /** The saved team it came from. */
  name?: string;
  members: PokemonState[];
  /** The members as loaded, to tell whether they were edited. */
  original?: PokemonState[];
  /** Index of the member on the field, or -1 when another Pokémon is being looked at. */
  active: number;
}
export interface Session {
  matchup: Matchup;
  teams: [Team, Team];
  picked?: Selection;
}
export const TEAM_SIZE = 6;
export const NO_TEAM: Team = { members: [], active: -1 };

const withTeam = (teams: Session['teams'], side: SideKey, team: Team): Session['teams'] =>
  side === 0 ? [team, teams[1]] : [teams[0], team];

const withActive = (team: Team, next: PokemonState): Team => ({
  ...team,
  members: team.members.map((m, i) => (i === team.active ? next : m)),
});

/** Edits are kept in the team; choosing another species or set leaves the team untouched. */
export function editPokemon(
  s: Session,
  side: SideKey,
  change: (p: PokemonState) => PokemonState,
): Session {
  const old = s.matchup.pokemon[side];
  const next = change(old);
  const fresh = next.species !== old.species || next.set !== old.set;
  const oldTeam = s.teams[side];
  const team = fresh ? { ...oldTeam, active: -1 } : withActive(oldTeam, next);
  return {
    matchup: withPokemon(s.matchup, side, next),
    teams: oldTeam.members.length ? withTeam(s.teams, side, team) : s.teams,
    picked: fresh ? undefined : s.picked,
  };
}

/** Weather or terrain the user chose survives; what the outgoing ability set does not. */
function replace(old: Matchup, side: SideKey, next: PokemonState): Matchup {
  const { ability } = old.pokemon[side];
  const { field } = old;
  const matchup = withPokemon(old, side, next);
  if (!WEATHER[next.ability] && field.weather !== WEATHER[ability]) {
    matchup.field = { ...matchup.field, weather: field.weather };
  }
  if (!TERRAIN[next.ability] && field.terrain !== TERRAIN[ability]) {
    matchup.field = { ...matchup.field, terrain: field.terrain };
  }
  return matchup;
}

/** A form change in battle: the same team member, with the same move still shown. */
export function changeForm(s: Session, side: SideKey, species: string): Session {
  const next = toForm(s.matchup.pokemon[side], species);
  return {
    ...s,
    matchup: replace(s.matchup, side, next),
    teams: withTeam(s.teams, side, withActive(s.teams[side], next)),
  };
}

export function switchTo(s: Session, side: SideKey, active: number): Session {
  const next = s.teams[side].members[active];
  if (!next) return s;
  return {
    matchup: replace(s.matchup, side, next),
    teams: withTeam(s.teams, side, { ...s.teams[side], active }),
    // Keep the opponent's chosen move, so one attack can be checked against a whole team.
    picked: s.picked?.side === side ? undefined : s.picked,
  };
}

export const setTeam = (
  s: Session,
  side: SideKey,
  members: PokemonState[],
  name?: string,
): Session =>
  switchTo(
    { ...s, teams: withTeam(s.teams, side, { name, members, original: members, active: -1 }) },
    side,
    0,
  );

/**
 * The field for One vs All, where the One vs One opponent is absent: weather or terrain from its
 * ability gives way to mine, unless the user chose it there.
 */
export function fieldForAll(
  field: FieldState,
  mine: string,
  theirs: string,
  chosen: { weather?: boolean; terrain?: boolean },
): FieldState {
  const { weather, terrain } = field;
  const next = {
    weather: weather && !chosen.weather && weather === WEATHER[theirs] ? WEATHER[mine] : weather,
    terrain: terrain && !chosen.terrain && terrain === TERRAIN[theirs] ? TERRAIN[mine] : terrain,
  };
  // The same object when nothing changed, so the list is not calculated again.
  return next.weather === weather && next.terrain === terrain ? field : { ...field, ...next };
}

/** Puts a One vs All opponent on the field its row was calculated with, so the numbers carry over. */
export const openOpponent = (s: Session, opponent: PokemonState, picked?: Selection): Session => ({
  matchup: {
    pokemon: [s.matchup.pokemon[0], opponent],
    field: fieldAgainst(s.matchup.field, s.matchup.pokemon[0].ability, opponent.ability),
  },
  teams: withTeam(s.teams, 1, { ...s.teams[1], active: -1 }),
  picked,
});

export const clearTeam = (s: Session, side: SideKey): Session => ({
  ...s,
  teams: withTeam(s.teams, side, NO_TEAM),
});

export const renameTeams = (s: Session, from: string, name: string): Session => ({
  ...s,
  teams: s.teams.map((t) => (t.name === from ? { ...t, name } : t)) as Session['teams'],
});

export const swapSides = ({ matchup: m, teams }: Session): Session => ({
  matchup: {
    pokemon: [m.pokemon[1], m.pokemon[0]],
    field: { ...m.field, sides: [m.field.sides[1], m.field.sides[0]] },
  },
  teams: [teams[1], teams[0]],
});
