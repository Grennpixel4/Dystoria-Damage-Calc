import {
  Button,
  Checkbox,
  Chip,
  type ComboboxItem,
  Group,
  NumberInput,
  type NumberInputProps,
  Popover,
  SegmentedControl,
  Select,
  type SelectProps,
  Slider,
  Textarea,
  UnstyledButton,
} from '@mantine/core';
import { useClipboard, useDisclosure } from '@mantine/hooks';
import type { State } from '@smogon/calc';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  abilityNames,
  DOUBLED_AFTER_FAILING,
  getMove,
  getNature,
  getSpecies,
  isToggleAbility,
  itemNames,
  loadSet,
  type MoveState,
  makeMove,
  maxFainted,
  maxHits,
  moveNames,
  NO_MOVE,
  natures,
  type PokemonState,
  pressNature,
  SIDE_CONDITIONS,
  type SideKey,
  STAT_IDS,
  type StatID,
  type Stats,
  setNames,
  speciesNames,
  type TypeName,
  typeNames,
  updatePokemon,
} from './engine';
import { ItemIcon, Sprite, TypeIcon, TypeTag } from './icons';
import { type Legal, useLegal } from './legal';
import { TEAM_SIZE } from './session';
import { formatSet, parseTeam } from './showdown';

const SPIKES = ['No Spikes', '1', '2', '3'].map((label, i) => ({ value: String(i), label }));
const STAT_LABELS: Record<StatID, string> = {
  hp: 'HP',
  atk: 'Attack',
  def: 'Defense',
  spa: 'Sp. Atk',
  spd: 'Sp. Def',
  spe: 'Speed',
};
const SHORT_LABELS: Record<StatID, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};
const STATUSES = [
  { value: '', label: 'Healthy' },
  { value: 'brn', label: 'Burned' },
  { value: 'par', label: 'Paralyzed' },
  { value: 'psn', label: 'Poisoned' },
  { value: 'tox', label: 'Badly poisoned' },
  { value: 'slp', label: 'Asleep' },
  { value: 'frz', label: 'Frozen' },
];
const BOOSTS = Array.from({ length: 13 }, (_, i) => 6 - i).map((n) => ({
  value: String(n),
  label: n > 0 ? `+${n}` : String(n),
}));
const NATURES = natures.map((n) => {
  const { plus, minus } = n;
  const neutral = !plus || !minus || plus === minus;
  return {
    value: n.name as string,
    label: neutral ? n.name : `${n.name} (+${SHORT_LABELS[plus]}, −${SHORT_LABELS[minus]})`,
  };
});

type Update = (patch: Partial<PokemonState> | ((p: PokemonState) => Partial<PokemonState>)) => void;

/** Lets the field be empty while typing instead of snapping to the minimum. */
function NumField(props: Omit<NumberInputProps, 'onChange'> & { onCommit: (n: number) => void }) {
  const { onCommit, value, ...rest } = props;
  const [empty, setEmpty] = useState(false);
  return (
    <NumberInput
      {...rest}
      value={empty ? '' : value}
      onChange={(v) => {
        setEmpty(v === '');
        if (v !== '') onCommit(Number(v));
      }}
      onBlur={() => setEmpty(false)}
    />
  );
}

const PAGE = 50;
/** Draws more options as the list scrolls; drawing all 1,400 Pokémon at once is slow. */
function LongSelect(props: SelectProps) {
  const total = (props.data ?? []).flatMap((o) =>
    typeof o === 'object' && 'group' in o ? o.items : [o],
  ).length;
  const [limit, setLimit] = useState(PAGE);
  const viewport = useRef<HTMLDivElement>(null);
  const reset = () => setLimit(PAGE);
  return (
    <Select
      {...props}
      searchable
      limit={limit}
      onSearchChange={reset}
      onDropdownClose={reset}
      scrollAreaProps={{
        viewportRef: viewport,
        onScrollPositionChange: ({ y }) => {
          const el = viewport.current;
          if (el && el.scrollHeight - el.clientHeight - y < 400) {
            setLimit((n) => Math.min(n + PAGE, Math.max(PAGE, total)));
          }
        },
      }}
    />
  );
}

