import { describe, expect, it } from 'vitest';
import { affixDef } from '../src/data/affixes';
import { baseDef, UNIQUES } from '../src/data/bases';
import { CORRUPTION_IMPLICITS, VALOR_ORB } from '../src/data/corruption';
import { ESSENCES, FOSSILS } from '../src/data/craftMats';
import { INSTILL_CONDITIONS } from '../src/data/flasks';
import { BENCH_CRAFTS } from '../src/data/hideout';
import { CURRENCIES, MATERIALS } from '../src/data/materials';
import { ALL_RUNES } from '../src/data/runes';
import { ANOINT_NOTABLES, CATALYST_DEFS, CELESTIAL_BLESSINGS, CULTURAL_INFLUENCES, DEEP_SEAM_FOSSILS, EXPERIMENTED_FRAMES, HORTI_TAG_GROUPS, LIFEFORCE_ASPECTS, METALLURGICAL_TEMPERS, SKILLING_CRAFT_MATERIALS } from '../src/data/skillingCraft';
import { makeCtx } from '../src/engine/context';
import { addsText, applyCraft, applyFlaskCraft, facetPreview, previewCraft, previewFlaskCraft, prismPreview, type CraftOp, type FlaskOp } from '../src/engine/craftPreview';
import { applyWhetstone, DOOM_IMPLICITS, FOSSIL_ORBS, ORBS, SEAL_ORBS } from '../src/engine/crafting';
import { FLASK_ORBS, newFlask } from '../src/engine/flasks';
import { allMods, createItem, createUnique, describeMod, droppableBases, settleItemMarks } from '../src/engine/items';
import { applySextant, ensureSextants, sextantRolls } from '../src/engine/maps';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { accessoryMod } from '../src/engine/stats';
import type { GameState, Item, RolledMod } from '../src/engine/types';
import { applyContainmentPrism, applyFacetDust } from '../src/engine/skillingCraft';
import { xpForLevel } from '../src/engine/xp';

/** A crafter who owns everything and has every skill, so only the item decides what works. */
function crafter(): GameState {
  const s = newGame(7, { name: 'Crafter', classId: 'warrior' });
  for (const k of Object.keys(s.skills) as (keyof typeof s.skills)[]) s.skills[k] = xpForLevel(95);
  s.account.hideout.bench = 10;
  stock(s);
  return s;
}
const ALL_IDS = [...CURRENCIES, ...MATERIALS, ...SKILLING_CRAFT_MATERIALS, ...ESSENCES, ...FOSSILS, ...ALL_RUNES, { id: 'gold' }, { id: 'arcane_dust' }].map((m) => m.id);
function stock(s: GameState): void {
  s.storage.bank = Object.fromEntries(ALL_IDS.map((id) => [id, 1e6]));
}

const lock = (item: Item, side: 'prefixes' | 'suffixes') => {
  const [list, affixId] = side === 'prefixes' ? [item.suffixes, 'meta_prefixes_cannot_be_changed'] : [item.prefixes, 'meta_suffixes_cannot_be_changed'];
  const mod: RolledMod = { affixId, tier: 0, values: [], crafted: true };
  if (list.length >= 3) list.pop();
  list.push(mod);
};

