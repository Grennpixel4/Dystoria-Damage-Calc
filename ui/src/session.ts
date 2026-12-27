import {
  type Matchup,
  type PokemonState,
  type SideKey,
  TERRAIN,
  WEATHER,
  withPokemon,
} from './engine';

export interface Selection {
  side: SideKey;
  index: number;
}
export interface Team {
  members: PokemonState[];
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

/** Edits are kept in the team; choosing another species or set leaves the team untouched. */
export function editPokemon(
  s: Session,
  side: SideKey,
  change: (p: PokemonState) => PokemonState,
): Session {
  const old = s.matchup.pokemon[side];
  const next = change(old);
  const fresh = next.species !== old.species || next.set !== old.set;
  const { members, active } = s.teams[side];
  const team = fresh
    ? { members, active: -1 }
    : { members: members.map((m, i) => (i === active ? next : m)), active };
  return {
    matchup: withPokemon(s.matchup, side, next),
    teams: members.length ? withTeam(s.teams, side, team) : s.teams,
    picked: fresh ? undefined : s.picked,
  };
}

export function switchTo(s: Session, side: SideKey, active: number): Session {
  const { members } = s.teams[side];
  const next = members[active];
  if (!next) return s;
  const old = s.matchup.pokemon[side].ability;
  const { field } = s.matchup;
  const matchup = withPokemon(s.matchup, side, next);
  // Weather or terrain the user chose survives a switch; what the outgoing ability set does not.
  if (!WEATHER[next.ability] && field.weather !== WEATHER[old]) {
    matchup.field = { ...matchup.field, weather: field.weather };
  }
  if (!TERRAIN[next.ability] && field.terrain !== TERRAIN[old]) {
    matchup.field = { ...matchup.field, terrain: field.terrain };
  }
  return {
    matchup,
    teams: withTeam(s.teams, side, { members, active }),
    // Keep the opponent's chosen move, so one attack can be checked against a whole team.
    picked: s.picked?.side === side ? undefined : s.picked,
  };
}

export const setTeam = (s: Session, side: SideKey, members: PokemonState[]): Session =>
  switchTo({ ...s, teams: withTeam(s.teams, side, { members, active: -1 }) }, side, 0);

/** Puts a One vs All opponent on the field without touching weather, so the numbers carry over. */
export const openOpponent = (s: Session, opponent: PokemonState, picked?: Selection): Session => ({
  matchup: { ...s.matchup, pokemon: [s.matchup.pokemon[0], opponent] },
  teams: withTeam(s.teams, 1, { ...s.teams[1], active: -1 }),
  picked,
});

export const clearTeam = (s: Session, side: SideKey): Session => ({
  ...s,
  teams: withTeam(s.teams, side, NO_TEAM),
});

export const swapSides = ({ matchup: m, teams }: Session): Session => ({
  matchup: {
    pokemon: [m.pokemon[1], m.pokemon[0]],
    field: { ...m.field, sides: [m.field.sides[1], m.field.sides[0]] },
  },
  teams: [teams[1], teams[0]],
});
