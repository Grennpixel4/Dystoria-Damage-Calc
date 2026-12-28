import { Chip, CopyButton, SegmentedControl, Select, Tooltip, UnstyledButton } from '@mantine/core';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  type FieldState,
  getSpecies,
  hpLeft,
  type MoveResult,
  NO_MOVE,
  type PokemonState,
  type SideKey,
  type SideResult,
  type TypeName,
} from './engine';
import { formsOf } from './forms';
import { Sprite, spriteUrl, TypeIcon, TypeTag } from './icons';
import type { NamedTeam } from './imports';
import type { Modifier } from './modifiers';
import { type Selection, TEAM_SIZE, type Team } from './session';
import { TYPE_COLORS } from './theme';

interface Props {
  pokemon: [PokemonState, PokemonState];
  results: [SideResult, SideResult];
  selected: Selection;
  onSelect: (selection: Selection) => void;
  teams: [Team, Team];
  onSwitch: (side: SideKey, index: number) => void;
  onForm: (side: SideKey, species: string) => void;
  onEdit: (side: SideKey) => void;
  savedTeams: NamedTeam[];
  onTeam: (side: SideKey, name: string) => void;
  teamOptions: (side: SideKey) => ReactNode;
  /** Damage of the selected hit as a crit, when shown and different. */
  crit?: [number, number];
  showCrit: boolean;
  onShowCrit: (on: boolean) => void;
  pasteTeam: (side: SideKey) => ReactNode;
  field: FieldState;
  /** What changed the selected hit. */
  modifiers: Modifier[];
}

const typesOf = (p: PokemonState): TypeName[] =>
  p.tera && p.teraType !== 'Stellar' ? [p.teraType] : getSpecies(p.species).types;

/** Solid: HP it keeps on any roll. Dim: only on lower rolls. Violet: only without a crit. */
function HpBar(props: {
  maxHP: number;
  percent: number;
  hit?: MoveResult;
  crit?: [number, number];
}) {
  const { maxHP, percent, hit, crit } = props;
  const width = (hp: number) => ({ width: `${(hp * 100) / maxHP}%` });
  const [low, high] = hpLeft(maxHP, percent, hit?.range);
  const [critLow] = hpLeft(maxHP, percent, crit ?? hit?.range);
  const tone = low * 2 > maxHP ? 'high' : low * 5 > maxHP ? 'mid' : 'low';
  return (
    <div className="hp" data-tone={tone}>
      <div className="hp-lost" style={{ width: `${percent}%` }} />
      <div className="hp-maybe" style={width(high)} />
      <div className="hp-crit" style={width(low)} />
      <div className="hp-left" style={width(critLow)} />
    </div>
  );
}

function hpText(maxHP: number, percent: number, hit?: Pick<MoveResult, 'range'>) {
  const [low, high] = hpLeft(maxHP, percent, hit?.range);
  return low === high ? String(low) : `${low}–${high}`;
}

function damageLabel({ move, min, max, category }: MoveResult) {
  if (move.name === NO_MOVE) return '';
  if (max > 0) return `${min}–${max}%`;
  return category === 'Status' ? 'Status' : 'No damage';
}

function MoveRow(props: { result: MoveResult; active: boolean; onClick: () => void }) {
  const { result } = props;
  return (
    <UnstyledButton
      className="move-row"
      aria-pressed={props.active}
      disabled={result.move.name === NO_MOVE}
      onClick={props.onClick}
      style={{ '--type': TYPE_COLORS[result.type] } as React.CSSProperties}
    >
      <span className="move-name">
        {result.move.name === NO_MOVE ? (
          '—'
        ) : (
          <>
            <TypeIcon type={result.type} />
            {result.move.name}
          </>
        )}
      </span>
      <span className="move-bar">
        <span style={{ width: `${Math.min(100, result.max)}%` }} />
      </span>
      <span className="move-damage">{damageLabel(result)}</span>
    </UnstyledButton>
  );
}

export function TeamStrip(props: { team: Team; onSwitch: (index: number) => void }) {
  const names = props.team.members.map((m) => m.species).join('|');
  // Fetch the large sprites up front so a switch shows them at once.
  useEffect(() => {
    for (const name of names.split('|').filter(Boolean)) new Image().src = spriteUrl(name, true);
  }, [names]);
  return (
    <div className="team">
      {props.team.members.map((m, index) => (
        <UnstyledButton
          // biome-ignore lint/suspicious/noArrayIndexKey: a team may hold the same species twice
          key={index}
          aria-label={`Switch to ${m.species}`}
          aria-pressed={index === props.team.active}
          title={m.species}
          onClick={() => props.onSwitch(index)}
        >
          <Sprite name={m.species} />
        </UnstyledButton>
      ))}
      {/* Empty slots keep both sides the same height. */}
      {Array.from({ length: TEAM_SIZE - props.team.members.length }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: empty slots are all alike
        <span key={`empty-${i}`} />
      ))}
    </div>
  );
}