/** Gear in every state a player could bring to the bench. */
function specimens(s: GameState): Item[] {
  const rng = seeded(99);
  const out: Item[] = [];
  const make = (ilvl: number, rarity: Item['rarity'], tweak?: (i: Item) => void, slot?: string) => {
    const bases = droppableBases(ilvl).filter((b) => !b.projectOnly && (!slot || b.slot === slot || b.family === slot));
    const item = createItem(s, bases[Math.floor(rng.next() * bases.length)].id, ilvl, rarity, rng);
    tweak?.(item);
    out.push(item);
  };
  const fracture = (i: Item) => { const m = allMods(i)[0]; m.fractured = true; settleItemMarks(i); };
  for (const slot of ['bow', 'wand', 'sword', 'offhand', 'body', 'gloves', 'ring', 'amulet', 'belt']) make(84, 'rare', undefined, slot);
  for (const ilvl of [3, 20, 45, 84]) for (const rarity of ['normal', 'magic', 'rare'] as const) make(ilvl, rarity);
  make(84, 'magic', (i) => { i.prefixes = []; }, 'ring');
  make(84, 'magic', (i) => { i.suffixes = []; if (!i.prefixes.length) i.prefixes.push({ affixId: 'flat_life', tier: 3, values: [40] }); }, 'body');
  make(84, 'magic', fracture);
  make(84, 'magic', (i) => { i.prefixes = []; fracture(i); }, 'boots');
  make(84, 'rare', fracture, 'helmet');
  make(84, 'rare', (i) => { lock(i, 'prefixes'); }, 'body');
  make(84, 'rare', (i) => { lock(i, 'suffixes'); }, 'ring');
  make(84, 'rare', (i) => { fracture(i); lock(i, 'prefixes'); }, 'wand');
  make(84, 'rare', (i) => { i.suffixes = i.suffixes.slice(0, 1); i.prefixes = i.prefixes.slice(0, 1); }, 'amulet');
  make(84, 'rare', (i) => { i.prefixes = []; i.suffixes = []; }, 'ring');
  make(84, 'rare', (i) => { while (allMods(i).length < 6) if (!ORBS.exalted.canApply(i)) ORBS.exalted.apply(i, rng); else break; i.voidSlot = true; }, 'body');
  make(84, 'rare', (i) => { const m = allMods(i)[0]; m.tier = affixDef(m.affixId).tiers.length - 1; }, 'bow');
  make(84, 'rare', (i) => { const m = allMods(i)[0]; m.tier = affixDef(m.affixId).tiers.length - 1; ORBS.exile_doom_sigil.apply(i, rng); i.doomImplicit = 'doom_crit'; }, 'sword');
  make(84, 'rare', (i) => { i.influences = ['giant']; }, 'ring');
  make(84, 'rare', (i) => { i.quality = 20; }, 'ring');
  make(84, 'rare', (i) => { i.influences = ['surveyor', 'giant']; i.veiledChoices = ['veil']; }, 'ring');
  make(84, 'rare', (i) => { i.heartwoodImplicit = { stat: 'life', value: 5, text: 'old heartwood' }; i.catalyst = { kind: 'vitality', quality: 10 }; i.baseQuality = 10; }, 'gloves');
  // an impression, then everything about the item changes
  make(84, 'magic', (i) => { i.impression = structuredClone({ rarity: i.rarity, name: i.name, prefixes: i.prefixes, suffixes: i.suffixes }); ORBS.regal.apply(i, rng); ORBS.divine.apply(i, rng); }, 'body');
  for (const u of UNIQUES.slice(0, 6)) out.push(createUnique(s, u.id, 80, rng));
  const unwritten = UNIQUES.find((u) => u.mods.some((m) => m.affixId === 'u_unwritten_notable'));
  if (unwritten) out.push(createUnique(s, unwritten.id, 80, rng));
  return out;
}

