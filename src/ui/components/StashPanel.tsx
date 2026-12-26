import { useState } from 'react';
import { baseDef } from '../../data/bases';
import { activeGemDef, supportGemDef } from '../../data/gems';
import { mapStockName } from '../../data/maps';
import { allMods, describeMod, itemName } from '../../engine/items';
import { MATERIALS, materialDef } from '../../data/materials';
import { STASH_PAGE_SIZE } from '../../data/hideout';
import { salvage } from '../../engine/crafting';
import { MATERIAL_CAP } from '../../engine/bank';
import { clearableGems, clearLevelOneGems } from '../../engine/gems';
import { sortFigure, sortItems, type SortKey } from '../../engine/itemSort';
import { buyStashPage, setStashAffinity, settleOverflow, stashedItems, stashPagePrice, stashPageRoom, takeFromStash } from '../../engine/storage';
import { game } from '../../game';
import type { FlaskInstance, GameState, Item, Rarity, SkillGemInstance, StashAffinity } from '../../engine/types';
import '../round2-session3.css';
import { EmptyState, fmt, MatIcon, Tooltip } from './common';
import { FlaskShelf } from './FlaskView';
import { Icon } from './Icon';
import { MapArt, VaultScene } from '../places/Vault';
import { GemIcon, GemTip, SupportTip } from './GemView';
import { ItemTiles, SalvageByRarity, StashSort } from './Inventory';
import { UniqueShelf } from './UniqueShelf';
import type { Page } from '../Layout';
import { CurrencyPinHint, CurrencySlot } from './CurrencyPins';

export type StashTabId = 'gear' | 'uniques' | 'currency' | 'materials' | 'gems' | 'flasks' | 'maps';
type Tab = StashTabId;

/** The currency tab has a fixed place for every orb, like a real stash tab. Gold sits there too, so it can be pinned to the top bar. */
const CURRENCY_LAYOUT: { label: string; ids: string[] }[] = [
  { label: 'Gold', ids: ['gold'] },
  { label: 'Basic', ids: ['transmute', 'augment', 'alteration', 'scour', 'regret'] },
  { label: 'Rare', ids: ['regal', 'alchemy', 'chaos', 'annul'] },
  { label: 'Precious', ids: ['exalted', 'divine', 'fractured', 'expansion', 'instill'] },
];

export const MATERIAL_GROUPS: { label: string; kinds: string[] }[] = [
  { label: 'Ores & Gems', kinds: ['ore', 'gem'] },
  { label: 'Bars & Planks', kinds: ['component'] },
  { label: 'Logs', kinds: ['log'] },
  { label: 'Herbs', kinds: ['herb'] },
  { label: 'Boss Trophies & Sigils', kinds: ['trophy'] },
  { label: 'Fossils', kinds: ['fossil'] },
  { label: 'Essences', kinds: ['essence'] },
  { label: 'Resin & Shards', kinds: ['resin', 'shard'] },
  { label: 'Contraband', kinds: ['contraband'] },
  { label: 'Artifacts', kinds: ['artifact'] },
  { label: 'Runes', kinds: ['rune'] },
  { label: 'Meals & Ingredients', kinds: ['food', 'ingredient'] },
  { label: 'Vellum & Ink', kinds: ['chart'] },
  { label: 'Other', kinds: ['dust'] },
];

function MaterialTile({ s, id, onPick }: { s: GameState; id: string; onPick: (id: string) => void }) {
  const def = materialDef(id);
  const n = s.storage.bank[id] ?? 0;
  const contents = <>
    <MatIcon id={id} size={44} />
    <span className="material-name">{def.name}</span>
    <b className="num">{fmt(n)}</b>
  </>;
  return (
    <Tooltip
      content={
        <div className="tip">
          <div className="tip-title">{def.name}</div>
          {def.desc && <div className="muted">{def.desc}</div>}
          <div className="dim small">{def.value} gold each at the trader</div>
        </div>
      }
    >
      {n > 0 ? <button type="button" className="material-tile" onClick={() => onPick(id)}>{contents}</button> : <div className="material-tile none">{contents}</div>}
    </Tooltip>
  );
}

/**
 * The stash, as one card beside the inventory on the Inventory screen. Clicking gear or a flask picks it
 * (the screen's item panel then moves, salvages or crafts it). `page`/`setPage` live with the screen so
 * the inventory's "Stash all" fills the page you're looking at.
 */
