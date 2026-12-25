import { useEffect, useRef, useState } from 'react';
import { CORRUPTED_ITEM, VALOR_ORB, VALOR_SOURCE } from '../../data/corruption';
import { ESSENCES, FOSSILS, fossilDef, SEAL, WAX } from '../../data/craftMats';
import { WHETSTONE } from '../../data/expedition';
import { INSTILL_CONDITIONS } from '../../data/flasks';
import { AUTO_CRAFT_BENCH_LEVEL, BENCH_BUILT_LEVEL, BENCH_CRAFTS } from '../../data/hideout';
import { currencyDef } from '../../data/materials';
import { ALL_RUNES, runeDef } from '../../data/runes';
import { ENKINDLING_OPTIONS } from '../../data/skillingCraft';
import { actOpen } from '../../data/zones';
import { equipFlask, unequipFlask } from '../../engine/combat';
import { applyCraft, applyFlaskCraft, craftReason, previewCraft, previewFlaskCraft, type CraftOp, type CraftPreview, type FlaskOp, type FlaskPreview } from '../../engine/craftPreview';
import { benchCraftCost, craftedModifierLimit, findItem, FOSSIL_ORBS, isCraftLocked, SEAL_ORBS, tinkerDustCost } from '../../engine/crafting';
import { findFlask, FLASK_ORBS } from '../../engine/flasks';
import { stationLevel } from '../../engine/hideout';
import { equipFrom, equipFromReason, locateItem, moveToBag, moveToStash, salvageAny, salvageReason, toBagReason, toStashReason } from '../../engine/itemActions';
import { affixRangeText, allMods, describeMod, itemName, salvageValue } from '../../engine/items';
import { affixDef } from '../../data/affixes';
import type { FlaskInstance, GameState, Item } from '../../engine/types';
import { game } from '../../game';
import { BENCH_MATERIAL_GROUPS, CostHave, MaterialChoices } from './BenchMaterials';
import { EmptyState, fmt, GameIcon, MatIcon, Tabs, type TabDef } from './common';
import { CraftButton, CraftTile, CraftTools, ItemSlots, modIdsOf, ownedText, poolText, PreviewBox, useBench, type Bench } from './CraftBench';
import { CraftUntilCard } from './CraftUntilCard';
import { FlaskTip } from './FlaskView';
import { GuildItemTransfer } from './GuildTransferActions';
import { VerdictStrip } from './GearVerdict';
import { Icon } from './Icon';
import { ItemTip } from './ItemView';
import { SkillingCraftTab } from './SkillingCraftTab';
import '../round2-session3.css';

const ORB_ORDER = ['transmute', 'augment', 'alteration', 'regal', 'alchemy', 'chaos', 'exalted', 'annul', 'scour', 'divine', 'fractured'];
const PINNACLE_SIGILS = ['exile_doom_sigil', 'architect_doom_sigil', 'void_sigil'];

type CraftTab = 'orbs' | 'bench' | 'materials' | 'skilling' | 'auto';
type BenchCraftCategory = 'all' | 'defences' | 'offense' | 'attributes' | 'meta';

/** Where more of a material family comes from, as the bench's material list says it. */
const groupSource = (id: string) => BENCH_MATERIAL_GROUPS.find((g) => g.id === id)?.source.toLowerCase() ?? 'the world';

/** Changes whenever something that decides a craft does. */
const benchStamp = (s: GameState, target: Item | FlaskInstance | undefined) =>
  JSON.stringify([target, s.storage.bank, s.skills, s.account.hideout.bench, s.action?.kind === 'craft' && s.action.uid, s.inventory.length]);

/** "Needs Bench 4": what a locked crafting tool shows, so players see what an upgrade brings. */
function NeedsBench({ level }: { level: number }) {
  return (
    <span className="needs-bench" title={`Upgrade the Crafting Bench in your Hideout to level ${level}`}>
      <GameIcon name="lock" size={11} color="currentColor" /> Needs Bench {level}
    </span>
  );
}

