import { calculateMatchup, newMatchup } from './engine';
import { NO_TEAM, type Session } from './session';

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
