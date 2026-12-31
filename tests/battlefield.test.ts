import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from '../src/ui/components/common';
import { zoneDef } from '../src/data/zones';
import {
  areaCells,
  CELLS,
  cellRing,
  chainFrom,
  EDGE_CELLS,
  FLEE_SHAKE_MS,
  inReach,
  incomingApproachRate,
  encounterTravelStage, ENCOUNTER_APPROACH_MS, ENCOUNTER_CONTACT_MS,
  MONSTER_RANGE,
  MOVEMENT, MOVEMENT_ORDER,
  neighbors,
  PLAYER_SPOT,
  RINGS,
} from '../src/engine/battlefield';
import { aliveMonsters, combatStep, currentMovement, damageMonster, DPS_WINDOW_MS, focusTarget, liveDps, lockTarget, makeMonster, monsterDps, nextArrival, setMovement, skillBlockedReason, skillRange, startCombat } from '../src/engine/combat';
import { activeGemDef, DEFAULT_ATTACK } from '../src/data/gems';
import { createSkillGem, createSupportGem, gemUseReason } from '../src/engine/gems';
import { createItem } from '../src/engine/items';
import { makeCtx } from '../src/engine/context';
import { seeded } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import type { GameState, Movement } from '../src/engine/types';
import { charXpForLevel } from '../src/engine/xp';
import { armFor } from './helpers';

const ctx = (seed = 1) => makeCtx(seeded(seed));
/** the field cell at axial (q, r); the player stands at (0, 0) */
const at = (q: number, r: number) => CELLS.findIndex((c) => c.q === q && c.r === r);
const rangedDef = () => zoneDef('mudflats').monsters.find((m) => m.basic.kind === 'spell')!;

/** A sturdy character that never attacks, so the field only changes through spawning and walking. */
function idler(movement: Movement = 'walk') {
  const s = newGame(1, { name: 'T', classId: 'warrior' });
  s.skills.combat = charXpForLevel(30);
  s.skillBar = s.skillBar.map(() => null);
  setMovement(s, movement);
  s.settings.autoFlee = false;
  const c = ctx();
  startCombat(s, c, 'mudflats');
  s.combat!.actionMs = 1e12;
  return { s, c };
}

function run(s: GameState, c: ReturnType<typeof ctx>, ms: number) {
  for (let t = 0; t < ms && s.combat; t += 50) {
    s.life = deriveStats(s).maxLife;
    combatStep(s, c, 50, deriveStats(s));
  }
}

