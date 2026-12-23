import {describe,expect,it} from 'vitest';
import {battlefields} from '../src/ui/components/battlefields';
import {paintTerrain} from '../src/ui/components/fieldTerrain';
import {advanceRoute,nextRouteStep,FieldNavigation,NAV_TILE,routeLength,type NavMask,type NavPoint} from '../src/ui/components/fieldNavigation';
const mask=(rule:(x:number,y:number)=>boolean):NavMask=>({cols:60,rows:32,cells:Uint8Array.from({length:60*32},(_,i)=>rule(i%60,Math.floor(i/60))?1:0)});
const point=(x:number,y:number):NavPoint=>({x:(x+.5)*NAV_TILE,y:(y+.5)*NAV_TILE});
const all=mask(()=>true);
const legal=(nav:FieldNavigation,route:NavPoint[])=>{
  expect(route.length).toBeGreaterThan(0);
  for(let i=0;i<route.length;i++){expect(nav.isWalkable(route[i])).toBe(true);if(i)expect(nav.segmentWalkable(route[i-1],route[i])).toBe(true);}
  for(let d=0;d<=routeLength(route);d+=3)expect(nav.isWalkable(advanceRoute(route,d)!)).toBe(true);
  return route;
};
describe('terrain navigation',()=>{
  it('limits the camera viewport to contiguous painted chunks without revealing gaps',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);nav.setChunk(2,all);
    expect(nav.cameraRange(1100)).toEqual([0,0]);
    nav.setChunk(-1,all);expect(nav.cameraRange(300)).toEqual([-1200,0]);
    nav.setChunk(1,all);expect(nav.cameraRange(1300)).toEqual([-1200,2400]);
    nav.removeChunk(0);expect(nav.cameraRange(1300)).toEqual([1200,2400]);
  });
  it('keeps a direct route on ground and samples it by arc length',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);
    const a=point(1,3),b=point(9,7),route=legal(nav,nav.route(a,b));
    expect(route).toEqual([a,b]);expect(routeLength(route)).toBeCloseTo(Math.hypot(160,80));
    expect(advanceRoute(route,routeLength(route)/2)).toEqual({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    expect(advanceRoute(route,1e6)).toEqual(b);expect(advanceRoute([],5)).toBeNull();
  });
  it('routes around a wall using the sole one-tile passage without corner-cutting',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,mask((x,y)=>x!==20||y===17));
    const a=point(7,4),b=point(45,5);
    expect(nav.segmentWalkable(a,b)).toBe(false);
    const route=legal(nav,nav.route(a,b)),reverse=legal(nav,nav.route(b,a));
    expect(route.at(-1)).toEqual(b);expect(reverse.at(-1)).toEqual(a);
    expect(route.some(p=>Math.abs(p.y-point(20,17).y)<20)).toBe(true);
    expect(routeLength(route)).toBeGreaterThan(Math.hypot(b.x-a.x,b.y-a.y));
    expect(nav.route(a,b)).toEqual(route);
  });
  it('advances at arbitrary frame speeds without cutting a bend or stalling short of a waypoint',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,mask((x,y)=>x!==20||y===17));
    const a=point(7,4),b=point(45,5),route=nav.route(a,b);
    for(const rate of [3,13.33,68,300]){
      let progress=0,previous=route[0],iterations=0;
      while(progress<routeLength(route)-1e-7&&iterations++<3000){
        const step=nextRouteStep(route,progress,rate);
        expect(step.travel).toBeGreaterThan(progress);expect(nav.segmentWalkable(previous,step.point!)).toBe(true);
        previous=step.point!;progress=step.travel;
      }
      expect(iterations).toBeLessThan(3000);expect(previous).toEqual(b);
    }
    const pursuit=nextRouteStep([point(5,9),point(12,9)],0,1000,40);
    expect(pursuit.travel).toBe(100);expect(pursuit.point).toEqual(point(10,9));
  });
  it('walks the exact browser-observed right-gate shore route on its real generated terrain',()=>{
    const zone='mudflats',seed=Array.from(zone).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,5381)%100000;
    const canvas=()=>({width:1200,height:640,getContext:()=>({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),putImageData(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})}) as unknown as HTMLCanvasElement;
    const nav=new FieldNavigation();nav.setChunk(1,paintTerrain(canvas(),canvas(),battlefields[zone],seed,1200));
    const a={x:1970,y:290},b={x:1803.5378198334715,y:289.43480634241274};
    const route=legal(nav,nav.route(a,b));expect(route).toEqual([a,b]);
    let progress=0,previous=route[0];
    while(progress<routeLength(route)-1e-7){
      const next=nextRouteStep(route,progress,3.375);expect(next.travel).toBeGreaterThan(progress);expect(nav.segmentWalkable(previous,next.point!)).toBe(true);
      previous=next.point!;progress=next.travel;
    }
    expect(previous).toEqual(b);
  },10000);
  it('rejects diagonal corner clipping and projects unreachable targets to connected ground',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,mask((x,y)=>(x===0&&y===0)||(x===1&&y===1)||x>=3));
    const a=point(0,0),b=point(1,1);
    expect(nav.segmentWalkable(a,b)).toBe(false);expect(nav.nearest(b,a)).toEqual(a);
    expect(nav.route(a,b)).toEqual([a]);
    expect(nav.nearest(point(5,5),a)).toEqual(a);
  });
  it('uses negative and positive chunks seamlessly, treating unloaded gaps as blocked',()=>{
    const nav=new FieldNavigation();nav.setChunk(-1,all);nav.setChunk(1,all);
    const a=point(-5,15),b=point(64,15);
    expect(nav.segmentWalkable(a,b)).toBe(false);expect(nav.nearest(b,a)).toEqual(point(-1,15));
    const revision=nav.revision;nav.setChunk(0,all);expect(nav.revision).toBeGreaterThan(revision);
    expect(legal(nav,nav.route(a,b))).toEqual([a,b]);
    nav.removeChunk(0);expect(nav.segmentWalkable(a,b)).toBe(false);
    expect(nav.route(a,b).at(-1)).toEqual(point(-1,15));
    nav.clear();expect(nav.nearest(a)).toBeNull();expect(nav.route(a,b)).toEqual([]);
  });
  it('selects a legal connected offscreen gate on either side, falling back from inaccessible vertical edges',()=>{
    const nav=new FieldNavigation();
    for(const index of [-1,0,1])nav.setChunk(index,mask((_x,y)=>y>=14&&y<=17));
    const dst=point(30,15),view={left:0,right:1200,top:0,bottom:640};
    const left=nav.offscreenGate(dst,'left',view),right=nav.offscreenGate(dst,'right',view);
    expect(left?.x).toBeLessThan(-20);expect(right?.x).toBeGreaterThan(1220);
    legal(nav,nav.route(left!,dst));legal(nav,nav.route(right!,dst));
    const top=nav.offscreenGate(dst,'top',view)!;
    expect(top.x<0||top.x>1200).toBe(true);legal(nav,nav.route(top,dst));
    nav.removeChunk(-1);nav.removeChunk(1);
    expect(nav.offscreenGate(dst,'left',view)).toBeNull();
  });
  it('keeps vertical gates when they really are outside a cropped viewport',()=>{
    const nav=new FieldNavigation();nav.setChunk(0,all);
    const dst=point(30,15),cropped={left:100,right:1100,top:200,bottom:440};
    const top=nav.offscreenGate(dst,'top',cropped)!,bottom=nav.offscreenGate(dst,'bottom',cropped)!;
    expect(top.y).toBeLessThanOrEqual(180);expect(bottom.y).toBeGreaterThanOrEqual(460);
    legal(nav,nav.route(top,dst));legal(nav,nav.route(bottom,dst));
  });
  it('honors narrow visible bounds and avoids blocked river/lava even with different viewport sizes',()=>{
    const nav=new FieldNavigation();
    nav.setChunk(0,mask((x,y)=>y>=8&&y<24&&(x<28||x>36||y===12||y===13)));
    const start=point(9,17),water=point(32,20),ground=point(50,18);
    expect(nav.isWalkable(water)).toBe(false);
    const path=legal(nav,nav.route(start,ground));expect(path.at(-1)).toEqual(ground);
    const projected=nav.nearest(water,start,{left:500,right:750,top:220,bottom:260})!;
    expect(projected.y).toBeGreaterThanOrEqual(220);expect(projected.y).toBeLessThanOrEqual(260);
    expect(nav.isWalkable(projected)).toBe(true);
    expect(nav.nearest(water,start,{left:560,right:700,top:380,bottom:430})).toBeNull();
  });
  it('always produces legal segments on seeded obstacle fields',()=>{
    let seed=17;const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
    for(let field=0;field<4;field++){
      const nav=new FieldNavigation();nav.setChunk(0,mask((_x,_y)=>random()>.27));
      for(let i=0;i<12;i++){
        const a={x:random()*1199,y:random()*639},b={x:random()*1199,y:random()*639};
        const destination=nav.nearest(b,a)!;
        const path=legal(nav,nav.route(a,b));expect(path.at(-1)).toEqual(destination);
      }
    }
  });
  it('deterministically resolves ties regardless of chunk upload order and invalidates components on mask changes',()=>{
    const a=new FieldNavigation(),b=new FieldNavigation(),thin=mask((x,y)=>x===0&&y===0);
    a.setChunk(1,all);a.setChunk(0,thin);b.setChunk(0,thin);b.setChunk(1,all);
    const p=point(30,15),from=point(0,0);
    expect(a.nearest(p)).toEqual(b.nearest(p));expect(a.nearest(p,from)).toEqual(from);
    a.setChunk(0,all);expect(a.nearest(p,from)).toEqual(p);
    expect(a.isWalkable({x:0,y:640})).toBe(false);expect(a.isWalkable({x:Infinity,y:3})).toBe(false);
  });
});
