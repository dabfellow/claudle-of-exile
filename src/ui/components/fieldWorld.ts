import { CELLS } from '../../engine/battlefield';
import { advanceRoute, routeLength, NAV_CHUNK_WIDTH as W, NAV_HEIGHT as H, NAV_TILE as T, type FieldNavigation, type NavPoint, type NavViewport } from './fieldNavigation';

export type WorldMember={uid:string|number;cell:number};
export type WorldPack={chunk:number;side:-1|1;site:string;anchor:NavPoint;approach:NavPoint;members:Record<string,NavPoint>};
const EMPTY_SITES:ReadonlySet<string>=new Set();
const dist=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const exact=(a:NavPoint,b:NavPoint)=>dist(a,b)<.05;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const siteId=(p:NavPoint)=>`${Math.floor(p.x/W)}:${Math.floor(p.x/T)}:${Math.floor(p.y/T)}`;
const hash=(text:string)=>{let h=0x811c9dc5;for(const c of text)h=Math.imul(h^c.charCodeAt(0),0x01000193);return h>>>0;};
const within=(p:NavPoint,b:NavViewport)=>p.x>=b.left&&p.x<=b.right&&p.y>=b.top&&p.y<=b.bottom;
function exactRoute(nav:FieldNavigation,from:NavPoint,to:NavPoint):NavPoint[]|null{
 if(!nav.isWalkable(from)||!nav.isWalkable(to))return null;
 const route=nav.route(from,to),end=route.at(-1);
 return end&&exact(route[0],from)&&exact(end,to)?route:null;
}
function groundInChunk(nav:FieldNavigation,chunk:number):boolean{
 for(let x=chunk*W+T/2;x<(chunk+1)*W;x+=T)for(let y=T/2;y<H;y+=T)if(nav.isWalkable({x,y}))return true;
 return false;
}
function chunkBounds(chunk:number):NavViewport{return{left:chunk*W+T/2,right:(chunk+1)*W-T/2,top:T/2,bottom:H-T/2};}
function siteCandidates(nav:FieldNavigation,hero:NavPoint,chunk:number,side:-1|1,view:NavViewport,margin:number,packKey:string,used:ReadonlySet<string>):NavPoint[]{
 const bounds=chunkBounds(chunk);
 if(side<0)bounds.right=Math.min(bounds.right,view.left-margin);else bounds.left=Math.max(bounds.left,view.right+margin);
 if(bounds.right<bounds.left)return [];
 // A fixed lattice belongs to this terrain chunk rather than to its camera.
 // Keep sites near the entry edge of the adjoining chunk for sensible pacing,
 // and use a stable hash to vary y and the nearby available ground patches.
 const options=new Map<string,NavPoint>();
 for(let x=chunk*W+70;x<(chunk+1)*W;x+=120)for(let y=70;y<H;y+=120){
  const intent={x,y};if(!within(intent,bounds))continue;
  const window={left:Math.max(bounds.left,x-50),right:Math.min(bounds.right,x+50),top:Math.max(bounds.top,y-50),bottom:Math.min(bounds.bottom,y+50)};
  const p=nav.nearest(intent,hero,window);if(p&&!used.has(siteId(p)))options.set(siteId(p),p);
 }
 // A connected narrow corridor may not contain a lattice centre. Its nearest
 // actual dry tile is still a deterministic world site, never an invisible spawn.
 if(!options.size){
  const entry=side<0?bounds.right:bounds.left;
  const p=nav.nearest({x:entry,y:clamp(hero.y,bounds.top,bounds.bottom)},hero,bounds);
  if(p&&!used.has(siteId(p)))options.set(siteId(p),p);
 }
 const entry=side<0?bounds.right:bounds.left;
 const rating=(p:NavPoint)=>Math.abs(p.x-entry)+Math.abs(p.y-hero.y)*.25+(hash(packKey+':'+siteId(p))%120);
 return [...options.values()].sort((a,b)=>rating(a)-rating(b)||a.x-b.x||a.y-b.y);
}
function memberPositions(nav:FieldNavigation,anchor:NavPoint,chunk:number,side:-1|1,view:NavViewport,margin:number,members:readonly WorldMember[],packKey:string):Record<string,NavPoint>|null{
 const bounds=chunkBounds(chunk);
 if(side<0)bounds.right=Math.min(bounds.right,view.left-margin);else bounds.left=Math.max(bounds.left,view.right+margin);
 // Formation is derived from engine cells instead of new simulated enemies.
 // Spread a group over dry terrain near its anchor, and fall back to distinct
 // connected dry tiles if the natural formation overlaps an obstacle.
 const cell=(m:WorldMember)=>CELLS[m.cell]??{x:0,y:0};
 const cx=members.reduce((sum,m)=>sum+cell(m).x,0)/members.length,cy=members.reduce((sum,m)=>sum+cell(m).y,0)/members.length;
 const candidates:NavPoint[]=[];
 for(let x=chunk*W+T/2;x<(chunk+1)*W;x+=T)for(let y=T/2;y<H;y+=T){
  const p={x,y};if(within(p,bounds)&&nav.isWalkable(p))candidates.push(p);
 }
 const assigned:Record<string,NavPoint>=Object.create(null),used:NavPoint[]=[];
 const ordered=[...members].sort((a,b)=>a.cell-b.cell||String(a.uid).localeCompare(String(b.uid)));
 const connected=new Map<string,boolean>();
 const reachable=(p:NavPoint)=>{const key=siteId(p);let yes=connected.get(key);if(yes===undefined){const nearest=nav.nearest(p,anchor,{left:p.x,right:p.x,top:p.y,bottom:p.y});yes=!!nearest&&exact(nearest,p);connected.set(key,yes);}return yes;};
 for(const m of ordered){
  const c=cell(m),jitter=(hash(packKey+':'+m.uid)%3-1)*4;
  const desired={x:anchor.x+(c.x-cx)*25+jitter,y:anchor.y+(c.y-cy)*25};
  const sorted=[...candidates].sort((a,b)=>dist(a,desired)+dist(a,anchor)*.12-dist(b,desired)-dist(b,anchor)*.12||a.x-b.x||a.y-b.y);
  // Prefer separation, but don't reject a narrow bridge or densely packed
  // corridor just because there's less than our default footprint.
  const p=sorted.find(p=>used.every(q=>dist(p,q)>=32)&&reachable(p))??sorted.find(p=>used.every(q=>dist(p,q)>=T-.05)&&reachable(p));
  if(!p)return null;
  assigned[String(m.uid)]=p;used.push(p);
 }
 return assigned;
}

