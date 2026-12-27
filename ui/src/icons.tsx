import { toID } from '@smogon/calc';
import { useState } from 'react';
import assets from './assets.json';
import type { TypeName } from './engine';
import { TYPE_COLORS } from './theme';

const DYSTORIA = 'https://sprites.dystorialab.org/sprites';
const SHOWDOWN = 'https://play.pokemonshowdown.com/sprites';
const species: Record<string, string> = assets.species;
const items: Record<string, number> = assets.items;

export function spriteUrl(name: string, animated: boolean) {
  const file = species[toID(name)] ?? `ps/${toID(name)}`;
  if (file.startsWith('ps/')) {
    return `${SHOWDOWN}/${animated ? 'ani' : 'gen5'}/${file.slice(3)}.${animated ? 'gif' : 'png'}`;
  }
  return `${DYSTORIA}/${animated ? 'ani' : 'img'}/${file}.${animated ? 'gif' : 'png'}`;
}

export function Sprite(props: { name: string; animated?: boolean; className?: string }) {
  const url = spriteUrl(props.name, !!props.animated);
  const [failed, setFailed] = useState('');
  return (
    <img
      className={props.className}
      src={failed === url ? '/logo.png' : url}
      data-missing={failed === url || undefined}
      alt=""
      loading={props.animated ? 'eager' : 'lazy'}
      onError={() => setFailed(url)}
    />
  );
}

export function ItemIcon({ name }: { name: string }) {
  const num = items[toID(name)] ?? 0;
  return (
    <span
      className="item-icon"
      style={{
        backgroundImage: `url(${SHOWDOWN}/itemicons-sheet.png)`,
        backgroundPosition: `-${(num % 16) * 24}px -${Math.floor(num / 16) * 24}px`,
      }}
    />
  );
}

const typeIcons = import.meta.glob<string>('./types/*.svg', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** Decorative: every use sits beside a move or type name. */
export function TypeIcon({ type }: { type: TypeName }) {
  const src = typeIcons[`./types/${type.toLowerCase()}.svg`];
  if (!src) return <span className="type-icon" style={{ background: TYPE_COLORS[type] }} />;
  return <img className="type-icon" src={src} alt="" />;
}

export function TypeTag({ type, tera }: { type: TypeName; tera?: boolean }) {
  return (
    <span className="type-tag" style={{ background: TYPE_COLORS[type] }}>
      <TypeIcon type={type} />
      {tera ? `Tera ${type}` : type}
    </span>
  );
}
