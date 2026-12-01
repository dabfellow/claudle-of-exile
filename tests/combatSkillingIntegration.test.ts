import { describe, expect, it } from 'vitest';
import { STATIONS } from '../src/data/hideout';
import { actBossZone, ZONES } from '../src/data/zones';
import { isMaterial } from '../src/data/materials';
import { PREP_MANUAL_UNLOCK_USES } from '../src/data/prep';
import { die, enterZone } from '../src/engine/combat';
import { bestiaryBonusFor, collectionProgress, recordBestiaryKill, recordRelicSeen, togglePinnedBestiary } from '../src/engine/codex';
import { makeCtx } from '../src/engine/context';
import { seeded } from '../src/engine/rng';
import { globalSkillBuffStats, settleAccountSkillLevels } from '../src/engine/globalBuffs';
import { activatePrep, prepAutoUnlocked, prepStep, setPrepAutoRule, setPrepOffline, slotPrepItem } from '../src/engine/prep';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';

describe('Combat–Skilling Integration', () => {
  it('Prep Slot requires manual activations to unlock auto-consume, respects offline toggle, and clears on death', () => {
    const s = newGame(1);
    const ctx = makeCtx(seeded(1));
    s.storage.bank.prep_trail_rations = 10;
    slotPrepItem(s, 'provision', 'prep_trail_rations');

    expect(prepAutoUnlocked(s)).toBe(false);
    setPrepAutoRule(s, 'provision', true, 'always');
    expect(s.prep.auto.provision.enabled).toBe(false);

    for (let i = 0; i < PREP_MANUAL_UNLOCK_USES; i++) {
      expect(activatePrep(s, 'provision', true, ctx)).toBeNull();
    }
    expect(prepAutoUnlocked(s)).toBe(true);
    expect(s.prep.active.provision?.id).toBe('prep_trail_rations');

    const d = deriveStats(s);
    expect(d.raw.charXp).toBeGreaterThanOrEqual(5);

    // Death clears active Prep buffs once the campaign is finished
    enterZone(s, ctx, ZONES[0].id);
    die(s, ctx, d);
    expect(s.prep.active.provision?.id).toBe('prep_trail_rations');
    s.bossesDefeated.push(actBossZone(7)!.id);
    enterZone(s, ctx, ZONES[0].id);
    die(s, ctx, d);
    expect(s.prep.active.provision).toBeNull();

    // Auto-consume respects offline toggle
    setPrepAutoRule(s, 'provision', true, 'always');
    setPrepOffline(s, false);
    enterZone(s, ctx, ZONES[0].id);
    prepStep(s, { ...makeCtx(seeded(1)), offline: true }, 100);
    expect(s.prep.active.provision).toBeNull();

    setPrepOffline(s, true);
    prepStep(s, { ...makeCtx(seeded(1)), offline: true }, 100);
    expect(s.prep.active.provision?.id).toBe('prep_trail_rations');
  });

  it('Hideout station upgrades use valid materials and apply new tier bonuses', () => {
    for (const st of STATIONS) {
      for (const lvl of st.levels) {
        for (const matId of Object.keys(lvl.cost)) {
          expect(isMaterial(matId)).toBe(true);
        }
      }
    }

    const s = newGame(2);
    const baseGold = deriveStats(s).raw.goldFind;
    s.account.hideout.quartermaster = 5;
    s.account.hideout.trophy_altar = 8;
    const upgraded = deriveStats(s);
    expect(upgraded.raw.goldFind).toBe(baseGold + 20);
    expect(upgraded.raw.charXp).toBeGreaterThanOrEqual(8);
  });

  it('Bestiary tracks per-character and realm-wide 1M milestones, and Collection is non-stacking', () => {
    const s = newGame(3);
    for (let i = 0; i < 1000; i++) recordBestiaryKill(s, 'brute');
    const b = bestiaryBonusFor(s, 'brute');
    expect(b.charKills).toBe(1000);
    expect(b.dmgPct).toBe(3);

    s.account.bestiary!.brute = 1_000_000;
    expect(bestiaryBonusFor(s, 'brute').dmgPct).toBe(8);

    togglePinnedBestiary(s, 'brute');
    togglePinnedBestiary(s, 'caster');
    togglePinnedBestiary(s, 'venom');
    togglePinnedBestiary(s, 'swarm');
    expect(s.pinnedBestiary).toEqual(['brute', 'caster', 'venom']);

    recordRelicSeen(s, 'relic_1');
    recordRelicSeen(s, 'relic_1');
    expect(collectionProgress(s).relicsFound).toBe(1);
  });

  it('1–99 Global Buff Ladder is account-wide and non-stacking', () => {
    const s = newGame(4);
    s.account.skillMaxLevels = { alchemy: 30 };
    settleAccountSkillLevels(s);
    const once = globalSkillBuffStats(s);
    expect(once.flaskEffect).toBe(5); // Lv 10 (+2) + Lv 30 (+3)

    // Reaching Lv 30 on this character too does not double-stack
    s.skills.alchemy = 20_000;
    settleAccountSkillLevels(s);
    const again = globalSkillBuffStats(s);
    expect(again.flaskEffect).toBe(5);
  });
});
