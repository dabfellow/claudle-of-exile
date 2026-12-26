import { mapStockName } from '../../data/maps';
import { MapArt } from '../places/Vault';
import { isCurrency, materialDef } from '../../data/materials';
import { findFlask } from '../../engine/flasks';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { findItem } from '../../engine/crafting';
import { MAX_PINNED_CURRENCIES, pinnedCurrencies, toggleCurrencyPin } from '../../engine/currencyPins';
import { inventoryFilterAction, runFilterOnInventory } from '../../engine/lootRouting';
import { stashItems } from '../../engine/storage';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { CurrencyAmount, fmt, MatIcon } from '../components/common';
import { CraftPanel } from '../components/CraftPanel';
import { Icon } from '../components/Icon';
import { GemTip, SupportTip } from '../components/GemView';
import { GuildItemTransfer, GuildStackTransfer } from '../components/GuildTransferActions';
import { guildGear } from '../../engine/guildStash';
import type { GuildStashCategory } from './GuildStashPage';
import { StashPanel, type StashTabId } from '../components/StashPanel';
import type { Page } from '../Layout';
import { placeArt } from '../places/art';
import { HeroDrawers, HeroHall } from '../places/HeroHall';
import { Pack } from '../places/Pack';
import '../places/inventory.css';
import '../inventory-screen.css';
import { restingStats } from '../restingStats';

/** below this page width the item panel stops sitting beside the grids and opens as a sheet */
const NARROW_PX = 1000;

type Selection =
  | { kind: 'gear' | 'flaskStash' | 'gems' | 'supportGems'; uid: number }
  | { kind: 'bank' | 'maps'; id: string };

function selectionKey(pick: Selection) {
  return `${pick.kind}:${'uid' in pick ? pick.uid : pick.id}`;
}

function isHeld(s: GameState, pick: Selection): boolean {
  switch (pick.kind) {
    case 'gear': return !!findItem(s, pick.uid);
    case 'flaskStash': return !!findFlask(s, pick.uid);
    case 'gems': return s.storage.gems.some((gem) => gem.uid === pick.uid);
    case 'supportGems': return s.storage.supportGems.some((gem) => gem.uid === pick.uid);
    case 'maps': return (s.maps.stock[pick.id] ?? 0) > 0;
    case 'bank':
      // Keep the panel available for pinning even when a currency stack is empty.
      return pick.id === 'gold' || isCurrency(pick.id) || (s.storage.bank[pick.id] ?? 0) > 0;
  }
}