const renderSpecies: SelectProps['renderOption'] = ({ option }) => (
  <span className="species-option">
    <Sprite name={option.value} className="mini-sprite" />
    <span>{option.label}</span>
    {getSpecies(option.value).types.map((t) => (
      <TypeTag key={t} type={t} />
    ))}
  </span>
);
const renderItem: SelectProps['renderOption'] = ({ option }) => (
  <span className="species-option">
    <ItemIcon name={option.value} />
    {option.label}
  </span>
);
const moveOption = (illegal: boolean, option: ComboboxItem) => {
  const move = getMove(option.value);
  return (
    <span className="species-option" data-illegal={illegal || undefined}>
      <TypeIcon type={move?.type ?? '???'} />
      <span>{option.label}</span>
      <small>{move?.basePower || ''}</small>
    </span>
  );
};

function Paste(props: {
  side: SideKey;
  update: Update;
  onTeam: (members: PokemonState[]) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [message, setMessage] = useState('');
  const read = (text: string) => {
    const { team, skipped } = parseTeam(text);
    const [first] = team;
    if (!first) {
      setMessage(text.trim() ? 'No Pokémon found in that text.' : '');
      return;
    }
    if (team.length > 1) props.onTeam(team.slice(0, TEAM_SIZE));
    else props.update(first);
    const extra = team.length - TEAM_SIZE;
    const notes = [
      skipped.length > 0 && `Loaded without: ${skipped.join(', ')}.`,
      extra > 0 && `Kept the first ${TEAM_SIZE} Pokémon and left out ${extra}.`,
    ].filter(Boolean);
    setMessage(notes.join(' '));
    if (!notes.length) setOpened(false);
  };
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      width={320}
      position="bottom-end"
      trapFocus
      returnFocus
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        <Button
          data-paste={props.side}
          size="sm"
          variant="default"
          onClick={() => {
            setMessage('');
            setOpened((o) => !o);
          }}
        >
          Paste
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Textarea
          data-autofocus
          label="Showdown set or team"
          description="Loads as soon as you paste."
          rows={8}
          error={message}
          onChange={(e) => read(e.currentTarget.value)}
        />
      </Popover.Dropdown>
    </Popover>
  );
}

const Pick = memo(function Pick(props: {
  side: SideKey;
  species: string;
  set: string;
  update: Update;
  onCopy: () => string;
  hasTeam: boolean;
  onTeam: Props['onTeam'];
}) {
  const { side, species, set, update, onTeam } = props;
  const sets = setNames(species);
  return (
    <div className="editor-pick">
      <LongSelect
        id={`species-${side}`}
        label={
          <>
            Pokémon <kbd>{side + 1}</kbd>
          </>
        }
        size="md"
        data={speciesNames}
        value={species}
        allowDeselect={false}
        withCheckIcon={false}
        nothingFoundMessage="No Pokémon by that name"
        comboboxProps={{ width: 340, position: 'bottom-start' }}
        leftSection={<Sprite name={species} className="mini-sprite" />}
        onChange={(name) => name && update(loadSet(name))}
        renderOption={renderSpecies}
      />
      <Select
        label="Set"
        size="md"
        data={sets.includes(set) ? sets : [set, ...sets]}
        value={set}
        allowDeselect={false}
        onChange={(name) => name && update(loadSet(species, name))}
      />
      <div className="editor-actions">
        <Paste side={side} update={update} onTeam={(members) => onTeam(side, members)} />
        <CopySet text={props.onCopy} />
        {props.hasTeam && (
          <Button size="sm" variant="default" onClick={() => onTeam(side, [])}>
            Clear team
          </Button>
        )}
      </div>
    </div>
  );
});

function CopySet({ text }: { text: () => string }) {
  const clipboard = useClipboard({ timeout: 1500 });
  return (
    <Button size="sm" w={96} px={6} variant="default" onClick={() => clipboard.copy(text())}>
      {clipboard.error ? 'Copy blocked' : clipboard.copied ? 'Copied' : 'Copy set'}
    </Button>
  );
}

const illegalProps = (reason: string) => ({
  'data-illegal': true,
  title: reason,
  'aria-description': reason,
});

