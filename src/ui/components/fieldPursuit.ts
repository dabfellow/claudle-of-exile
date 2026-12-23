import { FieldNavigation, NAV_CHUNK_WIDTH, NAV_HEIGHT, NAV_TILE, routeLength, type NavPoint, type NavViewport } from './fieldNavigation';

export type IncomingCandidate={id:string;point:NavPoint};
export type IncomingPursuit=IncomingCandidate&{route:NavPoint[];distance:number};
const separation=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(p:NavPoint,v:NavViewport)=>p.x>=v.left&&p.x<=v.right&&p.y>=v.top&&p.y<=v.bottom;
const exact=(a:NavPoint,b:NavPoint)=>separation(a,b)<.05;

/** A route to a projected edge of a disconnected island is not a route to the
 * actor. Only accept routes whose true destination is reachable on ground. */
function connectedRoute(nav:FieldNavigation,from:NavPoint,to:NavPoint):NavPoint[]|null{
  if(!nav.isWalkable(from)||!nav.isWalkable(to))return null;
  const route=nav.route(from,to),last=route.at(-1);
  return last&&exact(route[0],from)&&exact(last,to)?route:null;
}

/** Prefer a visible incoming actor over one still outside the camera. Within
 * the same visibility group, use connected terrain route length, not a straight
 * line through cliffs. Keep the current target unless a better one is at least
 * 40 world pixels or 20% closer, preventing two moving actors from making the
 * hero flip direction every few frames. The caller retains its combat/approach
 * stop radius; these are presentation-only coordinates. */
export function chooseIncoming(nav:FieldNavigation,hero:NavPoint,candidates:readonly IncomingCandidate[],currentId?:string,viewport?:NavViewport):IncomingPursuit|null{
  const reachable:IncomingPursuit[]=[];
  for(const candidate of candidates){
    const route=connectedRoute(nav,hero,candidate.point);
    if(route)reachable.push({...candidate,route,distance:routeLength(route)});
  }
  if(!reachable.length)return null;
  const visible=viewport?reachable.filter(p=>inside(p.point,viewport)):[];
  const pool=visible.length?visible:reachable;
  pool.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
  const best=pool[0],current=pool.find(p=>p.id===currentId);
  return current&&current.distance-best.distance<=Math.max(40,current.distance*.20)?current:best;
}

/** Continue toward the prior reachable exploration waypoint until near it;
 * then select another in the same heading from connected, currently loaded
 * ground. Reproject within a forward-only strip so a blocked or unloaded
 * destination can't silently resolve to the old anchor behind the hero. */
export function nextExplorationGoal(nav:FieldNavigation,hero:NavPoint,priorGoal:NavPoint|undefined,heading:1|-1=1):NavPoint|null{
  const reached=32,forward=(p:NavPoint)=>heading*(p.x-hero.x);
  if(!nav.isWalkable(hero))return null;
  if(priorGoal&&forward(priorGoal)>NAV_TILE&&separation(hero,priorGoal)>reached&&connectedRoute(nav,hero,priorGoal))return priorGoal;
  const stride=NAV_CHUNK_WIDTH*.34,furthest=NAV_CHUNK_WIDTH*.60;
  const desired={x:hero.x+heading*stride,y:hero.y};
  const near=hero.x+heading*(reached+NAV_TILE),far=hero.x+heading*furthest;
  const ahead={left:Math.min(near,far),right:Math.max(near,far),top:0,bottom:NAV_HEIGHT-1};
  const goal=nav.nearest(desired,hero,ahead);
  return goal&&connectedRoute(nav,hero,goal)?goal:null;
}
