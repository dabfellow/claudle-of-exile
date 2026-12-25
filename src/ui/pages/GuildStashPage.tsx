import { useState, type ReactNode } from 'react';
import { flaskDef } from '../../data/flasks';
import { activeGemDef, supportGemDef } from '../../data/gems';
import { mapStockName } from '../../data/maps';
import { isMaterial, materialDef } from '../../data/materials';
import { materialRoom } from '../../engine/bank';
import { guildGear, type GuildTransfer } from '../../engine/guildStash';
import { itemName } from '../../engine/items';
import type { Item } from '../../engine/types';
import { useGame } from '../../game';
import { fmt, GameIcon, MatIcon } from '../components/common';
import { FlaskIcon, FlaskTip } from '../components/FlaskView';
import { GemIcon, GemTip, SupportTip } from '../components/GemView';
import { GuildItemTransfer, GuildStackTransfer } from '../components/GuildTransferActions';
import { Icon } from '../components/Icon';
import { ItemTile } from '../components/Inventory';
import { ItemIcon, ItemTip } from '../components/ItemView';
import type { Page } from '../Layout';
import { MapArt, VaultScene } from '../places/Vault';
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

export function GuildStashPage({ go, initialCategory }: { go: (page: Page) => void; initialCategory: GuildStashCategory }) {
  const s = useGame();
  const [category, setCategory] = useState(initialCategory);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const { bank, maps, gems, supportGems, flaskStash } = s.account;
  let entries: Entry[];
  switch (category) {
    case 'gear':
    case 'uniques':
      entries = guildGear(s).filter((item) => (item.rarity === 'unique') === (category === 'uniques')).map((item) => ({
        kind: 'gear', uid: item.uid, name: itemName(item), icon: <ItemIcon item={item} size={38} />,
        detail: <ItemTip item={item} state={s} pinned />, item,
      }));
      break;
    case 'gems':
      entries = [
        ...gems.map((gem): Entry => {
          const def = activeGemDef(gem.gemId);
          return { kind: 'gems', uid: gem.uid, name: def.name, level: gem.level, icon: <GemIcon def={def} size={46} />, detail: <GemTip gem={gem} state={s} /> };
        }),
        ...supportGems.map((gem): Entry => {
          const def = supportGemDef(gem.supportId);
          return { kind: 'supportGems', uid: gem.uid, name: def.name, icon: <GemIcon def={def} size={44} support />, detail: <SupportTip supportId={gem.supportId} /> };
        }),
      ];
      break;
    case 'flaskStash':
      entries = flaskStash.map((flask) => ({
        kind: 'flaskStash', uid: flask.uid, name: flaskDef(flask.flaskId).name, icon: <FlaskIcon f={flask} size={46} />,
        detail: <FlaskTip f={flask} pinned />,
      }));
      break;
    case 'bank':
    case 'maps':
      entries = Object.entries(category === 'bank' ? bank : maps ?? {}).filter(([, count]) => count > 0).map(([id, count]) => ({
        kind: category, id, count,
        name: category === 'maps' ? mapStockName(id) : isMaterial(id) ? materialDef(id).name : id,
        icon: category === 'maps' ? <MapArt /> : isMaterial(id) && <MatIcon id={id} size={48} />,
        max: category === 'bank' ? Math.min(count, materialRoom(s, id)) : count,
      }));
      break;
  }
  const query = search.trim().toLowerCase();
  const shown = entries.filter((entry) => entry.name.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  const picked = shown.find((entry) => entryKey(entry) === selected);
  const toggle = (key: string) => setSelected(selected === key ? null : key);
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
            {shown.length ? (
              <div className={category === 'gear' || category === 'uniques' ? 'item-tiles compact' : 'material-grid'}>
                {shown.map((entry) => {
                  const key = entryKey(entry);
                  const isPicked = selected === key;
                  return entry.item ? (
                    <ItemTile key={key} item={entry.item} s={s} compact verdict selected={isPicked} onClick={() => toggle(key)} />
                  ) : (
                    <button
                      key={key}
                      type="button"
                      className="material-tile"
                      aria-pressed={isPicked}
                      aria-label={'count' in entry ? `${entry.name}, ${fmt(entry.count)}` : entry.name}
                      onClick={() => toggle(key)}
                    >
                      {entry.icon}
                      <span className="material-name">{entry.name}</span>
                      {'count' in entry ? <b className="num">{fmt(entry.count)}</b> : entry.level !== undefined && <b className="num">Lv {entry.level}</b>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="vault-bare">
                <GameIcon name="stash" size={54} />
                <b>{query ? 'No items match your search.' : 'This chest is empty'}</b>
                {!query && <><span>Pick an item in your Inventory and press Send to Guild Stash.</span><button className="btn primary" onClick={() => go('equipment')}>Open Inventory</button></>}
              </div>
            )}
          </div>
        </section>
        {picked && (
          <aside className="card gv-inspector" aria-label="Item details">
              <header className="gv-inspector-head">
                <span className="gv-inspector-socket" aria-hidden="true">{picked.icon}</span>
                <div className="gv-inspector-title">
                  <span className="gv-kicker">{KIND_LABEL[picked.kind]}</span>
                  <h3>{picked.name}</h3>
                  {'count' in picked && <span className="gv-held num">{fmt(picked.count)} in the vault</span>}
                </div>
                <button type="button" className="btn sm ghost gv-close" aria-label="Close" onClick={() => setSelected(null)}><Icon name="close" size={12} /></button>
              </header>
              {picked.detail && <div className="gv-inspector-body">{picked.detail}</div>}
              <div className="gv-tray">
                {'uid' in picked ? (
                  <GuildItemTransfer key={entryKey(picked)} move={{ direction: 'withdraw', kind: picked.kind, uid: picked.uid }} />
                ) : (
                  <GuildStackTransfer key={entryKey(picked)} direction="withdraw" kind={picked.kind} id={picked.id} max={picked.max} />
                )}
              </div>
          </aside>
        )}
      </div>
    </div>
  );
}