const Ability = memo(function Ability(props: {
  ability: string;
  own?: string[];
  on: boolean;
  fainted: number;
  update: Update;
}) {
  const { ability, own, update } = props;
  const data = useMemo(
    () =>
      own
        ? [
            { group: 'This Pokémon', items: own },
            {
              group: 'Not legal on this Pokémon',
              items: abilityNames.filter((a) => !own.includes(a)),
            },
          ]
        : abilityNames,
    [own],
  );
  const illegal = !!own && !own.includes(ability);
  const max = maxFainted(ability);
  return (
    <div>
      <LongSelect
        label="Ability"
        data={data}
        value={ability}
        {...(illegal && illegalProps('This Pokémon can’t have this ability'))}
        allowDeselect={false}
        onChange={(v) => v && update({ ability: v })}
      />
      {isToggleAbility(ability) && (
        <Checkbox
          mt={8}
          size="xs"
          label="Ability active"
          checked={props.on}
          onChange={(e) => update({ abilityOn: e.currentTarget.checked })}
        />
      )}
      {max > 0 && (
        <NumField
          mt={8}
          label="Allies fainted"
          min={0}
          max={max}
          value={props.fainted}
          onCommit={(alliesFainted) => update({ alliesFainted })}
        />
      )}
    </div>
  );
});

const Item = memo(function Item(props: { item: string; metronome: number; update: Update }) {
  const { item, update } = props;
  return (
    <div>
      <LongSelect
        label="Item"
        clearable
        placeholder="None"
        data={itemNames}
        value={item || null}
        leftSection={item ? <ItemIcon name={item} /> : undefined}
        onChange={(v) => update({ item: v ?? '' })}
        renderOption={renderItem}
      />
      {item === 'Metronome' && (
        <NumField
          mt={8}
          label="Earlier uses in a row"
          min={0}
          max={5}
          value={props.metronome}
          onCommit={(metronome) => update({ metronome })}
        />
      )}
    </div>
  );
});

const Nature = memo(function Nature({ nature, update }: { nature: string; update: Update }) {
  return (
    <Select
      label="Nature"
      searchable
      data={NATURES}
      value={nature}
      allowDeselect={false}
      onChange={(v) => v && update({ nature: v })}
    />
  );
});

const Status = memo(function Status(props: {
  status: PokemonState['status'];
  toxicTurns: number;
  update: Update;
}) {
  const { status, update } = props;
  return (
    <div>
      <Select
        label="Status"
        data={STATUSES}
        value={status}
        allowDeselect={false}
        onChange={(v) => update({ status: (v ?? '') as PokemonState['status'] })}
      />
      {status === 'tox' && (
        <NumField
          mt={8}
          label="Turn of poison"
          min={1}
          max={15}
          value={props.toxicTurns}
          onCommit={(n) => update({ toxicTurns: Math.max(1, n) })}
        />
      )}
    </div>
  );
});

const Tera = memo(function Tera(props: { on: boolean; type: TypeName; update: Update }) {
  const { type, update } = props;
  return (
    <Select
      label={
        <Checkbox
          size="xs"
          label="Terastallized"
          checked={props.on}
          onChange={(e) => update({ tera: e.currentTarget.checked })}
        />
      }
      aria-label="Tera type"
      searchable
      data={typeNames}
      value={type}
      allowDeselect={false}
      leftSection={<TypeIcon type={type} />}
      onChange={(v) => v && update({ teraType: v as TypeName })}
    />
  );
});

const LevelHp = memo(function LevelHp(props: { level: number; hp: number; update: Update }) {
  return (
    <Group gap={8} wrap="nowrap" align="end">
      <NumField
        label="Level"
        min={1}
        max={100}
        value={props.level}
        onCommit={(level) => props.update({ level: Math.max(1, level) })}
      />
      <NumField
        label="HP left"
        min={1}
        max={100}
        suffix="%"
        value={props.hp}
        onCommit={(hpPercent) => props.update({ hpPercent: Math.max(1, hpPercent) })}
      />
    </Group>
  );
});

