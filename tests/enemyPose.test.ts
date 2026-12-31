import {describe,expect,it} from 'vitest';
import {enemyPose} from '../src/ui/components/enemyPose';

describe('enemy attack sheet',()=>{
  it('never strikes just because a melee timer is held full on approach',()=>{
    expect(enemyPose(0,1800,Infinity,true,false).stage).toBe('walk');
    expect(enemyPose(0,1800,Infinity,false,false).stage).toBe('idle');
    expect(enemyPose(0,1800,Infinity,true,true)).toEqual({stage:'windup',frame:15});
  });
  it('shows real contact over walking or another windup, then resumes travel',()=>{
    expect(enemyPose(100,900,0,true,true)).toEqual({stage:'strike',frame:16});
    expect(enemyPose(800,900,370,true,false)).toEqual({stage:'strike',frame:23});
    expect(enemyPose(500,900,400,true,false).stage).toBe('walk');
  });
});
