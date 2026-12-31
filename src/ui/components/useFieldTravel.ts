import { useLayoutEffect } from 'react';
import { game } from '../../game';
import { MOVEMENT, incomingApproachRate, encounterTravelStage, cellRing, ENCOUNTER_CONTACT_MS } from '../../engine/battlefield';
import type { MonsterInstance } from '../../engine/types';
import { zoneDef } from '../../data/zones';
import { position, landscapeNavigation } from './FieldScene';
import { boundCamera, createTravelClock, facingDirection, fieldScale, followCamera, sampleTravelClock, type CameraAxis } from './fieldTravel';
import { advanceHeroPose, faceHero, heroBusy, HERO_STRIDE_SPEED, releaseHeroAttack } from './HeroPose';
import { advanceRoute, nextRouteStep, routeLength, NAV_CHUNK_WIDTH as W, NAV_HEIGHT as H, type NavPoint, type FieldNavigation } from './fieldNavigation';
import { chooseIncoming, contactSlot, segmentApproachesCenter } from './fieldPursuit';
import { isGiant } from './EnemyMotion';
import { placeWorldPack, nextWorldTile, roll, type WorldMember, type WorldPack } from './fieldWorld';

const dist=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const same=(a:NavPoint,b:NavPoint)=>dist(a,b)<.05;
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
// World units per second. Sprite strides are authored for these ground speeds.
const FOE_SPEED=180,STROLL_SPEED=38;
// World-unit distances between feet.
const CONTACT_CLEARANCE=52,MELEE_REACH=68,BOSS_REACH=94,CAST_REACH=174;
/** The colossal Hard and Uber bosses: they strike from further off, and the
 * fight keeps below GIANT_LINE with the camera looking up, so nothing is cut off. */
const GIANT_REACH=126,GIANT_LINE=H*.48,GIANT_EYE=.86;
/** A waiting pack notices the hero from this far away. */
const NOTICE=235;
/** Extent of the engine's hex field when laid on the ground around the hero. */
const HEX_WIDTH=900,HEX_HEIGHT=520;

type Guard={point:NavPoint;radius:number};
type Walker={
 node:HTMLElement;foot:number;point:NavPoint;goal:NavPoint;path:NavPoint[];length:number;travel:number;revision:number;facing:1|-1;
 /** Where a waiting pack member stands until its pack notices the hero. */
 home?:NavPoint;waiting?:boolean;wakeAt?:number;strollAt:number;
 cell?:number;radius?:number;contact?:NavPoint;
};
type Pack={key:string;members:WorldMember[];side:1|-1;placement?:WorldPack;lastTry:number;revision:number;noticed?:boolean};

const hostile=(a:Walker)=>!!(a.node.dataset.fighter||a.node.dataset.incoming);
function walker(node:HTMLElement,point:NavPoint):Walker{
 return {node,foot:footLine(node),point,goal:point,path:[point],length:0,travel:0,revision:-1,facing:1,strollAt:0};
}
/** Pixels from the top of an actor's box to the soles of its feet. Bars, pips
 * and timers under the sprite never count, or fighters would hover. */
