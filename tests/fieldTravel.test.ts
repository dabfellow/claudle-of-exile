import { describe, expect, it } from 'vitest';
import { advanceTour,createTour,facingDirection,WORLD_WIDTH } from '../src/ui/components/fieldTravel';
describe('roaming battlefield presentation',()=>{
  it('walks the prototype route during the actual search timer, then centers the hero for combat',()=>{
    const t=createTour();
    const first=advanceTour(t,true,5000,false,.05);
    const middle=advanceTour(t,true,2500,false,.05);
    expect(first.hero-first.camera).toBeCloseTo(.16);
    expect(middle.camera).toBeGreaterThan(first.camera);
    expect(middle.hero).toBeGreaterThan(first.hero);
    const fight=advanceTour(t,false,0,false,.05);
    expect(fight.hero-fight.camera).toBeCloseTo(.5);
    expect(fight.moving).toBe(false);
    const next=advanceTour(t,true,5000,false,.05);
    const nextMid=advanceTour(t,true,1000,false,.05);
    expect(nextMid.camera).toBeGreaterThan(next.camera);
    expect(nextMid.camera).toBeLessThan(WORLD_WIDTH-1);
  });
  it('never pans past the map, reverses on backtracking and respects reduced motion',()=>{
    const t=createTour();
    for(let i=0;i<12;i++){
      advanceTour(t,true,100,false,.05);
      const f=advanceTour(t,true,0,false,.05);
      expect(f.camera).toBeGreaterThanOrEqual(0);
      expect(f.camera).toBeLessThanOrEqual(WORLD_WIDTH-1);
      advanceTour(t,false,0,false,.05);
    }
    const f=advanceTour(t,false,0,true,.1);
    expect(f.direction).toBe(-1);
    expect(f.hero-f.camera).toBeCloseTo(.5);
    const r=advanceTour(t,true,500,false,1,true);
    expect(r.moving).toBe(false);
    expect(r.camera).toBe(f.camera);
  });
  it('includes a locomotion atlas for every playable class',()=>{
    const sheets=import.meta.glob('../src/assets/attacks/*-run.webp',{eager:true,query:'?url',import:'default'});
    for (const id of ['warrior','mage','ranger','duelist','shadow','templar','exile'])
      expect(sheets['../src/assets/attacks/'+id+'-run.webp']).toBeTruthy();
  });
  it('faces attacks toward either side and preserves facing for vertical attacks',()=>{
    expect(facingDirection(500,100)).toBe(-1);
    expect(facingDirection(500,900,-1)).toBe(1);
    expect(facingDirection(500,500,-1)).toBe(-1);
  });
});