const MoveEdit = memo(function MoveEdit(props: {
  side: SideKey;
  index: number;
  move: MoveState;
  learns?: Legal['learns'];
  update: Update;
}) {
  const { index, move, learns, update } = props;
  const data = getMove(move.name);
  const hits = maxHits(move.name);
  const set = (change: (p: PokemonState) => MoveState) =>
    update((p) => ({ moves: p.moves.map((m, i) => (i === index ? change(p) : m)) }));
  return (
    <div className="move-edit">
      <LongSelect
        id={`move-${props.side}-${index}`}
        aria-label={`Move ${index + 1}`}
        clearable
        placeholder="Add a move"
        data={moveNames}
        value={move.name === NO_MOVE ? null : move.name}
        leftSection={<TypeIcon type={data?.type ?? '???'} />}
        onChange={(name) => set((p) => makeMove(name ?? NO_MOVE, p.ability, p.item))}
        renderOption={({ option }) => moveOption(!!learns && !learns(option.value), option)}
        {...(learns && move.name !== NO_MOVE && !learns(move.name)
          ? illegalProps('This Pokémon can’t learn this move')
          : {})}
      />
      <span className="move-power">{data?.basePower ? `${data.basePower} BP` : ''}</span>
      {hits ? (
        <Select
          className="move-hits"
          aria-label={`Move ${index + 1} hits`}
          data={Array.from({ length: hits }, (_, h) => ({
            value: String(h + 1),
            label: h ? `${h + 1} hits` : '1 hit',
          }))}
          value={String(move.hits)}
          allowDeselect={false}
          withCheckIcon={false}
          onChange={(v) => set(() => ({ ...move, hits: Number(v) }))}
        />
      ) : null}
      {DOUBLED_AFTER_FAILING.includes(move.name) && (
        <Chip
          size="xs"
          icon={null}
          title="This Pokémon’s previous move failed"
          checked={!!move.failed}
          onChange={(failed) => set(() => ({ ...move, failed }))}
        >
          Last failed
        </Chip>
      )}
      <Chip
        size="xs"
        icon={null}
        checked={move.crit}
        disabled={!data?.basePower}
        onChange={(crit) => set(() => ({ ...move, crit }))}
      >
        Crit
      </Chip>
    </div>
  );
});

const NATURE_SIGNS = [
  { press: 'plus', sign: '+', verb: 'raises', effect: 'up' },
  { press: 'minus', sign: '−', verb: 'lowers', effect: 'down' },
] as const;

const StatRow = memo(function StatRow(props: {
  stat: StatID;
  base: number;
  ev: number;
  iv: number;
  boost: number;
  total: number;
  effect?: 'up' | 'down';
  update: Update;
}) {
  const { stat, ev, boost, update } = props;
  const label = STAT_LABELS[stat];
  const set = (key: 'evs' | 'ivs' | 'boosts', value: number) =>
    update((p) => ({ [key]: { ...p[key], [stat]: value } }));
  return (
    <>
      <div className="stat-label">
        {label}
        {stat !== 'hp' && (
          <span className="nature-signs">
            {NATURE_SIGNS.map(({ press, sign, verb, effect }) => (
              <UnstyledButton
                key={press}
                aria-label={`Nature ${verb} ${label}`}
                title={`Nature ${verb} ${label}`}
                aria-pressed={props.effect === effect}
                data-effect={effect}
                onClick={() => update((p) => ({ nature: pressNature(p, stat, press) }))}
              >
                {sign}
              </UnstyledButton>
            ))}
          </span>
        )}
      </div>
      <span className="stat-base">{props.base}</span>
      <Slider
        className="stat-slider"
        size="sm"
        max={252}
        step={4}
        label={null}
        thumbLabel={`${label} EVs`}
        value={ev}
        onChange={(v) => set('evs', v)}
      />
      <NumField
        size="xs"
        min={0}
        max={252}
        step={4}
        aria-label={`${label} EVs`}
        value={ev}
        onCommit={(v) => set('evs', v)}
      />
      <NumField
        size="xs"
        min={0}
        max={31}
        aria-label={`${label} IVs`}
        value={props.iv}
        onCommit={(v) => set('ivs', v)}
      />
      {stat === 'hp' ? (
        <span />
      ) : (
        <Select
          size="xs"
          aria-label={`${label} stage`}
          data={BOOSTS}
          value={String(boost)}
          allowDeselect={false}
          withCheckIcon={false}
          rightSection={null}
          rightSectionWidth={0}
          data-boost={Math.sign(boost)}
          onChange={(v) => set('boosts', Number(v))}
        />
      )}
      <strong className="stat-total">{props.total}</strong>
    </>
  );
});