/** Every use of every tool the crafting panel offers for this item. */
function everyOp(item: Item, donor: Item): CraftOp[] {
  const mods = allMods(item);
  const ops: CraftOp[] = [];
  for (const id of Object.keys(ORBS)) {
    ops.push({ k: 'orb', id });
    if (FOSSIL_ORBS.has(id)) ops.push({ k: 'orb', id, fossil: FOSSILS[item.uid % FOSSILS.length].id });
    if (SEAL_ORBS.has(id)) for (const m of mods.slice(0, 2)) ops.push({ k: 'orb', id, seal: m.affixId });
    if (id === 'chaos' && mods.length) ops.push({ k: 'orb', id, fossil: FOSSILS[0].id, seal: mods.at(-1)!.affixId });
  }
  for (const e of ESSENCES) ops.push({ k: 'essence', id: e.id });
  for (const b of BENCH_CRAFTS) ops.push({ k: 'bench', id: b.id });
  for (const m of mods) {
    ops.push({ k: 'whetstone', affix: m.affixId });
    for (const orb of ['divine', 'annul', 'fractured'] as const) ops.push({ k: 'scaleOil', orb, affix: m.affixId });
  }
  for (const r of ALL_RUNES.filter((_, i) => i % 5 === item.uid % 5)) ops.push({ k: 'rune', id: r.id });
  for (const orb of ['regal', 'alchemy', 'chaos']) {
    ops.push({ k: 'resonant', orb, fossils: [FOSSILS[1].id, DEEP_SEAM_FOSSILS[0].id] });
    for (const f of DEEP_SEAM_FOSSILS) ops.push({ k: 'resonant', orb, fossils: [f.id], core: true });
  }
  ops.push({ k: 'removeCrafted' }, { k: 'wax' }, { k: 'restore' }, { k: 'graft' }, { k: 'synthesis' }, { k: 'cipher' }, { k: 'blueprint' }, { k: 'flux' }, { k: 'masterHone' }, { k: 'salt' });
  for (const aspect of Object.keys(LIFEFORCE_ASPECTS) as (keyof typeof LIFEFORCE_ASPECTS)[]) ops.push({ k: 'reforge', aspect });
  ops.push({ k: 'keepSide', side: 'prefixes' }, { k: 'keepSide', side: 'suffixes' });
  for (const from of ['fire_res', 'cold_res', 'light_res'] as const) for (const to of ['fire_res', 'cold_res', 'light_res'] as const) ops.push({ k: 'swapRes', from, to });
  for (const tag of Object.keys(HORTI_TAG_GROUPS) as (keyof typeof HORTI_TAG_GROUPS)[]) ops.push({ k: 'prune', tag }, { k: 'sacred', tag });
  for (const id of Object.keys(CULTURAL_INFLUENCES) as (keyof typeof CULTURAL_INFLUENCES)[]) ops.push({ k: 'influence', id });
  for (const id of Object.keys(METALLURGICAL_TEMPERS) as (keyof typeof METALLURGICAL_TEMPERS)[]) ops.push({ k: 'temper', id });
  for (const f of EXPERIMENTED_FRAMES) ops.push({ k: 'frame', id: f.id });
  for (const kind of Object.keys(CATALYST_DEFS) as (keyof typeof CATALYST_DEFS)[]) ops.push({ k: 'catalyst', kind });
  for (const n of ANOINT_NOTABLES.slice(0, 3)) ops.push({ k: 'anoint', id: n.id });
  for (const id of Object.keys(CELESTIAL_BLESSINGS) as (keyof typeof CELESTIAL_BLESSINGS)[]) ops.push({ k: 'blessing', id });
  ops.push({ k: 'recombine', donor: donor.uid });
  return ops;
}

/** Whether a real line is one the previewed text allows: "(10–20)% increased…" admits 15%. */
function fitsText(line: string, text: string): boolean {
  const ranges: [number, number][] = [];
  const pattern = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\((-?\d+)–(-?\d+)\\\)/g, (_, lo, hi) => (ranges.push([Number(lo), Number(hi)]), '(-?\\d+)'));
  const m = new RegExp(`^${pattern}$`).exec(line);
  return !!m && ranges.every(([lo, hi], i) => Number(m[i + 1]) >= lo && Number(m[i + 1]) <= hi);
}

/** Run a craft for real on fresh copies. Returns the item before and after, with modifiers comparable by identity. */
function forReal(s: GameState, items: Item[], op: CraftOp, seed: number) {
  const copies = items.map((i) => structuredClone(i));
  s.inventory = copies;
  s.equipment = {};
  stock(s);
  const before = allMods(copies[0]);
  const err = applyCraft(s, makeCtx(seeded(seed)), copies[0].uid, op);
  return { err, before, after: s.inventory.find((i) => i.uid === items[0].uid), left: s.inventory };
}

