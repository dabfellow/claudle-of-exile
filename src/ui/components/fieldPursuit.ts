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

/** True when a segment intrudes into the protected disk (or moves deeper
 * inside it). An already-overlapping actor may always step directly out. */
export function segmentApproachesCenter(a:NavPoint,b:NavPoint,center:NavPoint,radius:number):boolean{
  const x=a.x-center.x,y=a.y-center.y,dx=b.x-a.x,dy=b.y-a.y;
  const length2=dx*dx+dy*dy, r2=radius*radius, start2=x*x+y*y;
  if(radius<=0||length2<1e-10)return false;
  // From inside the disk, permit tangent/outward movement, not a step through
  // the center that happens to have a more distant endpoint.
  const dot=x*dx+y*dy;
  if(start2<r2-1e-6)return dot< -1e-6;
  const t=Math.max(0,Math.min(1,-dot/length2));
  return (x+t*dx)**2+(y+t*dy)**2<r2-1e-6;
}

/** Choose a dry, reachable contact point rather than walking to a stale
 * rally position on the far side of the player. Sample the actual route
 * toward the hero where it first reaches the contact ring. If that slot is
 * occupied or obstructed, search a small deterministic fan around that side;
 * never accept a route that crosses the inner protected radius. */
export function contactSlot(nav:FieldNavigation,hero:NavPoint,actor:NavPoint,radius:number,occupied:readonly NavPoint[]=[]):NavPoint|null{
  if(!Number.isFinite(radius)||radius<=0)return null;
  const route=connectedRoute(nav,actor,hero);if(!route)return null;
  let base:NavPoint|undefined;
  // Exact segment-circle intersection, including routes that bend around
  // terrain. Only use a point from which the player is accessible directly.
  for(let i=1;i<route.length&&!base;i++){
    const a=route[i-1],b=route[i],dx=b.x-a.x,dy=b.y-a.y,x=a.x-hero.x,y=a.y-hero.y;
    const aa=dx*dx+dy*dy,bb=x*dx+y*dy,cc=x*x+y*y-radius*radius,disc=bb*bb-aa*cc;
    if(aa<1e-8||disc<0)continue;
    const t=(-bb-Math.sqrt(disc))/aa;
    if(t>=0&&t<=1){const p={x:a.x+t*dx,y:a.y+t*dy};if(nav.segmentWalkable(p,hero))base=p;}
  }
  const x=(base??actor).x-hero.x,y=(base??actor).y-hero.y;
  // Everyone is drawn side-on, so square up beside the hero rather than
  // directly above or below, where a sideways swing would miss.
  const lean=Math.PI*.2,raw=Math.atan2(y,Math.abs(x)),flank=Math.max(-lean,Math.min(lean,raw));
  const angle=x<0?Math.PI-flank:flank,inner=Math.min(40,radius*.6),spacing=Math.max(Math.min(54,radius*.8),Math.min(84,radius*.5));
  // Fighters are taller than they are wide, so one above another needs more room.
  const check=(p:NavPoint):NavPoint|null=>{
    if(separation(p,hero)<inner||occupied.some(q=>Math.hypot(p.x-q.x,(p.y-q.y)*.8)<spacing)||!nav.segmentWalkable(p,hero))return null;
    const r=connectedRoute(nav,actor,p);
    return r&&r.every((b,i)=>i===0||!segmentApproachesCenter(r[i-1],b,hero,inner))?p:null;
  };
  if(base){const p=check(base);if(p)return p;}
  // Search same side first, then wrap around the player, then stand a rank
  // further out, so a crowd surrounds rather than stacks on one spot.
  for(const scale of [1,.85,1.3,1.65,2.1])for(let step=0;step<=20;step++){
    const offset=Math.ceil(step/2)*(step%2?1:-1)*Math.PI/12;
    const a=angle+offset,p={x:hero.x+Math.cos(a)*radius*scale,y:hero.y+Math.sin(a)*radius*scale};
    const valid=check(p);if(valid)return valid;
  }
  return null;
}
