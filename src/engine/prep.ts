import { PREP_MANUAL_UNLOCK_USES, PREP_SLOTS, prepDef, type PrepRuleCondition, type PrepSlotKind } from '../data/prep';
import { zoneDef } from '../data/zones';
import { addStats } from './stats';
import type { Ctx } from './context';
import type { GameState, PrepLoadoutState, Stats } from './types';

export function freshPrepState(): PrepLoadoutState {
  return {
    slots: { provision: null, elixir: null, talisman: null },
    active: { provision: null, elixir: null, talisman: null },
    auto: {
      provision: { enabled: false, when: 'always' },
      elixir: { enabled: false, when: 'always' },
      talisman: { enabled: false, when: 'always' },
    },
    useOffline: false,
    manualUses: 0,
  };
}

export function settlePrepState(s: GameState): void {
  const base = freshPrepState();
  const raw = (s as Partial<GameState>).prep;
  if (!raw) {
    s.prep = base;
    return;
  }
  s.prep = {
    slots: { ...base.slots, ...raw.slots },
    active: { ...base.active, ...raw.active },
    auto: {
      provision: { ...base.auto.provision, ...raw.auto?.provision },
      elixir: { ...base.auto.elixir, ...raw.auto?.elixir },
      talisman: { ...base.auto.talisman, ...raw.auto?.talisman },
    },
    useOffline: !!raw.useOffline,
    manualUses: Math.max(0, Math.floor(raw.manualUses ?? 0)),
  };
}

export function prepAutoUnlocked(s: GameState): boolean {
  return (s.prep?.manualUses ?? 0) >= PREP_MANUAL_UNLOCK_USES;
}

export function slotPrepItem(s: GameState, slot: PrepSlotKind, prepId: string | null): void {
  settlePrepState(s);
  if (prepId && prepDef(prepId)?.slot !== slot) return;
  s.prep.slots[slot] = prepId;
}

export function setPrepAutoRule(s: GameState, slot: PrepSlotKind, enabled: boolean, when?: PrepRuleCondition): void {
  settlePrepState(s);
  if (enabled && !prepAutoUnlocked(s)) return;
  s.prep.auto[slot] = {
    enabled,
    when: when ?? s.prep.auto[slot].when,
  };
}

export function setPrepOffline(s: GameState, useOffline: boolean): void {
  settlePrepState(s);
  s.prep.useOffline = useOffline;
}

export function activatePrep(s: GameState, slot: PrepSlotKind, manual = true, ctx?: Ctx): string | null {
  settlePrepState(s);
  const id = s.prep.slots[slot];
  if (!id) return 'No Prep item slotted.';
  const def = prepDef(id);
  if (!def || def.slot !== slot) return 'Invalid Prep item.';
  const stock = s.storage.bank[id] ?? 0;
  if (stock < 1) return `Out of ${def.name}.`;

  s.storage.bank[id] = stock - 1;
  s.prep.active[slot] = { id, remainingMs: def.durationMs };
  if (manual) {
    const prev = s.prep.manualUses;
    s.prep.manualUses = prev + 1;
    if (prev < PREP_MANUAL_UNLOCK_USES && s.prep.manualUses >= PREP_MANUAL_UNLOCK_USES && ctx && !ctx.offline) {
      ctx.emit({ t: 'info', text: 'Prep auto-consume rules unlocked!', tone: 'good' });
    }
  }
  return null;
}

export function clearPrepOnDeath(s: GameState): void {
  if (!s.prep) return;
  for (const slot of PREP_SLOTS) {
    s.prep.active[slot] = null;
  }
}

export function prepMatchesCondition(s: GameState, when: PrepRuleCondition): boolean {
  const c = s.combat;
  if (!c) return false;
  if (when === 'always') return true;
  if (when === 'boss') return c.monsters.some((m) => m.isBoss && m.life > 0);
  if (when === 'maps') return !!(s.maps?.run);
  if (when === 'act5_plus') {
    if (s.maps?.run) return true;
    try {
      return zoneDef(c.zoneId).act >= 5;
    } catch {
      return false;
    }
  }
  return false;
}

/** Advance active Prep timers during combat and apply unlocked auto-consume rules. Returns true if stats changed. */
export function prepStep(s: GameState, ctx: Ctx, dtMs: number): boolean {
  if (!s.prep || !s.combat) return false;
  let changed = false;
  for (const slot of PREP_SLOTS) {
    const cur = s.prep.active[slot];
    if (cur && cur.remainingMs > 0) {
      cur.remainingMs = Math.max(0, cur.remainingMs - dtMs);
      if (cur.remainingMs === 0) {
        s.prep.active[slot] = null;
        changed = true;
      }
    }
    if (!s.prep.active[slot] && prepAutoUnlocked(s)) {
      const rule = s.prep.auto[slot];
      const slotted = s.prep.slots[slot];
      if (rule.enabled && slotted && (!ctx.offline || s.prep.useOffline) && prepMatchesCondition(s, rule.when)) {
        if ((s.storage.bank[slotted] ?? 0) >= 1) {
          if (activatePrep(s, slot, false, ctx) === null) changed = true;
        }
      }
    }
  }
  return changed;
}

export function prepStats(s: GameState): Partial<Stats> {
  const st: Partial<Stats> = {};
  if (!s.prep) return st;
  for (const slot of PREP_SLOTS) {
    const cur = s.prep.active[slot];
    if (!cur || cur.remainingMs <= 0) continue;
    const def = prepDef(cur.id);
    if (def) addStats(st, def.stats);
  }
  return st;
}

export function prepHoursStocked(s: GameState, slot: PrepSlotKind): number {
  const id = s.prep?.slots[slot];
  if (!id) return 0;
  const def = prepDef(id);
  if (!def) return 0;
  const count = s.storage.bank[id] ?? 0;
  const activeMs = s.prep?.active[slot]?.remainingMs ?? 0;
  return (count * def.durationMs + activeMs) / 3_600_000;
}