export function StashPanel({
  s,
  go,
  tab,
  setTab,
  page,
  setPage,
  selected,
  onPick,
  onPickFlask,
  onPickStack,
  onPickMap,
  onPickGem,
}: {
  s: GameState;
  go: (p: Page) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  page: number;
  setPage: (n: number) => void;
  selected: number | null;
  onPick: (item: Item) => void;
  onPickFlask: (f: FlaskInstance) => void;
  onPickStack: (id: string) => void;
  onPickMap: (id: string) => void;
  onPickGem: (kind: 'gems' | 'supportGems', uid: number) => void;
}) {
  const here = Math.min(page, s.storage.stash.length - 1);
  const maps = Object.entries(s.maps.stock).filter(([, count]) => count > 0);
  const drawers: { id: Tab; label: string; count?: number }[] = [
    { id: 'gear', label: 'Gear', count: stashedItems(s).length - s.storage.uniqueStash.length },
    { id: 'uniques', label: 'Uniques', count: s.storage.uniqueStash.length },
    { id: 'currency', label: 'Currency' },
    { id: 'materials', label: 'Materials' },
    { id: 'gems', label: 'Gems', count: s.storage.gems.length + s.storage.supportGems.length },
    { id: 'flasks', label: 'Flasks', count: s.storage.flaskStash.length },
    { id: 'maps', label: 'Maps', count: maps.reduce((total, [, count]) => total + count, 0) },
  ];
  return (
    <section className="vault" aria-label="Stash">
      <VaultScene place="vault" title={`${s.character.name}'s vault`} drawers={drawers.map((x) => ({ ...x, art: x.id }))} value={tab} onChange={setTab} />
      <div className="vault-shelf">
        {tab === 'gear' && (
          <>
            <Overflow s={s} onPick={onPick} />
            <GearPages s={s} page={here} setPage={setPage} selected={selected} onPick={onPick} />
          </>
        )}
        {tab === 'uniques' && <UniqueShelf s={s} onPick={onPick} />}
        {tab === 'currency' && (
          <>
            <CurrencyPinHint s={s} />
            <div className="currency-board">
            {CURRENCY_LAYOUT.map((g) => (
              <div key={g.label} className="currency-group">
                <div className="section-label">{g.label}</div>
                <div className="currency-row">
                  {g.ids.map((id) => (
                    <CurrencySlot key={id} s={s} id={id} onPick={onPickStack} />
                  ))}
                </div>
              </div>
            ))}
            </div>
          </>
        )}
        {tab === 'materials' && <MaterialsPanel s={s} onPick={onPickStack} />}
        {tab === 'gems' && <GemDrawer s={s} go={go} onPick={onPickGem} />}
        {tab === 'flasks' && (
          <>
            {s.storage.flaskStash.length === 0 && <EmptyState small>No spare flasks. Brew them with Alchemy or loot them.</EmptyState>}
            <FlaskShelf flasks={s.storage.flaskStash} selected={selected} onPick={onPickFlask} />
          </>
        )}
        {tab === 'maps' && (maps.length ? (
          <div className="material-grid">
            {maps.map(([id, count]) => (
              <button type="button" key={id} className="material-tile" onClick={() => onPickMap(id)}>
                <MapArt id={id} />
                <span className="material-name">{mapStockName(id)}</span>
                <b className="num">{fmt(count)}</b>
              </button>
            ))}
          </div>
        ) : <EmptyState small>No maps in your stash.</EmptyState>)}
      </div>
    </section>
  );
}

const ATTRS = [['str', 'Strength'], ['dex', 'Dexterity'], ['int', 'Intelligence']] as const;

