import { NAV_CHUNK_WIDTH as W, NAV_HEIGHT as H, NAV_TILE as T, type FieldNavigation, type NavPoint, type NavViewport } from './fieldNavigation';

export type WorldMember={uid:string|number;cell:number};
export type WorldPack={side:-1|1;anchor:NavPoint;members:Record<string,NavPoint>};
const dist=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const exact=(a:NavPoint,b:NavPoint)=>dist(a,b)<.05;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const hash=(text:string)=>{let h=0x811c9dc5;for(const c of text)h=Math.imul(h^c.charCodeAt(0),0x01000193);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>13;return h>>>0;};
/** Stable 0–1 roll for a pack or monster, so the same pack always stands the same way. */
export const roll=(text:string)=>hash(text)/4294967296;
function exactRoute(nav:FieldNavigation,from:NavPoint,to:NavPoint):NavPoint[]|null{
 if(!nav.isWalkable(from)||!nav.isWalkable(to))return null;
 const route=nav.route(from,to),end=route.at(-1);
 return end&&exact(route[0],from)&&exact(end,to)?route:null;
}
function chunkBounds(chunk:number):NavViewport{return{left:chunk*W+T/2,right:(chunk+1)*W-T/2,top:T/2,bottom:H-T/2};}

/** Preferred gap between two members of a waiting pack, in world units. */
export const PACK_SPACING=92;
/** Stand a reserved pack on the map, scattered over dry ground the hero can
 * reach, `distance` away on the given side. Everyone starts beyond the edge of
 * the view, so they come into sight as the hero walks up instead of popping in.
 * Returns null while that ground is still loading, or if there is none; the
 * caller tries again and keeps the first placement for the pack's lifetime. */
export function placeWorldPack(nav:FieldNavigation,hero:NavPoint,view:NavViewport,packKey:string,members:readonly WorldMember[],side:-1|1,distance=0,margin=T*3):WorldPack|null{
 if(!members.length||!nav.isWalkable(hero))return null;
 if(new Set(members.map(m=>String(m.uid))).size!==members.length)return null;
 const edge=side<0?view.left-margin:view.right+margin;
 if(!nav.hasChunk(Math.floor(edge/W)))return null;
 // Clear of the map's top and bottom, so nobody fights with their head cut off.
 const top=120,bottom=H-70;
 const bounds:NavViewport=side<0?{left:edge-W,right:edge,top,bottom}:{left:edge,right:edge+W,top,bottom};
 const intent={x:clamp(hero.x+side*distance,bounds.left,bounds.right),y:clamp(hero.y+(roll(packKey)-.5)*300,190,H-150)};
 const anchor=nav.nearest(intent,hero,bounds);
 if(!anchor)return null;
 const placed:Record<string,NavPoint>=Object.create(null),used:NavPoint[]=[];
 const ordered=[...members].sort((a,b)=>a.cell-b.cell||String(a.uid).localeCompare(String(b.uid)));
 const turn=roll(packKey+':turn')*Math.PI*2;
 for(const m of ordered){
  // Walk an outward sunflower spiral, loosened per member, until a spot is free.
  // A narrow bridge has no room to scatter, so the gap relaxes before giving up.
  const loose=roll(packKey+':'+m.uid);
  let spot:NavPoint|undefined;
  for(const gap of [PACK_SPACING,52,T-.05]){
   for(let i=0;i<70&&!spot;i++){
    const angle=turn+(i+loose*.5)*2.39996,r=PACK_SPACING*.62*Math.sqrt(i);
    const want={x:anchor.x+Math.cos(angle)*r*1.25,y:anchor.y+Math.sin(angle)*r*.85};
    if(want.x<bounds.left||want.x>bounds.right||want.y<bounds.top||want.y>bounds.bottom)continue;
    const near={left:Math.max(bounds.left,want.x-45),right:Math.min(bounds.right,want.x+45),top:Math.max(bounds.top,want.y-45),bottom:Math.min(bounds.bottom,want.y+45)};
    const p=nav.isWalkable(want)?nav.nearest(want,hero,near):null;
    if(p&&used.every(q=>dist(p,q)>=gap))spot=p;
   }
   if(spot)break;
  }
  if(!spot){
   // Last resort on skinny ground: the tiles leading away from the anchor.
   for(let i=0;i<50&&!spot;i++){
    const x=anchor.x+side*i*T,p=nav.nearest({x,y:anchor.y},hero,bounds);
    if(p&&used.every(q=>dist(p,q)>=T-.05))spot=p;
   }
  }
  if(!spot)return null;
  placed[String(m.uid)]=spot;used.push(spot);
 }
 return {side,anchor,members:placed};
}

/** Explore the next connected chunk tile in the current heading. Keep an
 * existing reachable waypoint until approached; when the next chunk is not
 * loaded, take a legal forward tile up to its boundary and let the loader catch
 * up. No camera-relative teleport, nor an unsafe current-cell projection. */
export function nextWorldTile(nav:FieldNavigation,hero:NavPoint,heading:-1|1=1,previous?:NavPoint):NavPoint|null{
 if(!nav.isWalkable(hero))return null;
 const forward=(p:NavPoint)=>heading*(p.x-hero.x);
 if(previous&&forward(previous)>T&&dist(hero,previous)>32&&exactRoute(nav,hero,previous))return previous;
 const current=Math.floor(hero.x/W),next=current+heading;
 const bounds=chunkBounds(next);
 const entry=heading>0?bounds.left:bounds.right;
 const goal=nav.nearest({x:entry+heading*130,y:clamp(hero.y,bounds.top,bounds.bottom)},hero,bounds);
 if(goal&&forward(goal)>T&&exactRoute(nav,hero,goal))return goal;
 const now=chunkBounds(current);
 const near=hero.x+heading*32;
 if(heading>0)now.left=Math.max(now.left,near);else now.right=Math.min(now.right,near);
 if(now.left>now.right)return null;
 const fallback=nav.nearest({x:heading>0?now.right:now.left,y:hero.y},hero,now);
 return fallback&&forward(fallback)>T&&exactRoute(nav,hero,fallback)?fallback:null;
}
