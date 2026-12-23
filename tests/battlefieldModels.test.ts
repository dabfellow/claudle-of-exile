import { describe, expect, it } from 'vitest';
import { enemyIcons } from '../src/ui/components/EnemyIcon';
import { motionSheet } from '../src/ui/components/EnemyMotion';
describe('battlefield model coverage',()=>{
  it('has a walk and attack sheet for every registered enemy',()=>{
    expect(enemyIcons.size).toBeGreaterThan(300);
    for(const id of enemyIcons.keys()){
      expect(motionSheet(id,'walk'),id+' walk').toBeTruthy();
      expect(motionSheet(id,'attack'),id+' attack').toBeTruthy();
    }
  });
});
