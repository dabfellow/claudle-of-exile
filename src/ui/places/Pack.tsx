import { useState, type ReactNode } from 'react';
import { baseDef } from '../../data/bases';
import { BENCH_UNBUILT, benchBuilt, salvage } from '../../engine/crafting';
import { gearVerdict } from '../../engine/gearVerdict';
import { sortFigure, sortItems, type SortKey } from '../../engine/itemSort';
import { inGearSet } from '../../engine/loadouts';
import { bagCap } from '../../engine/storage';
import type { GameState, Item, Rarity } from '../../engine/types';
import { game } from '../../game';
import { Icon } from '../components/Icon';
import { ItemTiles, StashSort } from '../components/Inventory';

type Shelf = 'all' | 'better' | 'weapon' | 'armour' | 'jewellery';

const JEWELLERY = new Set(['ring', 'amulet', 'belt']);
const onShelf = (s: GameState, item: Item, shelf: Shelf): boolean => {
  const slot = baseDef(item.baseId).slot;
  if (shelf === 'better') return gearVerdict(s, item)?.kind === 'better';
  if (shelf === 'weapon') return slot === 'weapon' || slot === 'offhand';
  if (shelf === 'jewellery') return JEWELLERY.has(slot);
  return shelf === 'all' || (slot !== 'weapon' && slot !== 'offhand' && !JEWELLERY.has(slot));
};

const SHELVES: { id: Shelf; label: string; icon: string }[] = [
  { id: 'all', label: 'Everything', icon: 'stash' },
  { id: 'better', label: 'Upgrades', icon: 'up' },
  { id: 'weapon', label: 'Weapons and shields', icon: 'weapon' },
  { id: 'armour', label: 'Armour', icon: 'body' },
  { id: 'jewellery', label: 'Rings, amulets and belts', icon: 'ring' },
];

const RARITIES: Rarity[] = ['normal', 'magic', 'rare', 'unique'];

/** What you're carrying: big item pictures first, marked where they beat what you wear, with the tools along the bottom. */
export function Pack({ s, onPick, selected, actions, short }: { short?: boolean; s: GameState; onPick: (item: Item) => void; selected: number | null; actions?: ReactNode }) {
  const items = s.inventory;
  const cap = bagCap(s);
  const [sort, setSort] = useState<SortKey>('recent');
  const [shelf, setShelf] = useState<Shelf>('all');
  const [salvaging, setSalvaging] = useState(false);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  /** clicks so far on a rarity button: 1 selects them all, the next salvages (uniques ask once more) */
  const [armed, setArmed] = useState<{ rarity: Rarity; clicks: number } | null>(null);
  const [sure, setSure] = useState(false);
  const shown = sortItems(items.filter((i) => onShelf(s, i, shelf)), sort, s);
  const markedUniques = items.some((i) => marked.has(i.uid) && i.rarity === 'unique');

  const done = () => {
    setMarked(new Set());
    setArmed(null);
    setSure(false);
    setSalvaging(false);
  };
  const salvageNow = (uids: number[]) => {
    game.act((st, ctx) => salvage(st, ctx, uids));
    done();
  };
  // a rune or a gear set is a deliberate choice, so bulk salvage leaves that gear alone; click it to salvage it
  const bulk = (r: Rarity) => shown.filter((i) => i.rarity === r && !i.rune && !inGearSet(s, i.uid)).map((i) => i.uid);
  const clickRarity = (r: Rarity) => {
    const list = bulk(r);
    const clicks = armed?.rarity === r ? armed.clicks + 1 : 1;
    if (clicks === 1) {
      setMarked(new Set(list));
      setArmed({ rarity: r, clicks });
      setSure(false);
    } else if (r === 'unique' && clicks === 2) setArmed({ rarity: r, clicks });
    else salvageNow(list);
  };
  const rarityLabel = (r: Rarity) => {
    const n = bulk(r).length;
    if (armed?.rarity !== r) return `All ${r} (${n})`;
    if (r === 'unique') return armed.clicks === 1 ? `Salvage ${n} unique?` : 'Sure? Click to salvage';
    return `Salvage ${n} ${r}`;
  };
  const click = (item: Item) => {
    if (!salvaging) return onPick(item);
    const next = new Set(marked);
    if (next.has(item.uid)) next.delete(item.uid);
    else next.add(item.uid);
    setMarked(next);
    setArmed(null);
    setSure(false);
  };

  return (
    <section className={`bag ${salvaging ? 'salvaging' : ''}`} aria-label="Bag">
      <header className="bag-head">
        <h2>Bag</h2>
        <span className={`bag-room num ${items.length >= cap ? 'bad' : ''}`} title="Carried / room">
          <i style={{ width: `${Math.min(100, (items.length / cap) * 100)}%` }} />
          <b>{items.length}/{cap}</b>
        </span>
        <span className="grow" />
        <div className="bag-shelves" role="group" aria-label="Show">
          {SHELVES.map((x) => {
            const n = x.id === 'all' ? items.length : items.filter((i) => onShelf(s, i, x.id)).length;
            return (
              <button key={x.id} type="button" className={`${x.id} ${shelf === x.id ? 'on' : ''}`} aria-pressed={shelf === x.id} title={`${x.label} (${n})`} aria-label={`${x.label} (${n})`} onClick={() => { setShelf(x.id); setMarked(new Set()); setArmed(null); setSure(false); }}>
                {x.id === 'better' ? <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden><path fill="currentColor" d="M10 2 18 11H13V18H7V11H2Z" /></svg> : <Icon name={x.icon} size={16} />}
                {x.id === 'better' && n > 0 && <b>{n}</b>}
              </button>
            );
          })}
        </div>
      </header>
      <ItemTiles
        s={s}
        items={shown}
        slots={shelf === 'all' ? Math.max(items.length, Math.min(cap, Math.max(window.innerWidth > 1080 && !short ? 100 : 40, Math.ceil((items.length + 10) / 10) * 10))) : undefined}
        empty={shelf === 'better' ? 'Nothing in your bag beats what you wear.' : 'None of these in your bag.'}
        compact
        verdicts
        figure={(item) => sortFigure(item, sort)}
        selected={(item) => selected === item.uid || (salvaging && marked.has(item.uid))}
        onClick={click}
      />
      {!items.length && <p className="bag-empty">Loot lands here as you fight.</p>}
      <footer className="bag-tools">
        {!salvaging ? (
          <>
            <StashSort value={sort} onChange={setSort} />
            <span className="grow" />
            {actions}
            <button className="btn sm" onClick={() => setSalvaging(true)} disabled={!items.length || !benchBuilt(s)} title={benchBuilt(s) ? '' : BENCH_UNBUILT}>
              Salvage…
            </button>
          </>
        ) : (
          <>
            <span className="warn small">Click items, or a rarity twice</span>
            {RARITIES.map((r) => (
              <button key={r} className={`btn sm salvage-rarity rar-${r} ${armed?.rarity === r ? 'armed' : ''}`} disabled={!bulk(r).length} onClick={() => clickRarity(r)}>
                {rarityLabel(r)}
              </button>
            ))}
            <span className="grow" />
            <button className="btn sm danger" disabled={!marked.size} onClick={() => (markedUniques && !sure ? setSure(true) : salvageNow([...marked]))}>
              {markedUniques && sure ? 'Includes uniques. Sure?' : `Salvage ${marked.size} selected`}
            </button>
            <button className="btn sm ghost" onClick={done}>Cancel</button>
          </>
        )}
      </footer>
    </section>
  );
}
