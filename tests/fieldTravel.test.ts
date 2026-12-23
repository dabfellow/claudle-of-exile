import { describe, expect, it } from 'vitest';
import { advanceTour,createTour,facingDirection,approachPoint,createTravelClock,sampleTravelClock } from '../src/ui/components/fieldTravel';
describe('roaming battlefield presentation',()=>{
  it('scrolls a continuous world as an approaching group draws closer',()=>{
    const t=createTour();
    const first=advanceTour(t,true,1,false,.05),middle=advanceTour(t,true,.5,false,.05);
    expect(first.hero-first.camera).toBeCloseTo(.16);
    expect(middle.camera).toBeGreaterThan(first.camera);expect(middle.hero).toBeGreaterThan(first.hero);
    const fight=advanceTour(t,false,0,false,.05);
    expect(fight.hero-fight.camera).toBeCloseTo(.5);expect(fight.moving).toBe(false);
    let last=fight.camera;
    for(let i=0;i<12;i++){advanceTour(t,true,1,false,.05);const f=advanceTour(t,true,0,false,.05);expect(f.camera).toBeGreaterThan(last);last=f.camera;advanceTour(t,false,0,false,.05);}
    expect(last).toBeGreaterThan(3.18);
    const retreat=advanceTour(t,false,0,true,.1);expect(retreat.direction).toBe(-1);expect(retreat.camera).toBeLessThan(last);
    expect(advanceTour(t,true,1,false,1,true).camera).toBe(retreat.camera);
  });
  it('starts every approach fully beyond the field, then reaches its exact gate from either side',()=>{
    for(const [x,y] of [[12,49],[88,49],[50,18],[50,80]]){
      const start=approachPoint(x,y,1);expect(start.some(v=>v<0||v>100)).toBe(true);
      expect(approachPoint(x,y,0)).toEqual([x,y]);
      const middle=approachPoint(x,y,.5);expect(Math.hypot(middle[0]-x,middle[1]-y)).toBeLessThan(Math.hypot(start[0]-x,start[1]-y));
    }
  });
  it('interpolates every display frame between 50 ms simulation samples without changing the timer',()=>{
    const clock=createTravelClock();
    const positions:number[]=[];
    for(let time=0;time<=500;time+=10){
      const actual=2400-Math.floor(time/50)*50;
      positions.push(sampleTravelClock(clock,actual,time,1,true));
      expect(positions[positions.length-1]).toBeGreaterThanOrEqual(actual-85);
    }
    for(let i=1;i<positions.length;i++)expect(positions[i]).toBeLessThan(positions[i-1]);
    expect(sampleTravelClock(clock,1900,510,1,false)).toBe(1900);
    expect(sampleTravelClock(clock,2400,520,1,true)).toBe(2400);
  });
  it('does not run indefinitely ahead of a stalled timer',()=>{
    const clock=createTravelClock();
    sampleTravelClock(clock,1000,0,1,true);
    for(let t=10;t<200;t+=10)expect(sampleTravelClock(clock,1000,t,1,true)).toBeGreaterThanOrEqual(915);
  });
  it('includes a locomotion atlas for every playable class',()=>{
    const sheets=import.meta.glob('../src/assets/class-motion/*.webp',{eager:true,query:'?url',import:'default'});
    for (const id of ['warrior','mage','ranger','duelist','shadow','templar','exile'])
      for(const suffix of ['','-ready','-run','-entry','-departure'])expect(sheets['../src/assets/class-motion/'+id+suffix+'.webp']).toBeTruthy();
    expect(Object.keys(sheets)).toHaveLength(35);
  });
  it('faces attacks toward either side and preserves facing for vertical attacks',()=>{
    expect(facingDirection(500,100)).toBe(-1);
    expect(facingDirection(500,900,-1)).toBe(1);
    expect(facingDirection(500,500,-1)).toBe(-1);
  });
});
