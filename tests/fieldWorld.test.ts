import { describe, expect, it } from 'vitest';
import { FieldNavigation, NAV_CHUNK_WIDTH as W, NAV_TILE as T, type NavMask, type NavPoint } from '../src/ui/components/fieldNavigation';
import { placeWorldPack, nextWorldTile } from '../src/ui/components/fieldWorld';
import { battlefields } from '../src/ui/components/battlefields';
import { paintTerrain } from '../src/ui/components/fieldTerrain';
const mask=(rule:(x:number,y:number)=>boolean):NavMask=>({cols:60,rows:32,cells:Uint8Array.from({length:60*32},(_,i)=>rule(i%60,Math.floor(i/60))?1:0)});
const all=mask(()=>true);
const hero={x:610,y:310};const view={left:0,right:W,top:0,bottom:640};
const members=[{uid:11,cell:3},{uid:12,cell:5},{uid:13,cell:6},{uid:14,cell:9}];
const actual=(p:NavPoint)=>`${p.x},${p.y}`;
const routeOK=(nav:FieldNavigation,a:NavPoint,b:NavPoint)=>{const route=nav.route(a,b);return route.length>0&&actual(route[0])===actual(a)&&actual(route.at(-1)!)===actual(b)&&route.every((p,i)=>i===0||nav.segmentWalkable(route[i-1],p))};
function generated(zone:string,index:number){
 const canvas=()=>({width:1200,height:640,getContext:()=>({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),putImageData(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})}) as unknown as HTMLCanvasElement;
 return paintTerrain(canvas(),canvas(),battlefields[zone],763,index*W)!;
}
describe('connected world encounter placement',()=>{
 it('places the actual IDs at deterministic distinct dry tiles across the real next chunk in either heading',()=>{
  const nav=new FieldNavigation();for(let i=-2;i<=2;i++)nav.setChunk(i,all);
  for(const side of [-1,1] as const){
   const a=placeWorldPack(nav,hero,view,'11:12:13:14',members,side)!;
   const b=placeWorldPack(nav,hero,view,'11:12:13:14',[...members].reverse(),side)!;
   expect(a).toEqual(b);expect(a.chunk).toBe(side);expect(a.side).toBe(side);
   expect(Object.keys(a.members)).toEqual(members.map(m=>String(m.uid)));
   expect(new Set(Object.values(a.members).map(actual)).size).toBe(members.length);
   for(const p of Object.values(a.members)){
    expect(Math.floor(p.x/W)).toBe(a.chunk);expect(side<0?p.x<=view.left-3*T:p.x>=view.right+3*T).toBe(true);
    expect(nav.isWalkable(p)).toBe(true);expect(routeOK(nav,p,hero)).toBe(true);
   }
   expect(routeOK(nav,a.anchor,a.approach)).toBe(true);expect(routeOK(nav,a.approach,hero)).toBe(true);
  }
 });
 it('waits for the requested chunk even if the opposite side already loaded',()=>{
  const nav=new FieldNavigation();nav.setChunk(0,all);nav.setChunk(1,all);
  expect(placeWorldPack(nav,hero,view,'reserved',members,-1)).toBeNull();
  nav.setChunk(-1,all);expect(placeWorldPack(nav,hero,view,'reserved',members,-1)?.side).toBe(-1);
 });
 it('avoids claimed world sites even when the camera and real group are unchanged',()=>{
  const nav=new FieldNavigation();nav.setChunk(0,all);nav.setChunk(1,all);nav.setChunk(2,all);
  const a=placeWorldPack(nav,hero,view,'same-key',members,1)!;
  const b=placeWorldPack(nav,hero,view,'same-key',members,1,new Set([a.site]))!;
  expect(a.site).not.toBe(b.site);expect(a.anchor).not.toEqual(b.anchor);
  expect(placeWorldPack(nav,hero,view,'dup',[members[0],members[0]],1)).toBeNull();
 });
 it('never places actors on isolated islands or in water, even with only a skinny dry bridge between chunks',()=>{
  const bridge=mask((x,y)=>y===15||y===16||(x>=20&&x<=25&&y<=5));const nav=new FieldNavigation();nav.setChunk(-1,bridge);nav.setChunk(0,bridge);nav.setChunk(1,bridge);
  const pack=placeWorldPack(nav,hero,view,'bridge',members,1)!;expect(pack).toBeTruthy();
  expect(Object.values(pack.members).every(p=>p.y>=310&&p.y<=330&&routeOK(nav,hero,p))).toBe(true);
  const island=mask((x,y)=>x>4&&y>3);nav.setChunk(1,island);
  // The preferred connected world tile isn't available: no fabricated gate or projection.
  expect(placeWorldPack(nav,hero,view,'blocked',members,1)).toBeNull();
 });
 it('continues over multiple connected chunk boundaries on each heading without camera anchors',()=>{
  for(const side of [-1,1] as const){const nav=new FieldNavigation();for(let c=-3;c<=3;c++)nav.setChunk(c,all);let p=hero;
   for(let n=1;n<=3;n++){const goal=nextWorldTile(nav,p,side)!;expect(Math.floor(goal.x/W)).toBe(n*side);expect(routeOK(nav,p,goal)).toBe(true);expect(nextWorldTile(nav,p,side,goal)).toEqual(goal);p=goal;}
   expect(Math.abs(p.x-hero.x)).toBeGreaterThan(W*2);
  }
 });
 it('routes actual rendered saltwater and molten terrain to real offscreen pack sites on the dry paths',()=>{
  for(const zone of ['crypt','bellfoundry']){const nav=new FieldNavigation();for(const i of [-1,0,1])nav.setChunk(i,generated(zone,i));const p=nav.nearest(hero)!;
   for(const side of [-1,1] as const){const pack=placeWorldPack(nav,p,view,'actual-'+zone,members,side)!;expect(pack).toBeTruthy();expect(pack.side).toBe(side);expect(Object.values(pack.members).every(q=>nav.isWalkable(q)&&routeOK(nav,p,q))).toBe(true);const next=nextWorldTile(nav,p,side)!;expect(Math.floor(next.x/W)).toBe(side);expect(routeOK(nav,p,next)).toBe(true);}
  }
 },15000);
 it('follows several actual procedural chunks without crossing the generated ocean or repeating sites',()=>{
  const nav=new FieldNavigation();for(let i=-3;i<=3;i++)nav.setChunk(i,generated('crypt',i));
  for(const side of [-1,1] as const){let p=nav.nearest(hero)!;const visited=new Set<string>();
   for(let step=1;step<=3;step++){
    const v={left:p.x-W/2,right:p.x+W/2,top:0,bottom:640};const pack=placeWorldPack(nav,p,v,`chunk-${side}-${step}`,members,side,visited)!;
    expect(pack).toBeTruthy();expect(visited.has(pack.site)).toBe(false);visited.add(pack.site);
    expect(Object.values(pack.members).every(q=>routeOK(nav,p,q))).toBe(true);
    const next=nextWorldTile(nav,p,side)!;expect(Math.floor(next.x/W)).toBe(step*side);expect(routeOK(nav,p,next)).toBe(true);p=next;
   }
  }
 },15000);
 it('uses short and long route hints to select appropriate fixed chunk sites on either side',()=>{
  const nav=new FieldNavigation();for(let i=-2;i<=2;i++)nav.setChunk(i,all);
  for(const side of [-1,1] as const){
   const short=placeWorldPack(nav,hero,view,'hinted',members,side,new Set(),3*T,860)!;
   const long=placeWorldPack(nav,hero,view,'hinted',members,side,new Set(),3*T,2200)!;
   expect(short.chunk).toBe(side);expect(long.chunk).toBe(side*2);
   expect(Math.abs(Math.hypot(short.anchor.x-hero.x,short.anchor.y-hero.y)-860)).toBeLessThan(125);
   expect(Math.abs(Math.hypot(long.anchor.x-hero.x,long.anchor.y-hero.y)-2200)).toBeLessThan(125);
   for(const pack of [short,long])for(const p of Object.values(pack.members)){
    expect(side<0?p.x<=view.left-3*T:p.x>=view.right+3*T).toBe(true);expect(routeOK(nav,hero,p)).toBe(true);
   }
   expect(placeWorldPack(nav,hero,view,'hinted',[...members].reverse(),side,new Set(),3*T,2200)).toEqual(long);
  }
 });
 it('never locates a long-hinted site in unloaded chunks or substitutes the wrong side',()=>{
  const nav=new FieldNavigation();nav.setChunk(0,all);nav.setChunk(1,all);
  expect(placeWorldPack(nav,hero,view,'hint',members,-1,new Set(),3*T,2200)).toBeNull();
  const nearest=placeWorldPack(nav,hero,view,'hint',members,1,new Set(),3*T,2200)!;expect(nearest.chunk).toBe(1);
  expect(Object.values(nearest.members).every(q=>nav.isWalkable(q))).toBe(true);
 });
 it('keeps hinted packs on actual connected lava and ocean terrain',()=>{
  for(const zone of ['crypt','bellfoundry']){const nav=new FieldNavigation();for(let i=-2;i<=2;i++)nav.setChunk(i,generated(zone,i));const p=nav.nearest(hero)!;
   for(const side of [-1,1] as const)for(const hint of [850,2200]){const pack=placeWorldPack(nav,p,view,'hazard-hint',members,side,new Set(),3*T,hint)!;
    expect(pack).toBeTruthy();expect(pack.side).toBe(side);expect(Object.values(pack.members).every(q=>routeOK(nav,p,q))).toBe(true);
   }
  }
 },15000);
});