/** Spare gems by colour, each with its picture, level and what kind of skill it is. */
function GemDrawer({ s, go, onPick }: { s: GameState; go: (p: Page) => void; onPick: (kind: 'gems' | 'supportGems', uid: number) => void }) {
  const [search, setSearch] = useState('');
  const [attr, setAttr] = useState<'str' | 'dex' | 'int' | null>(null);
  const hit = (def: { name: string; attr: string }) => def.name.toLowerCase().includes(search.trim().toLowerCase()) && (!attr || def.attr === attr);
  const clearable = clearableGems(s).length;
  const worn = s.skillBar.flatMap((g) => (g ? [g] : []));
  const skills = s.storage.gems.filter((g) => hit(activeGemDef(g.gemId))).sort((a, b) => activeGemDef(a.gemId).name.localeCompare(activeGemDef(b.gemId).name) || b.level - a.level);
  const supports = s.storage.supportGems.filter((g) => hit(supportGemDef(g.supportId))).sort((a, b) => supportGemDef(a.supportId).name.localeCompare(supportGemDef(b.supportId).name));
  const face = (g: SkillGemInstance) => {
    const def = activeGemDef(g.gemId);
    return (
      <>
        <GemIcon def={def} size={46} />
        <b>{def.name}</b>
        <small>{def.tags.slice(0, 2).join(' · ')}</small>
        <i className="num">{g.level}</i>
      </>
    );
  };
  return (
    <>
      <div className="vault-tools">
        <input className="input" type="search" placeholder="Search gems" aria-label="Search gems" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="gem-dots" role="group" aria-label="Colour">
          {ATTRS.map(([id, label]) => <button key={id} type="button" className={id} aria-pressed={attr === id} title={label} aria-label={label} onClick={() => setAttr(attr === id ? null : id)} />)}
        </div>
        <span className="grow" />
        <button
          className="btn sm"
          disabled={!clearable}
          title="Throws away spare level 1 skill gems. Supports in them go back to your loose supports. Gems with Expansion sockets or in a saved skill set stay."
          onClick={() => {
            if (confirm(`Throw away ${clearable} spare level 1 skill gem${clearable === 1 ? '' : 's'}? The Gem shop sells them all again.`)) game.act((st) => void clearLevelOneGems(st));
          }}
        >
          Clear all Lv 1 ({clearable})
        </button>
        <button className="btn sm" onClick={() => go('skills')}>Manage skills</button>
      </div>
      {worn.length > 0 && (
        <>
          <div className="section-label">On your skill bar</div>
          <div className="gem-tray worn">
            {worn.map((g) => <Tooltip key={g.uid} content={<GemTip gem={g} state={s} />}><button type="button" className={`gem-tile ${activeGemDef(g.gemId).attr}`} onClick={() => go('skills')}>{face(g)}</button></Tooltip>)}
          </div>
        </>
      )}
      <div className="section-label">Spare skills ({s.storage.gems.length})</div>
      {s.storage.gems.length === 0 && <EmptyState small>No spare skill gems. Buy them at the Gem shop.</EmptyState>}
      <div className="gem-tray">
        {skills.map((g) => <Tooltip key={g.uid} content={<GemTip gem={g} state={s} />}><button type="button" className={`gem-tile ${activeGemDef(g.gemId).attr}`} onClick={() => onPick('gems', g.uid)}>{face(g)}</button></Tooltip>)}
      </div>
      <div className="section-label">Supports ({s.storage.supportGems.length})</div>
      {s.storage.supportGems.length === 0 && <EmptyState small>No loose support gems. Buy them at the Gem shop or cut them with Gemcutting.</EmptyState>}
      <div className="gem-tray">
        {supports.map((g) => (
          <Tooltip key={g.uid} content={<SupportTip supportId={g.supportId} />}>
            <button type="button" className={`gem-tile support ${supportGemDef(g.supportId).attr}`} onClick={() => onPick('supportGems', g.uid)}>
              <GemIcon def={supportGemDef(g.supportId)} size={40} support />
              <b>{supportGemDef(g.supportId).name}</b>
            </button>
          </Tooltip>
        ))}
      </div>
    </>
  );
}