/** Check one real result against the preview, returning what random part of it came up. */
function check(op: CraftOp, original: Item, p: ReturnType<typeof previewCraft>, r: ReturnType<typeof forReal>): { add: string; gone: Set<number>; marked: number } {
  const label = JSON.stringify(op);
  const after = r.after!;
  expect(after.rarity, label).toBe(p.rarity[1]);
  const now = allMods(after);
  const gone = new Set<number>();
  let marked = -1;
  const line = (m: RolledMod) => describeMod(accessoryMod(after, m));
  const accounted = new Set<RolledMod>();
  p.mods.forEach(({ fate, text }, i) => {
    const was = allMods(original)[i];
    // a restore puts copies back, everything else leaves the same modifier in place
    const still = now.includes(r.before[i]) ? r.before[i] : op.k === 'restore' ? now.find((m) => m.affixId === was.affixId) : undefined;
    const same = !!still && JSON.stringify({ ...still }) === JSON.stringify({ ...was });
    if (still) accounted.add(still);
    const where = `${label} ${fate} ${describeMod(was)}`;
    if (fate === 'keep') expect(same, where).toBe(true);
    if (fate === 'reroll' || fate === 'remove') expect(still, where).toBeUndefined();
    if (fate === 'risk') {
      if (!still) gone.add(i);
      else expect(same, where).toBe(true);
    }
    if (fate === 'values') {
      expect([still?.affixId, still?.tier], where).toEqual([was.affixId, was.tier]);
      if (was.affixId !== 'u_unwritten_notable') expect(fitsText(line(still!), text!), `${where}: ${line(still!)} vs ${text}`).toBe(true);
    }
    if (fate === 'change') expect(fitsText(line(still!), text!), `${where}: ${line(still!)} vs ${text}`).toBe(true);
    if (fate === 'mark' && !same) {
      expect(marked, where).toBe(-1);
      marked = i;
      if (text) expect(line(still!), where).toBe(text);
    }
  });
  const fresh = now.filter((m) => !accounted.has(m));
  for (const f of p.fixed) {
    const at = fresh.findIndex((m) => m.affixId === f.affixId);
    expect(at, `${label} adds ${f.text}`).toBeGreaterThanOrEqual(0);
    expect(fitsText(describeMod(fresh[at]), f.text), `${label}: ${describeMod(fresh[at])} vs ${f.text}`).toBe(true);
    expect(affixDef(f.affixId).kind).toBe(f.kind);
    fresh.splice(at, 1);
  }
  const count = (kind: string) => fresh.filter((m) => affixDef(m.affixId).kind === kind).length;
  const add = `${count('prefix')},${count('suffix')}`;
  expect(p.adds.map(String), `${label} on ${describeAll(original)}`).toContain(add);
  if (!(op.k === 'resonant' && op.core)) for (const m of fresh) expect(p.pool[affixDef(m.affixId).kind], `${label} rolled ${m.affixId}`).toContain(m.affixId);
  return { add, gone, marked };
}
const describeAll = (i: Item) => `${i.rarity} ${i.baseId}: ${allMods(i).map((m) => `${affixDef(m.affixId).kind[0]}:${m.affixId}`).join(', ')}`;

