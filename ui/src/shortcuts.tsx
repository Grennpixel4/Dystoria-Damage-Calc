import { Checkbox, UnstyledButton } from '@mantine/core';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { SideKey } from './engine';
import { TEAM_SIZE } from './session';
import { loadKeysOn, saveKeysOn } from './storage';

/** Laid out like the page: Pokémon 1's moves under the left hand, Pokémon 2's under the right. */
const MOVE_KEYS = ['qwer', 'uiop'];

const HELP = [
  ['1', 'Choose Pokémon 1'],
  ['2', 'Choose Pokémon 2, or filter One vs All'],
  ['Q W E R', 'Show Pokémon 1’s moves'],
  ['U I O P', 'Show Pokémon 2’s moves'],
  ['Shift + a move key', 'Change that move'],
  ['Shift + 1–6', 'Switch your team'],
  ['Alt + 1–6', 'Switch the opponent’s team'],
  ['V', 'Paste sets or a PokéPaste link for Pokémon 1'],
  ['Shift + V', 'Paste sets or a PokéPaste link for Pokémon 2'],
  ['T', 'Terastallize Pokémon 1'],
  ['Shift + T', 'Terastallize Pokémon 2'],
  ['X', 'Critical hit for the shown move'],
  ['C', 'Copy the result'],
  ['S', 'Swap sides'],
  ['D', 'Singles or Doubles'],
  ['F', 'Choose the weather'],
  ['G', 'Choose the terrain'],
  ['A', 'One vs One or One vs All'],
  ['Esc', 'Leave a box, so these keys work again'],
  ['?', 'Show this list'],
];

export interface Actions {
  showMove: (side: SideKey, index: number) => void;
  switchTeam: (side: SideKey, index: number) => void;
  tera: (side: SideKey) => void;
  crit: () => void;
  swap: () => void;
  doubles: () => void;
  mode: () => void;
  /** Brings up a Pokémon's editor where only one is shown at a time. */
  edit: (side: SideKey) => void;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest('input:not([type=radio], [type=checkbox]), textarea, select, [role=slider]');

const focus = (id: string) => document.getElementById(id)?.focus();
const click = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();

export function Shortcuts(actions: Actions) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [on, setOn] = useState(loadKeysOn);
  useEffect(() => {
    saveKeysOn(on);
    document.documentElement.dataset.keys = on ? 'on' : 'off';
  }, [on]);
  const run = (e: KeyboardEvent): boolean => {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (digit && (e.shiftKey || e.altKey)) {
      if (Number(digit) > TEAM_SIZE) return false;
      actions.switchTeam(e.altKey ? 1 : 0, Number(digit) - 1);
      return true;
    }
    if (e.altKey) return false;
    if (digit === '1' || digit === '2') {
      const side = (Number(digit) - 1) as SideKey;
      actions.edit(side);
      focus(`species-${side}`);
      return true;
    }
    const key = e.key.toLowerCase();
    const second: SideKey = e.shiftKey ? 1 : 0;
    const side = MOVE_KEYS.findIndex((keys) => keys.includes(key)) as SideKey | -1;
    if (side !== -1) {
      const index = (MOVE_KEYS[side] as string).indexOf(key);
      if (e.shiftKey) {
        actions.edit(side);
        focus(`move-${side}-${index}`);
      } else actions.showMove(side, index);
      return true;
    }
    const simple: Record<string, () => void> = {
      '?': () => dialog.current?.showModal(),
      v: () => click(`[data-paste="${second}"]`),
      t: () => actions.tera(second),
      x: actions.crit,
      c: () => click('.verdict-text'),
      s: actions.swap,
      d: actions.doubles,
      f: () => focus('weather'),
      g: () => focus('terrain'),
      a: actions.mode,
    };
    simple[key]?.();
    return key in simple;
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!on || e.ctrlKey || e.metaKey || e.repeat || dialog.current?.open) return;
    if (isTyping(e.target)) {
      if (e.key === 'Escape' && e.target instanceof HTMLInputElement) e.target.blur();
      return;
    }
    if (run(e)) e.preventDefault();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);
  return (
    <>
      <UnstyledButton className="top-link keys" onClick={() => dialog.current?.showModal()}>
        Keys <kbd>?</kbd>
      </UnstyledButton>
      <dialog ref={dialog} className="help" aria-labelledby="help-title">
        <form method="dialog">
          <h2 id="help-title">Keyboard shortcuts</h2>
          <button type="submit" className="top-link">
            Close
          </button>
        </form>
        <Checkbox
          label="Use keyboard shortcuts"
          checked={on}
          onChange={(e) => setOn(e.currentTarget.checked)}
        />
        <dl>
          {HELP.map(([keys, action]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </>
  );
}
