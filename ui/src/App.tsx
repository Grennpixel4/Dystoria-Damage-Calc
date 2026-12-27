import { Button, Chip, Group, SegmentedControl, Select, type SelectProps } from '@mantine/core';
import { useHash } from '@mantine/hooks';
import type { State } from '@smogon/calc';
import { Activity, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Conditions, Editor } from './Editor';
import {
  AURAS,
  bestMove,
  calculateMatchup,
  type FieldState,
  NO_MOVE,
  type PokemonState,
  type SideKey,
  type TypeName,
  updatePokemon,
} from './engine';
import { TypeIcon } from './icons';
import { modifiers } from './modifiers';
import { OneVsAll } from './OneVsAll';
import { Stage, TeamStrip } from './Stage';
import { atLevel, type Row } from './scan';
import {
  clearTeam,
  editPokemon,
  openOpponent,
  type Selection,
  setTeam,
  swapSides,
  switchTo,
} from './session';
import { type Actions, Shortcuts } from './shortcuts';
import { loadSession, saveSession } from './storage';

const WEATHER = [
  { value: '', label: 'No weather' },
  { value: 'Sun', label: 'Sun' },
  { value: 'Rain', label: 'Rain' },
  { value: 'Sand', label: 'Sand' },
  { value: 'Snow', label: 'Snow' },
  { value: 'Eerie Fog', label: 'Eerie Fog' },
  { value: 'Harsh Sunshine', label: 'Harsh Sunshine' },
  { value: 'Heavy Rain', label: 'Heavy Rain' },
  { value: 'Strong Winds', label: 'Strong Winds' },
];
const TERRAIN = [
  { value: '', label: 'No terrain' },
  ...['Electric', 'Grassy', 'Misty', 'Psychic'].map((t) => ({ value: t, label: `${t} Terrain` })),
];
// The closest type color and symbol stands in for each.
const FIELD_ICONS: Record<string, TypeName> = {
  Sun: 'Fire',
  'Harsh Sunshine': 'Fire',
  Rain: 'Water',
  'Heavy Rain': 'Water',
  Sand: 'Rock',
  Snow: 'Ice',
  'Eerie Fog': 'Ghost',
  'Strong Winds': 'Flying',
  Electric: 'Electric',
  Grassy: 'Grass',
  Misty: 'Fairy',
  Psychic: 'Psychic',
};
const fieldIcon = (value = '') => FIELD_ICONS[value] && <TypeIcon type={FIELD_ICONS[value]} />;
const renderField: SelectProps['renderOption'] = ({ option }) => (
  <span className="species-option">
    {fieldIcon(option.value) ?? <span className="type-icon" />}
    {option.label}
  </span>
);
const ROOMS = [
  { key: 'isGravity', label: 'Gravity' },
  { key: 'isMagicRoom', label: 'Magic Room' },
  { key: 'isWonderRoom', label: 'Wonder Room' },
] as const;

const FieldBar = memo(function FieldBar(props: {
  field: FieldState;
  setField: (patch: Partial<FieldState>) => void;
  swap: () => void;
}) {
  const { field, setField, swap } = props;
  return (
    <section className="field" aria-label="Field">
      <SegmentedControl
        data={['Singles', 'Doubles']}
        value={field.gameType}
        onChange={(v) => setField({ gameType: v as FieldState['gameType'] })}
      />
      <Select
        id="weather"
        aria-label="Weather"
        data={WEATHER}
        leftSection={fieldIcon(field.weather)}
        renderOption={renderField}
        value={field.weather ?? ''}
        allowDeselect={false}
        onChange={(v) => setField({ weather: (v || undefined) as FieldState['weather'] })}
      />
      <Select
        id="terrain"
        aria-label="Terrain"
        data={TERRAIN}
        leftSection={fieldIcon(field.terrain)}
        renderOption={renderField}
        value={field.terrain ?? ''}
        allowDeselect={false}
        onChange={(v) => setField({ terrain: (v || undefined) as FieldState['terrain'] })}
      />
      <Group gap={6}>
        {ROOMS.map(({ key, label }) => (
          <Chip
            key={key}
            icon={null}
            checked={field[key]}
            onChange={(on) => setField({ [key]: on })}
          >
            {label}
          </Chip>
        ))}
      </Group>
      {field.gameType === 'Doubles' && (
        <Group gap={6} role="group" aria-label="Abilities of the other Pokémon in battle">
          <span className="field-note">Others’ abilities</span>
          {AURAS.map(({ key, label }) => (
            <Chip
              key={key}
              icon={null}
              checked={!!field.auras[key]}
              onChange={(on) => setField({ auras: { ...field.auras, [key]: on } })}
            >
              {label}
            </Chip>
          ))}
        </Group>
      )}
      <Button variant="default" className="swap" onClick={swap}>
        Swap sides <kbd>S</kbd>
      </Button>
    </section>
  );
});

const ALL_HASH = '#one-vs-all';
const MODES = [
  { value: '', label: 'One vs One' },
  { value: ALL_HASH, label: 'One vs All' },
];

