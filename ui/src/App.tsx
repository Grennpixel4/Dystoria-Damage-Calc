import { Button, Chip, Group, SegmentedControl, Select, type SelectProps } from '@mantine/core';
import { useHash } from '@mantine/hooks';
import type { State } from '@smogon/calc';
import { Activity, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Conditions, Editor, Paste } from './Editor';
import {
  AURAS,
  bestMove,
  calculateMatchup,
  critRange,
  type FieldState,
  NO_MOVE,
  type PokemonState,
  type SideKey,
  type TypeName,
  updatePokemon,
} from './engine';
import { Sprite, TypeIcon } from './icons';
import {
  addTeams,
  deleteTeam,
  type Imports,
  isEdited,
  type NamedTeam,
  renameTeam,
  saveTeam,
} from './imports';
import { modifiers } from './modifiers';
import { OneVsAll } from './OneVsAll';
import { FormSwitch, Stage, TeamStrip } from './Stage';
import { atLevel, type Row } from './scan';
import {
  changeForm,
  clearTeam,
  editPokemon,
  fieldForAll,
  openOpponent,
  renameTeams,
  type Selection,
  setTeam,
  swapSides,
  switchTo,
} from './session';
import { type Actions, Shortcuts } from './shortcuts';
import {
  loadImports,
  loadOnLeave,
  loadSession,
  loadShowCrit,
  type OnLeave,
  saveImports,
  saveOnLeave,
  saveSession,
  saveShowCrit,
} from './storage';
import { AskSave, TeamOptions } from './TeamTools';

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
  const { teams, picked } = session;
  // In the address, so the browser's Back button returns from a matchup to the list.
  const [hash, setHash] = useHash({ getInitialValueInEffect: false });
  const all = hash === ALL_HASH;
  const [chosen, setChosen] = useState<{ weather?: boolean; terrain?: boolean }>({});
  if (!all && (chosen.weather || chosen.terrain)) setChosen({});
  const [mine, theirs] = session.matchup.pokemon;
  const allField = useMemo(
    () => fieldForAll(session.matchup.field, mine.ability, theirs.ability, chosen),
    [session.matchup.field, mine.ability, theirs.ability, chosen],
  );
  const matchup = useMemo(
    () => (all ? { ...session.matchup, field: allField } : session.matchup),
    [all, session.matchup, allField],
  );
  const results = useMemo(() => calculateMatchup(matchup), [matchup]);
  const selected = picked ?? bestMove(results);
  const { field, pokemon } = matchup;
  const { side: hitSide, index: hitIndex } = selected;
  const tags = useMemo(() => modifiers(matchup, hitSide, hitIndex), [matchup, hitSide, hitIndex]);
  const select = useCallback((next: Selection) => setState((s) => ({ ...s, picked: next })), []);
  const setField = useCallback(
    (patch: Partial<FieldState>) => {
      if (all && 'weather' in patch) setChosen((c) => ({ ...c, weather: true }));
      if (all && 'terrain' in patch) setChosen((c) => ({ ...c, terrain: true }));
      setState((s) => ({
        ...s,
        matchup: { ...s.matchup, field: { ...s.matchup.field, ...patch } },
      }));
    },
    [all],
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
  const [imports, setImports] = useState(loadImports);
  const storeImports = useCallback((next: Imports) => {
    setImports(next);
    saveImports(next);
  }, []);
  const [onLeave, setOnLeaveState] = useState(loadOnLeave);
  const setOnLeave = (choice: OnLeave) => {
    setOnLeaveState(choice);
    saveOnLeave(choice);
  };
  const [leaving, setLeaving] = useState<{ side: SideKey; next: (now: Imports) => void }>();
  const leave = (side: SideKey, save: boolean, next: (now: Imports) => void) => {
    const now = save ? saveTeam(imports, teams[side]) : imports;
    if (save) storeImports(now);
    next(now);
  };
  /** Settles a team's edits, then runs what takes its place. */
  const leaveTeam = (side: SideKey, next: (now: Imports) => void) => {
    if (onLeave === 'ask' && isEdited(teams[side])) setLeaving({ side, next });
    else leave(side, onLeave === 'save' && isEdited(teams[side]), next);
  };
  const onImport = (side: SideKey, pasted: NamedTeam[]) => {
    const load = (now: Imports) => {
      const { imports: next, added } = addTeams(now, pasted);
      storeImports(next);
      const team = added.find((t) => t.members.length > 1);
      const first = added[0]?.members[0];
      if (team) setState((s) => setTeam(s, side, team.members, team.name));
      else if (first) setState((s) => editPokemon(s, side, (p) => updatePokemon(p, first)));
    };
    if (pasted.some((t) => t.members.length > 1)) leaveTeam(side, load);
    else load(imports);
  };
  const onClearImports = useCallback(() => {
    const none = { sets: [], teams: [] };
    storeImports(none);
    setState((s) => clearTeam(clearTeam(s, 0), 1));
  }, [storeImports]);
  const onClearTeam = (side: SideKey) => leaveTeam(side, () => setState((s) => clearTeam(s, side)));
  const onDeleteTeam = (name: string) => {
    storeImports(deleteTeam(imports, name));
    setState((s) =>
      ([0, 1] as const).reduce(
        (now, side) => (now.teams[side].name === name ? clearTeam(now, side) : now),
        s,
      ),
    );
  };
  const onRenameTeam = (from: string, wanted: string) => {
    const renamed = renameTeam(imports, from, wanted);
    if (!renamed) return false;
    storeImports(renamed.imports);
    setState((s) => renameTeams(s, from, renamed.name));
    return true;
  };
  const [showCrit, setShowCritState] = useState(loadShowCrit);
  const setShowCrit = (on: boolean) => {
    setShowCritState(on);
    saveShowCrit(on);
  };
  const crit = useMemo(
    () => (showCrit ? critRange(matchup, hitSide, hitIndex) : undefined),
    [showCrit, matchup, hitSide, hitIndex],
  );
  const onSwitch = useCallback(
    (side: SideKey, index: number) => setState((s) => switchTo(s, side, index)),
    [],
  );
  const onForm = useCallback(
    (side: SideKey, species: string) => setState((s) => changeForm(s, side, species)),
    [],
  );
  const swap = useCallback(() => setState(swapSides), []);
  // Narrow screens show one editor at a time.
  const [editing, setEditing] = useState<SideKey>(0);
  const editors = useRef<HTMLDivElement>(null);
  // Drawn at once, so the caller can scroll to it or focus a field in it.
  const edit = useCallback((side: SideKey) => flushSync(() => setEditing(side)), []);
  const onEdit = useCallback(
    (side: SideKey) => {
      edit(side);
      editors.current?.scrollIntoView();
    },
    [edit],
  );
  // Once opened, the list stays loaded and hidden: coming back costs nothing.
  const [allOpened, setAllOpened] = useState(all);
  if (all && !allOpened) setAllOpened(true);
  const openRow = useCallback(
    ({ opponent, deal, take }: Row) => {
      const best = deal ?? take;
      setState((s) =>
        openOpponent(
          { ...s, matchup: { ...s.matchup, field: allField } },
          atLevel(opponent.pokemon, s.matchup.pokemon[0].level),
          best && { side: deal ? 0 : 1, index: best.index },
        ),
      );
      setHash('');
      scrollTo(0, 0);
    },
    [setHash, allField],
  );

  useEffect(() => saveSession({ matchup: session.matchup, teams }), [session.matchup, teams]);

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
    edit,
  };

  const editor = (side: SideKey) => (
    <Editor
      side={side}
      pokemon={pokemon[side]}
      stats={results[side].stats}
      matchup={all ? undefined : matchup}
      results={results}
      selected={selected}
      conditions={field.sides[side]}
      onPokemon={setPokemon}
      onConditions={setConditions}
      hasTeam={teams[side].members.length > 0}
      onClearTeam={onClearTeam}
      imported={imports.sets}
      onImport={onImport}
      onClearImports={onClearImports}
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
            onForm={onForm}
            onEdit={onEdit}
            savedTeams={imports.teams}
            onTeam={(side, name) =>
              leaveTeam(side, (now) => {
                const team = now.teams.find((t) => t.name === name);
                if (team) setState((s) => setTeam(s, side, team.members, name));
              })
            }
            teamOptions={(side) => {
              const { name } = teams[side];
              return (
                <TeamOptions
                  name={name}
                  onLeave={onLeave}
                  setOnLeave={setOnLeave}
                  onRename={(wanted) => !!name && onRenameTeam(name, wanted)}
                  onDelete={() => name && onDeleteTeam(name)}
                />
              );
            }}
            crit={crit}
            showCrit={showCrit}
            onShowCrit={setShowCrit}
            pasteTeam={(side) => (
              <Paste side={side} size="compact-sm" onImport={(pasted) => onImport(side, pasted)} />
            )}
            field={field}
            modifiers={tags}
          />
        )}
        <FieldBar field={field} setField={setField} swap={swap} />
        <div
          ref={editors}
          className="editors"
          data-all={all || undefined}
          data-editing={all ? undefined : editing}
        >
          {!all && (
            <SegmentedControl
              className="edit-side"
              transitionDuration={0}
              aria-label="Pokémon to edit"
              data={pokemon.map(({ species }, side) => ({
                value: String(side),
                label: (
                  <span className="edit-tab">
                    <Sprite name={species} className="mini-sprite" />
                    <span>{species}</span>
                  </span>
                ),
              }))}
              value={String(editing)}
              onChange={(v) => setEditing(Number(v) as SideKey)}
            />
          )}
          <div className="mine">
            {all && teams[0].members.length > 0 && (
              <TeamStrip team={teams[0]} onSwitch={(index) => onSwitch(0, index)} />
            )}
            {all && <FormSwitch pokemon={pokemon[0]} onForm={(species) => onForm(0, species)} />}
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
              <OneVsAll me={pokemon[0]} field={allField} imported={imports.sets} onOpen={openRow} />
            </Activity>
          )}
        </div>
      </main>
      {leaving && (
        <AskSave
          name={teams[leaving.side].name ?? ''}
          onCancel={() => setLeaving(undefined)}
          onAnswer={(save, remember) => {
            if (remember) setOnLeave(save ? 'save' : 'drop');
            setLeaving(undefined);
            leave(leaving.side, save, leaving.next);
          }}
        />
      )}
    </>
  );
}