function footLine(node:HTMLElement):number{
 const hero=node.querySelector<HTMLElement>('.field-hero');
 if(hero)return hero.offsetTop+hero.offsetHeight*.924;
 const body=node.querySelector<HTMLElement>('.creature');
 return body?body.getBoundingClientRect().bottom-node.getBoundingClientRect().top:node.offsetHeight;
}
function plan(nav:FieldNavigation,a:Walker,goal:NavPoint,force=false){
 if(!force&&a.revision>=0&&dist(a.goal,goal)<20&&nav.isWalkable(a.goal)&&nav.segmentWalkable(a.point,advanceRoute(a.path,Math.min(a.length,a.travel+20))??a.point))return;
 a.goal=goal;a.revision=nav.revision;a.path=nav.route(a.point,goal);a.travel=0;a.length=routeLength(a.path);
}
/** Even on a corner, two rendered frames must not take a shortcut through a blocked tile. */
function step(nav:FieldNavigation,a:Walker,distance:number,stop=0,guards:readonly Guard[]=[]){
 const previous=a.point;
 const {point,travel}=nextRouteStep(a.path,a.travel,distance,stop);
 if(!point||!nav.isWalkable(point)||!nav.segmentWalkable(previous,point)){a.revision=-1;return false;}
 const blockers=guards.filter(g=>segmentApproachesCenter(previous,point,g.point,g.radius));
 if(blockers.length){
  // Slip around a body in the way rather than walking through it.
  const requested=dist(previous,point);if(requested<.01)return false;
  const angle=Math.atan2(point.y-previous.y,point.x-previous.x);
  for(const turn of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2]){
   const p={x:previous.x+Math.cos(angle+turn)*requested,y:previous.y+Math.sin(angle+turn)*requested};
   if(!nav.isWalkable(p)||!nav.segmentWalkable(previous,p)||guards.some(g=>segmentApproachesCenter(previous,p,g.point,g.radius)))continue;
   // Do not orbit a target whose intended endpoint is already in contact.
   if(blockers.some(g=>dist(a.goal,g.point)<g.radius+3))break;
   a.point=p;a.revision=-1;a.path=[p];a.travel=a.length=0;
   if(Math.abs(p.x-previous.x)>.05)a.facing=p.x<previous.x?-1:1;
   return true;
  }
  a.revision=-1;return false;
 }
 a.travel=travel;a.point=point;
 if(Math.abs(point.x-previous.x)>.05)a.facing=point.x<previous.x?-1:1;
 return !same(previous,point);
}
function hexAround(cell:number,anchor:NavPoint):NavPoint{
 const p=position(cell);
 return {x:anchor.x+(parseFloat(p.left)/100-.5)*HEX_WIDTH,y:anchor.y+(parseFloat(p.top)/100-.49)*HEX_HEIGHT};
}
/** Pinned in place by the fight's own rules, so it holds its hex. */
const fixture=(m:MonsterInstance)=>!!(m.martyr||m.weakPoint||m.choir||m.chained);
/** How close a fighter stands. Monsters the engine still has walking in wait a
 * rank further out for each hex they have left, so a crowd closes in stages. */
function standoff(m:MonsterInstance):number{
 if(isGiant(m.defId))return GIANT_REACH;
 const ring=cellRing(m.cell);
 if(m.attackKind==='spell')return CAST_REACH+Math.max(0,ring-3)*50;
 return m.isBoss?BOSS_REACH:MELEE_REACH+(ring-1)*46;
}

/** Draws the fight as a walk across a real map. Packs the engine has reserved
 * stand out on the ground ahead; the hero walks up to them, the camera trails
 * the hero, and everything shares one world scale. The engine's ticks, cells,
 * timers, saves and offline play are read here and never changed. */