export function App() {
  const [session, setState] = useState(loadSession);
  const { matchup, teams, picked } = session;
  const results = useMemo(() => calculateMatchup(matchup), [matchup]);
  const selected = picked ?? bestMove(results);
  const { field, pokemon } = matchup;
  const { side: hitSide, index: hitIndex } = selected;
  const tags = useMemo(() => modifiers(matchup, hitSide, hitIndex), [matchup, hitSide, hitIndex]);
  const select = useCallback((next: Selection) => setState((s) => ({ ...s, picked: next })), []);
  const setField = useCallback(
    (patch: Partial<FieldState>) =>
      setState((s) => ({
        ...s,
        matchup: { ...s.matchup, field: { ...s.matchup.field, ...patch } },
      })),
    [],
  );
  const setConditions = useCallback(
    (side: SideKey, patch: State.Side) =>
      setState((s) => {
        const sides = [...s.matchup.field.sides] as FieldState['sides'];
        sides[side] = { ...sides[side], ...patch };
        return { ...s, matchup: { ...s.matchup, field: { ...s.matchup.field, sides } } };
      }),
    [],
  );
  const setPokemon = useCallback(
    (side: SideKey, change: (p: PokemonState) => PokemonState) =>
      setState((s) => editPokemon(s, side, change)),
    [],
  );
  const onTeam = useCallback(
    (side: SideKey, members: PokemonState[]) =>
      setState((s) => (members.length ? setTeam(s, side, members) : clearTeam(s, side))),
    [],
  );
  const onSwitch = useCallback(
    (side: SideKey, index: number) => setState((s) => switchTo(s, side, index)),
    [],
  );
  const swap = useCallback(() => setState(swapSides), []);
  // In the address, so the browser's Back button returns from a matchup to the list.
  const [hash, setHash] = useHash({ getInitialValueInEffect: false });
  const all = hash === ALL_HASH;
  // Once opened, the list stays loaded and hidden: coming back costs nothing.
  const [allOpened, setAllOpened] = useState(all);
  if (all && !allOpened) setAllOpened(true);
  const openRow = useCallback(
    ({ opponent, deal, take }: Row) => {
      const best = deal ?? take;
      setState((s) =>
        openOpponent(
          s,
          atLevel(opponent.pokemon, s.matchup.pokemon[0].level),
          best && { side: deal ? 0 : 1, index: best.index },
        ),
      );
      setHash('');
      scrollTo(0, 0);
    },
    [setHash],
  );

  useEffect(() => saveSession({ matchup, teams }), [matchup, teams]);

  const actions: Actions = {
    showMove: (side, index) => {
      if (pokemon[side].moves[index]?.name !== NO_MOVE) select({ side, index });
    },
    switchTeam: onSwitch,
    tera: (side) => setPokemon(side, (p) => updatePokemon(p, { tera: !p.tera })),
    crit: () =>
      setPokemon(selected.side, (p) => ({
        ...p,
        moves: p.moves.map((m, i) => (i === selected.index ? { ...m, crit: !m.crit } : m)),
      })),
    swap,
    doubles: () => setField({ gameType: field.gameType === 'Singles' ? 'Doubles' : 'Singles' }),
    mode: () => setHash(all ? '' : ALL_HASH),
  };

  const editor = (side: SideKey) => (
    <Editor
      side={side}
      pokemon={pokemon[side]}
      stats={results[side].stats}
      conditions={field.sides[side]}
      onPokemon={setPokemon}
      onConditions={setConditions}
      hasTeam={teams[side].members.length > 0}
      onTeam={onTeam}
    />
  );

  return (
    <>
      <header className="top">
        <img src="/logo.png" alt="" width={44} height={44} />
        <h1>Dystoria Damage Calculator</h1>
        <SegmentedControl
          aria-label="Mode"
          data={MODES}
          value={all ? ALL_HASH : ''}
          onChange={setHash}
        />
        <Shortcuts {...actions} />
        <a
          className="top-link"
          href="/original/index.html"
          onClick={() => localStorage.setItem('dystoria-calc-layout', 'original')}
        >
          Original layout
        </a>
      </header>
      <main>
        {!all && (
          <Stage
            pokemon={pokemon}
            teams={teams}
            results={results}
            selected={selected}
            onSelect={select}
            onSwitch={onSwitch}
            field={field}
            modifiers={tags}
          />
        )}
        <FieldBar field={field} setField={setField} swap={swap} />
        <div className="editors" data-all={all || undefined}>
          <div className="mine">
            {all && teams[0].members.length > 0 && (
              <TeamStrip team={teams[0]} onSwitch={(index) => onSwitch(0, index)} />
            )}
            {editor(0)}
            {all && (
              <div className="editor">
                <Conditions
                  title="On the opponents' side"
                  side={1}
                  conditions={field.sides[1]}
                  onChange={setConditions}
                />
              </div>
            )}
          </div>
          {!all && editor(1)}
          {allOpened && (
            <Activity mode={all ? 'visible' : 'hidden'}>
              <OneVsAll me={pokemon[0]} field={field} onOpen={openRow} />
            </Activity>
          )}
        </div>
      </main>
    </>
  );
}