export function FormSwitch(props: { pokemon: PokemonState; onForm: (species: string) => void }) {
  const { pokemon } = props;
  const forms = formsOf(pokemon);
  if (!forms.length) return null;
  return (
    <SegmentedControl
      className="forms"
      size="xs"
      aria-label="Form"
      data={forms.map((f) => ({ value: f.species, label: f.label }))}
      value={pokemon.species}
      onChange={props.onForm}
    />
  );
}

function Fighter(props: Props & { side: SideKey }) {
  const { side, selected, savedTeams } = props;
  const owner = side === 0 ? 'Your team' : 'Enemy team';
  const loaded = props.teams.some((t) => t.members.length > 0);
  const pokemon = props.pokemon[side];
  const result = props.results[side];
  const hit =
    selected.side === side ? undefined : props.results[selected.side].moves[selected.index];
  return (
    <section className="fighter" data-side={side} aria-label={`Pokémon ${side + 1}`}>
      {(loaded || savedTeams.length > 0) && (
        <div className="team-box">
          <div className="team-head">
            <span>{owner}</span>
            {/* One saved team is still worth offering to a side that does not have it. */}
            {savedTeams.length > 0 && (
              <div className="team-pick">
                <Select
                  size="xs"
                  aria-label={owner}
                  placeholder="Choose a team"
                  data={savedTeams.map((t) => t.name)}
                  value={props.teams[side].name ?? null}
                  allowDeselect={false}
                  comboboxProps={{ width: 260, position: 'bottom-start' }}
                  onChange={(name) => name && props.onTeam(side, name)}
                />
                {props.teamOptions(side)}
              </div>
            )}
            {props.pasteTeam(side)}
          </div>
          {loaded && (
            <TeamStrip team={props.teams[side]} onSwitch={(index) => props.onSwitch(side, index)} />
          )}
        </div>
      )}
      <div className="fighter-art">
        <Sprite name={pokemon.species} animated className="fighter-sprite" />
        <FormSwitch pokemon={pokemon} onForm={(species) => props.onForm(side, species)} />
      </div>
      <div className="fighter-hud">
        <div className="fighter-name">
          <h2
            title={pokemon.species}
            style={{ '--length': pokemon.species.length } as CSSProperties}
          >
            {pokemon.species}
          </h2>
          <span>Lv. {pokemon.level}</span>
        </div>
        <div className="fighter-types">
          {typesOf(pokemon).map((t) => (
            <TypeTag key={t} type={t} tera={pokemon.tera} />
          ))}
        </div>
        <HpBar
          maxHP={result.maxHP}
          percent={pokemon.hpPercent}
          hit={hit}
          crit={hit && props.crit}
        />
        <div className="fighter-foot">
          <UnstyledButton className="more fighter-edit" onClick={() => props.onEdit(side)}>
            Edit
          </UnstyledButton>
          <span className="fighter-hp">
            {hpText(result.maxHP, pokemon.hpPercent, hit)} / {result.maxHP} HP
            {hit && hit.max > 0 && ' left'}
          </span>
        </div>
      </div>
      <div className="moves">
        {result.moves.map((m, index) => (
          <MoveRow
            // biome-ignore lint/suspicious/noArrayIndexKey: the four move slots are fixed
            key={index}
            result={m}
            active={selected.side === side && selected.index === index}
            onClick={() => props.onSelect({ side, index })}
          />
        ))}
      </div>
    </section>
  );
}

