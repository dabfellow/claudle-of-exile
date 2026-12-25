import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { baseDef } from '../../data/bases';
import { materialDef } from '../../data/materials';
import type { CraftPreview, ModFate } from '../../engine/craftPreview';
import { affixName } from '../../engine/craftUntil';
import { affixRoom, allMods, itemName } from '../../engine/items';
import { accessoryMod } from '../../engine/stats';
import type { GameState, Item, Rarity, RolledMod } from '../../engine/types';
import { fmt, MatIcon } from './common';
import { ItemIcon, ModLine } from './ItemView';
import './craft-bench.css';

/** What the preview box needs to know, whether it's about gear or a flask. */
export interface Look {
  reason: string | null;
  headline: string;
  notes: string[];
  danger?: boolean;
}

interface Active<Op> {
  key: string;
  op: Op;
  name: string;
  /** picked by touch: there's no hover, so the box offers a button to go ahead */
  touch: boolean;
}

/** The tools of a bench. Leaving them with the mouse takes the preview away; a confirmation waits for its answer. */
export function CraftTools<Op, P extends Look>({ bench, children }: { bench: Bench<Op, P>; children: ReactNode }) {
  return <div className="craft-section" onPointerLeave={(e) => { if (e.pointerType !== 'touch' && !bench.confirming) bench.clear(); }}>{children}</div>;
}

export interface Bench<Op, P extends Look> {
  active: Active<Op> | null;
  /** what the picked tool would do, or null while nothing is picked */
  preview: P | null;
  /** a craft just landed: show the result plainly until the player points at something again */
  settled: Set<string> | null;
  confirming: boolean;
  /** why a tool can't be used, worked out once per change to the item or the bank */
  reasonFor(op: Op): string | null;
  show(op: Op, name: string, touch: boolean): void;
  use(op: Op, name: string): void;
  clear(): void;
}

/**
 * One crafting bench: point at a tool to see what it would do to the item, click it to do it. On a touch screen the
 * first tap shows and the second tap (or the button) does it. Anything that can lose the item asks once more.
 */
export function useBench<Op, P extends Look>({ stamp, look, reason, run, modIds }: {
  /** changes whenever the item, the bank or a skill does */
  stamp: string;
  look: (op: Op) => P;
  reason: (op: Op) => string | null;
  /** do it. Returns true if it went through */
  run: (op: Op, name: string) => boolean;
  /** what identifies the modifiers now, so the new ones can be pointed out afterwards */
  modIds: () => string[];
}): Bench<Op, P> {
  const [active, setActive] = useState<Active<Op> | null>(null);
  const [settled, setSettled] = useState<Set<string> | null>(null);
  const [confirming, setConfirming] = useState(false);
  const cache = useRef<{ stamp: string; reasons: Map<string, string | null>; looks: Map<string, P> }>({ stamp: '', reasons: new Map(), looks: new Map() });
  if (cache.current.stamp !== stamp) cache.current = { stamp, reasons: new Map(), looks: new Map() };
  const keep = <V,>(map: Map<string, V>, key: string, make: () => V): V => {
    if (!map.has(key)) map.set(key, make());
    return map.get(key)!;
  };
  const lookAt = (op: Op) => keep(cache.current.looks, JSON.stringify(op), () => look(op));

  return {
    active,
    preview: active && lookAt(active.op),
    settled,
    confirming,
    reasonFor: (op) => keep(cache.current.reasons, JSON.stringify(op), () => reason(op)),
    show(op, name, touch) {
      const key = JSON.stringify(op);
      if (key !== active?.key) setConfirming(false);
      setSettled(null);
      setActive({ key, op, name, touch });
    },
    use(op, name) {
      const p = lookAt(op);
      if (p.reason) return;
      if (p.danger && !confirming) {
        setConfirming(true);
        return;
      }
      setConfirming(false);
      const before = new Set(modIds());
      if (run(op, name)) setSettled(new Set(modIds().filter((id) => !before.has(id))));
    },
    clear() {
      setActive(null);
      setSettled(null);
      setConfirming(false);
    },
  };
}

/** Pointer, keyboard and touch handling shared by every crafting button. */
function handlers<Op, P extends Look>(bench: Bench<Op, P>, op: Op, name: string, pointer: { current: string }) {
  const key = JSON.stringify(op);
  return {
    'aria-disabled': !!bench.reasonFor(op) || undefined,
    onPointerDown: (e: React.PointerEvent) => { pointer.current = e.pointerType; },
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType !== 'touch') bench.show(op, name, false); },
    // a pop-up that closes under the pointer leaves no "enter" behind it, so moving counts too
    onPointerMove: (e: React.PointerEvent) => { if (e.pointerType !== 'touch' && !bench.settled && bench.active?.key !== key) bench.show(op, name, false); },
    onFocus: (e: React.FocusEvent) => { if (e.currentTarget.matches(':focus-visible')) bench.show(op, name, false); },
    onClick: () => {
      if (pointer.current && performance.now() - shiftedAt < 350) return;
      const touch = pointer.current === 'touch';
      pointer.current = '';
      const shown = bench.active?.key === key;
      if (!shown) bench.show(op, name, touch);
      if (shown || !touch) bench.use(op, name);
    },
  };
}