function StashItemActions({ s, pick, onClear }: { s: GameState; pick: Selection; onClear: () => void }) {
  if (pick.kind === 'gear' || pick.kind === 'flaskStash') {
    return <CraftPanel s={s} uid={pick.kind === 'gear' ? pick.uid : null} flaskUid={pick.kind === 'flaskStash' ? pick.uid : null} onClear={onClear} />;
  }
  const stack = 'id' in pick ? pick : null;
  const id = stack?.id ?? null;
  const pins = pinnedCurrencies(s);
  const pinned = id !== null && pins.includes(id);
  const canPin = id !== null && stack?.kind === 'bank' && (id === 'gold' || isCurrency(id));
  const count = stack ? (stack.kind === 'bank' ? s.storage.bank : s.maps.stock)[stack.id] ?? 0 : 0;
  const gem = pick.kind === 'gems' ? s.storage.gems.find((gem) => gem.uid === pick.uid) : undefined;
  const support = pick.kind === 'supportGems' ? s.storage.supportGems.find((gem) => gem.uid === pick.uid) : undefined;

  return (
    <div className="card craft-panel">
      <div className="craft-head">
        {stack && (
          <b className="row">
            {stack.kind === 'bank' ? <><MatIcon id={stack.id} size={22} /> {materialDef(stack.id).name}</> : <><MapArt id={stack.id} size={26} /> {mapStockName(stack.id)}</>}
            · {fmt(count)}
          </b>
        )}
        <span className="grow" />
        <button className="btn sm ghost" aria-label="Close" onClick={onClear}><Icon name="close" size={12} /></button>
      </div>
      {gem && <GemTip gem={gem} state={s} />}
      {support && <SupportTip supportId={support.supportId} />}
      {'id' in pick ? count > 0 && <GuildStackTransfer direction="deposit" kind={pick.kind} id={pick.id} max={count} /> : (
        <GuildItemTransfer move={{ direction: 'deposit', kind: pick.kind, uid: pick.uid }} />
      )}
      {canPin && (
        <div className="craft-moves">
          <button className="btn sm" disabled={!pinned && pins.length >= MAX_PINNED_CURRENCIES} onClick={() => game.act((st) => toggleCurrencyPin(st, id))}>
            {pinned ? 'Unpin from top bar' : 'Pin to top bar'}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Two rooms on one screen: you and what you wear, or the vault, with your bag always beside them. Clicking an item
 * opens its tools over the other room, so what you clicked stays in view.
 */
export function InventoryPage({ go, openGuildStash, focusStash = false }: { go: (p: Page) => void; openGuildStash: (category: GuildStashCategory) => void; focusStash?: boolean }) {
  const s = useGame();
  const d = restingStats(s);
  const [room, setRoom] = useState<'hero' | 'stash'>(focusStash ? 'stash' : 'hero');
  const [pick, setPick] = useState<Selection | null>(null);
  const [stashTab, setStashTab] = useState<StashTabId>('gear');
  const [stashPage, setStashPage] = useState(0);
  const here = Math.min(stashPage, s.storage.stash.length - 1);
  const togglePick = (next: Selection) => setPick((prev) => prev && selectionKey(prev) === selectionKey(next) ? null : next);
  const pickItem = (uid: number) => togglePick({ kind: 'gear', uid });
  const pickFlask = (uid: number) => togglePick({ kind: 'flaskStash', uid });
  // a salvaged or sold item leaves nothing to show, so the panel (a sheet on phones) closes
  const live = pick && isHeld(s, pick) ? pick : null;
  const selected = live?.kind === 'gear' || live?.kind === 'flaskStash' ? live.uid : null;
  const inBag = live?.kind === 'gear' && s.inventory.some((i) => i.uid === live.uid);
  const filterable = s.inventory.filter((i) => inventoryFilterAction(s, i) !== null).length;
  const pageRef = useRef<HTMLDivElement>(null);
  // the Hideout's Stash card (and other old Stash links) open this screen on the vault
  useEffect(() => setRoom(focusStash ? 'stash' : 'hero'), [focusStash]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setPick(null);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const guildUniques = guildGear(s).filter((item) => item.rarity === 'unique').length;
  const guildMaps = Object.values(s.account.maps ?? {}).reduce((total, count) => total + count, 0);
  const narrow = useNarrow(pageRef, NARROW_PX);
  const panel = live && <StashItemActions key={selectionKey(live)} s={s} pick={live} onClear={() => setPick(null)} />;
  const swap = (next: 'hero' | 'stash') => {
    setRoom(next);
    setPick(null);
  };
  return (
    <div className="page inv-page" ref={pageRef}>
      <div className="room-bar">
        <h1>Inventory</h1>
        <div className="room-tabs" role="tablist">
          <button role="tab" aria-selected={room === 'hero'} style={{ ['--room' as string]: `url(${placeArt('armoury')})` }} onClick={() => swap('hero')}><b>Equipment</b></button>
          <button role="tab" aria-selected={room === 'stash'} style={{ ['--room' as string]: `url(${placeArt('vault')})` }} onClick={() => swap('stash')}><b>Stash</b></button>
        </div>
        <span className="room-gap" />
        {guildUniques > 0 && <button className="btn sm" title="Shared uniques waiting in the Guild Stash" onClick={() => openGuildStash('uniques')}>Guild Uniques ({fmt(guildUniques)})</button>}
        {guildMaps > 0 && <button className="btn sm" title="Shared maps waiting in the Guild Stash" onClick={() => openGuildStash('maps')}>Guild Maps ({fmt(guildMaps)})</button>}
        <span className="room-purse"><CurrencyAmount id="gold" amount={s.storage.bank.gold ?? 0} label="gold" /></span>
      </div>
      <div className={`rooms ${room} ${narrow ? 'narrow' : ''}`}>
        <div className="room-main">
          {room === 'hero' ? (
            <>
              <HeroHall s={s} d={d} selected={selected} onPick={pickItem} onPickFlask={pickFlask} />
              {!narrow && <HeroDrawers s={s} d={d} />}
            </>
          ) : (
            <StashPanel
              s={s}
              go={go}
              tab={stashTab}
              setTab={setStashTab}
              page={here}
              setPage={setStashPage}
              selected={selected}
              onPick={(it) => pickItem(it.uid)}
              onPickFlask={(f) => pickFlask(f.uid)}
              onPickStack={(id) => togglePick({ kind: 'bank', id })}
              onPickMap={(id) => togglePick({ kind: 'maps', id })}
              onPickGem={(kind, uid) => togglePick({ kind, uid })}
            />
          )}
        </div>
        <div className="room-side">
          <Pack
            short={room === 'stash'}
            s={s}
            selected={selected}
            onPick={(it) => pickItem(it.uid)}
            actions={
              <>
                <button
                  className="btn sm"
                  disabled={!filterable}
                  title="Apply your loot filter's Send to stash and auto-salvage rules to what you're carrying"
                  onClick={() => game.act((st, ctx) => void runFilterOnInventory(st, ctx))}
                >
                  Run filter{filterable ? ` (${filterable})` : ''}
                </button>
                <button className="btn sm" disabled={!s.inventory.length} title={`Fills stash page ${here + 1}`} onClick={() => game.act((st, ctx) => void stashItems(st, ctx, st.inventory.map((i) => i.uid), here))}>
                  Stash all
                </button>
              </>
            }
          />
          {room === 'hero' && narrow && <HeroDrawers s={s} d={d} />}
        </div>
        {panel && !narrow && <aside className={`room-panel ${inBag ? 'over-main' : 'over-side'}`}>{panel}</aside>}
      </div>
      {/* on a narrow screen the panel is a sheet over everything, opened by picking an item */}
      {narrow &&
        panel &&
        createPortal(
          <div className="inv-sheet" role="dialog" aria-label="Item">
            <div className="inv-sheet-backdrop" onClick={() => setPick(null)} />
            <div className="inv-sheet-body">{panel}</div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** True while the element is narrower than `px`: the Inventory screen's own width, not the window's. */
function useNarrow(ref: RefObject<HTMLElement | null>, px: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setNarrow(el.clientWidth < px);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, px]);
  return narrow;
}
