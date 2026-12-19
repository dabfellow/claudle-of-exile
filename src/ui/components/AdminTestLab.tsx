import { useState } from 'react';
import { UNIQUES } from '../../data/bases';
import { CLASSES, type ClassId } from '../../data/classes';
import { ACTIVE_GEMS, SUPPORT_GEMS } from '../../data/gems';
import { STATIONS } from '../../data/hideout';
import { DOOMED_TIERS, MAP_TIERS, SEXTANTS, UNIQUE_MAPS } from '../../data/maps';
import { CURRENCIES, MATERIALS } from '../../data/materials';
import { ZONES } from '../../data/zones';
import { passTrial } from '../../engine/ascendancy';
import { addBank } from '../../engine/bank';
import { challengeBoss, startCombat } from '../../engine/combat';
import type { Ctx } from '../../engine/context';
import { createSkillGem, createSupportGem } from '../../engine/gems';
import { checkCampaignDone, FINAL_ACT } from '../../engine/hideout';
import { createUnique } from '../../engine/items';
import { addDoomedMaps, addUniqueMaps, devKit, ensureAtlas, grantBossKeys, grantMaps } from '../../engine/maps';
import { newGame } from '../../engine/state';
import { deriveStats } from '../../engine/stats';
import { SKILL_IDS, type GameState } from '../../engine/types';
import { charXpForLevel, xpForLevel } from '../../engine/xp';
import { game, useGame } from '../../game';

/** Everything up to and including act `act` cleared. */
function clearActs(s: GameState, ctx: Ctx, act: number): void {
  const done = ZONES.filter((z) => z.act <= act).map((z) => z.id);
  const next = ZONES.find((z) => z.act === act + 1 && z.act <= FINAL_ACT);
  s.bossesDefeated = [...new Set([...s.bossesDefeated, ...done])];
  s.unlockedZones = [...new Set([...s.unlockedZones, ...done, ...(next ? [next.id] : [])])];
  if (act >= 4) passTrial(s, ctx, 1);
  if (act >= 5) passTrial(s, ctx, 2);
  if (act >= 7) passTrial(s, ctx, 3);
  checkCampaignDone(s, ctx);
}

function mapSupplies(s: GameState): void {
  grantMaps(s, 5);
  for (const x of SEXTANTS) addBank(s, x.id, 10);
  for (const x of DOOMED_TIERS) addDoomedMaps(s, x.tier, 3);
  for (const x of UNIQUE_MAPS) addUniqueMaps(s, x.id, 2);
  grantBossKeys(s, 5);
}

const riches = (s: GameState): void => {
  for (const { id } of [...CURRENCIES, ...MATERIALS]) s.storage.bank[id] = Math.max(s.storage.bank[id] ?? 0, 9999);
  s.storage.bank.gold = Math.max(s.storage.bank.gold ?? 0, 5_000_000);
};

const gems = (s: GameState): void => {
  const have = new Set([...s.storage.gems, ...s.skillBar.filter((g) => !!g)].map((g) => g!.gemId));
  for (const g of ACTIVE_GEMS) if (!have.has(g.id)) s.storage.gems.push(createSkillGem(s, g.id, 1));
  const sup = new Set(s.storage.supportGems.map((g) => g.supportId));
  for (const g of SUPPORT_GEMS) if (!sup.has(g.id)) s.storage.supportGems.push(createSupportGem(s, g.id));
};

const uniques = (s: GameState, ctx: Ctx): void => {
  const items = UNIQUES.map((u) => createUnique(s, u.id, 85, ctx.rng));
  for (let i = 0; i < items.length; i += 60) s.storage.stash.push(items.slice(i, i + 60));
};

const hideout = (s: GameState): void => {
  for (const x of STATIONS) s.account.hideout[x.id] = x.levels.length;
};

const skilling = (s: GameState): void => {
  for (const id of SKILL_IDS) if (id !== 'combat') s.skills[id] = Math.max(s.skills[id], xpForLevel(99));
};

const atlas = (s: GameState): void => {
  const a = ensureAtlas(s);
  a.cleared = MAP_TIERS.map((t) => t.tier);
  a.slotted = [...a.cleared];
  a.deathless = [...a.cleared];
  a.doomedCleared = DOOMED_TIERS.map((t) => t.tier);
};

const trials = (s: GameState, ctx: Ctx): void => {
  for (const n of [1, 2, 3, 4] as const) passTrial(s, ctx, n);
};

interface Stage {
  id: string;
  label: string;
  note: string;
  level: number;
  build: (s: GameState, ctx: Ctx) => void;
}

const actZones = (act: number) => ZONES.filter((z) => z.act === act);

const STAGES: Stage[] = [
  ...[3, 4, 5, 6, 7].map((act): Stage => ({
    id: `act${act}`,
    label: `Act ${act} start`,
    note: `Acts 1–${act - 1} cleared`,
    level: actZones(act)[0].levelRange[0],
    build: (s, ctx) => clearActs(s, ctx, act - 1),
  })),
  ...[3, 4, 5, 6, 7].map((act): Stage => {
    const boss = actZones(act).find((z) => z.actBoss)!;
    return {
      id: `boss${act}`,
      label: `Act ${act} boss`,
      note: `In the fight: ${boss.boss.name}`,
      level: boss.levelRange[1],
      build: (s, ctx) => {
        clearActs(s, ctx, act - 1);
        const before = actZones(act).filter((z) => z.id !== boss.id).map((z) => z.id);
        s.bossesDefeated.push(...before);
        s.unlockedZones = [...new Set([...s.unlockedZones, ...before, boss.id])];
        s.zoneKills[boss.id] = boss.bossEvery;
        const blocked = startCombat(s, ctx, boss.id);
        if (blocked) throw new Error(blocked);
        challengeBoss(s);
        s.combat!.monsters = [];
      },
    };
  }),
  { id: 'maps', label: 'First Maps', note: 'Campaign done, maps of every kind', level: 72, build: (s, ctx) => (clearActs(s, ctx, FINAL_ACT), mapSupplies(s)) },
  { id: 'highmaps', label: 'High Maps', note: 'Atlas filled, all trials, hideout maxed', level: 85, build: (s, ctx) => (clearActs(s, ctx, FINAL_ACT), mapSupplies(s), trials(s, ctx), atlas(s), hideout(s), gems(s)) },
  { id: 'endgame', label: 'Doomed & Uber', note: 'Level 95 with everything unlocked', level: 95, build: (s, ctx) => (clearActs(s, ctx, FINAL_ACT), mapSupplies(s), trials(s, ctx), atlas(s), hideout(s), skilling(s), riches(s), gems(s), uniques(s, ctx)) },
];