/** Reserve actual engine pack IDs at a deterministic, connected world-chunk
 * site beyond the entire viewport. A caller must cache the returned pack once
 * per real pack key and retain its site ID until a zone reload. No fake mobs,
 * no rerolled IDs, and no camera-relative movement after placement. When the
 * preferred neighboring chunk is not loaded, return null and retry once it is. */
export function placeWorldPack(nav:FieldNavigation,hero:NavPoint,view:NavViewport,packKey:string,members:readonly WorldMember[],side:-1|1,usedSites:ReadonlySet<string>=EMPTY_SITES,margin=T*3,distanceHint?:number):WorldPack|null{
 if(!members.length||!nav.isWalkable(hero))return null;
 if(new Set(members.map(m=>String(m.uid))).size!==members.length)return null;
 const heroChunk=Math.floor(hero.x/W),edgeChunk=Math.floor((side<0?view.left-margin:view.right+margin)/W);
 const first=side<0?Math.min(heroChunk-1,edgeChunk):Math.max(heroChunk+1,edgeChunk);
 if(distanceHint!==undefined&&Number.isFinite(distanceHint)&&distanceHint>=0){
  const hint=distanceHint;
  for(const direction of [side,(-side) as -1|1] as const){
   const start=direction===side?first:(direction<0?Math.min(heroChunk-1,Math.floor((view.left-margin)/W)):Math.max(heroChunk+1,Math.floor((view.right+margin)/W)));
   const candidates:{chunk:number;anchor:NavPoint;score:number}[]=[];
   let allLoaded=true;
   for(let offset=0;offset<2;offset++){
    const chunk=start+direction*offset;
    if(!groundInChunk(nav,chunk)){allLoaded=false;break;}
    for(const anchor of siteCandidates(nav,hero,chunk,direction,view,margin,packKey,usedSites)){
     // Longitudinal distance is the inexpensive broad ranking. Favor nearby
     // heights, and then refine a bounded shortlist using actual path length.
     const score=Math.abs(direction*(anchor.x-hero.x)-hint)+.35*Math.abs(dist(hero,anchor)-hint)+.15*Math.abs(anchor.y-hero.y)+(hash(packKey+':'+siteId(anchor))%17)*.05;
     candidates.push({chunk,anchor,score});
    }
   }
   candidates.sort((a,b)=>a.score-b.score||a.anchor.x-b.anchor.x||a.anchor.y-b.anchor.y);
   // Check only the best candidates per adjacent chunk. This limits A* work to
   // eight actual routes while still comparing a long hint against both chunks.
   const selected=candidates.filter((candidate,index)=>candidates.slice(0,index).filter(p=>p.chunk===candidate.chunk).length<4);
   const ranked=selected.flatMap(candidate=>{
    const route=exactRoute(nav,candidate.anchor,hero);if(!route)return [];
    const length=routeLength(route),score=Math.abs(length-hint)+.08*Math.abs(candidate.anchor.y-hero.y)+(hash(packKey+':'+siteId(candidate.anchor))%17)*.05;
    return [{...candidate,route,length,score}];
   }).sort((a,b)=>a.score-b.score||a.anchor.x-b.anchor.x||a.anchor.y-b.anchor.y);
   for(const {chunk,anchor,route,length} of ranked){
    const points=memberPositions(nav,anchor,chunk,direction,view,margin,members,packKey);if(!points)continue;
    const approach=advanceRoute(route,Math.max(0,length-100));if(approach)return {chunk,side:direction,site:siteId(anchor),anchor,approach,members:points};
   }
   // Do not substitute the other side if the desired tile is still loading.
   // If one preferred chunk is loaded and viable, it already won above.
   if(!allLoaded)return null;
  }
  return null;
 }
 for(const direction of [side,(-side) as -1|1] as const){
  const start=direction===side?first:(direction<0?Math.min(heroChunk-1,Math.floor((view.left-margin)/W)):Math.max(heroChunk+1,Math.floor((view.right+margin)/W)));
  for(let offset=0;offset<2;offset++){
   const chunk=start+direction*offset;
   // A chunk with no legal tiles is not ready. Do not substitute the other
   // side just because its worker happened to resolve before this one.
   if(!groundInChunk(nav,chunk))return null;
   for(const anchor of siteCandidates(nav,hero,chunk,direction,view,margin,packKey,usedSites)){
    const memberPoints=memberPositions(nav,anchor,chunk,direction,view,margin,members,packKey);
    if(!memberPoints)continue;
    const route=exactRoute(nav,anchor,hero);if(!route)continue;
    const approach=advanceRoute(route,Math.max(0,routeLength(route)-100));if(!approach)continue;
    return {chunk,side:direction,site:siteId(anchor),anchor,approach,members:memberPoints};
   }
  }
 }
 return null;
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
