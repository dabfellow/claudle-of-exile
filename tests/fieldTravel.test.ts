import { describe, expect, it } from 'vitest';
import { boundCamera,facingDirection,fieldScale,followCamera,createTravelClock,sampleTravelClock } from '../src/ui/components/fieldTravel';
describe('roaming battlefield presentation',()=>{
  it('trails a walking hero smoothly, then settles on them without overshooting',()=>{
    let axis={at:0,speed:0},hero=0,previous=0;
    for(let i=0;i<180;i++){hero+=176/60;axis=followCamera(axis,hero,.34,1/60);expect(axis.at).toBeGreaterThanOrEqual(previous);expect(axis.at).toBeLessThan(hero);previous=axis.at;}
    expect(hero-axis.at).toBeGreaterThan(30);expect(hero-axis.at).toBeLessThan(80);
    for(let i=0;i<180;i++){axis=followCamera(axis,hero,.34,1/60);expect(axis.at).toBeLessThanOrEqual(hero+.5);}
    expect(axis.at).toBeCloseTo(hero,0);
  });
  it('follows the same way at 30 and 120 frames a second',()=>{
    const run=(fps:number)=>{let axis={at:0,speed:0};for(let i=0;i<fps/2;i++)axis=followCamera(axis,300,.34,1/fps);return axis.at;};
    expect(Math.abs(run(30)-run(120))).toBeLessThan(6);
  });
  it('stops dead at the edge of the map',()=>{
    expect(boundCamera({at:-40,speed:-90},0,200)).toEqual({at:0,speed:0});
    expect(boundCamera({at:90,speed:5},0,200)).toEqual({at:90,speed:5});
  });
  it('never shows past the top or bottom of the map at any screen size',()=>{
    for(const [w,h] of [[1303,510],[360,330],[390,560],[2200,1050],[3400,1200]])expect(h/fieldScale(w,h)).toBeLessThanOrEqual(640);
    expect(510/fieldScale(1303,510)).toBeLessThan(450);
    expect(fieldScale(1303,510,1.55)).toBeCloseTo(fieldScale(1303,510)/1.55);
    expect(560/fieldScale(390,560,1.2)).toBeLessThanOrEqual(640);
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
