import { KindPicker } from '../components/KindPicker';
import { MATERIAL_GROUPS } from '../components/StashPanel';
import { useState, type ReactNode } from 'react';
import { flaskDef } from '../../data/flasks';
import { activeGemDef, supportGemDef } from '../../data/gems';
import { mapStockName } from '../../data/maps';
import { isMaterial, materialDef } from '../../data/materials';
import { materialRoom } from '../../engine/bank';
import { guildGear, type GuildTransfer } from '../../engine/guildStash';
import { itemName } from '../../engine/items';
import { isCraftLocked } from '../../engine/crafting';
import { stashedItems } from '../../engine/storage';
import type { GameState, Item } from '../../engine/types';
import { useGame } from '../../game';
import { fmt, MatIcon } from '../components/common';
import { FlaskIcon, FlaskTip } from '../components/FlaskView';
import { GemIcon, GemTip, SupportTip } from '../components/GemView';
import { GuildItemTransfer, GuildStackTransfer } from '../components/GuildTransferActions';
import { Icon } from '../components/Icon';
import { ItemTile } from '../components/Inventory';
import { ItemIcon, ItemTip } from '../components/ItemView';
import type { Page } from '../Layout';
import { MapArt, VaultScene } from '../places/Vault';
import { baseDef } from '../../data/bases';
import { UNIQUE_SLOTS } from '../components/UniqueShelf';
import '../inventory-screen.css';
import './guild-vault.css';
import '../places/inventory.css';

const CATEGORIES = [
  { id: 'gear', label: 'Gear', art: 'gear' }, { id: 'uniques', label: 'Uniques', art: 'uniques' }, { id: 'bank', label: 'Materials', art: 'materials' },
  { id: 'gems', label: 'Gems', art: 'gems' }, { id: 'flaskStash', label: 'Flasks', art: 'flasks' }, { id: 'maps', label: 'Maps', art: 'maps' },
] as const;
export type GuildStashCategory = typeof CATEGORIES[number]['id'];
type Entry = {
  name: string;
  icon: ReactNode;
  detail?: ReactNode;
  level?: number;
  /** gear only: drawn with the Inventory's own item tile */
  item?: Item;
} & (Omit<Extract<GuildTransfer, { uid: number }>, 'direction'> | {
  kind: 'bank' | 'maps';
  id: string;
  count: number;
  max: number;
});

const KIND_LABEL: Record<Entry['kind'], string> = {
  gear: 'Equipment', gems: 'Skill gem', supportGems: 'Support gem', flaskStash: 'Flask', bank: 'Material', maps: 'Map',
};

function entryKey(entry: Entry): string {
  return `${entry.kind}:${'uid' in entry ? entry.uid : entry.id}`;
}

type Side = 'guild' | 'mine';

/** Everything of one kind, on one side of the counter: in the Guild Stash, or this character's own. */
function entriesOf(s: GameState, category: GuildStashCategory, side: Side): Entry[] {
  const from = side === 'guild' ? s.account : s.storage;
  switch (category) {
    case 'gear':
    case 'uniques':
      return (side === 'guild' ? guildGear(s) : [...s.inventory, ...stashedItems(s)].filter((item) => !isCraftLocked(s, item.uid))).filter((item) => (item.rarity === 'unique') === (category === 'uniques')).map((item) => ({
        kind: 'gear', uid: item.uid, name: itemName(item), icon: <ItemIcon item={item} size={38} />,
        detail: <ItemTip item={item} state={s} pinned />, item,
      }));
    case 'gems':
      return [
        ...from.gems.map((gem): Entry => {
          const def = activeGemDef(gem.gemId);
          return { kind: 'gems', uid: gem.uid, name: def.name, level: gem.level, icon: <GemIcon def={def} size={46} />, detail: <GemTip gem={gem} state={s} /> };
        }),
        ...from.supportGems.map((gem): Entry => {
          const def = supportGemDef(gem.supportId);
          return { kind: 'supportGems', uid: gem.uid, name: def.name, icon: <GemIcon def={def} size={44} support />, detail: <SupportTip supportId={gem.supportId} /> };
        }),
      ];
    case 'flaskStash':
      return from.flaskStash.map((flask) => ({
        kind: 'flaskStash', uid: flask.uid, name: flaskDef(flask.flaskId).name, icon: <FlaskIcon f={flask} size={46} />,
        detail: <FlaskTip f={flask} pinned />,
      }));
    case 'bank':
    case 'maps':
      return Object.entries(category === 'bank' ? from.bank : (side === 'guild' ? s.account.maps : s.maps.stock) ?? {}).filter(([, count]) => count > 0).map(([id, count]) => ({
        kind: category, id, count,
        name: category === 'maps' ? mapStockName(id) : isMaterial(id) ? materialDef(id).name : id,
        icon: category === 'maps' ? <MapArt id={id} /> : isMaterial(id) && <MatIcon id={id} size={48} />,
        max: category === 'bank' && side === 'guild' ? Math.min(count, materialRoom(s, id)) : count,
      }));
  }
}