describe('battlefield', () => {
  it('is a half-ring of 34 hexes in 4 rings around the player', () => {
    expect(CELLS).toHaveLength(34);
    expect([1, 2, 3, 4].map((r) => CELLS.filter((c) => c.ring === r).length)).toEqual([4, 7, 10, 13]);
    expect(EDGE_CELLS).toHaveLength(13);
    // numbered ring by ring, left to right: cell 0 is right beside the player on the left
    expect(CELLS[0]).toMatchObject({ q: -1, r: 0, ring: 1 });
    expect(CELLS[3]).toMatchObject({ q: 1, r: 0, ring: 1 });
    // nothing below the player's row
    expect(CELLS.every((c) => c.r <= 0)).toBe(true);
    // an inner hex touches six others, a corner by the player fewer
    expect(neighbors(at(0, -2))).toHaveLength(6);
    expect(neighbors(0).length).toBeLessThan(6);
  });

  it('plans real offscreen mobs, advances their distance, then adds another group during active combat within the cap',()=>{
    const {s,c}=idler('walk');
    run(s,c,50);
    const pending=s.combat!.incomingPack!;
    expect(pending.members.length).toBeGreaterThan(0);
    const ids=pending.members.map(m=>m.uid),firstDistance=pending.distance;
    expect(aliveMonsters(s.combat!)).toHaveLength(0);
    expect(nextArrival(s)).toBeNull();
    run(s,c,50);expect(pending.distance).toBeLessThan(firstDistance);
    for(let t=0;t<30000&&!aliveMonsters(s.combat!).length;t+=50)run(s,c,50);
    expect(aliveMonsters(s.combat!).map(m=>m.uid)).toEqual(ids);
    run(s,c,120000);
    const active=aliveMonsters(s.combat!);
    expect(active.length).toBeGreaterThan(ids.length);expect(active.length).toBeLessThanOrEqual(17);
    expect(ids.every(id=>active.some(m=>m.uid===id))).toBe(true);
    expect(new Set(active.map(m=>m.cell)).size).toBe(active.length);
  });
  it('closes a distant reserved Warden when the empty Vault has a ready but uncalled boss, identically offline',()=>{
    const simulate=(offline:boolean)=>{
      const {s}=idler('walk'),c={...ctx(85),offline},z=zoneDef('crypt');
      s.unlockedZones.push('crypt');startCombat(s,c,'crypt');
      s.zoneKills.crypt=z.bossEvery;s.settings.autoBoss=false;s.combat!.challenged=false;
      const m=makeMonster(z.monsters.find(m=>m.id==='skeleton')!,false,991);
      const gate=EDGE_CELLS[0];m.cell=gate;m.attackMs=1e9;
      s.combat!.incomingPack={members:[m],gate,distance:1.25,totalDistance:1.25,gearCheck:false};
      s.combat!.actionMs=1e12;s.combat!.spawnMs=0;
      let elapsed=0;
      while(elapsed<13000&&!aliveMonsters(s.combat!).length){run(s,c,50);elapsed+=50;}
      expect(elapsed).toBeLessThan(6000);expect(elapsed).toBeGreaterThan(3000);
      expect(aliveMonsters(s.combat!).map(m=>m.uid)).toEqual([991]);
      expect(s.zoneKills.crypt).toBe(z.bossEvery);expect(s.combat!.challenged).toBe(false);
      return elapsed;
    };
    expect(simulate(false)).toBe(simulate(true));
  });
  it('keeps a midfight Lookout crab at normal pace until its previous pack dies, then closes all remaining travel identically offline',()=>{
    const simulate=(offline:boolean)=>{
      const {s}=idler('walk'),c={...ctx(87),offline},z=zoneDef('stormcliffs');
      s.unlockedZones.push(z.id);startCombat(s,c,z.id);s.zoneKills[z.id]=z.bossEvery;s.settings.autoBoss=false;
      const field=s.combat!,ravager=makeMonster(z.monsters[0],false,800),crab=makeMonster(z.monsters.find(m=>m.id==='rockback')!,false,801);
      ravager.cell=0;ravager.attackMs=1e9;ravager.life=ravager.maxLife=1e6;
      const gate=EDGE_CELLS[0];crab.cell=gate;crab.attackMs=1e9;
      field.challenged=false;field.monsters=[ravager];field.incomingPack={members:[crab],gate,distance:1.25,totalDistance:1.25,gearCheck:false};field.spawnMs=0;field.actionMs=1e12;
      run(s,c,1000);expect(field.incomingPack!.distance).toBeCloseTo(1.25-1000/Math.max(800,z.spawnEveryMs),8);
      damageMonster(s,ravager,ravager.life+1000000,true);
      let elapsed=0;while(elapsed<13000&&!field.monsters.some(m=>m.uid===801&&!m.dead)){run(s,c,50);elapsed+=50;}
      expect(elapsed).toBeLessThan(3500);expect(elapsed).toBeGreaterThan(2000);
      expect(aliveMonsters(field).map(m=>m.uid)).toEqual([801]);expect(field.challenged).toBe(false);
      return elapsed;
    };
    expect(simulate(false)).toBe(simulate(true));
    expect(incomingApproachRate(1,false,.30)).toBe(1); // fresh approach
    expect(incomingApproachRate(1,true,1.25)).toBe(1); // midfight
    expect(incomingApproachRate(.5,false,1.25)).toBe(.5); // fleeing
    expect(incomingApproachRate(1,false,1.25)).toBe(3.5); // hero closes the reserved encounter
  });
  it('exposes monotonic travel, approach and contact stages with no change in flee encounter duration',()=>{
    const simulate=(offline:boolean)=>{
      const {s}=idler('flee'),c={...ctx(133),offline},z=zoneDef('mudflats');
      const pending=makeMonster(z.monsters[0],false,9910);
      pending.cell=EDGE_CELLS[0];pending.attackMs=1;
      // Legacy saved incoming pack: no stage field. Its exact ID and distance
      // must survive both the initial migration and a reload during approach.
      s.combat!.incomingPack={members:[pending],gate:pending.cell,distance:1.25,totalDistance:1.25,gearCheck:false};
      s.combat!.actionMs=0;
      let loaded=deserialize(serialize(s)),elapsed=0,arrival=0;
      const expected=1.25*Math.max(800,z.spawnEveryMs)/.5;
      const crossed=new Map<string,number>();
      while(elapsed<expected+100){
        const prior=loaded.combat!.incomingPack;
        if(!prior)break;
        run(loaded,c,50);elapsed+=50;
        const incoming=loaded.combat!.incomingPack;
        if(!incoming){arrival=elapsed;break;}
        const stage=encounterTravelStage(incoming,.5,false,z.spawnEveryMs);
        expect(incoming.stage).toBe(stage.stage);
        expect(aliveMonsters(loaded.combat!)).toHaveLength(0);
        expect(c.events.some(e=>e.t==='hit'||e.t==='spawn')).toBe(false);
        if(!crossed.has(stage.stage)){
          crossed.set(stage.stage,elapsed);
          if(stage.stage==='approach'){
            loaded=deserialize(serialize(loaded));
            expect(loaded.combat!.incomingPack!.stage).toBe('approach');
            expect(loaded.combat!.incomingPack!.members[0].uid).toBe(9910);
          }
        }
      }
      expect([...crossed.keys()]).toEqual(['travel','approach','contact']);
      expect(arrival).toBeGreaterThanOrEqual(expected-1e-6);
      expect(arrival).toBeLessThanOrEqual(expected+50);
      expect(Math.abs(expected-crossed.get('approach')!-ENCOUNTER_APPROACH_MS)).toBeLessThanOrEqual(50.000001);
      expect(Math.abs(expected-crossed.get('contact')!-ENCOUNTER_CONTACT_MS)).toBeLessThanOrEqual(50.000001);
      expect(loaded.combat!.incomingPack).toBeUndefined();
      expect(aliveMonsters(loaded.combat!).map(m=>m.uid)).toEqual([9910]);
      return {arrival,crossed:[...crossed.entries()]};
    };
    expect(simulate(false)).toEqual(simulate(true));
    expect(encounterTravelStage({distance:.5,totalDistance:1.25},.5,false,10000)).toEqual({stage:'travel',remainingMs:10000});
    expect(encounterTravelStage({distance:.2,totalDistance:1.25},1,false,10000).stage).toBe('approach');
    expect(encounterTravelStage({distance:.2,totalDistance:1.25,stage:'approach'},.5,false,10000).stage).toBe('approach');
    expect(encounterTravelStage({distance:.5,totalDistance:1.25,stage:'contact'},.5,true,10000).stage).toBe('contact');
  });
  it('starts groups at real edge gates, including either side of the field',()=>{
    const sides=new Set<number>();
    for(let seed=1;seed<=14;seed++){
      const {s}=idler('run');const c=ctx(seed);run(s,c,50);
      const gate=s.combat!.incomingPack!.gate;
      sides.add(Math.sign(CELLS[gate].q));
      for(let t=0;t<30000&&!aliveMonsters(s.combat!).length;t+=50)run(s,c,50);
      expect(s.combat!.monsters.every(m=>cellRing(m.cell)===RINGS)).toBe(true);
    }
    expect(sides.has(-1)&&sides.has(1)).toBe(true);
  });
  it('orders enemy limits from smallest to largest and retains arrival rates',()=>{
    expect(MOVEMENT_ORDER.map(id=>[id,MOVEMENT[id].maxField,MOVEMENT[id].spawnRate])).toEqual([
      ['flee',3,.5],['walk',Math.floor(CELLS.length/2),1],['run',CELLS.length,1.5],
    ]);
  });
  it('sprinting approaches faster than fleeing',()=>{
    const first=(mv:Movement)=>{const {s,c}=idler(mv);let t=0;while(t<30000&&!aliveMonsters(s.combat!).length){run(s,c,50);t+=50;}return t;};
    expect(first('run')).toBeLessThan(first('walk'));expect(first('walk')).toBeLessThan(first('flee'));
  });
  it('caps incoming groups and never sheds existing enemies when switching pace',()=>{
    const {s,c}=idler('flee');run(s,c,60000);
    expect(aliveMonsters(s.combat!).length).toBeGreaterThan(0);expect(aliveMonsters(s.combat!).length).toBeLessThanOrEqual(3);
    const def=zoneDef('mudflats').monsters[0],field=s.combat!;
    setMovement(s,'walk');field.monsters=CELLS.slice(0,15).map((_,cell)=>Object.assign(makeMonster(def,false,100+cell),{cell,stepMs:1e9}));
    field.incomingPack=undefined;run(s,c,50);expect(aliveMonsters(field)).toHaveLength(15);
    setMovement(s,'flee');run(s,c,FLEE_SHAKE_MS*2+100);expect(aliveMonsters(field)).toHaveLength(15);
  });
  it('admits a reserved pack larger than a newly selected cap intact only after the old fight clears, including after reload and offline',()=>{
    const simulate=(offline:boolean)=>{
      const {s}=idler('run'),c={...ctx(99),offline},field=s.combat!,def=zoneDef('mudflats').monsters[0];
      // A pack planned while sprinting, now too large for the flee field.
      const old=Object.assign(makeMonster(def,false,900),{cell:0,attackMs:1e9});
      const members=EDGE_CELLS.slice(0,5).map((cell,i)=>Object.assign(makeMonster(def,false,901+i),{cell,attackMs:1e9}));
      field.monsters=[old];field.incomingPack={members,gate:members[0].cell,distance:.10,totalDistance:1.25,gearCheck:false};
      setMovement(s,'flee');
      const loaded=deserialize(serialize(s)),f=loaded.combat!;
      run(loaded,c,1000);
      expect(f.incomingPack!.distance).toBe(.10);
      expect(aliveMonsters(f).map(m=>m.uid)).toEqual([900]);
      damageMonster(loaded,f.monsters[0],f.monsters[0].life+1,true);
      let elapsed=0;
      while(elapsed<10000&&!aliveMonsters(f).length){run(loaded,c,50);elapsed+=50;}
      expect(elapsed).toBeGreaterThanOrEqual(zoneDef('mudflats').spawnEveryMs*.10/.5);
      expect(aliveMonsters(f).map(m=>m.uid)).toEqual(members.map(m=>m.uid));
      expect(new Set(aliveMonsters(f).map(m=>m.uid)).size).toBe(5);
      expect(f.incomingPack).toBeUndefined();
      run(loaded,c,2000);
      // The exceptional admission cannot authorize any further overflow.
      expect(aliveMonsters(f)).toHaveLength(5);expect(f.incomingPack).toBeUndefined();
      return elapsed;
    };
    expect(simulate(false)).toBe(simulate(true));
  });

  it('migrates a 0.7.2 saved fight and resumes the exact pending mob IDs without rerolling or duplication',()=>{
    const {s,c}=idler();const legacy=JSON.parse(serialize(s));
    delete legacy.combat.incomingPack;legacy.combat.spawnMs=900;
    const loaded=deserialize(JSON.stringify(legacy));expect(loaded.combat!.incomingPack).toBeUndefined();
    run(loaded,c,50);
    const planned=loaded.combat!.incomingPack!;
    const expected=planned.members.map(m=>[m.uid,m.defId,m.rarity]);
    expect(planned.distance).toBeGreaterThan(0);
    const resumed=deserialize(serialize(loaded));expect(resumed.combat!.incomingPack).toEqual(planned);
    for(let t=0;t<30000&&!aliveMonsters(resumed.combat!).length;t+=50)run(resumed,c,50);
    expect(aliveMonsters(resumed.combat!).map(m=>[m.uid,m.defId,m.rarity])).toEqual(expected);
    expect(new Set(aliveMonsters(resumed.combat!).map(m=>m.uid)).size).toBe(expected.length);
  });

  it('loads an old cautious save at the slower pace and honors a new selection', () => {
    const { s } = idler();
    s.settings.posture = 'cautious';
    const loaded = deserialize(serialize(s));
    expect(currentMovement(loaded)).toBe('flee');
    setMovement(loaded, 'run');
    expect(currentMovement(loaded)).toBe('run');
  });

  it('shows a clicked target immediately even when the last skill hit someone else', () => {
    const { s } = idler();
    const def = zoneDef('mudflats').monsters[0];
    const closest = makeMonster(def, false, 100);
    const far = makeMonster(def, false, 101);
    far.cell = EDGE_CELLS[0];
    s.combat!.monsters = [closest, far];
    s.combat!.targetUid = closest.uid;
    lockTarget(s, far.uid);
    expect(focusTarget(s)).toBe(far);
    lockTarget(s, far.uid);
    expect(focusTarget(s)).toBe(closest);
  });

  it('shows damage dealt in the same window for the player and each individual enemy', () => {
    const { s, c } = idler();
    const field = s.combat!;
    const def = zoneDef('mudflats').monsters[0];
    const [source, bystander] = EDGE_CELLS.slice(0, 2).map((cell, i) =>
      Object.assign(makeMonster(def, false, 100 + i), { cell, stepMs: 1e9 }));
    field.monsters = [source, bystander];
    field.spawnMs = 1e9;
    field.ground = [{ cell: PLAYER_SPOT, kind: 'caustic', dps: 20, remainingMs: 100, durationMs: 100, sourceUid: source.uid }];
    damageMonster(s, bystander, 4);
    run(s, c, DPS_WINDOW_MS);
    expect(liveDps(field)).toBe(2);
    expect(monsterDps(source)).toBe(1);
    expect(monsterDps(bystander)).toBe(0);
    // a quiet window halves the average rather than dropping it to 0
    run(s, c, DPS_WINDOW_MS);
    expect(liveDps(field)).toBe(1);
    expect(monsterDps(source)).toBe(0.5);
    run(s, c, 2 * DPS_WINDOW_MS);
    expect(liveDps(field)).toBe(0);
    expect(monsterDps(source)).toBe(0);
  });

  it('melee monsters walk to ring 1 before they can hit; casters stop at their range', () => {
    const { s, c } = idler('flee');
    const brute = makeMonster(zoneDef('mudflats').monsters[0], false, 1);
    brute.cell = at(-4, 0);
    const caster = makeMonster(rangedDef(), false, 2);
    caster.cell = at(4, -4);
    s.combat!.monsters = [brute, caster];
    s.combat!.shakeMs = 1e12;
    expect(inReach(brute)).toBe(false);
    for (let t = 0; t < 20_000 && cellRing(brute.cell) > 1; t += 50) {
      expect(c.events.some((e) => e.t === 'hit' && e.target === 'player' && e.monsterUid === 1)).toBe(false);
      combatStep(s, c, 50, deriveStats(s));
    }
    expect(cellRing(brute.cell)).toBe(1);
    expect(cellRing(caster.cell)).toBe(MONSTER_RANGE);
    expect(inReach(caster)).toBe(true);
    expect(aliveMonsters(s.combat!)[0]).toBe(brute);
  });

  it('auto-flee takes over on low life and hands back once healed', () => {
    const { s, c } = idler('walk');
    s.settings.autoFlee = true;
    s.account.hideout.war_table = 8;
    for (let t = 0; t < 30000 && !aliveMonsters(s.combat!).length; t += 50) run(s, c, 50);
    expect(aliveMonsters(s.combat!).length).toBeGreaterThan(0);
    s.life = 1;
    combatStep(s, c, 50, deriveStats(s));
    expect(s.combat!.fleeing).toBe(true);
    expect(nextArrival(s)).toBeNull();
    const before = aliveMonsters(s.combat!).length;
    s.life = deriveStats(s).maxLife / 2;
    s.combat!.shakeMs = 1;
    combatStep(s, c, 50, deriveStats(s));
    expect(aliveMonsters(s.combat!)).toHaveLength(before - 1);
    s.life = deriveStats(s).maxLife;
    combatStep(s, c, 50, deriveStats(s));
    expect(s.combat!.fleeing).toBe(false);
    expect(s.settings.movement).toBe('walk');
  });

  it('area shapes cover the right cells', () => {
    expect(areaCells('splash', at(0, -2))).toHaveLength(7);
    // 19 hexes within two steps, less the player's own hex, which isn't part of the field
    expect(areaCells('splash', at(0, -2), 2)).toHaveLength(18);
    // a sweep along ring 1: the target and the hex either side
    expect(areaCells('arc', 1).sort()).toEqual([0, 1, 2]);
    // a beam from the hex on the left goes straight out to the edge, one hex per ring
    expect(areaCells('beam', 0).sort()).toEqual([at(-1, 0), at(-2, 0), at(-3, 0), at(-4, 0)].sort());
    expect(areaCells('beam', at(1, -2)).map(cellRing).sort()).toEqual([1, 2, 3, 4]);
    expect(areaCells('nova', 0, 2)).toHaveLength(11);
    expect(areaCells('field', 0)).toHaveLength(CELLS.length);
  });

  it('a fight in progress survives a save round-trip with its cells and gates', () => {
    const { s, c } = idler('run');
    run(s, c, 20_000);
    const back = deserialize(serialize(s));
    expect(back.combat!.monsters.map((m) => m.cell)).toEqual(s.combat!.monsters.map((m) => m.cell));
    expect(back.combat!.gates).toEqual(s.combat!.gates);
    expect(back.settings.movement).toBe('run');
  });

  it('a save from the old 3-4-3 field restarts the fight', () => {
    const { s, c } = idler('run');
    run(s, c, 20_000);
    const raw = JSON.parse(serialize(s));
    raw.version = 18;
    const back = deserialize(JSON.stringify(raw));
    expect(back.combat!.monsters).toEqual([]);
    expect(back.settings.targeting).toEqual({ priority: 'none', order: 'closest' });
  });
});