describe('crafting previews', () => {
  const s = crafter();
  const items = specimens(s);

  it('match what every craft really does, on gear in every state', { timeout: 120_000 }, () => {
    const worked = new Set<string>();
    for (const item of items) {
      const donor = items.find((i) => i.uid !== item.uid && i.rarity === 'rare' && baseDef(i.baseId).slot === baseDef(item.baseId).slot) ?? items[0];
      for (const op of everyOp(item, donor)) {
        s.inventory = [structuredClone(item), structuredClone(donor)];
        stock(s);
        const untouched = JSON.stringify([s.inventory, s.lifetime]);
        const p = previewCraft(s, item.uid, op);
        expect(JSON.stringify([s.inventory, s.lifetime]), 'a preview changes nothing').toBe(untouched);
        if (p.reason) {
          const r = forReal(s, [item, donor], op, 5);
          expect(r.err, `${JSON.stringify(op)} says "${p.reason}"`).toBeTruthy();
          continue;
        }
        expect(p.headline).not.toMatch(/undefined|NaN|\{\d\}/);
        worked.add(op.k === 'orb' ? op.id : op.k);
        if (op.k === 'recombine') continue;
        for (let seed = 1; seed <= 6; seed++) {
          const r = forReal(s, [item, donor], op, seed * 7919);
          // these can pick a modifier whose replacement has nowhere to go, and then nothing is spent
          if (r.err && (op.k === 'prune' || op.k === 'cipher')) continue;
          expect(r.err, JSON.stringify(op)).toBeNull();
          check(op, item, p, r);
        }
      }
    }
    // every tool was usable on something, so none of the checks above were skipped
    const tools = [...Object.keys(ORBS), 'essence', 'bench', 'removeCrafted', 'whetstone', 'wax', 'restore', 'rune', 'resonant', 'graft', 'synthesis', 'reforge', 'keepSide', 'swapRes', 'prune', 'sacred', 'cipher', 'blueprint', 'influence', 'flux', 'temper', 'recombine', 'frame', 'catalyst', 'anoint', 'blessing', 'salt', 'scaleOil'];
    expect(tools.filter((t) => !worked.has(t))).toEqual([]);
  });

  it('only promise results that do come up', { timeout: 120_000 }, () => {
    for (const item of items.filter((i) => i.rarity !== 'unique')) {
      const ops = everyOp(item, item).filter((op) => ['orb', 'keepSide', 'synthesis', 'influence'].includes(op.k) && !(op.k === 'orb' && op.fossil));
      ops.push({ k: 'essence', id: ESSENCES[0].id });
      for (const op of ops) {
        s.inventory = [structuredClone(item)];
        stock(s);
        const p = previewCraft(s, item.uid, op);
        if (p.reason) continue;
        const risky = p.mods.flatMap((m, i) => (m.fate === 'risk' ? [i] : []));
        const marks = p.mods.flatMap((m, i) => (m.fate === 'mark' ? [i] : []));
        const adds = new Set<string>();
        const gone = new Set<number>();
        const marked = new Set<number>();
        const done = () => adds.size === p.adds.length && gone.size === risky.length && marked.size === marks.length;
        for (let seed = 1; seed <= 1500 && !done(); seed++) {
          const seen = check(op, item, p, forReal(s, [item], op, seed * 104729));
          adds.add(seen.add);
          seen.gone.forEach((i) => gone.add(i));
          if (risky.length) expect(seen.gone.size).toBe(1);
          if (seen.marked >= 0) marked.add(seen.marked);
        }
        expect([...adds].sort(), `${JSON.stringify(op)} on ${describeAll(item)}`).toEqual(p.adds.map(String).sort());
        expect(gone.size, `${JSON.stringify(op)} on ${describeAll(item)}`).toBe(risky.length);
        expect(marked.size, `${JSON.stringify(op)} on ${describeAll(item)}`).toBe(marks.length);
      }
    }
  });

  it('follow the item: a Regal then an Exalted Orb', () => {
    const ring = createItem(s, items.find((i) => baseDef(i.baseId).slot === 'ring')!.baseId, 84, 'magic', seeded(3));
    s.inventory = [ring];
    const say = (id: string) => previewCraft(s, ring.uid, { k: 'orb', id }).headline;
    const mod = (affixId: string): RolledMod => ({ affixId, tier: 0, values: [1, 1] });
    ring.prefixes = [mod('flat_life')];
    ring.suffixes = [mod('fire_res')];
    expect(say('regal')).toBe('Upgrades to Rare and gains a random prefix or suffix');
    expect(say('augment')).toBe('No room for another modifier');
    expect(say('exalted')).toBe('Item must be Rare');
    ring.rarity = 'rare';
    expect(say('exalted')).toBe('Gains a random prefix or suffix');
    ring.suffixes = [mod('fire_res'), mod('cold_res'), mod('light_res')];
    expect(say('exalted')).toBe('Gains a random prefix');
    ring.prefixes = [mod('flat_life'), mod('flat_mana'), mod('added_fire')];
    expect(say('exalted')).toBe('No room for another modifier');
    ring.suffixes.pop();
    expect(say('exalted')).toBe('Gains a random suffix');
    expect(say('chaos')).toBe('Replaces every modifier with 4 to 6 random modifiers');
    ring.rarity = 'normal';
    ring.prefixes = ring.suffixes = [];
    expect(say('alchemy')).toBe('Upgrades to Rare with 4 to 6 random modifiers');
  });

  it('say when the player is short, and still show what it would do', () => {
    s.inventory = [structuredClone(items.find((i) => i.rarity === 'rare')!)];
    s.storage.bank = {};
    const p = previewCraft(s, s.inventory[0].uid, { k: 'orb', id: 'chaos' });
    expect([p.fits, p.reason]).toEqual([true, 'You have none']);
    expect(p.headline).toMatch(/^Replaces/);
  });

  it('name the implicits that can really be added', () => {
    const uses: { op: CraftOp; slot: string; got: (i: Item) => string | undefined; from: 'notes' | 'headline' }[] = [
      { op: { k: 'graft' }, slot: 'gloves', got: (i) => i.heartwoodImplicit?.text, from: 'notes' },
      { op: { k: 'orb', id: 'architect_doom_sigil' }, slot: 'ring', got: (i) => DOOM_IMPLICITS[i.doomImplicit!], from: 'notes' },
      { op: { k: 'blessing', id: 'celestial_ailment' }, slot: 'ring', got: (i) => i.celestialBlessing && `Adds ${i.celestialBlessing.text}`, from: 'headline' },
    ];
    for (const { op, slot, got, from } of uses) {
      const item = items.find((i) => i.rarity === 'rare' && baseDef(i.baseId).slot === slot && !i.doomImplicit && !i.heartwoodImplicit)!;
      s.inventory = [structuredClone(item)];
      stock(s);
      const p = previewCraft(s, item.uid, op);
      const seen = new Set<string>();
      for (let seed = 1; seed < 80; seed++) {
        const line = got(forReal(s, [item], op, seed).after!)!;
        const match = (from === 'notes' ? p.notes : [p.headline]).find((n) => fitsText(line, n));
        expect(match, `${line} in ${p.notes.join(' | ')}`).toBeTruthy();
        seen.add(match!);
      }
      expect(seen.size).toBe(from === 'notes' ? p.notes.length : 1);
    }
  });

  it('a Valor Orb does nothing the preview leaves out', () => {
    for (const item of items.filter((i) => i.rarity !== 'normal')) {
      s.inventory = [structuredClone(item)];
      stock(s);
      const p = previewCraft(s, item.uid, { k: 'orb', id: VALOR_ORB });
      expect(p.danger).toBe(true);
      const bad = p.notes.find((n) => n.startsWith('Bad'))!;
      const good = p.notes.find((n) => n.startsWith('Good'))!;
      for (let seed = 1; seed < 60; seed++) {
        const events: { t: string; text?: string }[] = [];
        s.inventory = [structuredClone(item)];
        stock(s);
        applyCraft(s, { ...makeCtx(seeded(seed)), emit: (e) => events.push(e as never) }, item.uid, { k: 'orb', id: VALOR_ORB });
        const result = events.find((e) => e.t === 'craft')!.text!.split('corrupted: ')[1];
        const says: [RegExp, string, string][] = [
          [/Raised a modifier tier/, good, 'rises a tier'], [/Added a corruption implicit/, good, 'corruption implicit'], [/Destroyed/, bad, 'destroyed'], [/Lowered/, bad, 'drop a tier'],
          [/Removed a modifier/, bad, 'loses a modifier'], [/Transformed/, bad, 'another base'], [/Removed the base/, bad, 'base implicits'], [/No stat change/, p.headline, 'nothing else'],
        ];
        const [, line, words] = says.find(([re]) => re.test(result))!;
        expect(line, result).toContain(words);
      }
    }
    expect(Object.keys(CORRUPTION_IMPLICITS).length).toBeGreaterThan(0);
  });

  it('a recombination keeps one item and mixes only their modifiers', () => {
    const pool = items.filter((i) => i.rarity === 'rare' && !i.voidSlot && !i.elevated && !i.doomImplicit);
    for (const a of pool) for (const b of pool) {
      if (a === b || baseDef(a.baseId).slot !== baseDef(b.baseId).slot) continue;
      s.inventory = [structuredClone(a), structuredClone(b)];
      stock(s);
      const p = previewCraft(s, a.uid, { k: 'recombine', donor: b.uid });
      if (p.reason) continue;
      const both = [...allMods(a), ...allMods(b)].map((m) => describeMod(m));
      expect(p.headline).toContain(`${both.length} modifiers`);
      const winners = new Set<number>();
      for (let seed = 1; seed < 25; seed++) {
        const { left } = forReal(s, [a, b], { k: 'recombine', donor: b.uid }, seed);
        expect(left).toHaveLength(1);
        winners.add(left[0].uid);
        for (const m of allMods(left[0])) expect(both).toContain(describeMod(m));
        expect(allMods(left[0]).length).toBeLessThanOrEqual(6);
      }
      expect(winners.size).toBe(2);
    }
  });

  it('cover the crafts that need setting up: honing, unveiling and the Tri-Seal', () => {
    const rare = (slot: string, influence: 'giant' | 'surveyor') => {
      for (let seed = 1; ; seed++) {
        const base = droppableBases(84).find((b) => b.slot === slot)!;
        const item = createItem(s, base.id, 84, 'rare', seeded(seed));
        item.prefixes = item.prefixes.slice(0, 1);
        item.suffixes = item.suffixes.slice(0, 1);
        const { after } = forReal(s, [item], { k: 'influence', id: influence }, seed);
        if (after && allMods(after).some((m) => affixDef(m.affixId).influence)) return structuredClone(after);
      }
    };
    const [a, b] = [rare('ring', 'giant'), rare('ring', 'surveyor')];
    const cultural = (i: Item) => allMods(i).find((m) => affixDef(m.affixId).influence)!.affixId;
    const tri: CraftOp = { k: 'triSeal', donor: b.uid, mod: cultural(a), donorMod: cultural(b) };
    const hidden = forReal(s, [a], { k: 'cipher' }, 3).after!;
    const honed = structuredClone(items.find((i) => i.rarity === 'rare' && baseDef(i.baseId).slot === 'body')!);
    honed.prefixes = [{ affixId: 'flat_life', tier: 2, values: [30] }];
    s.inventory = [honed];
    stock(s);
    expect(applyWhetstone(s, makeCtx(seeded(1)), honed.uid, 'flat_life')).toBeNull();
    const cases: [Item[], CraftOp][] = [[[a, b], tri], [[honed], { k: 'masterHone' }], ...hidden.veiledChoices!.map((affix): [Item[], CraftOp] => [[hidden], { k: 'unveil', affix }])];
    for (const [these, op] of cases) {
      s.inventory = these.map((i) => structuredClone(i));
      stock(s);
      const p = previewCraft(s, these[0].uid, op);
      expect(p.reason, JSON.stringify(op)).toBeNull();
      for (let seed = 1; seed < 30; seed++) check(op, these[0], p, forReal(s, these, op, seed));
    }
  });

  it('flask crafts match too', () => {
    const ops: FlaskOp[] = [...FLASK_ORBS.map((id) => ({ k: 'orb' as const, id })), ...INSTILL_CONDITIONS.map((c) => ({ k: 'instill' as const, id: c.id })), { k: 'enkindle', id: 'effect' }, { k: 'enkindle', id: 'duration' }];
    const worked = new Set<string>();
    for (const start of ['normal', 'magic', 'full'] as const) for (const flaskId of ['life_1', 'granite']) {
      const f = newFlask(s, s.flaskSlots.find((x) => x)?.flaskId ?? flaskId, 60);
      stock(s);
      s.storage.flaskStash = [f];
      if (start !== 'normal') applyFlaskCraft(s, makeCtx(seeded(4)), f.uid, { k: 'orb', id: 'transmute' });
      if (start === 'magic') f.suffixes = [];
      if (start === 'full') while (!previewFlaskCraft(s, f.uid, { k: 'orb', id: 'augment' }).reason) applyFlaskCraft(s, makeCtx(seeded(6)), f.uid, { k: 'orb', id: 'augment' });
      const saved = structuredClone(f);
      for (const op of ops) {
        s.storage.flaskStash = [structuredClone(saved)];
        const p = previewFlaskCraft(s, saved.uid, op);
        const adds = new Set<string>();
        for (let seed = 1; seed < 60; seed++) {
          const now = structuredClone(saved);
          s.storage.flaskStash = [now];
          stock(s);
          const old = [...now.prefixes, ...now.suffixes];
          const err = applyFlaskCraft(s, makeCtx(seeded(seed)), saved.uid, op);
          expect(!!err).toBe(!!p.reason);
          if (err) break;
          worked.add(`${op.k}:${op.id}`);
          const left = old.filter((m) => [...now.prefixes, ...now.suffixes].includes(m)).length;
          expect(left).toBe(p.fate === 'keep' ? old.length : 0);
          const count = (list: typeof now.prefixes) => list.filter((m) => !old.includes(m)).length;
          adds.add(`${count(now.prefixes)},${count(now.suffixes)}`);
        }
        if (!p.reason) expect([...adds].sort(), JSON.stringify(op)).toEqual(p.adds.map(String).sort());
      }
    }
    expect(worked.size).toBe(ops.length);
  });

  it('gem facets and prisms match', () => {
    const gem = s.skillBar.find((g) => g)! ?? s.storage.gems[0];
    stock(s);
    for (const quality of [0, 5, 15, 20]) {
      const facet = structuredClone({ ...gem, quality });
      s.skillBar = [facet];
      const text = facetPreview(facet, 'divergent');
      expect(applyFacetDust(s, makeCtx(seeded(1)), facet.uid, false, 'divergent')).toBeNull();
      expect(text).toContain(`Quality ${quality}% to ${facet.quality}%`);
      for (let seed = 1; seed < 40; seed++) {
        const now = structuredClone({ ...gem, quality });
        s.skillBar = [now];
        const prism = prismPreview(now);
        const was = now.level;
        applyContainmentPrism(s, makeCtx(seeded(seed)), now.uid, false);
        if (now.quality !== quality) expect(prism).toContain(`quality ${quality}% to ${now.quality}%`);
        if (now.level !== was) expect(prism).toContain(`level ${was} to ${now.level}`);
      }
    }
  });

  it('a Sextant only rolls what its preview lists', () => {
    for (const id of ['sextant_apprentice', 'sextant_journeyman', 'sextant_master', 'awakened_sextant']) {
      s.storage.bank[id] = 1e6;
      const { mods, charges } = sextantRolls(s, id);
      const seen = new Set<string>();
      for (let seed = 1; seed < 300; seed++) {
        expect(applySextant(s, makeCtx(seeded(seed)), 0, id)).toBeNull();
        const slot = ensureSextants(s)[0]!;
        expect(slot.charges).toBe(charges);
        seen.add(slot.modId);
      }
      expect([...seen].sort()).toEqual(mods.map((m) => m.id).sort());
    }
  });

  it('puts counts into words', () => {
    expect(addsText([[1, 0]])).toBe('a random prefix');
    expect(addsText([[0, 1], [1, 1]])).toBe('a random suffix, and sometimes a random prefix');
    expect(addsText([[1, 1]])).toBe('a random prefix and a random suffix');
    expect(addsText([[2, 0], [3, 0]])).toBe('2 to 3 random prefixes');
    expect(addsText([[0, 0]])).toBe('nothing new');
  });
});
