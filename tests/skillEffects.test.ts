import { describe, expect, it } from 'vitest';
import { ACTIVE_GEMS, DEFAULT_ATTACK } from '../src/data/gems';
import { enemyEffect, skillFamily } from '../src/ui/components/skillEffects';

describe('battlefield skills', () => {
  it('covers every active gem, including summons and utility casts', () => {
    expect([...skillFamily.keys()].sort()).toEqual([...ACTIVE_GEMS.map(g=>g.id), DEFAULT_ATTACK.id].sort());
    expect(skillFamily.get('rain_of_arrows')).toBe('rain');
    expect(skillFamily.get('ground_slam')).toBe('slam');
    expect([...skillFamily].filter(([,v])=>v==='weapon')).toEqual([[DEFAULT_ATTACK.id,'weapon']]);
  });
  it('distinguishes enemy attacks of the same damage type and boss casts', () => {
    const attacker={attackName:'Bite',attackKind:'attack'} as const;
    expect(enemyEffect(attacker,'phys').family).toBe('bite');
    expect(enemyEffect({...attacker,attackName:'Anchor Drop'},'phys').family).toBe('slam');
    expect(enemyEffect({...attacker,attackName:'Fire Musket'},'phys').family).toBe('arrow');
    expect(enemyEffect(attacker,'phys','nova').family).toBe('nova');
    expect(enemyEffect(attacker,'light','channel').family).toBe('lightning');
  });
});