/** Empty places a chest always shows, so you can see it's a chest. */
const SLOTS = { gear: 48, tiles: 12 };

function Chest({ s, entries, category, side, selected, onPick }: { s: GameState; entries: Entry[]; category: GuildStashCategory; side: Side; selected: string | null; onPick: (key: string) => void }) {
  const gear = category === 'gear' || category === 'uniques';
  const spare = Math.max(0, (gear ? SLOTS.gear : SLOTS.tiles) - entries.length);
  const tile = (entry: Entry) => {
        const key = `${side}:${entryKey(entry)}`;
        const isPicked = selected === key;
        return entry.item ? (
          <ItemTile key={key} item={entry.item} s={s} compact verdict selected={isPicked} onClick={() => onPick(key)} />
        ) : (
          <button key={key} type="button" className="material-tile" aria-pressed={isPicked} aria-label={'count' in entry ? `${entry.name}, ${fmt(entry.count)}` : entry.name} onClick={() => onPick(key)}>
            {entry.icon}
            <span className="material-name">{entry.name}</span>
            {'count' in entry ? <b className="num">{fmt(entry.count)}</b> : entry.level !== undefined && <b className="num">Lv {entry.level}</b>}
          </button>
        );
  };
  if (category === 'uniques' && entries.length) return (
    <>
      {UNIQUE_SLOTS.map(({ slot, label }) => {
        const worn = entries.filter((e) => e.item && baseDef(e.item.baseId).slot === slot);
        return worn.length > 0 && <section key={slot} className="slot-group"><h3>{label} <small className="num">{worn.length}</small></h3><div className="item-tiles compact">{worn.map(tile)}</div></section>;
      })}
    </>
  );
  return (
    <div className={gear ? 'item-tiles compact' : 'material-grid'}>
      {entries.map(tile)}
      {Array.from({ length: spare }, (_, i) => <span key={`spare-${i}`} className={gear ? 'item-tile empty compact' : 'material-tile spare'} />)}
    </div>
  );
}

