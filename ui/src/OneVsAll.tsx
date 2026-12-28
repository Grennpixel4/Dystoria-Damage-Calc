import { Select, TextInput, UnstyledButton } from '@mantine/core';
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { type FieldState, NO_MOVE, type PokemonState } from './engine';
import { Sprite, TypeIcon } from './icons';
import {
  ALL_FORMATS,
  comparer,
  formats,
  type Hit,
  IMPORTED,
  importedOpponents,
  inFormat,
  type Opponent,
  opponents,
  type Row,
} from './scan';
import { matcher } from './search';

const ROW = 56;
const SLICE_MS = 8;
const EDIT_PAUSE_MS = 120;

/** Compares in short slices between frames, so typing and scrolling stay smooth. */
function useScan(me: PokemonState, field: FieldState, list: Opponent[]) {
  const [scan, setScan] = useState<{ list?: Opponent[]; rows: Row[]; done: boolean }>({
    rows: [],
    done: false,
  });
  const finished = useRef<unknown[]>([]);
  const shown = useRef<Opponent[]>(undefined);
  useEffect(() => {
    // By value: opening an opponent with its own weather and coming back makes an equal field.
    const inputs = [me, JSON.stringify(field), list];
    if (inputs.every((v, i) => v === finished.current[i])) return;
    const fresh = shown.current !== list;
    const rows: Row[] = [];
    // Messages resume right after input and painting; timers add 4 ms to every slice.
    const next = new MessageChannel();
    let painted = performance.now();
    let compare: ReturnType<typeof comparer>;
    const step = () => {
      compare ??= comparer(me, field);
      const end = performance.now() + SLICE_MS;
      while (rows.length < list.length && performance.now() < end) {
        rows.push(compare(list[rows.length] as Opponent));
      }
      if (rows.length === list.length) {
        finished.current = inputs;
        shown.current = list;
        setScan({ list, rows, done: true });
        return;
      }
      // After an edit the old rows stay up until the new ones are complete.
      if (fresh && performance.now() - painted > 200) {
        painted = performance.now();
        setScan({ list, rows: rows.slice(), done: false });
      }
      next.port2.postMessage(0);
    };
    setScan((s) => ({ ...s, done: false }));
    next.port1.onmessage = step;
    const timer = window.setTimeout(step, fresh ? 0 : EDIT_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      next.port1.close();
    };
  }, [me, field, list]);
  return { rows: scan.list === list ? scan.rows : [], done: scan.done && scan.list === list };
}

const shortKo = (text: string) => text.replace('guaranteed ', '').replace(' chance to', '');

function HitCell({ hit, none }: { hit?: Hit; none: string }) {
  if (!hit) return <span className="hit hit-none">{none}</span>;
  return (
    <span className="hit" data-ko={hit.min >= 100 || undefined}>
      <strong>
        {hit.min}–{hit.max}%
      </strong>
      <small>
        <TypeIcon type={hit.type} />
        {hit.move}
        <span className="hit-ko">{shortKo(hit.ko())}</span>
      </small>
    </span>
  );
}

const RowView = memo(function RowView(props: {
  row: Row;
  position: number;
  total: number;
  onOpen: (row: Row) => void;
}) {
  const { row, position } = props;
  const { species, set } = row.opponent.pokemon;
  return (
    <li
      style={{ transform: `translateY(${position * ROW}px)` }}
      aria-posinset={position + 1}
      aria-setsize={props.total}
    >
      <UnstyledButton className="row" onClick={() => props.onOpen(row)}>
        <Sprite name={species} className="row-sprite" />
        <span className="row-name">
          <strong>{species}</strong>
          <small>{set}</small>
        </span>
        <HitCell hit={row.deal} none="No damage" />
        <HitCell
          hit={row.take}
          none={
            row.opponent.pokemon.moves.every((m) => m.name === NO_MOVE) ? 'No moves' : 'No damage'
          }
        />
        <span className="row-speed">
          {row.speed > 0 ? 'Faster' : row.speed < 0 ? 'Slower' : 'Tie'}
        </span>
      </UnstyledButton>
    </li>
  );
});

