import {describe,expect,it} from 'vitest';
import {chooseIncoming,nextExplorationGoal} from '../src/ui/components/fieldPursuit';
import {FieldNavigation,NAV_CHUNK_WIDTH,NAV_TILE,nextRouteStep,routeLength,type NavMask,type NavPoint} from '../src/ui/components/fieldNavigation';
const mask=(rule:(x:number,y:number)=>boolean):NavMask=>({cols:60,rows:32,cells:Uint8Array.from({length:60*32},(_,i)=>rule(i%60,Math.floor(i/60))?1:0)});
const point=(x:number,y:number):NavPoint=>({x:(x+.5)*NAV_TILE,y:(y+.5)*NAV_TILE});
const all=mask(()=>true);
const actor=(id:string,x:number,y:number)=>({id,point:point(x,y)});
const viewport={left:0,right:NAV_CHUNK_WIDTH,top:0,bottom:640};
describe('battlefield pursuit',()=>{
  it('walks toward the nearest visible arrival on either side of the hero, with no fixed direction bias',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);
    const hero=point(25,15);
    expect(chooseIncoming(nav,hero,[actor('right',44,15),actor('left',11,15)],undefined,viewport)?.id).toBe('left');
    expect(chooseIncoming(nav,hero,[actor('left',6,15),actor('right',32,15)],undefined,viewport)?.id).toBe('right');
  });
  it('uses traversable route length rather than nearest distance through a wall',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,mask((x,y)=>x!==20||y===27));
    const hero=point(19,8),across=actor('through-wall',21,8),near=actor('dry-ground',12,8);
    const a=chooseIncoming(nav,hero,[across,near]);
    expect(a?.id).toBe('dry-ground');
    const b=chooseIncoming(nav,hero,[across]);
    expect(b?.route.at(-1)).toEqual(across.point);expect(b?.distance).toBeGreaterThan(600);
    expect(b?.route.every((p,i,r)=>i===0||nav.segmentWalkable(r[i-1],p))).toBe(true);
  });
  it('prioritizes a connected visible incoming actor without ignoring known offscreen foes when there is no visible one',()=>{
    const nav=new FieldNavigation();nav.setChunk(-1,all);nav.setChunk(0,all);
    const hero=point(1,15),outside=actor('outside',-2,15),inside=actor('inside',15,15);
    expect(chooseIncoming(nav,hero,[outside,inside],'outside',viewport)?.id).toBe('inside');
    expect(chooseIncoming(nav,hero,[outside],undefined,viewport)?.id).toBe('outside');
  });
  it('keeps the current reachable target through small distance changes, then switches for meaningful improvement',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);const h=point(20,10);
    expect(chooseIncoming(nav,h,[actor('old',10,10),actor('new',29,10)],'old')?.id).toBe('old');
    expect(chooseIncoming(nav,h,[actor('old',4,10),actor('new',25,10)],'old')?.id).toBe('new');
  });
  it('does not mistake a projected accessible edge for a disconnected actor or unknown chunk',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,mask((x)=>x!==20));const h=point(7,7);
    expect(chooseIncoming(nav,h,[actor('island',30,7),actor('unloaded',65,7)])).toBeNull();
    expect(chooseIncoming(nav,h,[actor('connected',12,7),actor('island',30,7)])?.id).toBe('connected');
  });
  it('lets a hero close toward a pending mob without crossing its stop radius',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);const h=point(20,15),candidate=actor('crab',29,15);
    const pursuit=chooseIncoming(nav,h,[candidate])!;
    const radius=68,step=nextRouteStep(pursuit.route,0,1000,radius);
    expect(step.point).toEqual({x:candidate.point.x-radius,y:candidate.point.y});
    const close=chooseIncoming(nav,step.point!,[candidate])!;
    expect(nextRouteStep(close.route,0,100,radius).point).toEqual(step.point);
  });
  it('continues across successive loaded chunks in either direction rather than reusing a reached anchor',()=>{
    for(const heading of [-1,1] as const){
      const nav=new FieldNavigation();for(let i=-3;i<=3;i++)nav.setChunk(i,all);
      let hero=point(20,15),goal:NavPoint|undefined;
      for(let i=0;i<8;i++){
        const next=nextExplorationGoal(nav,hero,goal,heading)!;
        expect(heading*(next.x-hero.x)).toBeGreaterThan(80);
        expect(nav.route(hero,next).at(-1)).toEqual(next);
        expect(nextExplorationGoal(nav,hero,next,heading)).toEqual(next);
        expect(routeLength(nav.route(hero,next))).toBeGreaterThan(80);
        hero=next;goal=next;
      }
      expect(Math.abs(hero.x-point(20,15).x)).toBeGreaterThan(NAV_CHUNK_WIDTH*2);
    }
  });
  it('exploration avoids disconnected and unloaded terrain, and resumes when the next chunk loads',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);
    const hero=point(58,15);
    expect(nextExplorationGoal(nav,hero,undefined,1)).toBeNull();
    nav.setChunk(1,all);
    expect(nextExplorationGoal(nav,hero,undefined,1)!.x).toBeGreaterThan(1200);
    const wall=new FieldNavigation();wall.setChunk(0,mask(x=>x!==20));
    expect(nextExplorationGoal(wall,point(19,15),undefined,1)).toBeNull();
  });
});
