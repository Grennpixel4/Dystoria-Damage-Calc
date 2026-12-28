import { calculateMatchup, newMatchup, type PokemonState } from './engine';
import { addImports, addTeams, type Imports, readTeams } from './imports';
import { NO_TEAM, type Session } from './session';
import { formatSet, parseTeam } from './showdown';

// Bump when the shape of Session changes.
const KEY = 'dystoria-calc-session-2';

export function loadSession(): Session {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      const session: Session = JSON.parse(saved);
      const { field } = session.matchup;
      calculateMatchup(session.matchup);
      for (const m of session.teams.flatMap((t) => t.members)) {
        calculateMatchup({ pokemon: [m, m], field });
      }
      return session;
    }
  } catch {
    // Blocked storage, or a saved Pokémon the calculator no longer has: use the default.
  }
  return { matchup: newMatchup('Mimikyu', 'Tyranitar-Dystorian'), teams: [NO_TEAM, NO_TEAM] };
}

export function saveSession({ matchup, teams }: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ matchup, teams }));
  } catch {
    // Storage is full or blocked; the calculator still works without it.
  }
}

// Saved as Showdown text, so it survives changes to PokemonState.
const SETS = 'dystoria-calc-imports';
const TEAMS = 'dystoria-calc-teams';
const toText = (sets: PokemonState[]) => sets.map(formatSet).join('\n\n');

export function loadImports(): Imports {
  try {
    const sets = addImports([], parseTeam(localStorage.getItem(SETS) ?? '').team).all;
    const { teams } = readTeams([{ name: '', text: localStorage.getItem(TEAMS) ?? '' }]);
    return addTeams({ sets, teams: [] }, teams).imports;
  } catch {
    return { sets: [], teams: [] };
  }
}

export function saveImports({ sets, teams }: Imports) {
  try {
    localStorage.setItem(SETS, toText(sets));
    localStorage.setItem(
      TEAMS,
      teams.map((t) => `=== ${t.name} ===\n\n${toText(t.members)}`).join('\n\n'),
    );
  } catch {
    // Storage is full or blocked: the sets last until the page closes.
  }
}

export type OnLeave = 'ask' | 'save' | 'drop';
const ON_LEAVE = 'dystoria-calc-team-edits';

export function loadOnLeave(): OnLeave {
  try {
    const saved = localStorage.getItem(ON_LEAVE);
    return saved === 'save' || saved === 'drop' ? saved : 'ask';
  } catch {
    return 'ask';
  }
}

export function saveOnLeave(choice: OnLeave) {
  try {
    localStorage.setItem(ON_LEAVE, choice);
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}

const SHOW_CRIT = 'dystoria-calc-show-crit';

export function loadShowCrit() {
  try {
    return localStorage.getItem(SHOW_CRIT) !== null;
  } catch {
    return false;
  }
}

export function saveShowCrit(on: boolean) {
  try {
    if (on) localStorage.setItem(SHOW_CRIT, '1');
    else localStorage.removeItem(SHOW_CRIT);
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}

const KEYS_OFF = 'dystoria-calc-keys-off';

export function loadKeysOn() {
  try {
    return localStorage.getItem(KEYS_OFF) === null;
  } catch {
    return true;
  }
}

export function saveKeysOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEYS_OFF);
    else localStorage.setItem(KEYS_OFF, '1');
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}