/** Every material by family, with a search and a switch to hide the ones you have none of. */
function MaterialsPanel({ s, onPick }: { s: GameState; onPick: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(() => MATERIALS.some((m) => (s.storage.bank[m.id] ?? 0) > 0));
  const [group, setGroup] = useState('');
  const q = search.trim().toLowerCase();
  const groups = MATERIAL_GROUPS.filter((g) => !group || g.label === group)
    .map((g) => ({
      ...g,
      list: MATERIALS.filter((m) => g.kinds.includes(m.kind) && (!ownedOnly || (s.storage.bank[m.id] ?? 0) > 0) && (!q || m.name.toLowerCase().includes(q))),
    }))
    .filter((g) => g.list.length);
  return (
    <>
      <div className="vault-tools" title={`Up to ${fmt(MATERIAL_CAP)} of each. Gathering continues when a stack is full.`}>
        <input className="input" type="search" placeholder="Search materials" aria-label="Search materials" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input sm" aria-label="Kind" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Every kind</option>
          {MATERIAL_GROUPS.map((g) => (
            <option key={g.label} value={g.label}>
              {g.label}
            </option>
          ))}
        </select>
        <button className={`gem-chip ${ownedOnly ? 'active' : ''}`} aria-pressed={ownedOnly} onClick={() => setOwnedOnly(!ownedOnly)}>
          Only ones I have
        </button>
      </div>
      {!groups.length && <EmptyState small>No materials match.</EmptyState>}
      {groups.map((g) => (
        <div key={g.label} className="currency-group">
          <div className="section-label">{g.label}</div>
          <div className="material-grid">
            {g.list.map((m) => (
              <MaterialTile key={m.id} s={s} id={m.id} onPick={onPick} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

const salvageGear = (uids: number[]) => game.act((st, ctx) => void salvage(st, ctx, uids));

/** Items that didn't fit when characters' stashes were merged. Nothing here is lost: take it out or move it in as room appears. */
function Overflow({ s, onPick }: { s: GameState; onPick: (item: Item) => void }) {
  const items = s.storage.overflow;
  if (!items.length) return null;
  const room = s.storage.stash.some((_, i) => stashPageRoom(s, i) > 0);
  return (
    <div className="vault-overflow">
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <div>
          <b className="warn">Stash overflow · {items.length}</b>
          <div className="dim small">These didn't fit when your characters' stashes were merged. They're safe here, and nothing new can be added.</div>
        </div>
        <span className="spacer" />
        <SalvageByRarity s={s} items={items} onSalvage={salvageGear} />
        <button className="btn sm" disabled={!room} title={room ? undefined : 'Your stash pages are full'} onClick={() => game.act((st) => void settleOverflow(st))}>
          Move to stash pages
        </button>
      </div>
      <ItemTiles s={s} items={items} slots={items.length} compact onClick={onPick} />
    </div>
  );
}

const AFFINITIES: { id: StashAffinity | ''; label: string }[] = [
  { id: '', label: 'None' },
  { id: 'gear', label: 'Gear' },
  { id: 'maps', label: 'Maps' },
  { id: 'currency', label: 'Currency' },
  { id: 'gems', label: 'Gems' },
  { id: 'flasks', label: 'Flasks' },
  { id: 'contraband', label: 'Contraband' },
];

const SLOT_FILTERS: { id: string; label: string }[] = [
  { id: 'weapon', label: 'Weapons' },
  { id: 'offhand', label: 'Off hands' },
  { id: 'helmet', label: 'Helmets' },
  { id: 'body', label: 'Body armour' },
  { id: 'gloves', label: 'Gloves' },
  { id: 'boots', label: 'Boots' },
  { id: 'belt', label: 'Belts' },
  { id: 'amulet', label: 'Amulets' },
  { id: 'ring', label: 'Rings' },
];
const GEAR_RARITIES: Rarity[] = ['normal', 'magic', 'rare'];

/** Everything a search can hit on an item: its name, its base and every modifier line. */
function itemText(item: Item): string {
  let base = '';
  try {
    base = baseDef(item.baseId).name;
  } catch {
    // a base from a newer build: the name still matches
  }
  return [itemName(item), base, ...allMods(item).map((m) => describeMod(m))].join('\n').toLowerCase();
}

/** The stash's gear pages: pick a page, click an item to take it back to the bag. */
function GearPages({ s, page, setPage, selected, onPick }: { s: GameState; page: number; setPage: (n: number) => void; selected: number | null; onPick: (item: Item) => void }) {
  const [sort, setSort] = useState<SortKey>('recent');
  const [search, setSearch] = useState('');
  const [slot, setSlot] = useState('');
  const [rarity, setRarity] = useState<Rarity | null>(null);
  const [everyPage, setEveryPage] = useState(true);
  const price = stashPagePrice(s);
  const pages = s.storage.stash;
  const items = pages[page] ?? [];
  const currentAffinity = s.storage.stashAffinities?.[page] ?? '';
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtering = words.length > 0 || !!slot || !!rarity;
  const matches = (i: Item) => {
    if (rarity && i.rarity !== rarity) return false;
    if (slot) {
      try {
        if (baseDef(i.baseId).slot !== slot) return false;
      } catch {
        return false;
      }
    }
    if (!words.length) return true;
    const text = itemText(i);
    return words.every((w) => text.includes(w));
  };
  const pageOf = new Map<number, number>();
  pages.forEach((p, n) => p.forEach((i) => pageOf.set(i.uid, n)));
  const shown = !filtering ? items : (everyPage ? pages.flat() : items).filter(matches);
  const perPage = filtering ? pages.map((p) => p.filter(matches).length) : [];
  const clear = () => {
    setSearch('');
    setSlot('');
    setRarity(null);
  };
  return (
    <>
      <div className="vault-tools">
        <input className="input" type="search" placeholder="Search names and modifiers" aria-label="Search names and modifiers" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="slot-dots" role="group" aria-label="Slot">
          {SLOT_FILTERS.map((x) => (
            <button key={x.id} type="button" aria-pressed={slot === x.id} title={x.label} aria-label={x.label} onClick={() => setSlot(slot === x.id ? '' : x.id)}>
              <Icon name={x.id} size={18} />
            </button>
          ))}
        </div>
        <div className="rarity-dots" role="group" aria-label="Rarity">
          {GEAR_RARITIES.map((r) => (
            <button key={r} type="button" className={`rar-${r}`} aria-pressed={rarity === r} title={r[0].toUpperCase() + r.slice(1)} aria-label={r[0].toUpperCase() + r.slice(1)} onClick={() => setRarity(rarity === r ? null : r)} />
          ))}
        </div>
        <StashSort value={sort} onChange={setSort} />
      </div>
      {filtering && (
        <div className="vault-hits">
          <b>{shown.length} {shown.length === 1 ? 'match' : 'matches'}</b>
          <button className={`gem-chip ${everyPage ? 'active' : ''}`} onClick={() => setEveryPage(true)}>Every page</button>
          <button className={`gem-chip ${everyPage ? '' : 'active'}`} onClick={() => setEveryPage(false)}>This page</button>
          <button className="btn sm ghost" onClick={clear}>Clear</button>
        </div>
      )}
      <div className="vault-pages">
        {pages.map((p, i) => {
          const aff = s.storage.stashAffinities?.[i];
          return (
            <button key={i} type="button" className={`${i === page ? 'on' : ''} ${p.length >= STASH_PAGE_SIZE ? 'full' : ''}`} aria-pressed={i === page} onClick={() => setPage(i)} title={`Page ${i + 1}: ${p.length}/${STASH_PAGE_SIZE}${aff ? ` · Affinity: ${aff}` : ''}`}>
              <b>{i + 1}{aff && '★'}</b>
              <i style={{ width: `${(p.length / STASH_PAGE_SIZE) * 100}%` }} />
              {perPage[i] > 0 && <small>{perPage[i]}</small>}
            </button>
          );
        })}
        <button type="button" className="buy" disabled={(s.storage.bank.gold ?? 0) < price} title={`Buy stash page ${pages.length + 1}`} onClick={() => game.act((st, ctx) => buyStashPage(st, ctx))}>
          + <MatIcon id="gold" size={12} /> {fmt(price)}
        </button>
      </div>
      {filtering ? (
        <ItemTiles
          s={s}
          items={sortItems(shown, sort, s)}
          empty="Nothing in your stash matches."
          // across pages, each tile says which page it sits on
          figure={(i) => (everyPage ? `p${(pageOf.get(i.uid) ?? 0) + 1}` : sortFigure(i, sort))}
          compact verdicts selected={(i) => i.uid === selected} onClick={onPick}
        />
      ) : (
        <ItemTiles s={s} items={sortItems(items, sort, s)} slots={STASH_PAGE_SIZE} figure={(i) => sortFigure(i, sort)} compact verdicts selected={(i) => i.uid === selected} onClick={onPick} />
      )}
      <div className="vault-foot">
        <span className="num">{items.length}/{STASH_PAGE_SIZE}</span>
        <label title="Loot of this kind goes to this page first">
          Keep here
          <select
            className="input sm"
            aria-label="Affinity"
            value={currentAffinity}
            onChange={(e) => {
              const val = e.target.value as StashAffinity | '';
              game.act((st) => setStashAffinity(st, page, val ? val : null));
            }}
          >
            {AFFINITIES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <span className="grow" />
        <SalvageByRarity s={s} items={items} onSalvage={salvageGear} />
        <button className="btn sm" disabled={!items.length} onClick={() => game.act((st, ctx) => void takeFromStash(st, ctx, (st.storage.stash[page] ?? []).map((i) => i.uid)))}>
          Take all
        </button>
      </div>
    </>
  );
}