export const Conditions = memo(function Conditions(props: {
  title?: string;
  side: SideKey;
  conditions: State.Side;
  onChange: (side: SideKey, patch: State.Side) => void;
}) {
  const { side, conditions, onChange } = props;
  const [more, { toggle }] = useDisclosure(false);
  const chips = (common: boolean) =>
    SIDE_CONDITIONS.filter((c) => !!c.common === common).map(({ key, label }) => (
      <Chip
        key={key}
        size="xs"
        icon={null}
        checked={!!conditions[key]}
        onChange={(on) => onChange(side, { [key]: on })}
      >
        {label}
      </Chip>
    ));
  return (
    <div className="editor-side">
      <h3>{props.title ?? 'On this side'}</h3>
      <Group gap={6}>
        {chips(true)}
        <SegmentedControl
          size="xs"
          aria-label="Spikes"
          data={SPIKES}
          value={String(conditions.spikes ?? 0)}
          onChange={(v) => onChange(side, { spikes: Number(v) })}
        />
        {more && chips(false)}
      </Group>
      <UnstyledButton className="more" onClick={toggle} aria-expanded={more}>
        {more ? 'Show fewer effects' : 'Show more effects'}
      </UnstyledButton>
    </div>
  );
});

interface Props {
  side: SideKey;
  pokemon: PokemonState;
  stats: Stats;
  conditions: State.Side;
  onPokemon: (side: SideKey, change: (p: PokemonState) => PokemonState) => void;
  onConditions: (side: SideKey, patch: State.Side) => void;
  hasTeam: boolean;
  /** An empty list removes the team. */
  onTeam: (side: SideKey, members: PokemonState[]) => void;
}

export const Editor = memo(function Editor(props: Props) {
  const { side, pokemon: p, stats, onPokemon } = props;
  const update = useCallback<Update>(
    (patch) =>
      onPokemon(side, (old) =>
        updatePokemon(old, typeof patch === 'function' ? patch(old) : patch),
      ),
    [side, onPokemon],
  );
  const latest = useRef(p);
  latest.current = p;
  const copy = useCallback(() => formatSet(latest.current), []);
  const legal = useLegal(p.species);
  const base = getSpecies(p.species).baseStats;
  const nature = getNature(p.nature);
  const effect = (stat: StatID) => {
    if (nature?.plus === nature?.minus) return undefined;
    return nature?.plus === stat ? 'up' : nature?.minus === stat ? 'down' : undefined;
  };
  const evTotal = STAT_IDS.reduce((sum, s) => sum + p.evs[s], 0);

  return (
    <section className="editor" aria-label={`Edit Pokémon ${side + 1}`}>
      <Pick
        side={side}
        species={p.species}
        set={p.set}
        update={update}
        onCopy={copy}
        hasTeam={props.hasTeam}
        onTeam={props.onTeam}
      />
      <div className="editor-traits">
        <Ability
          ability={p.ability}
          own={legal?.abilities}
          on={p.abilityOn}
          fainted={p.alliesFainted}
          update={update}
        />
        <Item item={p.item} metronome={p.metronome} update={update} />
        <Nature nature={p.nature} update={update} />
        <Status status={p.status} toxicTurns={p.toxicTurns} update={update} />
        <Tera on={p.tera} type={p.teraType} update={update} />
        <LevelHp level={p.level} hp={p.hpPercent} update={update} />
      </div>

      <div className="editor-moves">
        <h3>Moves</h3>
        {p.moves.map((move, i) => (
          <MoveEdit
            // biome-ignore lint/suspicious/noArrayIndexKey: the four move slots are fixed
            key={i}
            side={side}
            index={i}
            move={move}
            learns={legal?.learns}
            update={update}
          />
        ))}
      </div>

      <div className="editor-stats">
        <h3>Stats</h3>
        <div className="stat-grid">
          <span />
          <span className="stat-head">Base</span>
          <span className="stat-head stat-evs">EVs</span>
          <span className="stat-head">IVs</span>
          <span className="stat-head">Stage</span>
          <span className="stat-head stat-total">Total</span>
          {STAT_IDS.map((stat) => (
            <StatRow
              key={stat}
              stat={stat}
              base={base[stat]}
              ev={p.evs[stat]}
              iv={p.ivs[stat]}
              boost={p.boosts[stat]}
              total={stats[stat]}
              effect={effect(stat)}
              update={update}
            />
          ))}
        </div>
        <p className="ev-total" data-over={evTotal > 510 || undefined}>
          {evTotal} of 510 EVs used
        </p>
      </div>

      <Conditions side={side} conditions={props.conditions} onChange={props.onConditions} />
    </section>
  );
});
