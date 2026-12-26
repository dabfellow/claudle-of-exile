import { useState } from 'react';
import { baseDef, UNIQUES, type UniqueDef } from '../../data/bases';
import { uniqueDropsIn } from '../../data/uniqueList';
import type { GameState, Item, ItemSlotType } from '../../engine/types';
import { Tooltip } from './common';
import { ItemTile } from './Inventory';
import { openItemMenu } from './ItemMenu';
import { ItemIcon } from './ItemView';

/** The generator's section names, as players see them. */
export const SECTION_LABEL: Record<string, string> = { 'Maps only': 'Maps', 'Achievement rewards': 'Achievements', 'No drop source yet': 'Other' };

/** Where uniques are worn, in the order the shelves run. */
export const UNIQUE_SLOTS: { slot: ItemSlotType; label: string; art: string }[] = [
  { slot: 'weapon', label: 'Weapons', art: 'rusted_sword' },
  { slot: 'offhand', label: 'Off-hands', art: 'kite_shield' },
  { slot: 'helmet', label: 'Helmets', art: 'iron_hat' },
  { slot: 'body', label: 'Body armour', art: 'plate_vest' },
  { slot: 'gloves', label: 'Gloves', art: 'rawhide_gloves' },
  { slot: 'boots', label: 'Boots', art: 'leather_boots' },
  { slot: 'belt', label: 'Belts', art: 'heavy_belt' },
  { slot: 'amulet', label: 'Amulets', art: 'amber_amulet' },
  { slot: 'ring', label: 'Rings', art: 'iron_ring' },
];

/**
 * The Uniques tab: a fixed spot for every unique in the game, one shelf for each place you can wear one. A stashed unique
 * sits in its spot (with a count when there are copies); the rest are dimmed, with where they drop on hover.
 */
export function UniqueShelf({ s, onPick }: { s: GameState; onPick?: (item: Item) => void }) {
  const shelved = new Map<string, Item[]>();
  for (const i of s.storage.uniqueStash) if (i.uniqueId) shelved.set(i.uniqueId, [...(shelved.get(i.uniqueId) ?? []), i]);
  const carried = new Map<string, string>();
  for (const i of s.inventory) if (i.uniqueId) carried.set(i.uniqueId, 'In your inventory');
  for (const i of Object.values(s.equipment)) if (i?.uniqueId) carried.set(i.uniqueId, 'Worn by this character');
  const seen = new Set(s.account.uniquesSeen);
  const got = (u: UniqueDef) => seen.has(u.id) || shelved.has(u.id) || carried.has(u.id);
  const inSlot = (slot: ItemSlotType) => UNIQUES.filter((u) => baseDef(u.baseId).slot === slot);
  // open on the first shelf that holds something
  const [slot, setSlot] = useState<ItemSlotType>(() => UNIQUE_SLOTS.find((x) => inSlot(x.slot).some(got))?.slot ?? 'weapon');
  const shelf = inSlot(slot).sort((a, b) => Number(shelved.has(b.id)) - Number(shelved.has(a.id)) || Number(got(b)) - Number(got(a)) || baseDef(a.baseId).reqLevel - baseDef(b.baseId).reqLevel);
  return (
    <div>
      <div className="slot-row" role="group" aria-label="Where it is worn">
        {UNIQUE_SLOTS.map((x) => {
          const all = inSlot(x.slot);
          const here = all.filter((u) => shelved.has(u.id)).length;
          return (
            <button key={x.slot} type="button" aria-pressed={x.slot === slot} title={`${x.label}: ${all.filter(got).length} of ${all.length} found`} onClick={() => setSlot(x.slot)}>
              <ItemIcon item={{ baseId: x.art } as Item} size={36} />
              <b>{x.label}</b>
              <small className="num">{all.filter(got).length} / {all.length}</small>
              {here > 0 && <i className="num" title={`${here} in your stash`}>{here}</i>}
            </button>
          );
        })}
      </div>
      <div className="item-tiles unique-shelf">
        {shelf.map((u) => (
          <UniqueSpot key={u.id} s={s} u={u} items={shelved.get(u.id) ?? []} status={carried.get(u.id) ?? (seen.has(u.id) ? 'Found before' : 'Not found yet')} onPick={onPick} />
        ))}
      </div>
      <p className="slot-total" title="Every unique you stash lands in its own spot here, with no limit on room.">{UNIQUES.filter(got).length} of {UNIQUES.length} uniques found</p>
    </div>
  );
}

/** `known` lights the picture up without the item being here (the Codex remembers what you've found). */
export function UniqueSpot({ s, u, items = [], status, known, onPick }: { s: GameState; u: UniqueDef; items?: Item[]; status: string; known?: boolean; onPick?: (item: Item) => void }) {
  if (items.length) {
    return (
      <div className="unique-spot">
        <ItemTile item={items[0]} s={s} onClick={() => (onPick ? onPick(items[0]) : openItemMenu(items[0].uid))} />
        {items.length > 1 && (
          <span className="unique-spot-count num" title={`${items.length} copies: take one out to reach the next`}>
            ×{items.length}
          </span>
        )}
      </div>
    );
  }
  const base = baseDef(u.baseId);
  const drops = uniqueDropsIn(u);
  return (
    <Tooltip
      content={
        <div className="tip">
          <div className="tip-title rarity-unique">{u.name}</div>
          <div className="muted">{base.name}</div>
          <div className="dim small" style={{ fontStyle: 'italic' }}>
            {u.flavour}
          </div>
          <div className="small" style={{ marginTop: 4 }}>
            {drops.length ? `${drops.every((d) => d.endsWith('(Achievement)')) ? 'Reward for' : 'Found from'} ${drops.join(', ')}` : 'No source yet'}
          </div>
          <div className="dim small">{status}</div>
        </div>
      }
    >
      <div className={`item-tile rar-unique ${known ? 'unique-spot-known' : 'unique-spot-missing'}`}>
        <span className="item-tile-icon">
          <ItemIcon item={{ baseId: u.baseId, uniqueId: u.id } as Item} size={34} />
        </span>
        <span className="item-tile-name rarity-unique">{u.name}</span>
        {status !== 'Not found yet' && <span className="item-tile-meta">{status}</span>}
      </div>
    </Tooltip>
  );
}