export function useFieldTravel(field:{current:HTMLDivElement|null},zoneId:string){
 useLayoutEffect(()=>{
  const arena=field.current;if(!arena)return;
  const clock=createTravelClock(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const strip=arena.querySelector<HTMLElement>('.world-strip'),actorLayer=arena.querySelector<HTMLElement>('.battle-actors');
  const player=arena.querySelector<HTMLElement>('.field-player'),hero=player?.querySelector<HTMLElement>('.field-hero');
  const cells=Array.from(arena.querySelectorAll<HTMLElement>('[data-field-cell]'));
  const actors=new Map<string,Walker>(),packs=new Map<string,Pack>(),packOf=new Map<string,string>();
  let width=0,height=0,unit=1,viewWidth=W,viewHeight=H,sizeDirty=true;
  let cameraX:CameraAxis={at:0,speed:0},cameraY:CameraAxis={at:0,speed:0},cameraSet=false;
  let raf=0,last=0,lastChunk=0,retained='',packKey='',navRevision=-1,plateAt=-Infinity,begun=0;
  let me:Walker|undefined,heading:1|-1=1,exploreGoal:NavPoint|undefined;
  let planted=false,chaseId:string|undefined,chaseKind='',chaseAt=-Infinity,chaseRevision=-1;
  let hexes=new Map<number,NavPoint>(),hexRevision=-1,hexAnchor:NavPoint|undefined;
  const plateOffsets=new WeakMap<HTMLElement,{x:number;y:number}>();
  const measure=()=>{
   width=arena.clientWidth;height=arena.clientHeight;if(!width||!height)return;
   unit=fieldScale(width,height,width<600?1.2:1.55);viewWidth=width/unit;viewHeight=height/unit;
   arena.style.setProperty('--wu',unit+'px');sizeDirty=true;
  };
  measure();
  const resize=new ResizeObserver(measure);resize.observe(arena);
  // A zone change can reuse the player DOM node before the new terrain worker
  // has returned. Never flash the prior zone's ground coordinates on this map.
  for(const node of arena.querySelectorAll<HTMLElement>('.field-player,.bf-unit')){
   for(const key of ['positioned','worldX','worldY','visualX','visualY','navMoving','navFacing'])delete node.dataset[key];
   node.style.removeProperty('transform');
  }
  arena.dataset.navigation='true';

  const place=(a:Walker,moving:boolean)=>{
   const x=a.point.x*unit,y=a.point.y*unit,data=a.node.dataset;
   const transform=`translate3d(calc(-50% + ${x.toFixed(2)}px),${(y-a.foot).toFixed(2)}px,0)`;
   if(a.node.style.transform!==transform)a.node.style.transform=transform;
   data.positioned='true';data.visualX=String(x/width*100);data.visualY=String(y/height*100);
   data.worldX=String(a.point.x);data.worldY=String(a.point.y);data.navMoving=String(moving);data.navFacing=String(a.facing);
   const depth=String(Math.round(a.point.y)-(a.node.querySelector('.giant')?90:0));
   if(a.node.style.zIndex!==depth){a.node.style.zIndex=depth;a.node.style.setProperty('--field-depth',depth);}
  };

  const frame=(time:number)=>{
   raf=requestAnimationFrame(frame);
   const dt=last?limit((time-last)/1000,0,.05):0;last=time;
   const s=game.state,c=s.combat,nav=landscapeNavigation.get(arena);
   if(!c||c.zoneId!==zoneId||!nav||!player||!hero||!width||!height)return;
   const less=reduced.matches||!!s.settings.reducedMotion;
   const pace=MOVEMENT[s.settings.movement??'walk'];
   const incoming=c.incomingPack,alive=c.monsters.filter(m=>m.life>0&&!m.dead);
   const key=incoming?.members.map(m=>m.uid).join(',')??'';
   if(key!==packKey){clock.sample=-1;packKey=key;}
   const every=Math.max(800,zoneDef(c.zoneId).spawnEveryMs);
   const rate=incoming?incomingApproachRate(pace.spawnRate,alive.length>0,incoming.totalDistance??incoming.distance):1;
   const remaining=incoming?sampleTravelClock(clock,incoming.distance*every,time,rate,true):sampleTravelClock(clock,0,time,1,false);
   const stage=incoming?encounterTravelStage(incoming,pace.spawnRate,alive.length>0,zoneDef(c.zoneId).spawnEveryMs).stage:undefined;
   // Seconds until the engine lets this pack fight.
   const arrival=incoming?Math.max(.12,(remaining/rate-ENCOUNTER_CONTACT_MS)/1000):0;
   arena.dataset.encounterStage=stage??'active';

   if(!me){
    const start=nav.nearest({x:W*.4,y:H*.52},undefined,{left:W*.08,right:W*.88,top:60,bottom:H-40});
    if(!start)return;
    me=walker(player,start);begun=time;
   }
   const h=me;
   if(sizeDirty){sizeDirty=false;h.foot=footLine(player);for(const a of actors.values())a.foot=footLine(a.node);}
   if(nav.revision!==navRevision){navRevision=nav.revision;arena.dataset.navRevision=String(navRevision);}
   const view={left:cameraX.at,right:cameraX.at+viewWidth,top:cameraY.at,bottom:cameraY.at+viewHeight};
   const ranged=['mage','ranger'].includes(s.character.classId),reach=ranged?CAST_REACH:MELEE_REACH;

   // Stand each reserved pack on the map as soon as the engine has rolled it.
   if(incoming&&!packs.has(key)){
    const members=incoming.members.map(m=>({uid:m.uid,cell:m.cell}));
    // Mostly further along the way the hero is going, sometimes from behind.
    packs.set(key,{key,members,side:alive.length&&roll(key+':side')<.3?(-heading as 1|-1):heading,lastTry:-Infinity,revision:-1});
    for(const m of members)packOf.set(String(m.uid),key);
   }
   const current=new Set([...alive,...incoming?.members??[]].map(m=>String(m.uid)));
   for(const [id,pack] of packs){
    if(!pack.members.some(m=>current.has(String(m.uid)))){packs.delete(id);for(const m of pack.members)packOf.delete(String(m.uid));continue;}
    if(pack.placement||!cameraSet||time-pack.lastTry<160&&pack.revision===nav.revision)continue;
    pack.lastTry=time;pack.revision=nav.revision;
    // As far off as the hero can comfortably walk before the fight is due.
    const walk=alive.length?HERO_STRIDE_SPEED*1.5+reach:HERO_STRIDE_SPEED*arrival+reach+Math.min(120,FOE_SPEED*arrival*.4);
    pack.placement=placeWorldPack(nav,h.point,view,pack.key,pack.members,pack.side,walk,70)??undefined;
   }
   const pack=key?packs.get(key):undefined;
   if(pack?.placement&&!pack.noticed&&(arrival<.7||alive.length>0&&stage!=='travel'||
     pack.members.some(m=>{const a=actors.get(String(m.uid));return a&&dist(a.point,h.point)<NOTICE;}))){
    pack.noticed=true;
    // They don't all react on the same frame.
    for(const m of pack.members){const a=actors.get(String(m.uid));if(a)a.wakeAt=time+roll('wake'+m.uid)*Math.min(420,arrival*350);}
   }

   /** Where the other giants are headed. Two of them take a side each. */
   const giants=(a?:Walker)=>alive.filter(m=>isGiant(m.defId)).flatMap(m=>{const b=actors.get(String(m.uid));return b&&b!==a&&b.contact?[b.goal]:[];});
   const seen=new Set<string>();
   for(const node of arena.querySelectorAll<HTMLElement>('[data-incoming],[data-fighter],[data-ally]')){
    const uid=node.dataset.incoming??node.dataset.fighter??'ally-'+node.dataset.ally;
    seen.add(uid);
    const pending=!!node.dataset.incoming,cell=Number(node.dataset.cell??0),group=packs.get(packOf.get(uid)??'');
    const monster=node.dataset.fighter?alive.find(m=>String(m.uid)===uid):undefined;
    const others=()=>[...actors.values()].filter(b=>b!==a&&hostile(b)&&!b.waiting).map(b=>b.goal);
    let a=actors.get(uid);
    if(!a){
     const home=group?.placement?.members[uid];
     if(pending&&!home)continue;
     let start:NavPoint|null|undefined=home;
     if(!start&&monster?.isBoss&&!fixture(monster)&&time-begun>1500)
      // A boss strides in from the edge of the view.
      start=nav.nearest({x:h.point.x+heading*(viewWidth/2+70),y:isGiant(monster.defId)?Math.max(GIANT_LINE,h.point.y):h.point.y-40},h.point);
     if(!start&&monster&&!fixture(monster)&&!monster.isBoss)start=contactSlot(nav,h.point,hexAround(cell,h.point),standoff(monster),others());
     start??=nav.nearest(hexAround(cell,h.point),h.point);
     if(!start)continue;
     a=walker(node,start);a.cell=cell;a.home=home;a.waiting=!!home;a.facing=start.x>h.point.x?-1:1;
     actors.set(uid,a);
    }else if(a.node!==node){a.node=node;a.foot=footLine(node);}
    // If a chunk is briefly unavailable, hold still rather than relocating.
    if(!nav.isWalkable(a.point)){node.removeAttribute('data-positioned');continue;}
    if(a.waiting&&(monster||group?.noticed&&time>=(a.wakeAt??0))){a.waiting=false;a.revision=-1;a.contact=undefined;}

    let speed=FOE_SPEED;
    if(a.waiting){
     // Idle life: shift about near its own spot now and then.
     if(!less&&a.home&&time>a.strollAt){
      const n=roll(uid+Math.floor(time/700)),turn=n*Math.PI*2;
      if(a.strollAt){const p={x:a.home.x+Math.cos(turn)*26,y:a.home.y+Math.sin(turn)*16};if(nav.segmentWalkable(a.point,p))plan(nav,a,p,true);}
      a.strollAt=time+1400+n*3600;
     }
     speed=STROLL_SPEED;
    }else if(node.dataset.ally||monster&&fixture(monster)){
     // Minions keep formation round the hero; bound monsters keep their hex.
     const anchor=node.dataset.ally?h.point:a.contact??(a.contact={...h.point});
     const want=nav.nearest(hexAround(cell,anchor),h.point);
     if(want&&(a.revision<0||dist(want,a.goal)>45||a.cell!==cell))plan(nav,a,want,true);
     a.cell=cell;speed=dist(a.point,a.goal)>170?460:FOE_SPEED*1.15;
    }else{
     // Close on the hero's real position. Casters hold their ground if the
     // hero steps in toward them instead of backing away forever.
     const radius=monster?standoff(monster):MELEE_REACH+(alive.length?90:0);
     const moved=!a.contact||dist(a.contact,h.point)>25;
     const giant=!!monster&&isGiant(monster.defId);
     // A giant squares up side-on, so its blow lands on the hero and not past them.
     const settled=giant?Math.abs(a.point.x-h.point.x)>=80&&Math.abs(a.point.y-h.point.y)<=45&&dist(a.point,h.point)<=radius+25
      :monster?.attackKind==='spell'&&dist(a.point,h.point)<=radius+25&&nav.segmentWalkable(a.point,h.point);
     if(a.revision<0||a.radius!==radius||moved&&!settled){
      const side=a.point.x<h.point.x?-1:1,line=Math.max(GIANT_LINE,h.point.y);
      const beside=giant?[side,-side].map(d=>({x:h.point.x+d*GIANT_REACH*.78,y:line})).find(p=>nav.isWalkable(p)&&!giants(a).some(q=>dist(p,q)<GIANT_REACH)):undefined;
      const slot=beside??contactSlot(nav,h.point,a.point,radius,others())??a.point;
      a.contact={...h.point};a.radius=radius;plan(nav,a,slot,true);
     }
     const left=Math.max(0,a.length-a.travel);
     if(pending)speed=limit(left/arrival,FOE_SPEED*.8,FOE_SPEED*2);
     else if(left>240)speed=FOE_SPEED*(monster?.isBoss?1.4:1.8);
    }
    const moving=step(nav,a,speed*dt,0,hostile(a)?[{point:h.point,radius:CONTACT_CLEARANCE}]:[]);
    a.node.dataset.navMoving=String(moving);
   }
   for(const [uid,a] of actors)if(!seen.has(uid)&&!a.node.isConnected)actors.delete(uid);

   // Keep the ground around everyone loaded, however far the camera has gone.
   const occupied=new Set<number>();
   for(const a of actors.values()){const chunk=Math.floor(a.point.x/W);for(const n of [chunk-1,chunk,chunk+1])occupied.add(n);}
   const retain=[...occupied].sort((a,b)=>a-b),signature=retain.join(',');
   if(strip&&signature!==retained){retained=signature;strip.dispatchEvent(new CustomEvent('worldretain',{detail:retain}));}

   // Who is the hero after? The engine's target first, then the nearest foe.
   const kind=alive.length?'active':incoming?'incoming':'explore';
   const target=alive.find(m=>m.uid===(c.closingUid??c.targetUid??c.lockedUid));
   let foe=target?actors.get(String(target.uid)):undefined;
   if(foe){chaseId=String(target!.uid);chaseKind='active';}
   else if(kind!=='explore'&&!c.fleeing){
    const ids=(alive.length?alive:incoming?.members??[]).map(m=>String(m.uid));
    if(kind!==chaseKind||chaseId!==undefined&&!ids.includes(chaseId)||time-chaseAt>140||chaseRevision!==nav.revision){
     const options=ids.flatMap(id=>{const a=actors.get(id);return a?.node.isConnected?[{id,point:a.point}]:[];});
     chaseId=chooseIncoming(nav,h.point,options,kind===chaseKind?chaseId:undefined,view)?.id;
     chaseAt=time;chaseRevision=nav.revision;chaseKind=kind;
    }
    foe=chaseId?actors.get(chaseId):undefined;
   }else{chaseId=undefined;chaseKind=kind;}

   const giant=alive.some(m=>isGiant(m.defId));
   let goal:NavPoint=h.point,stop=0;
   if(c.fleeing){goal={x:h.point.x-W*.8,y:h.point.y};heading=-1;exploreGoal=undefined;}
   else if(foe){goal=giant&&foe.point.y<GIANT_LINE?nav.nearest({x:foe.point.x,y:GIANT_LINE},h.point)??foe.point:foe.point;stop=target&&isGiant(target.defId)?Math.max(reach,GIANT_REACH):target?.isBoss||!ranged&&alive.find(m=>String(m.uid)===chaseId)?.isBoss?Math.max(reach,BOSS_REACH):reach;exploreGoal=undefined;}
   else if(!alive.length){
    if(!exploreGoal||dist(h.point,exploreGoal)<35||!nav.isWalkable(exploreGoal))exploreGoal=nextWorldTile(nav,h.point,heading,exploreGoal)??undefined;
    if(exploreGoal)goal=exploreGoal;
   }
   arena.dataset.routeMode=c.fleeing?'flee':foe?kind:'explore';
   arena.dataset.pursuing=chaseId??'';
   // After the last enemy falls, cut the attack's recovery short and move on.
   if(!alive.length)releaseHeroAttack(hero,time);
   const busy=heroBusy(hero,time);
   let moving=false,strode=0;
   if(!busy){
    plan(nav,h,goal);
    const from=h.point;
    // Once squared up, hold the stance: only a foe who really leaves is chased.
    const engaged=!!foe&&kind==='active'&&!c.fleeing;
    if(engaged&&planted&&dist(h.point,foe!.point)<stop+26&&nav.segmentWalkable(h.point,foe!.point))moving=false;
    else moving=step(nav,h,HERO_STRIDE_SPEED*dt,stop,[...actors.values()].filter(hostile).map(a=>({point:a.point,radius:CONTACT_CLEARANCE})));
    planted=engaged&&!moving;
    strode=dist(from,h.point);
    if(moving&&Math.abs(h.point.x-from.x)>strode*.3)heading=h.facing;
   }

   // The camera trails the hero on both axes, leaning a little toward where
   // they are going or who they are fighting.
   const lean=less?{x:0,y:0}:foe&&alive.length?{x:limit((foe.point.x-h.point.x)*.3,-70,70),y:limit((foe.point.y-h.point.y)*.3,-40,40)}
    :{x:moving?heading*Math.min(80,viewWidth*.09):0,y:0};
   const wantX=h.point.x+lean.x-viewWidth/2,wantY=giant?h.point.y-viewHeight*GIANT_EYE:h.point.y+lean.y-viewHeight*.57;
   const [firstTile,lastTile]=nav.cameraRange(h.point.x),maxX=lastTile+W-viewWidth;
   if(!cameraSet||less){cameraX={at:wantX,speed:0};cameraY={at:wantY,speed:0};cameraSet=true;}
   // A sprint needs a tighter leash, or the hero runs out of a phone's view.
   else{cameraX=followCamera(cameraX,wantX,dt>0&&strode/dt>260?.19:.34,dt);cameraY=followCamera(cameraY,wantY,.42,dt);}
   cameraX=boundCamera(cameraX,firstTile,maxX);cameraY=boundCamera(cameraY,0,H-viewHeight);
   // One transform for the ground and for everything standing on it.
   const camera=`translate3d(${(-cameraX.at*unit).toFixed(2)}px,${(-cameraY.at*unit).toFixed(2)}px,0)`;
   for(const layer of [strip,actorLayer])if(layer&&layer.style.transform!==camera)layer.style.transform=camera;
   const chunk=Math.floor((cameraX.at+viewWidth/2)/W);
   if(strip&&chunk!==lastChunk){strip.dispatchEvent(new CustomEvent('worldchunk',{detail:chunk}));lastChunk=chunk;}
   arena.dataset.reducedScenery=String(less);

   for(const a of actors.values())if(a.node.isConnected&&nav.isWalkable(a.point))place(a,a.node.dataset.navMoving==='true');
   if(nav.isWalkable(h.point))place(h,moving);else player.removeAttribute('data-positioned');
   arena.dataset.heroX=player.dataset.visualX;arena.dataset.heroY=player.dataset.visualY;arena.dataset.cameraWorld=String(cameraX.at);
   if(!busy)faceHero(hero,moving?h.facing:foe?facingDirection(h.point.x,foe.point.x,hero.dataset.facing==='-1'?-1:1):heading);
   // The engine's countdown to its next blow drives the hero's wind-up.
   const inReach=c.using!==null||alive.some(m=>String(m.uid)===chaseId&&cellRing(m.cell)<=1);
   const next=planted&&foe&&inReach?{remaining:c.actionMs,total:c.actionTotal}:undefined;
   advanceHeroPose(hero,time,moving,false,!!foe,false,strode,next);
   if(time-plateAt>=125){plateAt=time;arrangePlates(arena,actors.values(),view,plateOffsets);}

   // Ground hazards and storms stay where they were laid while they burn.
   const pinned=(c.ground.length>0||!!c.storms?.length)&&!!hexAnchor&&dist(hexAnchor,h.point)<260;
   if(hexRevision!==nav.revision||!hexAnchor||!pinned&&dist(hexAnchor,h.point)>40){
    if(!pinned||!hexAnchor)hexAnchor={...h.point};
    hexes=new Map();hexRevision=nav.revision;
    for(const node of cells){const i=Number(node.dataset.fieldCell),p=nav.nearest(hexAround(i,hexAnchor),h.point);if(p)hexes.set(i,p);}
   }
   for(const node of cells){
    const i=Number(node.dataset.fieldCell),occupant=alive.find(m=>m.cell===i),p=(occupant&&actors.get(String(occupant.uid))?.point)??hexes.get(i);
    if(!p)continue;
    const x=p.x*unit,y=p.y*unit,transform=`translate3d(calc(-50% + ${x.toFixed(1)}px),calc(-50% + ${y.toFixed(1)}px),0)`;
    if(node.style.transform!==transform){node.style.transform=transform;node.dataset.visualX=String(x/width*100);node.dataset.visualY=String(y/height*100);}
   }
   arena.dataset.exploring=String(!alive.length&&(!!incoming||moving||!!foe));
  };
  raf=requestAnimationFrame(frame);
  return ()=>{
   cancelAnimationFrame(raf);resize.disconnect();
   for(const node of [strip,actorLayer,player])node?.style.removeProperty('transform');
   for(const key of ['exploring','navigation','reducedScenery','encounterStage'])delete arena.dataset[key];
  };
 },[field,zoneId]);
}

/** Keep each name and life bar together above its owner, nudging apart the ones
 * that collide. Reads every label, then writes; never moves an actor. */
function arrangePlates(arena:HTMLElement,actors:Iterable<Walker>,view:{left:number;right:number},offsets:WeakMap<HTMLElement,{x:number;y:number}>){
 const plates=[...actors].flatMap(a=>{
  const token=a.node.querySelector<HTMLElement>('.bf-token:not(.minion)'),head=token?.querySelector<HTMLElement>('.bf-token-head'),bar=token?.querySelector<HTMLElement>(':scope > .bar:not(.thin)');
  if(!token||!head||!bar||!a.node.isConnected||a.point.x<view.left-100||a.point.x>view.right+100)return [];
  if(!a.node.hasAttribute('data-hurt')&&!head.offsetWidth)return [];
  const previous=offsets.get(token)??{x:0,y:0},br=bar.getBoundingClientRect(),hr=head.offsetWidth?head.getBoundingClientRect():br;
  return [{token,feet:a.node.getBoundingClientRect().bottom,left:Math.min(hr.left,br.left)-previous.x,right:Math.max(hr.right,br.right)-previous.x,top:Math.min(hr.top,br.top)+previous.y,bottom:Math.max(hr.bottom,br.bottom)+previous.y}];
 }).sort((a,b)=>b.bottom-a.bottom);
 const placed:Pick<DOMRect,'left'|'right'|'top'|'bottom'>[]=[],bounds=arena.getBoundingClientRect();
 const player=arena.querySelector('.field-player');
 if(player)placed.push(player.getBoundingClientRect());
 for(const plate of plates){
  const maxLift=plate.top-bounds.top-3,center=(plate.left+plate.right)/2;
  // Labels already above the field move inward; crowded ones may stagger sideways.
  let best:{x:number;y:number;score:number}|undefined;
  const below=plate.feet+11;
  if(below+plate.bottom-plate.top<bounds.bottom-8&&plate.left>bounds.left&&plate.right<bounds.right&&
     !placed.some(p=>plate.left<p.right+4&&plate.right>p.left-4&&below<p.bottom+3&&below+plate.bottom-plate.top>p.top-3)){
   best={x:0,y:plate.top-below,score:32};
  }
  for(const raw of [0,-40,40,-80,80,-120,120]){
   const x=center>=bounds.left&&center<=bounds.right?limit(raw,bounds.left+3-plate.left,bounds.right-3-plate.right):raw;
   let y=Math.min(0,maxLift);
   for(let pass=0;pass<placed.length;pass++){
    const conflicts=placed.filter(p=>plate.left+x<p.right+4&&plate.right+x>p.left-4&&plate.top-y<p.bottom+3&&plate.bottom-y>p.top-3);
    if(!conflicts.length)break;
    y=Math.min(maxLift,Math.max(y,...conflicts.map(p=>plate.bottom-p.top+4)));
   }
   const overlap=placed.reduce((n,p)=>n+Math.max(0,Math.min(plate.right+x,p.right)-Math.max(plate.left+x,p.left))*Math.max(0,Math.min(plate.bottom-y,p.bottom)-Math.max(plate.top-y,p.top)),0);
   const score=overlap*100+Math.abs(x)*1.6+Math.abs(y);
   if(!best||score<best.score)best={x,y,score};
  }
  const actual={x:Math.round(best?.x??0),y:Math.round(best?.y??0)},prior=offsets.get(plate.token);
  if(prior?.x!==actual.x||prior?.y!==actual.y){plate.token.style.setProperty('--plate-lift',actual.y+'px');plate.token.style.setProperty('--plate-shift',actual.x+'px');offsets.set(plate.token,actual);}
  placed.push({...plate,left:plate.left+actual.x,right:plate.right+actual.x,top:plate.top-actual.y,bottom:plate.bottom-actual.y});
 }
}