/** A currency symbol: the orb, its name and how many you own. */
export function CraftTile<Op, P extends Look>({ bench, op, mat, name, full, count, paired, tut }: { bench: Bench<Op, P>; op: Op; mat: string; /** short name for the button */ name?: string; /** name in the preview, if it isn't the material's own */ full?: string; count?: string; paired?: boolean; tut?: string }) {
  const pointer = useRef('');
  const def = materialDef(mat);
  const on = bench.active?.key === JSON.stringify(op);
  const off = !!bench.reasonFor(op);
  return (
    <button
      type="button"
      data-tut={tut}
      className={`orb-btn craft-tile ${off ? 'off' : 'usable'} ${on ? 'on' : ''} ${paired ? 'fossiled' : ''}`}
      style={{ ['--orb' as string]: def.color }}
      {...handlers(bench, op, full ?? def.name, pointer)}
    >
      <MatIcon id={mat} size={20} />
      <span>
        <span className="name">{name ?? def.name}</span>
        {count !== undefined && <span className="count num">{count}</span>}
      </span>
    </button>
  );
}

/** A crafting tool that needs words rather than a symbol. */
export function CraftButton<Op, P extends Look>({ bench, op, name, children, mat }: { bench: Bench<Op, P>; op: Op; name: string; children: ReactNode; mat?: string }) {
  const pointer = useRef('');
  const on = bench.active?.key === JSON.stringify(op);
  const off = !!bench.reasonFor(op);
  return (
    <button type="button" className={`btn sm craft-btn ${off ? 'off' : ''} ${on ? 'on' : ''}`} {...handlers(bench, op, name, pointer)}>
      {mat && <MatIcon id={mat} size={13} />} {children}
    </button>
  );
}

/** What the tool under the pointer would do. It keeps its height, so nothing below moves while you compare tools. */
/** When the layout last moved under the pointer. A click right after that was aimed at whatever used to be there. */
let shiftedAt = -Infinity;

/** Text that changes with the tool can wrap. Its box only ever grows, so the tools below move once at most. */
function useGrowOnly() {
  const box = useRef<HTMLDivElement>(null);
  const tallest = useRef(0);
  useLayoutEffect(() => {
    if (!box.current) return;
    const height = box.current.offsetHeight;
    if (tallest.current && height > tallest.current) shiftedAt = performance.now();
    tallest.current = Math.max(tallest.current, height);
    box.current.style.minHeight = `${tallest.current}px`;
  });
  return box;
}

export function PreviewBox<Op, P extends Look>({ bench, owned, pool }: { bench: Bench<Op, P>; owned?: string; pool?: string }) {
  const { active, preview } = bench;
  const box = useGrowOnly();
  return (
    <div ref={box} className={`craft-preview ${preview ? (preview.reason ? 'blocked' : 'live') : ''} ${preview?.danger ? 'danger' : ''}`} aria-live="polite">
      {!active || !preview ? (
        <p className="dim small">
          <span className="on-mouse">Point at a tool to see what it would do. Click to use it.</span>
          <span className="on-touch">Tap a tool to see what it would do. Tap again to use it.</span>
        </p>
      ) : (
        <>
          <div className="craft-preview-name">
            <b>{active.name}</b>
            {owned && <span className="dim num">{owned}</span>}
          </div>
          <p className="craft-preview-head">{preview.reason && preview.reason !== preview.headline ? <span className="warn">{preview.reason}. </span> : null}{preview.headline}{/[.%]$/.test(preview.headline) ? '' : '.'}</p>
          {(bench.confirming || (active.touch && !preview.reason)) && (
            <div className="craft-preview-go">
              <button className={`btn sm ${preview.danger ? 'danger' : 'primary'}`} onClick={() => bench.use(active.op, active.name)}>
                {bench.confirming ? 'Yes, risk it' : `Use ${active.name}`}
              </button>
              {bench.confirming && <button className="btn sm" onClick={bench.clear}>Cancel</button>}
            </div>
          )}
          {[...preview.notes, ...(pool ? [pool] : [])].map((n) => <p key={n} className="muted small">{n}</p>)}
        </>
      )}
    </div>
  );
}

/** "From 34 prefixes and 28 suffixes", or the modifiers themselves when there are only a few. */
export function poolText(p: CraftPreview): string | undefined {
  const all = [...p.pool.prefix, ...p.pool.suffix];
  if (!all.length) return undefined;
  if (all.length <= 5) return `Can only be: ${all.map(affixName).join('; ')}`;
  const n = (k: 'prefix' | 'suffix') => (p.pool[k].length ? `${p.pool[k].length} ${k}${p.pool[k].length === 1 ? '' : 'es'}` : '');
  return `Drawn from ${[n('prefix'), n('suffix')].filter(Boolean).join(' and ')} this item can roll.`;
}

