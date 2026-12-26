import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ACTIVE_GEMS, activeGemDef, gemReqLevel, supportGemDef, type GemAttr } from '../../data/gems';
import { supportReason } from '../../engine/gems';
import { GemKindChips, kindMatches, nameHas, type GemKind } from '../components/GemFilters';
import { currencyDef, MATERIALS } from '../../data/materials';
import { characterLevel } from '../../engine/character';
import { flaskName, flaskValue, sellFlasks } from '../../engine/flasks';
import { buyGem, buyOffer, gemShopOffers, nextGemShopArea, offerName, rerollCost, rerollVendor, sellItems, sellMaterial } from '../../engine/hideout';
import { itemName, sellValue } from '../../engine/items';
import { MATERIAL_GROUPS } from '../components/StashPanel';
import { equipReason } from '../../engine/equipment';
import type { GameState, Item, Rarity, ShopId, VendorOffer } from '../../engine/types';
import '../round2-session3.css';
import '../places/inventory.css';
import './town.css';
import { baseDef } from '../../data/bases';
import { game, useGame } from '../../game';
import { fmt, fmtTime, GameIcon, MatIcon, Tabs, Tooltip } from '../components/common';
import { FlaskIcon, FlaskTip } from '../components/FlaskView';
import { GemIcon, GemTip, SupportTip } from '../components/GemView';
import { ItemTile } from '../components/Inventory';
import { gearVerdict } from '../../engine/gearVerdict';
import { VerdictLine, VerdictMark, VerdictStrip } from '../components/GearVerdict';
import { Icon } from '../components/Icon';
import { placeArt, type Place } from '../places/art';
import { bagFull, stashedItems } from '../../engine/storage';
import { ItemIcon, ItemTip } from '../components/ItemView';

type Stall = ShopId | 'sell';

/** The four stalls: what they sell, who stands behind each, the place they stand in, and what they say. */
const STALLS: { id: Stall; name: string; sells: string; keeper: string; line: string; place: Place; sign: ReactNode }[] = [
  { id: 'magic', name: 'Magic', sells: 'Wands, rings, flasks, orbs', keeper: 'Ilsa', line: 'Everything glows. Most of it is meant to.', place: 'town_magic', sign: <ItemIcon item={{ baseId: 'driftwood_wand' } as Item} size={26} /> },
  { id: 'armour', name: 'Armoury', sells: 'Weapons and armour', keeper: 'Varro', line: 'If it dents, bring it back. If you dent, don\u2019t.', place: 'town_armour', sign: <ItemIcon item={{ baseId: 'plate_vest' } as Item} size={26} /> },
  { id: 'gems', name: 'Gems', sells: 'Skills and supports', keeper: 'The Gemwright', line: 'Every cut I know, and I never run out.', place: 'town_gems', sign: <GemIcon def={ACTIVE_GEMS[0]} size={34} /> },
  { id: 'sell', name: 'Sell', sells: 'Turn your things into gold', keeper: 'The Pawnbroker', line: 'Put it on the scale. I pay in gold.', place: 'town_pawn', sign: <MatIcon id="gold" size={34} /> },
];

const PHONE = '(max-width: 860px)';
/** On a phone the shop is as tall as it needs to be; anywhere bigger it fills the window exactly. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(PHONE);
    if (!m) return;
    const on = () => setPhone(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return phone;
}

/** The room an element has, kept up to date as the window changes. */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setRoom((r) => (r.w === el.clientWidth && r.h === el.clientHeight ? r : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, room] as const;
}

