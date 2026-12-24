import { describe, expect, it } from 'vitest';
import { FieldNavigation, NAV_CHUNK_WIDTH as W, NAV_TILE as T, type NavMask, type NavPoint } from '../src/ui/components/fieldNavigation';
import { placeWorldPack, nextWorldTile, PACK_SPACING } from '../src/ui/components/fieldWorld';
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
describe('waiting packs on the map',()=>{
 const span=(pack:{members:Record<string,NavPoint>})=>Object.values(pack.members);
 it('scatters the actual IDs over reachable ground beyond the view on either side, the same way every time',()=>{
  const nav=new FieldNavigation();for(let i=-2;i<=2;i++)nav.setChunk(i,all);
  for(const side of [-1,1] as const){
   const a=placeWorldPack(nav,hero,view,'11:12:13:14',members,side)!;
   expect(placeWorldPack(nav,hero,view,'11:12:13:14',[...members].reverse(),side)).toEqual(a);
   expect(Object.keys(a.members).sort()).toEqual(members.map(m=>String(m.uid)).sort());
   const spots=span(a);
   for(const p of spots){
    expect(side<0?p.x<=view.left-3*T:p.x>=view.right+3*T).toBe(true);
    expect(p.y).toBeGreaterThanOrEqual(120);expect(p.y).toBeLessThanOrEqual(570);
    expect(routeOK(nav,p,hero)).toBe(true);
   }
   for(const [i,p] of spots.entries())for(const q of spots.slice(i+1))expect(Math.hypot(p.x-q.x,p.y-q.y)).toBeGreaterThanOrEqual(PACK_SPACING);
  }
 });
 it('stands further off when the hero has longer to walk',()=>{
  const nav=new FieldNavigation();for(let i=-2;i<=2;i++)nav.setChunk(i,all);
  for(const side of [-1,1] as const){
   const near=placeWorldPack(nav,hero,view,'hint',members,side,860)!,far=placeWorldPack(nav,hero,view,'hint',members,side,1300)!;
   expect(Math.abs(near.anchor.x-hero.x)).toBeCloseTo(860,0);expect(Math.abs(far.anchor.x-hero.x)).toBeCloseTo(1300,0);
  }
 });
 it('waits for ground that is still loading and rejects duplicate IDs',()=>{
  const nav=new FieldNavigation();nav.setChunk(0,all);nav.setChunk(1,all);
  expect(placeWorldPack(nav,hero,view,'reserved',members,-1)).toBeNull();
  nav.setChunk(-1,all);expect(placeWorldPack(nav,hero,view,'reserved',members,-1)?.side).toBe(-1);
  expect(placeWorldPack(nav,hero,view,'dup',[members[0],members[0]],1)).toBeNull();
 });
 it('squeezes onto a skinny bridge but never onto an island or water',()=>{
  const bridge=mask((x,y)=>y===15||y===16||(x>=20&&x<=25&&y<=5)),nav=new FieldNavigation();for(const i of [-1,0,1])nav.setChunk(i,bridge);
  const pack=placeWorldPack(nav,hero,view,'bridge',members,1)!;expect(pack).toBeTruthy();
  expect(span(pack).every(p=>p.y>=300&&p.y<=340&&routeOK(nav,hero,p))).toBe(true);
  expect(new Set(span(pack).map(actual)).size).toBe(members.length);
  nav.setChunk(1,mask((x,y)=>x>4&&y>3));
  expect(placeWorldPack(nav,hero,view,'blocked',members,1)).toBeNull();
 });
 it('finds dry, connected spots on real generated coast and lava maps',()=>{
  for(const zone of ['crypt','bellfoundry']){const nav=new FieldNavigation();for(const i of [-1,0,1])nav.setChunk(i,generated(zone,i));const p=nav.nearest(hero)!;
   for(const side of [-1,1] as const){const pack=placeWorldPack(nav,p,view,'actual-'+zone,members,side)!;expect(pack).toBeTruthy();expect(span(pack).every(q=>nav.isWalkable(q)&&routeOK(nav,p,q))).toBe(true);const next=nextWorldTile(nav,p,side)!;expect(Math.floor(next.x/W)).toBe(side);expect(routeOK(nav,p,next)).toBe(true);}
  }
 },15000);
 it('continues over multiple connected chunk boundaries on each heading without camera anchors',()=>{
  for(const side of [-1,1] as const){const nav=new FieldNavigation();for(let c=-3;c<=3;c++)nav.setChunk(c,all);let p=hero;
   for(let n=1;n<=3;n++){const goal=nextWorldTile(nav,p,side)!;expect(Math.floor(goal.x/W)).toBe(n*side);expect(routeOK(nav,p,goal)).toBe(true);expect(nextWorldTile(nav,p,side,goal)).toEqual(goal);p=goal;}
   expect(Math.abs(p.x-hero.x)).toBeGreaterThan(W*2);
  }
 });
});
