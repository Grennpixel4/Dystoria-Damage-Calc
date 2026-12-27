import type { ComboboxItem, ComboboxItemGroup, OptionsFilter } from '@mantine/core';
import assets from './assets.json';

interface Entry {
  text: string;
  joined: string;
  words: string[];
  initials: string;
}
const cache = new Map<string, Entry>();
const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9+ -]/g, '')
    .trim();

function entry(label: string) {
  let found = cache.get(label);
  if (!found) {
    const text = clean(label);
    const words = text.split(/[ -]+/);
    found = {
      text,
      joined: words.join(''),
      words,
      initials: words.length > 1 ? words.map((w) => w[0]).join('') : '',
    };
    cache.set(label, found);
  }
  return found;
}

const aliases = new Map(
  Object.entries(assets.aliases).flatMap(([name, list]) =>
    list.split(' ').map((alias) => [alias, clean(name)] as const),
  ),
);

/** Spells out Showdown shorthand: the whole search first, else word by word ("mega ttar"). */
function expand(query: string) {
  const words = query.split(/[ -]+/);
  return aliases.get(words.join('')) ?? words.map((w) => aliases.get(w) ?? w).join(' ');
}

/** Scores the search as typed and spelled out; at equal quality the typed text wins. */
function scorer(query: string) {
  const full = expand(query);
  return (label: string) => {
    const typed = score(label, query);
    const spelled = full === query ? undefined : score(label, full);
    if (spelled === undefined) return typed;
    return Math.min(typed ?? Number.POSITIVE_INFINITY, spelled + 0.5);
  };
}

/** Lower is better; undefined means no match. Matches "lando t", "dys tyr" and "hdb" as well. */
function score(label: string, query: string) {
  const { text, joined, words, initials } = entry(label);
  const tokens = query.split(/[ -]+/);
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (initials === query) return 2;
  if (tokens.every((t) => words.some((w) => w.startsWith(t)))) return 3;
  return joined.includes(tokens.join('')) ? 4 : undefined;
}

export function rank(labels: string[], search: string, limit = Number.POSITIVE_INFINITY) {
  const query = clean(search);
  if (!query) return labels.slice(0, limit);
  const scoreOf = scorer(query);
  return labels
    .map((label) => ({ label, score: scoreOf(label) }))
    .filter((r): r is { label: string; score: number } => r.score !== undefined)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((r) => r.label);
}

/** Tests labels against a filter box; an empty box matches everything. */
export function matcher(search: string) {
  const query = clean(search);
  if (!query) return () => true;
  const scoreOf = scorer(query);
  return (label: string) => scoreOf(label) !== undefined;
}

export const rankOptions: OptionsFilter = ({ options, search, limit }) => {
  // Groups keep their order, so a Pokémon's own abilities stay on top while searching.
  if (options.some((o) => 'group' in o)) {
    let left = limit;
    return (options as ComboboxItemGroup<ComboboxItem>[]).flatMap(({ group, items }) => {
      const found = rankOptions({ options: items, search, limit: left }) as ComboboxItem[];
      left -= found.length;
      return found.length ? [{ group, items: found }] : [];
    });
  }
  const items = options as ComboboxItem[];
  if (!clean(search)) return items.slice(0, limit);
  const byLabel = new Map(items.map((o) => [o.label, o]));
  return rank([...byLabel.keys()], search, limit).map(
    (label) => byLabel.get(label) as ComboboxItem,
  );
};