const refill = (s: GameState): void => {
  const d = deriveStats(s);
  s.life = d.maxLife;
  s.mana = d.maxMana;
  s.es = d.maxEs;
};

/** Cheats and ready-made mid and late game states. Only ever touches the sandbox, which is never saved. */
export function AdminTestLab() {
  const s = useGame();
  const [classId, setClassId] = useState<ClassId>('warrior');
  const [level, setLevel] = useState(90);
  const [error, setError] = useState<string | null>(null);
  const attempt = (fn: () => void) => {
    setError(null);
    try {
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const start = (stage: Stage) =>
    attempt(() => {
      const fresh = newGame(Date.now(), { name: stage.label, classId });
      fresh.tutorial = { ...fresh.tutorial, mode: 'off', done: true };
      game.startSandbox(fresh, fresh.account);
      game.act((st, ctx) => {
        devKit(st, ctx, stage.level);
        stage.build(st, ctx);
        refill(st);
      });
    });
  const cheat = (label: string, fn: (st: GameState, ctx: Ctx) => void) => (
    <button key={label} type="button" className="btn sm" disabled={!game.sandbox} onClick={() => attempt(() => game.act((st, ctx) => void fn(st, ctx)))}>
      {label}
    </button>
  );
  const row = { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 } as const;

  return (
    <>
      <div className="card">
        <div className="card-title">
          {game.sandbox ? `Test character: ${s.character.name}` : 'Test lab'}
          <span className="grow" />
          {game.sandbox && (
            <button type="button" className="btn sm" onClick={() => void game.exit()}>
              Back to my character
            </button>
          )}
        </div>
        <p className="dim small">Test characters are thrown away when you leave. Your real characters, hideout, bank and stash are never touched.</p>
        {error && <p className="warn small">{error}</p>}
        <div style={row}>
          <select className="input" style={{ width: 'auto' }} aria-label="Class" value={classId} onChange={(e) => setClassId(e.target.value as ClassId)}>
            {CLASSES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {!game.sandbox && (
            <button type="button" className="btn sm primary" onClick={() => attempt(() => game.startSandbox(s, s.account))}>
              Copy my character
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Start at a stage</div>
        <p className="dim small">Rare gear and level 20 skills to match. Starting one replaces the current test character.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 6 }}>
          {STAGES.map((x) => (
            <button key={x.id} type="button" className="btn" style={{ display: 'block', textAlign: 'left', height: 'auto', whiteSpace: 'normal' }} onClick={() => start(x)}>
              <b>{x.label}</b> <span className="dim small">Lv {x.level}</span>
              <span className="dim small" style={{ display: 'block' }}>{x.note}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Cheats</div>
        {!game.sandbox && <p className="dim small">Start a stage or copy your character first.</p>}
        <div className="section-label">Character</div>
        <div style={row}>
          <input className="input sm" style={{ width: 80 }} type="number" min={1} max={100} aria-label="Level" value={level} onChange={(e) => setLevel(Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)))} />
          {cheat(`Set level ${level}`, (st) => { st.skills.combat = charXpForLevel(level); refill(st); })}
          {cheat(`Gear for level ${level}`, (st, ctx) => devKit(st, ctx, level))}
          {cheat('Pass all trials', trials)}
          {cheat('Every gem', gems)}
          {cheat('Every Unique', uniques)}
        </div>
        <div className="section-label">World</div>
        <div style={row}>
          {[3, 4, 5, 6, 7].map((a) => cheat(`Clear Act ${a}`, (st, ctx) => clearActs(st, ctx, a)))}
          {cheat('Maps and boss keys', mapSupplies)}
          {cheat('Fill Atlas points', atlas)}
        </div>
        <div className="section-label">Hideout and skills</div>
        <div style={row}>
          {cheat('All currency and materials', riches)}
          {cheat('Max hideout', hideout)}
          {cheat('All trade skills to 99', skilling)}
          {cheat('Unlock Fishing', (st) => { st.account.fishingUnlocked = true; })}
        </div>
        <div className="section-label">In a fight</div>
        <div style={row}>
          {cheat('Refill Life, Mana and ES', refill)}
          {cheat('Enemies to 1 Life', (st) => { for (const m of st.combat?.monsters ?? []) if (m.life > 1) m.life = 1; })}
          {cheat('Boss ready', (st) => {
            const zone = ZONES.find((z) => z.id === st.combat?.zoneId);
            if (!zone) throw new Error('Enter a campaign zone first');
            st.zoneKills[zone.id] = zone.bossEvery;
            challengeBoss(st);
          })}
        </div>
        <div className="section-label">Time</div>
        <div style={row}>
          {[1, 8, 24].map((h) => (
            <button key={h} type="button" className="btn sm" disabled={!game.sandbox} onClick={() => game.simulateAway(h * 3_600_000)}>
              Away {h}h
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
