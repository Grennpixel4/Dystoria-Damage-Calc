import { CopyButton, Tooltip, UnstyledButton } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import {
  type FieldState,
  getSpecies,
  type MoveResult,
  NO_MOVE,
  type PokemonState,
  type SideKey,
  type SideResult,
  type TypeName,
} from './engine';
import { Sprite, spriteUrl, TypeIcon, TypeTag } from './icons';
import type { Modifier } from './modifiers';
import type { Selection, Team } from './session';
import { TYPE_COLORS } from './theme';

interface Props {
  pokemon: [PokemonState, PokemonState];
  results: [SideResult, SideResult];
  selected: Selection;
  onSelect: (selection: Selection) => void;
  teams: [Team, Team];
  onSwitch: (side: SideKey, index: number) => void;
  field: FieldState;
  /** What changed the selected hit. */
  modifiers: Modifier[];
}

const typesOf = (p: PokemonState): TypeName[] =>
  p.tera && p.teraType !== 'Stellar' ? [p.teraType] : getSpecies(p.species).types;

function HpBar({ hp, hit }: { hp: number; hit?: MoveResult }) {
  const left = hit ? Math.max(0, hp - hit.max) : hp;
  const maybe = hit ? Math.max(0, hp - hit.min) - left : 0;
  const tone = left > 50 ? 'high' : left > 20 ? 'mid' : 'low';
  return (
    <div className="hp" data-tone={tone}>
      <div className="hp-lost" style={{ width: `${hp}%` }} />
      <div className="hp-maybe" style={{ left: `${left}%`, width: `${maybe}%` }} />
      <div className="hp-left" style={{ width: `${left}%` }} />
    </div>
  );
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
    for (const name of names.split('|')) new Image().src = spriteUrl(name, true);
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
    </div>
  );
}

function Fighter(props: Props & { side: SideKey }) {
  const { side, selected } = props;
  const pokemon = props.pokemon[side];
  const result = props.results[side];
  const hit =
    selected.side === side ? undefined : props.results[selected.side].moves[selected.index];
  return (
    <section className="fighter" data-side={side} aria-label={`Pokémon ${side + 1}`}>
      <div className="fighter-art">
        <Sprite name={pokemon.species} animated className="fighter-sprite" />
      </div>
      <div className="fighter-hud">
        <div className="fighter-name">
          <h2>{pokemon.species}</h2>
          <span>Lv. {pokemon.level}</span>
        </div>
        <div className="fighter-types">
          {typesOf(pokemon).map((t) => (
            <TypeTag key={t} type={t} tera={pokemon.tera} />
          ))}
        </div>
        <HpBar hp={pokemon.hpPercent} hit={hit} />
        <div className="fighter-hp">
          {Math.floor((result.maxHP * pokemon.hpPercent) / 100)} / {result.maxHP} HP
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
      {props.teams[side].members.length > 0 && (
        <TeamStrip team={props.teams[side]} onSwitch={(index) => props.onSwitch(side, index)} />
      )}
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
        <HpBar hp={pokemon[target].hpPercent} hit={hit} />
        <div className="bar-line">
          <span>
            {pokemon[selected.side].species}:{' '}
            {hit.move.name === NO_MOVE ? 'no move' : hit.move.name}
          </span>
          <span>{pokemon[target].species}</span>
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