/** Orbs, enchanting and belt slots for the selected flask. */
function FlaskCraft({ s, f }: { s: GameState; f: FlaskInstance }) {
  const slotIndex = s.flaskSlots.findIndex((x) => x?.uid === f.uid);
  const bank = s.storage.bank;
  const bench = useBench<FlaskOp, FlaskPreview>({
    stamp: benchStamp(s, f),
    look: (op) => previewFlaskCraft(s, f.uid, op),
    reason: (op) => previewFlaskCraft(s, f.uid, op).reason,
    run: (op) => !game.act((st, ctx) => applyFlaskCraft(st, ctx, f.uid, op)),
    modIds: () => [],
  });
  const op = bench.active?.op;
  const mat = op && (op.k === 'orb' ? op.id : op.k === 'instill' ? 'instill' : 'enkindling_brew');
  return (
    <div className="craft-section">
      <PreviewBox bench={bench} owned={mat && ownedText(s, mat)} />
      <CraftTools bench={bench}>
        <div className="craft-orbs">
          {FLASK_ORBS.map((orb) => <CraftTile key={orb} bench={bench} op={{ k: 'orb', id: orb }} mat={orb} name={currencyDef(orb).short} count={`×${fmt(bank[orb] ?? 0)}`} />)}
        </div>
        <div className="section-label">Instilling Orb ×{fmt(bank.instill ?? 0)} · the flask then drinks itself when…</div>
        <div className="craft-mod-picks">
          {INSTILL_CONDITIONS.filter((c) => !c.act || actOpen(c.act)).map((c) => (
            <CraftButton key={c.id} bench={bench} op={{ k: 'instill', id: c.id }} name="Instilling Orb">{c.label}</CraftButton>
          ))}
        </div>
        <div className="section-label">Enkindling Brew ×{fmt(bank.enkindling_brew ?? 0)} · Alchemy 72</div>
        <div className="craft-mod-picks">
          {(['effect', 'duration'] as const).map((mode) => (
            <CraftButton key={mode} bench={bench} op={{ k: 'enkindle', id: mode }} name="Enkindling Brew">{ENKINDLING_OPTIONS[mode].label}</CraftButton>
          ))}
        </div>
      </CraftTools>
      <div className="section-label">Belt</div>
      {slotIndex >= 0 ? (
        <button className="btn sm" onClick={() => game.act((st) => unequipFlask(st, slotIndex))}>
          Take off belt (slot {slotIndex + 1})
        </button>
      ) : (
        <div className="row wrap" style={{ gap: 6 }}>
          {s.flaskSlots.map((x, i) => (
            <button key={i} className="btn sm" onClick={() => game.act((st) => equipFlask(st, f.uid, i))}>
              {x ? `Swap into ${i + 1}` : `Put in slot ${i + 1}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Equip · To inventory · To stash · Salvage for the selected item, wherever it is. */
function MoveActions({ s, item, onGone }: { s: GameState; item: Item; onGone: () => void }) {
  const uid = item.uid;
  const place = locateItem(s, uid);
  if (!place) return null;
  const actions: { label: string; reason: string | null; run: () => string | null; danger?: boolean; tut?: string; gone?: boolean }[] = [
    { label: 'Equip', reason: equipFromReason(s, uid), run: () => game.act((st, ctx) => equipFrom(st, ctx, uid)) },
    { label: place.at === 'equipped' ? 'Take off' : 'To inventory', reason: toBagReason(s, uid), run: () => game.act((st, ctx) => moveToBag(st, ctx, uid)) },
    { label: 'To stash', reason: toStashReason(s, uid), run: () => game.act((st, ctx) => moveToStash(st, ctx, uid)) },
    { label: `Salvage (${salvageValue(item)} dust)`, reason: salvageReason(s, uid), run: () => game.act((st, ctx) => salvageAny(st, ctx, uid)), danger: true, tut: 'salvage-item', gone: true },
  ];
  // leave out what can't apply here at all (equipping worn gear, sending a stashed item to the stash…)
  const shown = actions.filter((a) => !a.reason || !/^(Already|Take it off)/.test(a.reason));
  return (
    <div className="craft-moves">
      {shown.map((a) => (
        <button
          key={a.label}
          data-tut={a.tut}
          className={`btn sm ${a.danger ? 'danger' : a.label === 'Equip' ? 'primary' : ''}`}
          disabled={!!a.reason}
          title={a.reason ?? undefined}
          onClick={() => {
            if (!a.run() && a.gone) onGone();
          }}
        >
          {a.label}
        </button>
      ))}
      {place.at !== 'equipped' && place.at !== 'ground' && place.at !== 'offlineHaul' && (
        <GuildItemTransfer move={{ direction: 'deposit', kind: 'gear', uid }} reason={isCraftLocked(s, uid) ? 'Auto-craft is using this item' : undefined} />
      )}
    </div>
  );
}

/**
 * The item panel on the Inventory screen: the picked item or flask, moving it, and every crafting tool. Pointing at a
 * tool marks what it would do on the item itself (engine/craftPreview.ts); clicking does it.
 * Tools the Crafting Bench hasn't unlocked yet stay visible, greyed, with the level that unlocks them.
 */
export function CraftPanel({ s, uid, flaskUid, onClear }: { s: GameState; uid: number | null; flaskUid: number | null; onClear: () => void }) {
  const item = uid !== null ? findItem(s, uid) : undefined;
  const flask = flaskUid !== null ? findFlask(s, flaskUid) : undefined;
  if (item) return <GearCraft key={item.uid} s={s} item={item} onClear={onClear} />;
  const close = (
    <button className="btn sm ghost" title="Close" aria-label="Close" onClick={onClear}>
      <Icon name="close" size={12} />
    </button>
  );
  if (flask) {
    return (
      <div className="card craft-panel">
        <div className="craft-head"><span className="grow" />{close}</div>
        <FlaskTip f={flask} pinned />
        {s.storage.flaskStash.some((f) => f.uid === flask.uid) && (
          <div className="craft-moves">
            <GuildItemTransfer move={{ direction: 'deposit', kind: 'flaskStash', uid: flask.uid }} />
          </div>
        )}
        <FlaskCraft key={flask.uid} s={s} f={flask} />
      </div>
    );
  }
  return (
    <div className="card craft-panel">
      <EmptyState icon={<GameIcon name="bench" size={32} color="var(--dim)" />} title="Pick an item">
        Click anything in your inventory, your stash or on your character. Move it, salvage it or craft on it right here.
      </EmptyState>
    </div>
  );
}

/** What each craft is called in the history line. */
const spends = (op: CraftOp): string | undefined =>
  op.k === 'orb' || op.k === 'essence' || op.k === 'rune' ? op.id : op.k === 'whetstone' ? WHETSTONE : op.k === 'wax' ? WAX : undefined;

function GearCraft({ s, item, onClear }: { s: GameState; item: Item; onClear: () => void }) {
  const [history, setHistory] = useState<{ id: number; text: string; name: string; rarity: Item['rarity'] }[]>([]);
  const [fossil, setFossil] = useState<string | null>(null);
  const [seal, setSeal] = useState<string | null>(null);
  const [tab, setTab] = useState<CraftTab>('orbs');
  const [category, setCategory] = useState<BenchCraftCategory>('all');
  const [detail, setDetail] = useState(true);
  const uid = item.uid;
  const bank = s.storage.bank;
  const benchLvl = stationLevel(s, 'bench');
  const mods = allMods(item);

  const bench: Bench<CraftOp, CraftPreview> = useBench<CraftOp, CraftPreview>({
    stamp: benchStamp(s, item),
    look: (op) => previewCraft(s, uid, op),
    reason: (op) => craftReason(s, uid, op),
    run: (op, name) => {
      const err = game.act((st, ctx) => applyCraft(st, ctx, uid, op));
      if (err) return false;
      const now = findItem(game.state, uid);
      const paired = op.k === 'orb' ? [op.fossil && fossilDef(op.fossil)!.name, op.seal && "Forger's Seal"] : [];
      if (now) setHistory((h) => [{ id: Date.now() + Math.random(), text: [name, ...paired].filter(Boolean).join(' + '), name: itemName(now), rarity: now.rarity }, ...h].slice(0, 12));
      if (op.k === 'orb' && op.fossil && (game.state.storage.bank[op.fossil] ?? 0) < 1) setFossil(null);
      if (op.k === 'orb' && op.seal) setSeal(null);
      if (!now) onClear();
      return !!now;
    },
    modIds: () => modIdsOf(findItem(game.state, uid)),
  });

  /** an orb with whatever is paired with it, where the pairing applies */
  const orbOp = (id: string): CraftOp => ({
    k: 'orb',
    id,
    ...(fossil && FOSSIL_ORBS.has(id) ? { fossil } : {}),
    ...(seal && SEAL_ORBS.has(id) && mods.some((m) => m.affixId === seal) ? { seal } : {}),
  });
  const dustFor = (id: string) => tinkerDustCost(s, id, item);
  const orbTile = (id: string) => {
    const op = orbOp(id);
    const dust = dustFor(id);
    const c = currencyDef(id);
    return <CraftTile key={id} tut={`orb-${id}`} bench={bench} op={op} mat={id} name={c.short} paired={op.k === 'orb' && !!(op.fossil || op.seal)} count={dust !== null ? `${dust} dust` : `×${fmt(bank[id] ?? 0)}`} />;
  };
  const tile = (op: CraftOp, id: string) => <CraftTile key={id} bench={bench} op={op} mat={id} count={`×${fmt(bank[id] ?? 0)}`} />;

  const ownedFossils = FOSSILS.filter((f) => (bank[f.id] ?? 0) > 0);
  const seals = bank[SEAL] ?? 0;
  const benchCrafts = BENCH_CRAFTS.filter((b) => {
    if (category === 'all') return true;
    if (category === 'meta') return b.benchLevel >= 6;
    if (b.benchLevel >= 6) return false;
    if (category === 'defences') return ['flat_life', 'fire_res', 'cold_res', 'light_res', 'inc_armour', 'inc_evasion'].includes(b.affixId);
    if (category === 'offense') return ['attack_speed', 'added_phys', 'crit_chance', 'crit_multi', 'inc_elem'].includes(b.affixId);
    return ['strength', 'dexterity', 'intelligence', 'accuracy', 'flat_mana', 'flask_charges', 'skill_speed', 'item_rarity'].includes(b.affixId);
  }).sort((a, b) => Number(a.benchLevel > benchLvl) - Number(b.benchLevel > benchLvl) || a.benchLevel - b.benchLevel);

  const tabs: TabDef<CraftTab>[] = [
    { id: 'orbs', label: 'Currency' },
    { id: 'materials', label: 'Materials' },
    { id: 'bench', label: 'Bench' },
    { id: 'skilling', label: 'Skilling' },
    { id: 'auto', label: 'Auto' },
  ];

  const active = bench.active?.op;
  const mat = active && spends(active);
  const dust = active?.k === 'orb' ? dustFor(active.id) : null;
  const owned = dust !== null ? `Field Tinkering: ${dust} of ${fmt(bank.arcane_dust ?? 0)} dust` : mat && ownedText(s, mat);

  // a new item starts at the top of the panel, wherever the last one was scrolled to
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.closest('.inv-side, .inv-sheet-body, .room-panel')?.scrollTo?.({ top: 0 });
  }, []);

  return (
    <div className="card craft-panel" ref={top}>
      <div className="craft-head">
        <MoveActions s={s} item={item} onGone={onClear} />
        <button className="btn sm ghost" title="Close" aria-label="Close" onClick={onClear}>
          <Icon name="close" size={12} />
        </button>
      </div>
      <VerdictStrip s={s} item={item} />
      <ItemSlots s={s} item={item} preview={bench.preview} settled={bench.settled} />

      {item.corrupted ? <p className="bad small">{CORRUPTED_ITEM}.</p> : <>
      {tab !== 'auto' && <PreviewBox bench={bench} owned={owned || undefined} pool={bench.preview ? poolText(bench.preview) : undefined} />}
      <Tabs tabs={tabs} value={tab} onChange={(t) => { bench.clear(); setTab(t); }} compact />

      <CraftTools bench={bench}>
      {tab === 'orbs' && (
        <>
          <div className="craft-orbs">
            {ORB_ORDER.map(orbTile)}
            <CraftTile bench={bench} op={{ k: 'orb', id: VALOR_ORB }} mat={VALOR_ORB} name={currencyDef(VALOR_ORB).short} count={`×${fmt(bank[VALOR_ORB] ?? 0)}`} />
            {mods.some((m) => m.crafted) && <CraftTile bench={bench} op={{ k: 'removeCrafted' }} mat="scour" name="Uncraft" full="Remove crafted modifiers" count={benchLvl >= 10 ? 'free' : `×${fmt(bank.scour ?? 0)}`} />}
          </div>
          {(ownedFossils.length > 0 || (seals > 0 && mods.length > 0)) && <div className="section-label">Pair with your next orb</div>}
          {ownedFossils.length > 0 && (
            <div className="craft-mod-picks">
              {ownedFossils.map((f) => (
                <button key={f.id} className={`btn sm ${fossil === f.id ? 'active' : ''}`} aria-pressed={fossil === f.id} title={`${f.desc}. Used up with the next modifier roll.`} onClick={() => setFossil(fossil === f.id ? null : f.id)}>
                  <MatIcon id={f.id} size={12} /> {f.name.replace(' Fossil', '')} <span className="dim">×{fmt(bank[f.id])}</span>
                </button>
              ))}
            </div>
          )}
          {fossil && <div className="muted small">{fossilDef(fossil)!.name}: {fossilDef(fossil)!.desc}. Works with any orb that rolls a modifier.</div>}
          {seals > 0 && mods.length > 0 && (
            <>
              <div className="muted small">Forger's Seal ×{fmt(seals)}: keep one modifier through an Alteration, Chaos, Annulment or Divine.</div>
              <div className="craft-mod-picks">
                {mods.map((m) => (
                  <button key={m.affixId} className={`btn sm ${seal === m.affixId ? 'active' : ''}`} aria-pressed={seal === m.affixId} onClick={() => setSeal(seal === m.affixId ? null : m.affixId)}>
                    <MatIcon id={SEAL} size={12} /> {describeMod(m)}
                  </button>
                ))}
              </div>
            </>
          )}
          {!bank[VALOR_ORB] && <div className="dim small">Valor Orbs drop from {VALOR_SOURCE.replace(/^F/, 'f')}.</div>}
        </>
      )}

      {tab === 'bench' && (
        <>
          <div className="dim small">
            Bench level {benchLvl} · {craftedModifierLimit(s, item) > 1 ? `up to ${craftedModifierLimit(s, item)} crafted modifiers on this item` : 'one crafted modifier per item'} · {fmt(bank.arcane_dust ?? 0)} dust, {fmt(bank.gold ?? 0)} gold
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            {([['all', 'All'], ['defences', 'Defences'], ['offense', 'Offence'], ['attributes', 'Utility'], ['meta', 'Meta & Pinnacle']] as [BenchCraftCategory, string][]).map(([id, label]) => (
              <button key={id} className={`btn sm ${category === id ? 'active' : 'ghost'}`} onClick={() => setCategory(id)}>{label}</button>
            ))}
          </div>
          <div className="craft-bench-list">
            {benchCrafts.map((b) => {
              const locked = b.benchLevel > benchLvl;
              return (
                <div key={b.id} className={`craft-bench-row ${locked ? 'locked' : ''}`}>
                  <div className="craft-bench-text">
                    <span className="mod crafted small">{affixRangeText(b.affixId, b.tier)} <span className="dim">({affixDef(b.affixId).kind})</span></span>
                    <CostHave cost={benchCraftCost(s, b)} have={bank} />
                  </div>
                  {locked ? <NeedsBench level={b.benchLevel} /> : <CraftButton bench={bench} op={{ k: 'bench', id: b.id }} name="Bench craft">Craft</CraftButton>}
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'materials' && (
        <>
          <div className="section-label">Essences · make it Magic with a modifier you choose</div>
          <MaterialChoices s={s} ids={ESSENCES.map((e) => e.id)} source={groupSource('essences')} render={(id) => tile({ k: 'essence', id }, id)} />

          <div className="section-label">Runes · fill the item's rune slot</div>
          <MaterialChoices s={s} ids={ALL_RUNES.map((r) => r.id)} source={groupSource('runes')} render={(id) => runeDef(id) && tile({ k: 'rune', id }, id)} />

          <div className="section-label">Ancient Whetstone ×{fmt(bank[WHETSTONE] ?? 0)} · raise one modifier a tier</div>
          {!bank[WHETSTONE] && <div className="dim small">None yet. They come from {groupSource('whetstones')}.</div>}
          <div className="craft-mod-picks">
            {mods.map((m) => <CraftButton key={m.affixId} bench={bench} op={{ k: 'whetstone', affix: m.affixId }} name="Ancient Whetstone" mat={WHETSTONE}>{describeMod(m)}</CraftButton>)}
          </div>

          <div className="section-label">Locksmith's Wax ×{fmt(bank[WAX] ?? 0)} · save the item before a risky craft</div>
          <div className="craft-mod-picks">
            <CraftButton bench={bench} op={{ k: 'wax' }} name="Locksmith's Wax" mat={WAX}>Take impression</CraftButton>
            <CraftButton bench={bench} op={{ k: 'restore' }} name="Wax impression">Restore impression</CraftButton>
          </div>

          <div className="section-label">Doom Sigils · from the Uber Pinnacle Bosses</div>
          <div className="craft-orbs">{PINNACLE_SIGILS.map((id) => tile({ k: 'orb', id }, id))}</div>
        </>
      )}

      {tab === 'skilling' && <SkillingCraftTab s={s} item={item} bench={bench} stamp={benchStamp(s, item)} />}
      </CraftTools>

      {tab === 'auto' && (
        <div className="craft-section">
          {benchLvl < AUTO_CRAFT_BENCH_LEVEL && <NeedsBench level={AUTO_CRAFT_BENCH_LEVEL} />}
          <CraftUntilCard s={s} item={item} />
        </div>
      )}
      </>}

      {benchLvl < BENCH_BUILT_LEVEL && <div className="dim small">Salvaging needs the Crafting Bench built (level {BENCH_BUILT_LEVEL}) in your Hideout.</div>}

      {history.length > 0 && (
        <div>
          <div className="section-label">Crafting history</div>
          <div className="combat-log" style={{ maxHeight: 120 }}>
            {history.map((h) => (
              <div key={h.id}>
                {h.text} → <span style={{ color: `var(--${h.rarity})` }}>{h.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <button type="button" className="btn sm ghost craft-detail-toggle" aria-expanded={detail} onClick={() => setDetail(!detail)}>
        {detail ? 'Hide' : 'Show'} full stats and comparison
      </button>
      {detail && <div className="craft-item"><ItemTip item={item} state={s} pinned /></div>}
    </div>
  );
}
