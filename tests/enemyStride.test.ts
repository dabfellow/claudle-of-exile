import {describe,expect,it} from 'vitest';
import {advanceEnemyWalkPhase,ENEMY_STRIDE_SPEED} from '../src/ui/components/EnemyMotion';

describe('enemy physical gait',()=>{
 it('preserves each model authored cycle and never advances when blocked',()=>{
  const cycle=890,distancePerCycle=ENEMY_STRIDE_SPEED*cycle/1000;
  let phase=advanceEnemyWalkPhase(0,distancePerCycle/4,cycle);
  expect(phase).toBeCloseTo(.25);
  phase=advanceEnemyWalkPhase(phase,0,cycle);
  expect(phase).toBeCloseTo(.25);
  phase=advanceEnemyWalkPhase(phase,distancePerCycle/2,cycle);
  expect(phase).toBeCloseTo(.75);
  phase=advanceEnemyWalkPhase(phase,distancePerCycle/2,cycle);
  expect(phase).toBeCloseTo(.25);
 });
 it('different sampling cadence gives the same physical stride phase',()=>{
  const distance=91,cycle=1030;
  let slow=0;for(let i=0;i<13;i++)slow=advanceEnemyWalkPhase(slow,distance/13,cycle);
  expect(slow).toBeCloseTo(advanceEnemyWalkPhase(0,distance,cycle));
  expect(advanceEnemyWalkPhase(slow,Number.NaN,cycle)).toBe(slow);
 });
});