/** A strong character with one skill, facing dummies placed on chosen cells. */
function skirmish(gemId: string, cells: number[], support?: string) {
  const s = newGame(1, { name: 'T', classId: gemId === 'spark' || gemId === 'fireball' ? 'mage' : 'warrior' });
  s.skills.combat = charXpForLevel(40);
  s.skillBar = s.skillBar.map(() => null);
  const gem = createSkillGem(s, gemId);
  gem.rules = [{ when: 'always' }];
  if (support) gem.supports[0] = createSupportGem(s, support);
  s.skillBar[0] = gem;
  armFor(s, gemId);
  s.settings.autoFlee = false;
  const c = ctx();
  startCombat(s, c, 'mudflats');
  s.combat!.spawnMs = 1e12;
  s.combat!.monsters = cells.map((cell, i) => {
    const m = makeMonster({ ...zoneDef('mudflats').monsters[0], level: 5 }, false, i + 1);
    m.life = m.maxLife = 1e6;
    m.attackMs = 1e9;
    m.moveMs = m.stepMs = 1e9;
    m.cell = cell;
    return m;
  });
  s.mana = deriveStats(s).maxMana;
  return { s, c, mons: s.combat!.monsters };
}

const hurt = (mons: { life: number; maxLife: number }[]) => mons.map((m) => m.life < m.maxLife);

