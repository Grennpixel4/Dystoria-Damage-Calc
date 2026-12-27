// Collects each Pokémon's abilities and learnable moves, and the sets [ND] Dystoria OU leaves out,
// from the Showdown server checkout beside this repo. Run `node build` there first, then run this
// again whenever its learnsets or bans change.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const here = import.meta.dirname;
const require = createRequire(import.meta.url);
const { Generations, toID } = require('../../calc/dist/index.js');
const { Dex, TeamValidator } = require('../../../Dystoria-Showdown-website/dist/sim');
const gen = Generations.get(9);

const moves = [...gen.moves].map((m) => m.id);
const species = {};
const unknown = [];
for (const { id, name } of gen.species) {
  const entry = Dex.species.get(name.replace(/-Both$/, ''));
  if (!entry.exists) {
    unknown.push(name);
    continue;
  }
  const known = new Set(
    Dex.species.getFullLearnset(entry.id).flatMap(({ learnset }) => Object.keys(learnset)),
  );
  // One bit per move keeps 1,400 learnsets small.
  const bits = Buffer.alloc(Math.ceil(moves.length / 8));
  moves.forEach((move, i) => {
    if (known.has(move.replace(/^hiddenpower.+/, 'hiddenpower'))) bits[i >> 3] |= 1 << (i & 7);
  });
  const abilities = [...new Set(Object.values(entry.abilities))].filter((a) =>
    gen.abilities.get(toID(a)),
  );
  species[id] = [abilities, bits.toString('base64')];
}
fs.writeFileSync(path.join(here, '../src/legal.json'), `${JSON.stringify({ moves, species })}\n`);
console.log(`${Object.keys(species).length} species. Not on the server: ${unknown.join(', ')}`);

const FORMAT = '[Gen 9] [ND] Dystoria OU';
if (Dex.formats.get(FORMAT).effectType !== 'Format') throw new Error(`No format ${FORMAT}`);
const validator = new TeamValidator(FORMAT);
const source = fs.readFileSync(path.join(here, '../../src/js/data/sets/gen9.js'), 'utf8');
const standard = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1));
const dystoria = require('../src/dystoria-sets.json');
const STATS = { hp: 'hp', atk: 'at', def: 'df', spa: 'sa', spd: 'sd', spe: 'sp' };
const spread = (from, fallback) =>
  Object.fromEntries(Object.entries(STATS).map(([to, key]) => [to, from?.[key] ?? fallback]));

const leftOut = [];
for (const [name, sets] of [...Object.entries(standard), ...Object.entries(dystoria)]) {
  const entry = Dex.species.get(name.replace(/-Both$/, ''));
  for (const [title, set] of Object.entries(sets)) {
    if (!/^(Dystoria|National Dex(?! (Doubles|Monotype|Ubers|UU|RU))) /.test(title)) continue;
    const check = ({ species, ability }) =>
      validator.validateSet(
        {
          name: '',
          species,
          item: set.item ?? '',
          ability,
          moves: [...set.moves],
          nature: set.nature ?? 'Serious',
          teraType: set.teraType,
          level: set.level ?? 100,
          evs: spread(set.evs, 0),
          ivs: spread(set.ivs, 31),
        },
        {},
      );
    // Only bans count: moves and abilities may be ahead of the server during balance changes.
    const isBanned = (way) => check(way)?.some((p) => /\bbanned\b|does not exist/.test(p));
    // A Mega is also legal if any Pokémon that can hold its stone is, with any of its abilities.
    const holders = Object.entries(Dex.items.get(set.item).megaStone ?? {})
      .filter(([, mega]) => mega === entry.name)
      .flatMap(([species]) =>
        Object.values(Dex.species.get(species).abilities).map((ability) => ({ species, ability })),
      );
    const banned = [{ species: entry.name, ability: set.ability ?? '' }, ...holders].every(
      isBanned,
    );
    if (banned || (name in dystoria && entry.evos.length)) leftOut.push(`${name} ${title}`);
  }
}
fs.writeFileSync(
  path.join(here, '../src/nd-dystoria-ou.json'),
  `${JSON.stringify(leftOut, null, 2)}\n`,
);
console.log(`${FORMAT} leaves out: ${leftOut.join(', ')}`);
