import { Chip, Combobox, createTheme, NumberInput, Select } from '@mantine/core';
import type { TypeName } from './engine';
import { rankOptions } from './search';

export const theme = createTheme({
  fontFamily: 'Barlow, "Segoe UI", sans-serif',
  headings: { fontFamily: '"Barlow Condensed", "Segoe UI", sans-serif', fontWeight: '700' },
  colors: {
    cream: [
      '#fffaea',
      '#faf1d5',
      '#f5e8bd',
      '#f0dfa6',
      '#ecd793',
      '#e8d083',
      '#d2b963',
      '#ab9549',
      '#857333',
      '#5f511f',
    ],
    dark: [
      '#e9e7e2',
      '#b9b6af',
      '#96938d',
      '#5d5b59',
      '#3b3a3b',
      '#2f2e30',
      '#252427',
      '#1c1b1e',
      '#141316',
      '#0d0c0f',
    ],
  },
  primaryColor: 'cream',
  primaryShade: 4,
  autoContrast: true,
  defaultRadius: 2,
  cursorType: 'pointer',
  components: {
    // Mantine applies autoContrast to a chip only when a variant is named.
    Chip: Chip.extend({
      defaultProps: { radius: 2, variant: 'filled' },
      // Checked chips get less padding to fit a check mark, which this layout never shows.
      styles: { label: { paddingInline: 'var(--chip-padding)' } },
    }),
    // Closed menus stay out of the page: about 1,000 hidden options otherwise.
    Combobox: Combobox.extend({
      defaultProps: { keepMounted: false, transitionProps: { duration: 0 } },
    }),
    Select: Select.extend({
      defaultProps: {
        filter: rankOptions,
        selectFirstOptionOnChange: true,
        onFocus: (e) => e.currentTarget.select(),
      },
    }),
    NumberInput: NumberInput.extend({
      defaultProps: { hideControls: true, selectAllOnFocus: true, clampBehavior: 'strict' },
    }),
  },
});

/** The colors the games use since Scarlet and Violet; the icons in types/ match them. */
export const TYPE_COLORS: Record<TypeName, string> = {
  Normal: '#9fa19f',
  Fighting: '#ff8000',
  Flying: '#81b9ef',
  Poison: '#9141cb',
  Ground: '#915121',
  Rock: '#afa981',
  Bug: '#91a119',
  Ghost: '#704170',
  Steel: '#60a1b8',
  Fire: '#e62829',
  Water: '#2980ef',
  Grass: '#3fa129',
  Electric: '#fac000',
  Psychic: '#ef4179',
  Ice: '#3dcef3',
  Dragon: '#5060e1',
  Dark: '#624d4e',
  Fairy: '#ef70ef',
  Stellar: '#40b5a5',
  '???': '#7c7a76',
};