function fireOnce(s: GameState, c: ReturnType<typeof ctx>) {
  for (let t = 0; t < 8000 && !c.events.some((e) => e.t === 'skill'); t += 50) combatStep(s, c, 50, deriveStats(s));
  combatStep(s, c, 1, deriveStats(s));
}

describe('skills on the battlefield', () => {
  it('Ground Slam sweeps the target and the hexes either side, not the ring behind', () => {
    const { s, c, mons } = skirmish('ground_slam', [1, 2, at(0, -2)]);
    fireOnce(s, c);
    expect(hurt(mons)).toEqual([true, true, false]);
    expect(c.events.some((e) => e.t === 'area')).toBe(true);
  });

  it('chains hop to the enemy nearest the last one hit', () => {
    const mk = (cell: number) => Object.assign(makeMonster(zoneDef('mudflats').monsters[0], false, cell + 1), { cell });
    const [first, ...others] = [0, 3, 1, at(4, -4)].map(mk);
    // from 0 the nearest is 1 (next to it); from 1 it's 3 across the top, not the far edge
    expect(chainFrom(first, [first, ...others], 2).map((m) => m.cell)).toEqual([0, 1, 3]);
  });

  it('Pierce sends a projectile down a beam to the edge', () => {
    const { s, c, mons } = skirmish('poison_dart', [at(-1, 0), at(-2, 0), at(-3, 0), at(-4, 0), 3], 'pierce');
    fireOnce(s, c);
    expect(hurt(mons)).toEqual([true, true, true, true, false]);
  });

  it("Inferno's blast leaves burning ground that hurts monsters standing in it", () => {
    const { s, c, mons } = skirmish('fireball', [0, at(4, 0)]);
    s.skillBar[0]!.supports[0] = createSupportGem(s, 'inferno');
    fireOnce(s, c);
    expect(s.combat!.ground.some((g) => g.kind === 'burning' && g.cell === 0)).toBe(true);
    expect(s.combat!.ground.some((g) => g.cell === at(4, 0))).toBe(false);
    mons[0].dots = [];
    const before = mons[0].life;
    s.combat!.actionMs = 1e12;
    for (let t = 0; t < 1000; t += 50) combatStep(s, c, 50, deriveStats(s));
    expect(mons[0].life).toBeLessThan(before);
  });

  it('War Cry shoves melee range back a ring', () => {
    const { s, c, mons } = skirmish('war_cry', [1]);
    fireOnce(s, c);
    expect(cellRing(mons[0].cell)).toBe(2);
  });

  it('caster spells leave ground under the player for the same duration at every manual pace', () => {
    const burn = (mv: Movement) => {
      const { s, c } = idler(mv);
      const shaman = makeMonster(zoneDef('ashwood').monsters.find((m) => m.id === 'emberkin')!, false, 1);
      shaman.cell = at(0, -3);
      shaman.attackTimer = shaman.attackMs - 10;
      s.combat!.monsters = [shaman];
      s.combat!.spawnMs = 1e12;
      s.combat!.shakeMs = 1e12;
      combatStep(s, c, 50, deriveStats(s));
      expect(s.combat!.ground.some((g) => g.cell === PLAYER_SPOT && g.kind === 'burning')).toBe(true);
      let t = 0;
      shaman.attackMs = 1e9;
      while (s.combat!.ground.length && t < 10_000) {
        combatStep(s, c, 50, deriveStats(s));
        t += 50;
      }
      return t;
    };
    const walking = burn('walk');
    expect(walking).toBeGreaterThan(0);
    expect(burn('run')).toBe(walking);
    expect(burn('flee')).toBe(walking);
  });

  it('melee monsters step around hazardous ground when they can', () => {
    // (-1, -1) is in ring 2 and touches both 0 and 1 in ring 1: it takes whichever isn't burning
    for (const [burning, expected] of [[0, 1], [1, 0]]) {
      const { s, c } = idler('flee');
      const rat = makeMonster(zoneDef('mudflats').monsters[0], false, 1);
      rat.cell = at(-1, -1);
      rat.attackMs = 1e9;
      s.combat!.monsters = [rat];
      s.combat!.shakeMs = 1e12;
      s.combat!.ground = [{ cell: burning, kind: 'burning', dps: 1, remainingMs: 1e9, durationMs: 1e9 }];
      for (let t = 0; t < 3000 && cellRing(rat.cell) > 1; t += 50) combatStep(s, c, 50, deriveStats(s));
      expect(rat.cell).toBe(expected);
    }
  });

  it('ground under the player kills even when the last monster dies on the same tick', () => {
    const { s, c } = idler();
    const rat = makeMonster(zoneDef('mudflats').monsters[0], false, 1);
    rat.life = 0.001;
    rat.dots = [{ kind: 'bleed', dps: 100, remainingMs: 1000, durationMs: 1000, dealt: 0, gemId: 'x' }];
    s.combat!.monsters = [rat];
    s.combat!.ground = [{ cell: PLAYER_SPOT, kind: 'burning', dps: 1e6, remainingMs: 1000, durationMs: 1000 }];
    s.es = 0;
    const deaths = s.lifetime.deaths;
    combatStep(s, c, 50, deriveStats(s));
    expect(s.lifetime.deaths).toBe(deaths + 1);
    expect(s.combat).toBeNull();
  });
});