export function GuildStashPage({ go, initialCategory }: { go: (page: Page) => void; initialCategory: GuildStashCategory }) {
  const s = useGame();
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const query = search.trim().toLowerCase();
  const find = (side: Side) => entriesOf(s, category, side).filter((entry) => entry.name.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  const shown = find('guild');
  const mine = find('mine');
  const keyOf = (side: Side, entry: Entry) => `${side}:${entryKey(entry)}`;
  // your own materials run into the hundreds, so they come one kind at a time
  const [kind, setKind] = useState('');
  const kindOf = (entry: Entry) => MATERIAL_GROUPS.find((g) => 'count' in entry && isMaterial(entry.id) && g.kinds.includes(materialDef(entry.id).kind))?.label ?? 'Orbs, keys and the rest';
  const kinds = category === 'bank' && !query && mine.length > 24 ? [...MATERIAL_GROUPS.map((g) => g.label), 'Orbs, keys and the rest'].map((label) => ({ label, list: mine.filter((x) => kindOf(x) === label) })).filter((g) => g.list.length) : [];
  const openKind = kinds.find((g) => g.label === kind) ?? kinds[0];
  const theirs = shown.find((entry) => keyOf('guild', entry) === selected);
  const picked = theirs ?? mine.find((entry) => keyOf('mine', entry) === selected);
  const toggle = (key: string) => setSelected(selected === key ? null : key);
  const direction = theirs ? 'withdraw' as const : 'deposit' as const;
  const { gems, supportGems, flaskStash } = s.account;
  const { bank: stacks, maps: atlas } = s.account;
  const gear = guildGear(s);
  const counts: Record<GuildStashCategory, number> = {
    gear: gear.filter((i) => i.rarity !== 'unique').length,
    uniques: gear.filter((i) => i.rarity === 'unique').length,
    bank: Object.values(stacks).filter((n) => n > 0).length,
    gems: gems.length + supportGems.length,
    flaskStash: flaskStash.length,
    maps: Object.values(atlas ?? {}).reduce((a, b) => a + b, 0),
  };

  return (
    <div className="page guild-stash-page inv-page">
      <div className={`gv-layout ${picked ? 'open' : ''}`}>
        <section className="vault guild" aria-label="Guild Vault">
          <VaultScene place="guildvault" title="Guild Stash" value={category} drawers={CATEGORIES.map((c) => ({ ...c, count: counts[c.id] }))} onChange={(next) => {
            setCategory(next);
            setSelected(null);
          }}>
            <span className="vault-shared">Shared by all your characters</span>
            <button className="btn sm" onClick={() => go('equipment')}>Inventory</button>
          </VaultScene>
          <div className="vault-shelf">
            <div className="vault-tools">
              <input className="input gv-search" type="search" value={search} onChange={(e) => setSearch(e.currentTarget.value)} placeholder="Search Guild Stash" aria-label="Search Guild Stash" />
            </div>
            <Chest s={s} entries={shown} category={category} side="guild" selected={selected} onPick={toggle} />
            {!shown.length && <p className="gv-hint">{query ? 'Nothing in here by that name.' : 'Nothing in here yet. Pick something of yours to put in.'}</p>}
          </div>
        </section>
        <section className="gv-mine" aria-label="Yours">
          <h2>{s.character.name}'s {CATEGORIES.find((c) => c.id === category)!.label.toLowerCase()} <span className="num">{fmt(mine.length)}</span></h2>
          <KindPicker label="Kind" value={openKind?.label ?? ''} onChange={setKind} kinds={kinds.map((g) => ({ id: g.label, label: g.label, note: g.list.length, art: <MatIcon id={String((g.list[0] as { id?: string }).id)} size={30} /> }))} />
          <div className="gv-mine-goods"><Chest s={s} entries={openKind?.list ?? mine} category={category} side="mine" selected={selected} onPick={toggle} /></div>
        </section>
        {picked && (
          <aside className="card gv-inspector" aria-label="Item details">
              <header className="gv-inspector-head">
                <span className="gv-inspector-socket" aria-hidden="true">{picked.icon}</span>
                <div className="gv-inspector-title">
                  <span className="gv-kicker">{KIND_LABEL[picked.kind]}</span>
                  <h3>{picked.name}</h3>
                  {'count' in picked && <span className="gv-held num">{fmt(picked.count)} {theirs ? 'in the Guild Stash' : 'of yours'}</span>}
                </div>
                <button type="button" className="btn sm ghost gv-close" aria-label="Close" onClick={() => setSelected(null)}><Icon name="close" size={12} /></button>
              </header>
              {picked.detail && <div className="gv-inspector-body">{picked.detail}</div>}
              <div className="gv-tray">
                {'uid' in picked ? (
                  <GuildItemTransfer key={selected} move={{ direction, kind: picked.kind, uid: picked.uid }} />
                ) : (
                  <GuildStackTransfer key={selected} direction={direction} kind={picked.kind} id={picked.id} max={picked.max} />
                )}
              </div>
          </aside>
        )}
      </div>
    </div>
  );
}
