import { toID } from '@smogon/calc';
import { gen, getSpecies, type PokemonState, updatePokemon } from './engine';

export interface Form {
  species: string;
  label: string;
}
const family = (forms: Record<string, string>): Form[] =>
  Object.entries(forms).map(([species, label]) => ({ species, label }));

const FAMILIES = [
  family({ Palafin: 'Zero', 'Palafin-Hero': 'Hero' }),
  family({ 'Aegislash-Shield': 'Shield', 'Aegislash-Blade': 'Blade', 'Aegislash-Both': 'Both' }),
  family({
    Terapagos: 'Normal',
    'Terapagos-Terastal': 'Terastal',
    'Terapagos-Stellar': 'Stellar',
  }),
  family({ Minior: 'Core', 'Minior-Meteor': 'Meteor' }),
  family({ Meloetta: 'Aria', 'Meloetta-Pirouette': 'Pirouette' }),
  family({ Darmanitan: 'Standard', 'Darmanitan-Zen': 'Zen' }),
  family({ 'Darmanitan-Galar': 'Standard', 'Darmanitan-Galar-Zen': 'Zen' }),
  family({ 'Zygarde-10%': '10%', Zygarde: '50%', 'Zygarde-Complete': 'Complete' }),
  family({ 'Greninja-Bond': 'Bond', 'Greninja-Ash': 'Ash' }),
  family({ Wishiwashi: 'Solo', 'Wishiwashi-School': 'School' }),
  family({ Eiscue: 'Ice Face', 'Eiscue-Noice': 'Noice' }),
];
const BY_ITEM: Record<string, Form[]> = {
  'Red Orb': family({ Groudon: 'Base', 'Groudon-Primal': 'Primal' }),
  'Blue Orb': family({ Kyogre: 'Base', 'Kyogre-Primal': 'Primal' }),
  'Ultranecrozium Z': family({
    'Necrozma-Dusk-Mane': 'Dusk',
    'Necrozma-Dawn-Wings': 'Dawn',
    'Necrozma-Ultra': 'Ultra',
  }),
};
const RAYQUAZA = family({ Rayquaza: 'Base', 'Rayquaza-Mega': 'Mega' });

/** The forms this Pokémon can take in battle, or an empty list. */
export function formsOf({ species, item, moves }: PokemonState): Form[] {
  const has = (forms?: Form[]) => forms?.some((f) => f.species === species);
  const stone = Object.entries(gen.items.get(toID(item))?.megaStone ?? {}).find((pair) =>
    (pair as string[]).includes(species),
  );
  if (stone) {
    const [base, mega] = stone as [string, string];
    const label = mega.slice(mega.indexOf('-Mega') + 1).replace('-', ' ');
    return family({ [base]: 'Base', [mega]: label });
  }
  const held = BY_ITEM[item];
  if (held && has(held)) return held;
  // Rayquaza needs a move instead of a stone.
  if (has(RAYQUAZA) && moves.some((m) => m.name === 'Dragon Ascent')) return RAYQUAZA;
  return FAMILIES.find(has) ?? [];
}

/** Takes another form and keeps the rest of the set. Each form remembers its own ability. */
export function toForm(p: PokemonState, species: string): PokemonState {
  if (species === p.species) return p;
  const stellar = species === 'Terapagos-Stellar';
  return updatePokemon(p, {
    species,
    ability: p.formAbilities?.[species] ?? getSpecies(species).abilities?.[0] ?? '',
    formAbilities: { ...p.formAbilities, [p.species]: p.ability },
    ...(stellar && { tera: true, teraType: 'Stellar' }),
    ...(p.species === 'Terapagos-Stellar' && { tera: false }),
  });
}
