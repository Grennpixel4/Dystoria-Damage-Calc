import { Button, Popover, SegmentedControl, Select } from '@mantine/core';
import { useMemo, useState } from 'react';
import type { Matchup, PokemonState, SideKey, SideResult } from './engine';
import { EV_LIMIT, findEvs, type Goal } from './evs';
import type { Selection } from './session';

const NAMES = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const percent = (hp: number, maxHP: number) => Math.floor((hp * 1000) / maxHP) / 10;

interface Props {
  matchup: Matchup;
  results: [SideResult, SideResult];
  side: SideKey;
  /** The hit on show, which the finder starts from. */
  selected: Selection;
  onEvs: (evs: Partial<PokemonState['evs']>) => void;
}

function Finder({ matchup, results, side, selected, onEvs }: Props) {
  const [kind, setKind] = useState<Goal['kind']>(selected.side === side ? 'ko' : 'survive');
  const [picked, setPicked] = useState<number | undefined>(selected.index);
  const [hits, setHits] = useState(1);
  const from = kind === 'ko' ? side : side === 0 ? 1 : 0;
  const { moves } = results[from];
  const usable = moves.flatMap((m, i) => (m.max > 0 ? [i] : []));
  const strongest = usable.reduce(
    (best, i) => ((moves[i]?.max ?? 0) > (moves[best]?.max ?? 0) ? i : best),
    usable[0] ?? -1,
  );
  const move = picked !== undefined && usable.includes(picked) ? picked : strongest;
  const plan = useMemo(
    () => findEvs(matchup, side, { kind, move, hits }),
    [matchup, side, kind, move, hits],
  );
  const current = matchup.pokemon[side].evs;
  const changes = Object.entries(plan?.evs ?? {}) as [keyof typeof NAMES, number][];
  const same = changes.every(([stat, ev]) => current[stat] === ev);
  return (
    <div className="ev-finder">
      <SegmentedControl
        fullWidth
        aria-label="Goal"
        data={[
          { value: 'survive', label: 'Survive a hit' },
          { value: 'ko', label: 'Get a KO' },
        ]}
        value={kind}
        onChange={(v) => {
          setKind(v as Goal['kind']);
          setPicked(undefined);
        }}
      />
      {usable.length === 0 ? (
        <p>{matchup.pokemon[from].species} has no move that does damage here.</p>
      ) : (
        <>
          <Select
            label={`${matchup.pokemon[from].species}’s move`}
            data={usable.map((i) => ({ value: String(i), label: moves[i]?.move.name ?? '' }))}
            value={String(move)}
            allowDeselect={false}
            comboboxProps={{ withinPortal: false }}
            onChange={(v) => setPicked(Number(v))}
          />
          <SegmentedControl
            fullWidth
            size="xs"
            aria-label="Hits"
            data={[1, 2, 3].map((n) => ({
              value: String(n),
              label: n === 1 ? '1 hit' : `${n} hits`,
            }))}
            value={String(hits)}
            onChange={(v) => setHits(Number(v))}
          />
          <div className="ev-plan" aria-live="polite">
            {plan ? (
              <>
                <strong>
                  {changes.some(([, ev]) => ev > 0)
                    ? changes.map(([stat, ev]) => `${ev} ${NAMES[stat]}`).join(' / ')
                    : 'No EVs needed'}
                </strong>
                <span>
                  {percent(plan.range[0], plan.maxHP)}–{percent(plan.range[1], plan.maxHP)}% per hit
                </span>
                {plan.over > 0 && (
                  <span data-over>
                    {plan.over} EVs over the {EV_LIMIT} limit. Lower another stat first.
                  </span>
                )}
              </>
            ) : (
              <span>
                No amount of EVs {kind === 'ko' ? 'always gets this KO' : 'always survives this'}.
              </span>
            )}
          </div>
          <Button disabled={!plan || same || plan.over > 0} onClick={() => plan && onEvs(plan.evs)}>
            {plan && same ? 'Already set' : 'Use these EVs'}
          </Button>
          <p className="field-note">
            Fewest EVs that work on every roll, with the current nature, items and field.
          </p>
        </>
      )}
    </div>
  );
}

export function EvFinder(props: Props) {
  return (
    <Popover width={300} position="top-end" trapFocus returnFocus transitionProps={{ duration: 0 }}>
      <Popover.Target>
        <Button size="compact-sm" variant="default">
          Find EVs
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Finder {...props} />
      </Popover.Dropdown>
    </Popover>
  );
}
