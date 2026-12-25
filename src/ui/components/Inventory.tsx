import { lootComparison } from '../../engine/lootComparison';
import { useState, type ReactNode } from 'react';
import { baseDef } from '../../data/bases';
import { BENCH_UNBUILT, benchBuilt } from '../../engine/crafting';
import { gearVerdict } from '../../engine/gearVerdict';
import { equipReason } from '../../engine/equipment';
import { itemName } from '../../engine/items';
import { STASH_SORTS, type SortKey } from '../../engine/itemSort';
import { inGearSet } from '../../engine/loadouts';
import { evaluateLootFilter } from '../../engine/lootFilter';
import type { GameState, Item, Rarity } from '../../engine/types';
import { Tooltip } from './common';
import { VerdictMark } from './GearVerdict';
import { ItemIcon, ItemTip, pinItem } from './ItemView';

function slotLabel(item: Item): string {
  const slot = baseDef(item.baseId).slot;
  return slot === 'body' ? 'Body armour' : slot[0].toUpperCase() + slot.slice(1);
}

/** One item as a tile: icon, base name in its rarity colour (uniques keep their own name), slot and item level (or `figure` in its place). */
export function ItemTile({
  item,
  s,
  onClick,
  selected,
  marked,
  figure,
  compact,
  verdict,
}: {
  item: Item;
  s: GameState;
  onClick?: () => void;
  selected?: boolean;
  marked?: boolean;
  figure?: string | null;
  /** icon-only square, for the Inventory screen's dense grids */
  compact?: boolean;
  /** mark it better or worse than what's worn */
  verdict?: boolean;
}) {
  const locked = equipReason(s, item) !== null;
  const filtered = evaluateLootFilter(s, item);
  const name = item.rarity === 'unique' || baseDef(item.baseId).projectOnly ? itemName(item) : baseDef(item.baseId).name;
  const arrow = !locked && s.ground.includes(item) ? lootComparison(s,item) : null;
  return (
    <Tooltip content={<>{arrow && <div className="tip roll-breakdown">
      <b>{arrow.kind === 'alternative' ? 'Potential alternative' : 'Compared with equipped gear'}</b>
      {arrow.lines.map((line,i) => <div key={i}>{line}</div>)}
    </div>}<ItemTip item={item} state={s} /></>}>
      <button
        className={`item-tile rar-${item.rarity} ${compact ? 'compact' : ''} ${filtered.highlightColor ? 'loot-highlight' : ''} ${selected ? 'selected' : ''} ${marked ? 'marked' : ''} ${locked ? 'cant-equip' : ''}`}
        style={filtered.highlightColor ? { ['--loot-highlight' as string]: filtered.highlightColor } : undefined}
        aria-label={compact ? `${name}, ${slotLabel(item)}, item level ${item.ilvl}` : undefined}
        onClick={onClick}
        onContextMenu={(e) => {
          e.preventDefault();
          pinItem(item);
        }}
      >
        {arrow && <svg className={'roll-arrow ' + arrow.kind + ' ' + arrow.direction} viewBox="0 0 20 22" aria-label={arrow.lines.join(', ')}>
          <path d="M10 2L18 11H13V20H7V11H2Z" strokeWidth="2" stroke="currentColor" />
        </svg>}
        <span className="item-tile-icon">
          <ItemIcon item={item} size={compact ? 30 : 34} />
        </span>
        {verdict && <VerdictMark verdict={gearVerdict(s, item)} />}
        {inGearSet(s, item.uid) && <span className="item-tile-set" title="In a gear set: bulk salvage skips it">Set</span>}
        {compact ? (
          <span className="item-tile-corner num">{figure ?? item.ilvl}</span>
        ) : (
          <>
            <span className={`item-tile-name rarity-${item.rarity}`}>{name}</span>
            <span className="item-tile-meta">
              {slotLabel(item)} · {figure ?? `i${item.ilvl}`}
            </span>
          </>
        )}
      </button>
    </Tooltip>
  );
}

/**
 * Items as a grid of tiles. With `slots`, the grid always has that many cells (empty ones padded in),
 * so a page looks the same at 3 items as at 30 and never grows.
 */
export function ItemTiles({
  s,
  items,
  onClick,
  selected,
  marked,
  empty,
  slots,
  figure,
  compact,
  verdicts,
}: {
  s: GameState;
  items: Item[];
  onClick?: (item: Item) => void;
  selected?: (item: Item) => boolean;
  marked?: (item: Item) => boolean;
  empty?: ReactNode;
  slots?: number;
  figure?: (item: Item) => string | null;
  compact?: boolean;
  verdicts?: boolean;
}) {
  if (!items.length && !slots) return <div className="item-tiles-empty dim small">{empty ?? 'Nothing here.'}</div>;
  const pad = slots ? Math.max(0, slots - items.length) : 0;
  return (
    <div className={`item-tiles ${compact ? 'compact' : ''} ${slots ? `fixed slots-${slots}` : ''}`}>
      {items.map((item) => (
        <ItemTile key={item.uid} item={item} s={s} compact={compact} verdict={verdicts} selected={selected?.(item)} marked={marked?.(item)} figure={figure?.(item)} onClick={() => onClick?.(item)} />
      ))}
      {Array.from({ length: pad }, (_, i) => (
        <span key={`empty-${i}`} className={`item-tile empty ${compact ? 'compact' : ''}`} />
      ))}
    </div>
  );
}

/** The Stash screen's longer list of sorts, as a dropdown so it fits beside the page tabs. */
export function StashSort({ value, onChange }: { value: SortKey; onChange: (k: SortKey) => void }) {
  return (
    <select className="input sm" aria-label="Sort by" value={value} onChange={(e) => onChange(e.target.value as SortKey)}>
      {STASH_SORTS.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/**
 * For gear outside the bag card: pick a rarity and click it again to salvage it (uniques ask once more).
 * Like the bag card, it leaves runed gear and gear in a set alone.
 */
export function SalvageByRarity({ s, items, onSalvage }: { s: GameState; items: Item[]; onSalvage: (uids: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState<{ rarity: Rarity; clicks: number } | null>(null);
  const list = (r: Rarity) => items.filter((i) => i.rarity === r && !i.rune && !inGearSet(s, i.uid)).map((i) => i.uid);
  const done = () => {
    setArmed(null);
    setOpen(false);
  };
  const click = (r: Rarity) => {
    const clicks = armed?.rarity === r ? armed.clicks + 1 : 1;
    if (clicks < (r === 'unique' ? 3 : 2)) return setArmed({ rarity: r, clicks });
    onSalvage(list(r));
    done();
  };
  const label = (r: Rarity) => {
    const n = list(r).length;
    if (armed?.rarity !== r) return `All ${r} (${n})`;
    return armed.clicks === 2 ? 'Sure? Click to salvage' : `Salvage ${n} ${r}?`;
  };
  if (!open) {
    return (
      <button className="btn sm" disabled={!items.length || !benchBuilt(s)} title={benchBuilt(s) ? '' : BENCH_UNBUILT} onClick={() => setOpen(true)}>
        Salvage by rarity…
      </button>
    );
  }
  return (
    <>
      {(['normal', 'magic', 'rare', 'unique'] as Rarity[]).map((r) => (
        <button key={r} className={`btn sm salvage-rarity rar-${r} ${armed?.rarity === r ? 'armed' : ''}`} disabled={!list(r).length} onClick={() => click(r)}>
          {label(r)}
        </button>
      ))}
      <button className="btn sm ghost" onClick={done}>
        Cancel
      </button>
    </>
  );
}