/** As many things as fit the room at a time, with arrows (or the mouse wheel) to turn to the rest. Nothing scrolls. */
function Paged<T>({ items, cell, onPhone, of, className = '', empty }: { items: T[]; cell: [w: number, h: number]; onPhone: [across: number, count: number]; of: (item: T) => ReactNode; className?: string; empty?: ReactNode }) {
  const phone = usePhone();
  const [ref, room] = useRoom();
  const [page, setPage] = useState(0);
  const turned = useRef(0);
  const across = phone ? onPhone[0] : Math.max(1, Math.floor(room.w / cell[0]));
  const down = Math.max(1, Math.floor(room.h / cell[1]));
  const per = phone ? onPhone[1] : across * down;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const at = Math.min(page, pages - 1);
  const turn = (by: number) => setPage(Math.max(0, Math.min(pages - 1, at + by)));
  return (
    <div className={`tw-paged ${className}`}>
      <div ref={ref} className="tw-room" onWheel={(e) => {
        if (phone || pages < 2 || Math.abs(e.deltaY) < 4 || e.timeStamp - turned.current < 260) return;
        turned.current = e.timeStamp;
        turn(e.deltaY > 0 ? 1 : -1);
      }}>
        {items.length === 0 ? empty : (
          <div className="tw-cells" style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))`, ...(phone ? {} : { gridTemplateRows: `repeat(${down}, minmax(0, ${Math.round(cell[1] * 1.3)}px))` }) }}>
            {items.slice(at * per, (at + 1) * per).map(of)}
          </div>
        )}
      </div>
      {pages > 1 && (
        <div className="tw-turn">
          <button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => turn(-1)}>‹</button>
          <span className="num">{at + 1} / {pages}</span>
          <button type="button" aria-label="Next page" disabled={at === pages - 1} onClick={() => turn(1)}>›</button>
        </div>
      )}
    </div>
  );
}

/** Gear stands in the order you'd look for it: weapons first, then what you wear, then flasks and orbs. */
const ORDER = ['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots', 'belt', 'amulet', 'ring'];
const rank = (o: VendorOffer) => (o.item ? ORDER.indexOf(baseDef(o.item.baseId).slot) : o.kind === 'flask' ? 20 : 30);

/** A gem's attribute (Str, Dex or Int), which colours its card. */
function offerAttr(o: VendorOffer): GemAttr | null {
  if (o.gemId) return activeGemDef(o.gemId).attr;
  if (o.supportId) return supportGemDef(o.supportId).attr;
  return null;
}

/** How many of this gem you already own, in the bag or socketed on your bar. */
function gemOwnedCount(s: GameState, o: VendorOffer): number {
  if (o.gemId) return s.storage.gems.filter((g) => g.gemId === o.gemId).length + s.skillBar.filter((g) => g?.gemId === o.gemId).length;
  return s.storage.supportGems.filter((g) => g.supportId === o.supportId).length + s.skillBar.reduce((a, g) => a + (g?.supports.filter((x) => x?.supportId === o.supportId).length ?? 0), 0);
}

function OfferIcon({ o }: { o: VendorOffer }) {
  if (o.item) return <ItemIcon item={o.item} size={48} />;
  if (o.flask) return <FlaskIcon f={o.flask} size={66} />;
  if (o.gemId) return <GemIcon def={activeGemDef(o.gemId)} size={60} />;
  if (o.supportId) return <GemIcon def={supportGemDef(o.supportId)} size={54} support />;
  return <MatIcon id={o.currencyId!} size={62} />;
}

function offerTip(s: GameState, o: VendorOffer) {
  if (o.item) return <ItemTip item={o.item} state={s} />;
  if (o.flask) return <FlaskTip f={o.flask} />;
  if (o.gemId) return <GemTip state={s} def={activeGemDef(o.gemId)} />;
  if (o.supportId) return <SupportTip supportId={o.supportId} />;
  const def = currencyDef(o.currencyId!);
  return (
    <div className="tip">
      <div className="tip-title" style={{ color: 'var(--currency)' }}>
        {def.name}
      </div>
      <div>{def.desc}</div>
    </div>
  );
}

/** Rarity tint for the offer card (items by rarity, gems blue, orbs currency-gold). */
function rarityClass(o: VendorOffer): string {
  if (o.item) return `rar-${o.item.rarity}`;
  if (o.flask) return o.flask.rarity === 'magic' ? 'rar-magic' : 'rar-normal';
  if (o.gemId || o.supportId) return 'rar-gem';
  return 'rar-currency';
}

function nameClass(o: VendorOffer): string {
  if (o.item) return `rarity-${o.item.rarity}`;
  if (o.flask?.rarity === 'magic' || o.gemId || o.supportId) return 'magic-text';
  if (o.currencyId) return 'currency-text';
  return '';
}

/** Why an offer can't be bought right now, in a word or two for its price tag. */
function cantBuy(s: GameState, o: VendorOffer): string | null {
  const gem = o.gemId ?? o.supportId;
  if (gem && gemReqLevel(gem) > characterLevel(s)) return `Level ${gemReqLevel(gem)}`;
  if (o.kind === 'item' && bagFull(s)) return 'Bag full';
  return null;
}

function buy(o: VendorOffer) {
  const gem = o.gemId ?? o.supportId;
  game.act((st, ctx) => (gem ? buyGem(st, ctx, gem) : buyOffer(st, ctx, o.id)));
}

function PriceTag({ s, o, big }: { s: GameState; o: VendorOffer; big?: boolean }) {
  const short = o.price - (s.storage.bank.gold ?? 0);
  const why = cantBuy(s, o);
  return (
    <button type="button" className={`tw-tag ${big ? 'big' : ''}`} disabled={!!why || short > 0} title={why ?? (short > 0 ? `${fmt(short)} gold short` : `Buy for ${fmt(o.price)} gold`)} aria-label={`Buy ${offerName(o)} for ${fmt(o.price)} gold`} onClick={() => buy(o)}>
      <MatIcon id="gold" size={big ? 22 : 16} />
      <b className="num">{fmt(o.price)}</b>
      <span>{why ?? (short > 0 ? (big ? `${fmt(short)} short` : 'short') : 'Buy')}</span>
    </button>
  );
}

/** One thing standing on a shelf: its picture, its name and its price tag. Click it for a closer look. */
function Good({ s, o, looking, onLook }: { s: GameState; o: VendorOffer; looking: boolean; onLook: () => void }) {
  const attr = offerAttr(o);
  const owned = o.gemId || o.supportId ? gemOwnedCount(s, o) : 0;
  const fits = o.supportId ? s.skillBar.some((b) => b && !supportReason(b, o.supportId!)) : false;
  const verdict = o.item ? gearVerdict(s, o.item) : null;
  const why = o.item ? equipReason(s, o.item) : null;
  return (
    <div className={`tw-good ${rarityClass(o)} ${attr ?? ''} ${looking ? 'looking' : ''}`}>
      <Tooltip content={offerTip(s, o)}>
        <button type="button" className="tw-ware" aria-pressed={looking} onClick={onLook}>
          <span className="tw-ware-art"><OfferIcon o={o} /></span>
          <VerdictMark verdict={verdict} />
          {why && <span className="tw-locked" title={why}><Icon name="lock" size={14} /></span>}
          {owned > 0 && <span className="tw-owned num" title={`You have ${owned}`}>×{owned}</span>}
          {(o.gemId || o.supportId) && owned === 0 && <span className="tw-new">New</span>}
          {fits && <span className="tw-fits" title="Fits a skill on your bar">Fits</span>}
          <b className={nameClass(o)}>{offerName(o)}</b>
          {o.item && <VerdictLine verdict={verdict} why={why} />}
        </button>
      </Tooltip>
      <PriceTag s={s} o={o} />
    </div>
  );
}

/** A gear shop's goods, all on show at once: as few and as large as the room allows. */
function Shelf({ s, goods, look, setLook }: { s: GameState; goods: VendorOffer[]; look: string | null; setLook: (id: string | null) => void }) {
  const phone = usePhone();
  const [ref, room] = useRoom();
  let best = { across: 2, size: 160 };
  if (!phone && room.w) {
    best = { across: 1, size: 0 };
    for (let across = 1; across <= goods.length; across++) {
      const size = Math.min(room.w / across, room.h / Math.ceil(goods.length / across) / 1.24, 250);
      if (size > best.size) best = { across, size };
    }
  }
  return (
    <div ref={ref} className="tw-room">
      <div className="tw-goods" style={{ gridTemplateColumns: `repeat(${best.across}, minmax(0, 1fr))`, ['--k' as string]: best.size / 168 } as CSSProperties}>
        {goods.map((o) => <Good key={o.id} s={s} o={o} looking={look === String(o.id)} onLook={() => setLook(look === String(o.id) ? null : String(o.id))} />)}
      </div>
    </div>
  );
}

/** The thing you picked up off the shelf: everything about it, what it would do for you, and a big Buy button. */
function CloserLook({ s, o, onClose }: { s: GameState; o: VendorOffer; onClose: () => void }) {
  const fits = o.supportId ? s.skillBar.flatMap((b) => (b && !supportReason(b, o.supportId!) ? [activeGemDef(b.gemId).name] : [])) : [];
  const why = o.item ? equipReason(s, o.item) : null;
  return (
    <aside className="tw-look" aria-label={offerName(o)}>
      <button type="button" className="btn sm ghost tw-look-close" aria-label="Close" onClick={onClose}><Icon name="close" size={12} /></button>
      <div className="tw-look-in">
      <span className={`tw-look-art ${rarityClass(o)} ${offerAttr(o) ?? ''}`}><OfferIcon o={o} /></span>
      {why && <p className="bad small">{why}</p>}
      {o.item && <VerdictStrip s={s} item={o.item} />}
      {offerTip(s, o)}
      {o.supportId && <p className="small">{fits.length ? `Fits ${fits.join(', ')}` : 'Fits nothing on your skill bar'}</p>}
      </div>
      <PriceTag s={s} o={o} big />
    </aside>
  );
}

/** The Gem shop's shelf is fixed; the other two sell from the restocking stock. */
function shopWares(s: GameState, shop: ShopId): VendorOffer[] {
  return shop === 'gems' ? gemShopOffers(s) : s.vendor.stock.filter((o) => o.shop === shop);
}

function GearStall({ s, shop, look, setLook }: { s: GameState; shop: 'magic' | 'armour'; look: string | null; setLook: (id: string | null) => void }) {
  const wares = shopWares(s, shop);
  if (!wares.length) return <div className="tw-bare"><b>Sold out</b><span>New stock in {fmtTime(Math.max(0, s.vendor.refreshAt - s.clock))}</span></div>;
  return <Shelf s={s} goods={[...wares].sort((x, y) => rank(x) - rank(y))} look={look} setLook={setLook} />;
}

const CASES: { id: GemAttr; name: string }[] = [{ id: 'str', name: 'Strength' }, { id: 'dex', name: 'Dexterity' }, { id: 'int', name: 'Intelligence' }];

/** The Gem shop: a glass case for each attribute, side by side. Click a case's name to open just that one wide. */
function GemStall({ s, look, setLook }: { s: GameState; look: string | null; setLook: (id: string | null) => void }) {
  const phone = usePhone();
  const wares = shopWares(s, 'gems');
  const [tab, setTab] = useState<'gem' | 'support'>('gem');
  const [search, setSearch] = useState('');
  const [picked, setAttr] = useState<GemAttr | null>(null);
  const [kind, setKind] = useState<GemKind>('all');
  const [fits, setFits] = useState(false);
  const attr = picked ?? (phone ? 'str' : null);
  const fitsBar = (supportId: string) => s.skillBar.some((b) => b && !supportReason(b, supportId));
  const goods = wares.filter((o) => {
    if (o.kind !== tab) return false;
    if (o.gemId) return kindMatches(activeGemDef(o.gemId), kind) && nameHas(activeGemDef(o.gemId).name, search);
    return (!fits || fitsBar(o.supportId!)) && nameHas(supportGemDef(o.supportId!).name, search);
  });
  const next = nextGemShopArea(s);
  return (
    <>
      <div className="tw-gem-tools">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'gem', label: 'Skills', count: wares.filter((o) => o.kind === 'gem').length },
            { id: 'support', label: 'Supports', count: wares.filter((o) => o.kind === 'support').length },
          ]}
        />
        {tab === 'gem' ? <GemKindChips kind={kind} setKind={setKind} /> : (
          <div className="gem-chips"><button className={`gem-chip ${fits ? 'active' : ''}`} aria-pressed={fits} onClick={() => setFits(!fits)} title="Only supports that fit a skill on your bar">Fits my skills</button></div>
        )}
        <input className="input" type="search" placeholder="Search by name" aria-label="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="tw-cases">
        {CASES.map((c) => {
          const inside = goods.filter((o) => offerAttr(o) === c.id);
          const open = !attr || attr === c.id;
          return (
            <section key={c.id} className={`tw-case ${c.id} ${open ? '' : 'shut'}`}>
              <button type="button" className="tw-case-name" aria-pressed={attr === c.id} title={attr === c.id && !phone ? 'Show all three cases' : `Only ${c.name} gems`} onClick={() => setAttr(attr === c.id && !phone ? null : c.id)}>
                <b>{c.name}</b><small className="num">{inside.length}</small>
              </button>
              {open && <Paged key={`${tab}${kind}${fits}${search}`} items={inside} cell={[88, 116]} onPhone={[3, 12]} empty={<p className="tw-none">None</p>}
                of={(o) => <Good key={o.id} s={s} o={o} looking={look === String(o.id)} onLook={() => setLook(look === String(o.id) ? null : String(o.id))} />} />}
            </section>
          );
        })}
      </div>
      {next && <p className="tw-arrivals"><b className="num">{next.count}</b> more gem{next.count === 1 ? '' : 's'} when {next.zone.name} opens</p>}
    </>
  );
}

function SellTab({ s }: { s: GameState }) {
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [flasks, setFlasks] = useState<Set<number>>(new Set());
  const [piles, setPiles] = useState<Record<string, number>>({});
  const [withStash, setWithStash] = useState(false);
  const pool = withStash ? [...s.inventory, ...stashedItems(s)] : s.inventory;
  const toggle = (set: Set<number>, uid: number, apply: (n: Set<number>) => void) => {
    const n = new Set(set);
    if (n.has(uid)) n.delete(uid);
    else n.add(uid);
    apply(n);
  };
  const pickedItems = pool.filter((i) => picked.has(i.uid));
  const pickedFlasks = s.storage.flaskStash.filter((f) => flasks.has(f.uid));
  const pickedGold = pickedItems.reduce((a, i) => a + sellValue(i), 0);
  const flaskGold = pickedFlasks.reduce((a, f) => a + flaskValue(f), 0);
  const byRarity = (r: Rarity) => pool.filter((i) => i.rarity === r);
  const held = (id: string) => s.storage.bank[id] ?? 0;
  const mats = MATERIALS.filter((m) => m.kind !== 'gold' && held(m.id) > 0).sort((a, b) => b.value * held(b.id) - a.value * held(a.id));
  const [junk, setJunk] = useState(false);
  const [find, setFind] = useState('');
  const [kind, setKind] = useState('gear');
  const wanted = mats.filter((m) => (junk || m.value > 0) && m.name.toLowerCase().includes(find.trim().toLowerCase()));
  const grouped = new Set(MATERIAL_GROUPS.flatMap((g) => g.kinds));
  const kinds = [
    ...MATERIAL_GROUPS.map((g) => ({ label: g.label, list: wanted.filter((m) => g.kinds.includes(m.kind)) })),
    { label: 'Orbs, keys and the rest', list: wanted.filter((m) => !grouped.has(m.kind)) },
  ].filter((g) => g.list.length);
  const spare = s.storage.flaskStash;
  const finding = find.trim() !== '';
  const showing = finding ? '' : kinds.some((g) => g.label === kind) || (kind === 'flasks' && spare.length) ? kind : 'gear';
  const worthless = mats.filter((m) => !(m.value > 0)).length;
  const pickedMats = mats.filter((m) => piles[m.id] > 0).map((m) => ({ m, n: Math.min(piles[m.id], held(m.id)) }));
  const matGold = pickedMats.reduce((a, { m, n }) => a + n * m.value, 0);
  const count = pickedItems.length + pickedFlasks.length + pickedMats.length;
  const pile = (id: string, n: number) => setPiles((p) => ({ ...p, [id]: Math.max(0, Math.min(held(id), n)) }));
  const sell = () => {
    const items = pickedItems.map((i) => i.uid);
    const fl = pickedFlasks.map((f) => f.uid);
    game.act((st, ctx) => {
      if (items.length) sellItems(st, ctx, items);
      if (fl.length) sellFlasks(st, ctx, fl);
      for (const { m, n } of pickedMats) sellMaterial(st, ctx, m.id, n, m.value);
    });
    setPiles({});
    setPicked(new Set());
    setFlasks(new Set());
  };

  const pileTile = (m: (typeof mats)[number]) => {
    const n = Math.min(piles[m.id] ?? 0, held(m.id));
    return (
      <div key={m.id} className={`tw-mat ${n ? 'on' : ''}`}>
        <button type="button" title={`${m.name}: ${fmt(m.value)} gold each. Click to put 10 on the scale.`} onClick={() => pile(m.id, n + 10)}>
          <MatIcon id={m.id} size={44} />
          <span>{m.name}</span>
          <i className="num">{n ? `${fmt(n)} / ${fmt(held(m.id))}` : fmt(held(m.id))}</i>
          {n === 0 && <small title={`${fmt(m.value)} gold each`}><MatIcon id="gold" size={14} /> {m.value > 0 ? <>{fmt(m.value)} each</> : 'Worth nothing'}</small>}
        </button>
        {n > 0 && <div><button type="button" onClick={() => pile(m.id, 0)}>None</button><button type="button" disabled={n >= held(m.id)} onClick={() => pile(m.id, held(m.id))}>All</button></div>}
      </div>
    );
  };
  const shelf = (id: string, name: string, art: ReactNode, n: number) => (
    <button key={id} type="button" aria-pressed={showing === id} title={name} onClick={() => { setKind(id); setFind(''); }}>{art}<span>{name}</span><small className="num">{fmt(n)}</small></button>
  );

  return (
    <>
      <aside className="tw-scale" aria-label="On the scale">
        <div className="tw-pan">
          {count === 0 && <p>Click things to put them on the scale</p>}
          {pickedItems.map((i) => <Tooltip key={i.uid} content={<ItemTip item={i} state={s} />}><button type="button" className={`rar-${i.rarity}`} aria-label={`Take ${itemName(i)} off the scale`} onClick={() => toggle(picked, i.uid, setPicked)}><ItemIcon item={i} size={28} /></button></Tooltip>)}
          {pickedFlasks.map((f) => <button key={f.uid} type="button" aria-label={`Take ${flaskName(f)} off the scale`} title={flaskName(f)} onClick={() => toggle(flasks, f.uid, setFlasks)}><FlaskIcon f={f} size={38} /></button>)}
          {pickedMats.map(({ m, n }) => <button key={m.id} type="button" aria-label={`Take ${m.name} off the scale`} title={m.name} onClick={() => pile(m.id, 0)}><MatIcon id={m.id} size={30} /><i className="num">{fmt(n)}</i></button>)}
        </div>
        <div className="tw-scale-go">
          <div className="tw-total"><MatIcon id="gold" size={30} /><b className="num">{fmt(pickedGold + flaskGold + matGold)}</b></div>
          <button className="btn primary tw-sell-go" disabled={!count} onClick={sell}>{count ? `Sell ${count} thing${count === 1 ? '' : 's'}` : 'Sell'}</button>
          {count > 0 && <button className="btn sm ghost" onClick={() => (setPicked(new Set()), setFlasks(new Set()), setPiles({}))}>Clear</button>}
        </div>
      </aside>
      <div className="tw-counter tw-sell">
        <nav className="tw-kinds" aria-label="What to sell">
          {shelf('gear', 'Gear', <ItemIcon item={{ baseId: 'plate_vest' } as Item} size={22} />, pool.length)}
          {spare.length > 0 && shelf('flasks', 'Flasks', <FlaskIcon f={spare[0]} size={30} />, spare.length)}
          {kinds.map((g) => shelf(g.label, g.label, <MatIcon id={g.list[0].id} size={28} />, g.list.length))}
        </nav>
        <div className="tw-sell-main">
          <div className="tw-sell-head">
            <h3>{finding ? 'Found' : showing === 'gear' ? (withStash ? 'Bag and stash' : 'Your bag') : showing === 'flasks' ? 'Spare flasks' : showing}</h3>
            {showing === 'gear' && <label className="check"><input type="checkbox" checked={withStash} onChange={(e) => (setWithStash(e.target.checked), setPicked(new Set()))} /> Show stash too</label>}
            <span className="grow" />
            {showing === 'gear' ? (['normal', 'magic', 'rare'] as Rarity[]).map((r) => {
              const list = byRarity(r);
              return <button key={r} className={`btn sm rar-${r}`} disabled={!list.length} onClick={() => setPicked(new Set(list.map((i) => i.uid)))}>All {r} ({list.length})</button>;
            }) : showing !== 'flasks' && (
              <>
                {worthless > 0 && <button type="button" className="btn sm ghost" aria-pressed={junk} onClick={() => setJunk(!junk)}>{junk ? 'Hide worthless' : `Show ${worthless} worthless`}</button>}
                <input className="input tw-find" type="search" placeholder="Find a material" aria-label="Find a material" value={find} onChange={(e) => setFind(e.target.value)} />
              </>
            )}
          </div>
          {showing === 'gear' ? (
            <Paged key={`gear${withStash}`} className="item-paged" items={[...pool].reverse()} cell={[88, 88]} onPhone={[5, 25]}
              empty={<p className="tw-none">{withStash ? 'Your bag and stash have no gear.' : 'Your bag is empty. Tick "Show stash too" to sell stashed gear.'}</p>}
              of={(i) => <ItemTile key={i.uid} item={i} s={s} compact verdict selected={picked.has(i.uid)} figure={fmt(sellValue(i))} onClick={() => toggle(picked, i.uid, setPicked)} />} />
          ) : showing === 'flasks' ? (
            <Paged key="flasks" items={spare} cell={[122, 126]} onPhone={[3, 12]} of={(f) => (
              <Tooltip key={f.uid} content={<FlaskTip f={f} />}>
                <button type="button" className="tw-mat" aria-pressed={flasks.has(f.uid)} onClick={() => toggle(flasks, f.uid, setFlasks)}>
                  <FlaskIcon f={f} size={46} />
                  <span className={f.rarity === 'magic' ? 'magic-text' : ''}>{flaskName(f)}</span>
                  <small><MatIcon id="gold" size={12} /> {fmt(flaskValue(f))}</small>
                </button>
              </Tooltip>
            )} />
          ) : (
            <Paged key={`${showing}${find}`} items={finding ? wanted : kinds.find((g) => g.label === showing)!.list} cell={[122, 126]} onPhone={[3, 12]} of={pileTile} empty={<p className="tw-none">Nothing like that to sell.</p>} />
          )}
        </div>
      </div>
    </>
  );
}

/** The Town: walk up to a stall, see who's behind it, and buy straight off their shelves. */
export function TraderPage() {
  const s = useGame();
  const [tab, setTab] = useState<Stall>('magic');
  const [look, setLook] = useState<string | null>(null);
  const stall = STALLS.find((x) => x.id === tab)!;
  const gold = s.storage.bank.gold ?? 0;
  const cost = rerollCost(s);
  const looking = tab !== 'sell' && look !== null ? shopWares(s, tab).find((o) => String(o.id) === look) : undefined;
  const walk = (next: Stall) => {
    setTab(next);
    setLook(null);
  };
  return (
    <div className={`page town-page at-${tab}`}>
      <div className="tw-doors">
        <div role="tablist" aria-label="Shops">
          {STALLS.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => walk(x.id)}>
              {x.sign}
              <span><b>{x.name}</b><small>{x.sells}</small></span>
            </button>
          ))}
        </div>
        <span className="tw-gold" title="Your gold"><MatIcon id="gold" size={26} /><b className="num">{fmt(gold)}</b></span>
      </div>
      <div className="tw-stage" style={{ ['--scene' as string]: `url(${placeArt(stall.place)})` } as CSSProperties}>
        {!looking && (
          <div className="tw-keeper">
            <h1>{stall.keeper}</h1>
            <p>{stall.line}</p>
            {(tab === 'magic' || tab === 'armour') && (
              <button type="button" className="btn tw-restock" disabled={gold < cost} title={`New goods in both gear shops now.${(s.vendor.rerolls ?? 0) > 0 ? ' The price doubles each time until the next free restock.' : ''} Upgrade the Town Market in your Hideout for more stock and faster restocks.`} onClick={() => game.act((st, ctx) => rerollVendor(st, ctx))}>
                Restock <MatIcon id="gold" size={14} /> {fmt(cost)}
                <small><GameIcon name="clock" size={11} /> free in {fmtTime(Math.max(0, s.vendor.refreshAt - s.clock))}</small>
              </button>
            )}
          </div>
        )}
        {looking && <CloserLook key={look} s={s} o={looking} onClose={() => setLook(null)} />}
        {tab === 'sell' ? <SellTab s={s} /> : (
          <div className="tw-counter">
            {tab === 'gems' ? <GemStall s={s} look={look} setLook={setLook} /> : <GearStall key={tab} s={s} shop={tab} look={look} setLook={setLook} />}
          </div>
        )}
      </div>
    </div>
  );
}