/** Stays on screen while the stage is scrolled away, so edits always show their effect. */
function ResultBar(props: Props) {
  const { selected, results, pokemon } = props;
  const hit = results[selected.side].moves[selected.index] as MoveResult;
  const target = selected.side === 0 ? 1 : 0;
  const moves = (side: SideKey) => (
    <div className="bar-moves">
      {results[side].moves.map((m, index) => (
        <MoveRow
          // biome-ignore lint/suspicious/noArrayIndexKey: the four move slots are fixed
          key={index}
          result={m}
          active={selected.side === side && selected.index === index}
          onClick={() => props.onSelect({ side, index })}
        />
      ))}
    </div>
  );
  return (
    <section className="bar" aria-label="Current result">
      {moves(0)}
      <div className="bar-result">
        <div className="bar-line">
          <strong>{hit.max > 0 ? `${hit.min}–${hit.max}%` : 'No damage'}</strong>
          <span>{hit.ko}</span>
        </div>
        <HpBar
          maxHP={results[target].maxHP}
          percent={pokemon[target].hpPercent}
          hit={hit}
          crit={props.crit}
        />
        <div className="bar-line">
          <span>
            {pokemon[selected.side].species}:{' '}
            {hit.move.name === NO_MOVE ? 'no move' : hit.move.name}
          </span>
          <span>
            {pokemon[target].species}:{' '}
            {hpText(results[target].maxHP, pokemon[target].hpPercent, hit)} HP left
          </span>
        </div>
      </div>
      {moves(1)}
    </section>
  );
}

export function Stage(props: Props) {
  const { pokemon, results, selected } = props;
  const verdict = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!verdict.current) return;
    const observer = new IntersectionObserver(([e]) => setAway(!e?.isIntersecting));
    observer.observe(verdict.current);
    return () => observer.disconnect();
  }, []);
  const hit = results[selected.side].moves[selected.index] as MoveResult;
  const target = selected.side === 0 ? 1 : 0;
  const { maxHP } = results[target];
  const [a, b] = results.map((r) => r.speed) as [number, number];
  const order = a === b ? 'Speed tie' : `${pokemon[a > b ? 0 : 1].species} moves first`;
  const [left, right] = pokemon.map(typesOf) as [TypeName[], TypeName[]];
  // Two Pokémon of the same type still need two colors for the split to show.
  const other = right.find((t) => t !== left[0]);
  const colors = [
    TYPE_COLORS[left[0] ?? '???'],
    other
      ? TYPE_COLORS[other]
      : `color-mix(in oklab, ${TYPE_COLORS[left[0] ?? '???']} 55%, #0d0c0f)`,
  ];
  return (
    <>
      {away && <ResultBar {...props} />}
      <div
        className="stage"
        data-weather={props.field.weather}
        data-terrain={props.field.terrain}
        style={{ '--left': colors[0], '--right': colors[1] } as React.CSSProperties}
      >
        <div className="stage-edge" />
        <div className="stage-weather" />
        <div className="stage-terrain" />
        <Fighter {...props} side={0} />
        <section ref={verdict} className="verdict" aria-live="polite" aria-label="Damage result">
          <div className="verdict-move">
            <TypeTag type={hit.type} />
            <span>{hit.move.name === NO_MOVE ? 'No move' : hit.move.name}</span>
          </div>
          <div className="verdict-damage">
            {hit.max > 0 ? (
              <>
                {hit.min}
                <i>–</i>
                {hit.max}
                <small>%</small>
              </>
            ) : (
              'No damage'
            )}
          </div>
          {hit.ko && <div className="verdict-ko">{hit.ko}</div>}
          {props.modifiers.length > 0 && (
            <ul className="modifiers" aria-label="What changed this hit">
              {props.modifiers.map(({ label, factor, helps }, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: both Pokémon may hold the same item
                <li key={i} data-helps={helps}>
                  {label}
                  {factor !== undefined && <b>×{factor}</b>}
                </li>
              ))}
            </ul>
          )}
          <CopyButton value={hit.text}>
            {({ copied, copy }) => (
              <Tooltip label={copied ? 'Copied' : 'Copy this line'} opened={copied || undefined}>
                <UnstyledButton className="verdict-text" onClick={copy}>
                  {hit.text}
                </UnstyledButton>
              </Tooltip>
            )}
          </CopyButton>
          <Chip
            className="verdict-crit"
            size="xs"
            icon={null}
            aria-label="Show crits on the HP bar"
            checked={props.showCrit}
            onChange={props.onShowCrit}
          >
            {!props.showCrit
              ? 'Show crits on the HP bar'
              : props.crit
                ? `Crit ${props.crit.map((hp) => Math.floor((hp * 1000) / maxHP) / 10).join('–')}%, ${hpText(maxHP, pokemon[target].hpPercent, { range: props.crit })} HP left`
                : 'Crit: no change for this move'}
          </Chip>
          {hit.max > 0 && (
            <details className="verdict-rolls">
              <summary>Damage rolls</summary>
              <p>{hit.rolls}</p>
            </details>
          )}
          <div className="verdict-speed">
            {order}{' '}
            <span>
              ({a} vs. {b} Speed)
            </span>
          </div>
        </section>
        <Fighter {...props} side={1} />
      </div>
    </>
  );
}