function RowList({ rows, onOpen }: { rows: Row[]; onOpen: (row: Row) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 800 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setView({ top: el.scrollTop, height: el.clientHeight });
    const observer = new ResizeObserver(read);
    observer.observe(el);
    el.addEventListener('scroll', read, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', read);
    };
  }, []);
  const from = Math.max(0, Math.floor(view.top / ROW) - 4);
  const to = Math.min(rows.length, Math.ceil((view.top + view.height) / ROW) + 4);
  return (
    <div className="rows" ref={box}>
      <ul style={{ height: rows.length * ROW }}>
        {rows.slice(from, to).map((row, i) => (
          <RowView
            key={row.opponent.label}
            row={row}
            position={from + i}
            total={rows.length}
            onOpen={onOpen}
          />
        ))}
      </ul>
    </div>
  );
}

type SortKey = 'deal' | 'take';

export const OneVsAll = memo(function OneVsAll(props: {
  me: PokemonState;
  field: FieldState;
  imported: PokemonState[];
  onOpen: (row: Row) => void;
}) {
  const { me, field, imported } = props;
  const [chosen, setFormat] = useState(ALL_FORMATS);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: 'deal', down: true });
  const format = chosen === IMPORTED && !imported.length ? ALL_FORMATS : chosen;
  const saved = useMemo(() => opponents().filter((o) => inFormat(o, format)), [format]);
  const mine = useMemo(() => importedOpponents(imported), [imported]);
  const list = format === IMPORTED ? mine : saved;
  const { rows, done } = useScan(me, field, list);
  const search = useDeferredValue(query);
  const sorted = useMemo(() => {
    const value = (r: Row) => r[sort.key]?.max ?? 0;
    return rows.slice().sort((a, b) => (sort.down ? value(b) - value(a) : value(a) - value(b)));
  }, [rows, sort]);
  const visible = useMemo(() => {
    const matches = matcher(search);
    return sorted.filter((r) => matches(r.opponent.label));
  }, [sorted, search]);
  const sortButton = (key: SortKey, label: string) => (
    <UnstyledButton
      className="sort"
      aria-pressed={sort.key === key}
      onClick={() => setSort((s) => ({ key, down: s.key === key ? !s.down : true }))}
    >
      {label}
      <span aria-hidden>{sort.key === key ? (sort.down ? ' ↓' : ' ↑') : ''}</span>
    </UnstyledButton>
  );
  return (
    <section className="all" aria-label="One vs All results">
      <div className="all-top">
        <h2>{me.species} vs. All</h2>
        <p aria-live="polite">
          {done
            ? `${visible.length.toLocaleString()} ${visible.length === 1 ? 'set' : 'sets'}`
            : 'Calculating…'}{' '}
          · all at Lv. {me.level}
        </p>
      </div>
      <div className="all-filters">
        <TextInput
          id="species-1"
          aria-label="Filter by Pokémon or set"
          placeholder="Filter by Pokémon or set"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        <Select
          aria-label="Format"
          searchable
          data={imported.length ? [IMPORTED, ...formats()] : formats()}
          value={format}
          allowDeselect={false}
          onChange={(v) => v && setFormat(v)}
        />
      </div>
      <div className="row row-head">
        <span />
        <span className="row-name">Opponent</span>
        {sortButton('deal', 'You deal')}
        {sortButton('take', 'You take')}
        <span className="row-speed">You are</span>
      </div>
      {done && visible.length === 0 ? (
        <p className="all-empty">No sets match. Clear the filter or choose another format.</p>
      ) : (
        <RowList
          key={`${format}|${search}|${sort.key}|${sort.down}`}
          rows={visible}
          onOpen={props.onOpen}
        />
      )}
    </section>
  );
});
