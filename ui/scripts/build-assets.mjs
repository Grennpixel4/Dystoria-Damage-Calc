// Collects sprite files and search shorthand from the Showdown client checkout beside this repo.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';

const here = import.meta.dirname;
const dataDir = path.resolve(
  here,
  '../../../Dystoria-Showdown-Client/play.pokemonshowdown.com/data',
);
const { Generations, toID } = createRequire(import.meta.url)('../../calc/dist/index.js');

const load = (file) => {
  const scope = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(dataDir, file), 'utf8'), scope);
  return scope.exports;
};
const sprites = load('pokedex-mini.js').BattlePokemonSprites;
const dex = load('pokedex.js').BattlePokedex;
const items = load('items.js').BattleItems;
const gen = Generations.get(9);
// Every file on the sprite host. The client's built data can lag behind it.
const hosted = JSON.parse(
  fs.readFileSync(path.join(dataDir, '../../build-tools/sprite-sizes.json'), 'utf8'),
);

// Hosted under another name than the client's.
const renamed = {
  floettemega: 'floette-eternal-mega',
  meowsticfmega: 'meowstic-mega',
  meowsticmmega: 'meowstic-mega',
};
const species = {};
// Dystoria's own: numbered after the last official Pokémon, a Dystorian form, or not in the client.
const dystoria = [...gen.species]
  .filter(
    ({ id, name }) =>
      name.includes('Dystorian') || (dex[id] ? dex[id].num > 1025 : !name.startsWith('Aegislash')),
  )
  .map((s) => s.name);
const missing = [];
for (const { id, name } of gen.species) {
  const row = sprites[id];
  if (!row?.front) {
    const [base, ...forme] = name.split('-');
    const formed = `${toID(base)}-${toID(forme.join(''))}`;
    // Some files end in "dystoria" instead of "dystorian"; Shield and Both exist only in the calculator.
    const file = [
      id,
      formed,
      formed.replace(/dystorian$/, 'dystoria'),
      id.replace(/^aegislash(shield|both)$/, 'aegislash'),
    ].find((f) => hosted.ani[`${f}.gif`] && hosted.img[`${f}.png`]);
    if (file) species[id] = file;
    else missing.push(name);
    continue;
  }
  const entry = dex[id];
  const spriteid = entry?.forme
    ? `${toID(entry.baseSpecies)}-${toID(entry.forme)}`
    : toID(entry?.name ?? name);
  // The client's sprite list can lag behind the host.
  const own = [renamed[id], spriteid].find((f) => hosted.ani[`${f}.gif`] && hosted.img[`${f}.png`]);
  species[id] = row.ps ? (own ?? `ps/${spriteid}`) : (row.sid ?? spriteid);
}
const itemIcons = {};
for (const { id } of gen.items) if (items[id]?.spritenum) itemIcons[id] = items[id].spritenum;

// Showdown's shorthand, such as "zardy", listed under the full name.
const aliases = {};
for (const [alias, target] of Object.entries(load('aliases.js').BattleAliases)) {
  const id = toID(target);
  const found = [gen.species, gen.moves, gen.items, gen.abilities]
    .map((d) => d.get(id))
    .find(Boolean);
  if (!found) continue;
  aliases[found.name] = aliases[found.name] ? `${aliases[found.name]} ${alias}` : alias;
}

// Dystoria nicknames must not hide anything a search already finds.
const nicknames = JSON.parse(fs.readFileSync(path.join(here, 'dystoria-nicknames.json'), 'utf8'));
const taken = new Map(
  Object.keys(load('aliases.js').BattleAliases).map((a) => [a, 'Showdown shorthand']),
);
for (const list of [gen.species, gen.moves, gen.items, gen.abilities])
  for (const { id, name } of list) taken.set(id, name);
const clashes = [];
for (const [name, list] of Object.entries(nicknames)) {
  if (gen.species.get(toID(name))?.name !== name) clashes.push(`${name} is not a Pokémon`);
  for (const nick of list.split(' ')) {
    const other = [...gen.species].find(
      (s) =>
        s.name !== name &&
        (s.id.startsWith(nick) ||
          s.name.split(/[ -]/).some((w) => toID(w).startsWith(nick)) ||
          s.name
            .split(/[ -]/)
            .map((w) => toID(w)[0])
            .join('') === nick),
    );
    const clash = taken.get(nick) ?? other?.name;
    if (clash) clashes.push(`${nick} (${name}) clashes with ${clash}`);
    taken.set(nick, name);
  }
  aliases[name] = aliases[name] ? `${aliases[name]} ${list}` : list;
}
if (clashes.length) throw new Error(`Nickname problems:\n${clashes.join('\n')}`);

fs.writeFileSync(
  path.join(here, '../src/assets.json'),
  `${JSON.stringify({ species, items: itemIcons, dystoria, aliases })}\n`,
);
console.log(`${Object.keys(species).length} species, ${Object.keys(itemIcons).length} items`);
console.log(`${dystoria.length} Dystoria species`);
console.log(`No sprite: ${missing.join(', ')}`);