const RARITY_LABEL: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' };
const FATE_TAG: Partial<Record<ModFate, string>> = { reroll: 'replaced', remove: 'removed', risk: 'may go', values: 'rerolls', change: 'becomes', mark: 'may be picked' };

type Row = { key: string; cls: string; body: ReactNode; tag?: string };

/**
 * The item as the bench sees it: a row for every prefix and suffix slot it has or could have, marked with what the tool
 * under the pointer would do to each. The rows never change in number while tools are compared.
 */
export function ItemSlots({ s, item, preview, settled }: { s: GameState; item: Item; preview: CraftPreview | null; settled: Set<string> | null }) {
  const p = settled || !preview?.fits ? null : preview;
  const rarity = p?.rarity[1] ?? item.rarity;
  const unique = item.rarity === 'unique';
  const room = affixRoom({ ...item, rarity }).side;

  const side = (kind: 'prefix' | 'suffix'): Row[] => {
    const mods = kind === 'prefix' ? item.prefixes : item.suffixes;
    const at = kind === 'prefix' ? 0 : item.prefixes.length;
    const fixed = (p?.fixed ?? []).filter((f) => f.kind === kind);
    const col = (a: [number, number]) => a[kind === 'prefix' ? 0 : 1];
    const [lo, hi] = p ? [Math.min(...p.adds.map(col)), Math.max(...p.adds.map(col))] : [0, 0];
    const rows: Row[] = mods.map((m: RolledMod, i) => {
      const mark = p?.mods[at + i];
      const fate = mark?.fate ?? 'keep';
      const isNew = settled?.has(JSON.stringify(m));
      // a certain modifier takes the first place that comes free
      const lands = (fate === 'reroll' || fate === 'remove') && fixed.length ? fixed.shift() : undefined;
      if (lands) return { key: `${kind}${i}`, cls: 'add', body: <span className="mod">{lands.text}</span>, tag: 'new' };
      const certain = fate === 'mark' && p!.mods.filter((x) => x.fate === 'mark').length === 1;
      return {
        key: `${kind}${i}`,
        cls: isNew ? 'landed' : fate,
        body: mark?.text ? <span className="mod">{mark.text}</span> : <ModLine mod={accessoryMod(item, m)} detail={false} state={s} />,
        tag: isNew ? 'new' : certain ? 'picked' : FATE_TAG[fate],
      };
    });
    if (unique) return rows;
    const freed = p ? mods.filter((_, i) => ['reroll', 'remove'].includes(p.mods[at + i].fate)).length : 0;
    const total = Math.max(3, mods.length, item.voidSlot ? 4 : 0);
    let sure = Math.max(0, lo - freed);
    let maybe = Math.max(0, hi - freed);
    for (let i = mods.length; i < total; i++) {
      const key = `${kind}${i}`;
      const f = fixed.shift();
      if (f) rows.push({ key, cls: 'add', body: <span className="mod">{f.text}</span>, tag: 'new' });
      else if (maybe > 0) {
        rows.push({ key, cls: sure > 0 ? 'add' : 'add maybe', body: `Random ${kind}`, tag: sure > 0 ? 'new' : 'possible' });
        sure--;
        maybe--;
      } else rows.push({ key, cls: 'vacant', body: i < room ? `Open ${kind}` : i < 1 ? `${cap(kind)}, once Magic` : `${cap(kind)}, once Rare` });
    }
    return rows;
  };
  const rows = [side('prefix'), side('suffix')];
  const [from, to] = p?.rarity ?? [item.rarity, item.rarity];
  const box = useGrowOnly();
  return (
    <div ref={box} className={`craft-slots rar-${rarity}`}>
      <div className="craft-slots-head">
        <span className="craft-slots-icon"><ItemIcon item={item} size={30} /></span>
        <span className="grow">
          <b className={`rarity-${item.rarity}`}>{itemName(item)}</b>
          <span className="dim small">
            {from !== to ? <><span className={`rarity-${from}`}>{RARITY_LABEL[from]}</span> → <b className={`rarity-${to}`}>{RARITY_LABEL[to]}</b></> : RARITY_LABEL[item.rarity]} {baseDef(item.baseId).name} · Item Level {item.ilvl}
          </span>
        </span>
      </div>
      {rows.map((list, i) => list.length > 0 && (
        <div key={i} className="craft-slot-side">
          {list.map((r) => (
            <div key={r.key} className={`craft-slot ${r.cls}`}>
              <span className="craft-slot-text">{r.body}</span>
              {r.tag && <span className="craft-slot-tag">{r.tag}</span>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** What identifies an item's modifiers, for spotting the ones a craft just changed. */
export const modIdsOf = (item: Item | undefined) => (item ? allMods(item).map((m) => JSON.stringify(m)) : []);

export const ownedText = (s: GameState, id: string) => `${fmt(s.storage.bank[id] ?? 0)} owned`;
