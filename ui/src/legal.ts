import { toID } from '@smogon/calc';
import { useEffect, useMemo, useState } from 'react';

interface Data {
  moves: string[];
  /** Abilities, then one bit per entry of `moves`, as base64. */
  species: Record<string, [string[], string]>;
}
export interface Legal {
  abilities: string[];
  learns: (move: string) => boolean;
}

let data: Data | undefined;
/** Loaded after the page is up: it is large, and only marks things. */
export const loadLegal = async () => {
  data ??= (await import('./legal.json')).default as unknown as Data;
  return data;
};

export function legalFor({ moves, species }: Data, name: string): Legal | undefined {
  const entry = species[toID(name)];
  if (!entry) return undefined;
  const bits = atob(entry[1]);
  const known = new Set(moves.filter((_, i) => (bits.charCodeAt(i >> 3) >> (i & 7)) & 1));
  return { abilities: entry[0], learns: (move) => known.has(toID(move)) };
}

/** Undefined while loading and for Pokémon the Showdown server does not have. */
export function useLegal(name: string) {
  const [loaded, setLoaded] = useState(data);
  useEffect(() => {
    if (!loaded) loadLegal().then(setLoaded, () => {});
  }, [loaded]);
  return useMemo(() => loaded && legalFor(loaded, name), [loaded, name]);
}