describe('range, closing in and targeting', () => {
  it('a melee skill closes in on a monster out of reach, then hits it', () => {
    const { s, c, mons } = skirmish('heavy_strike', [at(0, -3)]);
    fireOnce(s, c);
    expect(c.events.filter((e) => e.t === 'closeIn')).toHaveLength(2);
    expect(cellRing(mons[0].cell)).toBe(1);
    expect(hurt(mons)).toEqual([true]);
  });

  it("Lacerate reaches two rings, so it doesn't need to close in from ring 2", () => {
    const { s, c, mons } = skirmish('lacerate', [at(0, -2)]);
    fireOnce(s, c);
    expect(c.events.some((e) => e.t === 'closeIn')).toBe(false);
    expect(hurt(mons)).toEqual([true]);
  });

  it("can't close in through a wall of monsters; hits what's in reach instead", () => {
    // ring 1 is full, so the monster in ring 2 has no way in
    const { s, c, mons } = skirmish('heavy_strike', [0, 1, 2, 3, at(0, -2)]);
    s.settings.targeting = { priority: 'none', order: 'farthest' };
    fireOnce(s, c);
    expect(c.events.some((e) => e.t === 'closeIn')).toBe(false);
    expect(hurt(mons).slice(4)).toEqual([false]);
    expect(hurt(mons).slice(0, 4)).toContain(true);
  });

  it('targeting: lowest life first, and a clicked monster beats the setting', () => {
    const { s, c, mons } = skirmish('spark', [0, at(0, -3), at(3, -3)]);
    s.skillBar[0]!.rules = [{ when: 'always' }];
    mons[1].life = 10;
    mons[1].maxLife = 1e6;
    s.settings.targeting = { priority: 'none', order: 'lowest' };
    fireOnce(s, c);
    expect(c.events.find((e) => e.t === 'hit' && e.target === 'monster')).toMatchObject({ monsterUid: mons[1].uid });

    const b = skirmish('heavy_strike', [0, 3]);
    lockTarget(b.s, b.mons[1].uid);
    fireOnce(b.s, b.c);
    expect(hurt(b.mons)).toEqual([false, true]);
  });

  it('a skill needs the right weapon: no slams with a bow', () => {
    const { s, c, mons } = skirmish('heavy_strike', [0]);
    s.equipment.weapon = createItem(s, 'short_bow', 1, 'normal', seeded(1));
    const d = deriveStats(s);
    expect(gemUseReason(d.combatLevel, d.attributes, s.skillBar[0]!, d.weaponFamily)).toMatch(/^Needs a /);
    // placing it on the bar doesn't check the weapon
    expect(gemUseReason(d.combatLevel, d.attributes, s.skillBar[0]!)).toBeNull();
    for (let t = 0; t < 8000; t += 50) combatStep(s, c, 50, deriveStats(s));
    expect(c.events.some((e) => e.t === 'skill')).toBe(false);
    // the bow's default attack still shoots it
    expect(hurt(mons)).toEqual([true]);
  });

  it('melee skills keep 1 ring range and cannot be used with a bow', () => {
    const { s, c } = skirmish('twin_strike', [0]);
    s.equipment.weapon = createItem(s, 'short_bow', 1, 'normal', seeded(1));
    const d = deriveStats(s);
    expect(d.ranged).toBe(true);

    // Twin Strike is melee: its range is 1, not the whole field
    const twinDef = activeGemDef('twin_strike');
    expect(skillRange(d, twinDef)).toBe(1);

    // Melee attacks without specific weapon list (like leeching blow) also stay 1 ring
    const leechDef = activeGemDef('leeching_blow');
    expect(skillRange(d, leechDef)).toBe(1);

    // Default attack with a bow is ranged and reaches all rings
    expect(skillRange(d, DEFAULT_ATTACK)).toBe(RINGS);

    // Twin Strike cannot be used with a bow
    expect(skillBlockedReason(d, s.skillBar[0]!)).toBeTruthy();

    // Even if a melee gem has no weapons constraint, skillBlockedReason blocks melee attacks with a bow
    s.skillBar[0] = createSkillGem(s, 'leeching_blow');
    expect(skillBlockedReason(d, s.skillBar[0]!)).toBe('Melee skills cannot be used with a bow');

    // Neither fires in combat with a bow equipped
    for (let t = 0; t < 4000; t += 50) combatStep(s, c, 50, deriveStats(s));
    expect(c.events.some((e) => e.t === 'skill' && e.gemId === 'leeching_blow')).toBe(false);
  });
});

describe('combat resource bars and overfill', () => {
  it('renders overfill segment and multipliers when values exceed 100%', () => {
    // Normal progress
    const normalHtml = renderToString(createElement(ProgressBar, { value: 0.75, label: '75 / 100' }));
    expect(normalHtml).toContain('width:75%');
    expect(normalHtml).not.toContain('bar-overfill');
    expect(normalHtml).not.toContain('bar-multiplier');

    // Overfill between 1.0 and 2.0
    const overfillHtml = renderToString(createElement(ProgressBar, { value: 1.4, label: '140 / 100' }));
    expect(overfillHtml).toContain('bar-overfill');
    expect(overfillHtml).toContain('width:40%');
    expect(overfillHtml).not.toContain('bar-multiplier');

    // Overfill >= 2.0 has multiplier badge
    const multiHtml = renderToString(createElement(ProgressBar, { value: 2.5, label: '250 / 100' }));
    expect(multiHtml).toContain('bar-overfill');
    expect(multiHtml).toContain('bar-multiplier');
    expect(multiHtml).toContain('×2');
  });
});
