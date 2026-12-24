import { useLayoutEffect } from 'react';
import { game } from '../../game';
import { MOVEMENT, incomingApproachRate, inReach, encounterTravelStage, ENCOUNTER_CONTACT_MS } from '../../engine/battlefield';
import { zoneDef } from '../../data/zones';
import { position, landscapeNavigation } from './FieldScene';
import { advanceTour,createTour,facingDirection,createTravelClock,sampleTravelClock } from './fieldTravel';
import { advanceHeroPose,faceHero,heroBusy,releaseHeroAttack } from './HeroPose';
import { advanceRoute, nextRouteStep, routeLength, NAV_CHUNK_WIDTH as W, NAV_HEIGHT as H, type NavPoint, type FieldNavigation } from './fieldNavigation';
import { chooseIncoming, contactSlot, segmentApproachesCenter } from './fieldPursuit';
import { placeWorldPack, nextWorldTile, type WorldMember, type WorldPack } from './fieldWorld';

const dist=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const same=(a:NavPoint,b:NavPoint)=>dist(a,b)<.05;
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
// Original Signature gait rates in this field's 1200-world-unit viewport.
// Flee changes encounter density, not the physical gait of an exploring hero.
const HERO_SPEED={walk:176,run:418,flee:418} as const;
const FOE_SPEED=180,CONTACT_CLEARANCE=52;
const hostile=(a:Walker)=>!!(a.node.dataset.fighter||a.node.dataset.incoming);
type Guard={point:NavPoint;radius:number};
type Walker={point:NavPoint;goal:NavPoint;path:NavPoint[];length:number;travel:number;revision:number;cell?:number;entering?:boolean;fraction?:number;foot:number;contactTarget?:NavPoint;node:HTMLElement;facing:1|-1;home?:NavPoint;anchor?:NavPoint;pack?:string;aggro?:boolean;intercepted?:boolean};
type ReservedWorldPack={key:string;members:WorldMember[];side:1|-1;placement?:WorldPack;lastTry:number;revision:number;engage?:NavPoint;intent?:NavPoint};
type Rendezvous={uid:string;key:string;hero:NavPoint;foe:NavPoint;goals:Map<string,NavPoint>};
function walker(node:HTMLElement,point:NavPoint,foot:number):Walker{return{point,goal:point,path:[point],length:0,travel:0,revision:-1,foot,node,facing:1};}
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
  // Both movers use swept protection, not just the pending enemy. Try a
  // small legal tangent around the blocking body rather than walking through.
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

function authoredAround(cell:number,anchor:NavPoint):NavPoint{const p=position(cell);return{x:anchor.x+(parseFloat(p.left)/100-.5)*W,y:anchor.y+(parseFloat(p.top)/100-.49)*H};}
function worldSide(gate:number,key:string):1|-1{const x=parseFloat(position(gate).left)-50;return Math.abs(x)>3?(x<0?-1:1):(key.split(',').reduce((n,v)=>n+Number(v),0)%2?1:-1);}
/** Visual world navigation is derived from the exact terrain drawn by Landscape.
 * The battle engine's 50ms ticks, cells, incoming IDs, map counters, saves and
 * offline simulation continue unchanged. Visual walkers route those same IDs
 * through ground, and never cut through unloaded or unwalkable terrain. */
export function useFieldTravel(field:{current:HTMLDivElement|null},zoneId:string){
 useLayoutEffect(()=>{
  const arena=field.current;if(!arena)return;
  const tour=createTour(),clock=createTravelClock(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const strip=arena.querySelector<HTMLElement>('.world-strip'),player=arena.querySelector<HTMLElement>('.field-player'),hero=player?.querySelector<HTMLElement>('.field-hero');
  const sceneryLayer=arena.querySelector<HTMLElement>('.battle-actors'),distant=arena.querySelector<HTMLElement>('.field-parallax.distant'),near=arena.querySelector<HTMLElement>('.field-parallax.near');
  const actors=new Map<string,Walker>(),groups=new Map<string,ReservedWorldPack>(),memberGroups=new Map<string,string>(),usedSites=new Set<string>();
  let retainedKey='',rendezvous:Rendezvous|undefined;
  const cells=Array.from(arena.querySelectorAll<HTMLElement>('[data-field-cell]'));
  let projectedCells=new Map<number,NavPoint>(),cellRevision=-1,cellAnchor:NavPoint|undefined;
  let heroWalker:Walker|undefined,width=arena.clientWidth,height=arena.clientHeight,raf=0,last=0,camera=0,lastChunk=0,lastPan=NaN,packKey='',anchoredKey='',bossAnchored=false,hadActor=false,activeAnchor=tour.stop*W;
  let sizeDirty=true,navRevision=-1,plateAt=-Infinity,lastScenePan=NaN,lastSceneReduced:boolean|undefined;
  const plateOffsets=new WeakMap<HTMLElement,{x:number;y:number}>();
  let pursuitId:string|undefined,pursuitKind='',pursuitAt=-Infinity,pursuitRevision=-1,exploreGoal:NavPoint|undefined,heading:1|-1=1;
  const resize=new ResizeObserver(entries=>{width=entries[0].contentRect.width;height=entries[0].contentRect.height;sizeDirty=true;});resize.observe(arena);
  // A zone change can reuse the player DOM node before the new terrain worker
  // has returned. Never flash the prior zone's ground coordinates on this map.
  for(const node of arena.querySelectorAll<HTMLElement>('.field-player,.bf-unit')){
   for(const key of ['positioned','worldX','worldY','visualX','visualY','navLegal','navMoving','navFacing'])delete node.dataset[key];
   node.style.removeProperty('transform');
  }
  arena.dataset.navigation='true';
  const visual=(a:Walker,moving:boolean)=>{
   const x=(a.point.x-camera)/W*width,y=a.point.y/H*height-a.foot;
   const baseX=parseFloat(a.node.style.left)/100*width,baseY=parseFloat(a.node.style.top)/100*height;
   const transform=`translate3d(calc(-50% + ${x-baseX}px),calc(-50% + ${y-baseY}px),0)`;
   if(a.node.style.transform!==transform)a.node.style.transform=transform;
   a.node.dataset.positioned='true';a.node.dataset.visualX=String(x/width*100);a.node.dataset.visualY=String(a.point.y/H*100);
   a.node.dataset.worldX=String(a.point.x);a.node.dataset.worldY=String(a.point.y);a.node.dataset.navMoving=String(moving);a.node.dataset.navFacing=String(a.facing);
   a.node.style.zIndex=String(Math.round(a.point.y));a.node.style.setProperty('--field-depth',String(Math.round(a.point.y)));
  };
  const foot=(node:HTMLElement)=>node===player?(hero?.offsetHeight??node.offsetHeight)*.924-node.offsetHeight/2:node.offsetHeight/2;
  const frame=(time:number)=>{
   const s=game.state,c=s.combat,nav=landscapeNavigation.get(arena);
   if(c&&c.zoneId===zoneId&&nav&&player&&hero&&width>0&&height>0){
    const dt=last?Math.min(.05,Math.max(0,(time-last)/1000)):0,less=reduced.matches||!!s.settings.reducedMotion;
    const pace=MOVEMENT[s.settings.movement??'walk'],incoming=c.incomingPack;
    const alive=c.monsters.filter(m=>m.life>0&&!m.dead),roaming=!alive.length&&!!incoming&&!c.fleeing;
    const key=incoming?.members.map(m=>m.uid).join(',')??'';
    if(key!==packKey){clock.sample=-1;packKey=key;}
        if(incoming&&key&&!groups.has(key)){
     const members=incoming.members.map(m=>({uid:m.uid,cell:m.cell}));
     groups.set(key,{key,members,side:worldSide(incoming.gate,key),lastTry:-Infinity,revision:-1});
     for(const m of members)memberGroups.set(String(m.uid),key);
    }
    const zone=zoneDef(c.zoneId),scale=Math.max(800,zone.spawnEveryMs);
    const remaining=incoming?sampleTravelClock(clock,incoming.distance*scale,time,incomingApproachRate(pace.spawnRate,alive.length>0,incoming.totalDistance??incoming.distance),true)/scale:sampleTravelClock(clock,0,time,1,false);
    const fraction=incoming?limit(remaining/incoming.totalDistance,0,1):0;
    const encounter=incoming?encounterTravelStage(incoming,pace.spawnRate,alive.length>0,zone.spawnEveryMs):undefined;
    const stage=encounter?.stage,heroSpeed=HERO_SPEED[s.settings.movement??'walk'];
    // The saved engine stage is authoritative. Long gaps are exploration,
    // not a running-in-place simulation of the full encounter countdown.
    const contactSeconds=incoming?Math.max(.12,remaining*scale/1000/incomingApproachRate(pace.spawnRate,alive.length>0,incoming.totalDistance??remaining)-ENCOUNTER_CONTACT_MS/1000):0;
    arena.dataset.encounterStage=stage??'active';
    const bossTravel=!alive.length&&!incoming&&c.spawnMs>0&&c.spawnMs<60000;
    const data=advanceTour(tour,roaming||bossTravel,roaming?remaining:c.spawnMs,!!c.fleeing,dt);
    if(!hadActor&&!heroWalker){
     const initial=nav.nearest({x:alive.length?W*.5:limit(data.hero,.16,.65)*W,y:H*.52},undefined,{left:W*.08,right:W*.88,top:20,bottom:H-20});
     if(initial){heroWalker=walker(player,initial,foot(player));activeAnchor=initial.x;hadActor=true;}
    }
    if(heroWalker){
     const h=heroWalker;
     if(sizeDirty){h.foot=foot(player);for(const a of actors.values())a.foot=foot(a.node);sizeDirty=false;}
     const view={left:camera,right:camera+W,top:0,bottom:H};
     // The encounter's centre is stable while it fights; new perimeter packs
     // share that anchor. In empty space the next centre advances with the tour.
     if(key&&key!==anchoredKey){
      anchoredKey=key;
      if(!alive.length){const paceSpeed=s.settings.movement==='run'?510:335;activeAnchor=h.point.x+Math.min(W*.40,Math.max(170,remaining*scale/1000*paceSpeed*.8));}
     }
     if(bossTravel&&!bossAnchored){activeAnchor=h.point.x+W*.25;bossAnchored=true;}
     if(!bossTravel)bossAnchored=false;
     // Avoid planning into a chunk before it has actually been painted.
     if(nav.revision!==navRevision){navRevision=nav.revision;arena.dataset.navRevision=String(navRevision);}
     // Allocate each actual reserved engine pack before visibility. Its site
     // and formation are deterministic world positions, not a ray from the
     // current camera. Keep that placement for the entire lifetime of its IDs.
     const currentIds=new Set([...alive,...incoming?.members??[]].map(m=>String(m.uid)));
     for(const [id,g] of groups){
      if(!g.members.some(m=>currentIds.has(String(m.uid)))){groups.delete(id);for(const m of g.members)memberGroups.delete(String(m.uid));continue;}
      if(g.placement)continue;
      if(g.key===key&&stage==='travel'){
       // This pack is already reserved in the save; reserve its distant world
       // direction while the hero travels normally. Materialize its exact dry
       // ground formation before it ever enters the visible viewport.
       if(!g.intent)g.intent={x:h.point.x+g.side*Math.max(W,heroSpeed*(encounter?.remainingMs??0)/1000),y:h.point.y};
       continue;
      }
      if(time-g.lastTry<160&&g.revision===nav.revision)continue;
      g.lastTry=time;g.revision=nav.revision;
      const desired=Math.max(W*.65,(alive.length?FOE_SPEED*1.5:heroSpeed+FOE_SPEED)*contactSeconds+68);
      const hint=g.key===key?(g.intent?limit(Math.abs(g.intent.x-h.point.x),desired*.8,desired*1.25):desired):undefined;
      const placement=placeWorldPack(nav,h.point,view,g.key,g.members,g.side,usedSites,Math.max(75,90*W/width),hint);
      if(placement){g.placement=placement;usedSites.add(placement.site);g.engage={...h.point};}
     }
     arena.dataset.worldPacks=String([...groups.values()].filter(g=>g.placement).length);
     const seen=new Set<string>();
     const nodes=arena.querySelectorAll<HTMLElement>('[data-incoming],[data-fighter],[data-ally]');
     for(const node of nodes){
      const uid=node.dataset.incoming??node.dataset.fighter??'ally-'+node.dataset.ally;
      if(!uid)continue;seen.add(uid);
      const pending=!!node.dataset.incoming,cell=Number(node.dataset.cell??0),groupId=memberGroups.get(uid),group=groupId?groups.get(groupId):undefined;
      let a=actors.get(uid);
      if(!a){
       // A known reserved actor may not be displayed until its actual
       // neighboring terrain tile is rendered and populated. No visible pop.
       if(group&&!group.placement&&pending)continue;
       const home=group?.placement?.members[uid];
       const anchor=group?.engage??{x:activeAnchor,y:H*.49};
       const end=nav.nearest(authoredAround(cell,anchor),h.point);if(!end)continue;
       // Loaded combatants and scripted boss adds are already real on-field
       // actors; ordinary incoming packs have fixed offscreen world homes.
       if(pending&&!home)continue;
       const initialMonster=node.dataset.fighter?alive.find(m=>String(m.uid)===uid):undefined;
       const occupied=[...actors.values()].filter(hostile).map(b=>b.goal);
       const initialContact=initialMonster&&!initialMonster.isBoss&&inReach(initialMonster)?contactSlot(nav,h.point,end,initialMonster.attackKind==='spell'?W*.145:68,occupied):undefined;
       const start=home??initialContact??end;
       if(!nav.isWalkable(start))continue;
       a=walker(node,start,foot(node));a.cell=cell;a.entering=!!home;a.fraction=Math.max(.001,fraction);a.home=home;a.anchor=anchor;a.pack=groupId;a.aggro=!home;actors.set(uid,a);
       if(home&&group?.placement){
        node.dataset.worldPack=group.key;node.dataset.worldSite=group.placement.site;node.dataset.homeChunk=String(group.placement.chunk);node.dataset.homeX=String(home.x);node.dataset.homeY=String(home.y);
       }else plan(nav,a,initialContact??end,true);
      }else if(a.node!==node){a.node=node;a.foot=foot(node);}
      // Retention preserves occupied tile geometry. If a chunk is transiently
      // unavailable, hold its original point rather than relocating the actor.
      if(!nav.isWalkable(a.point)){node.removeAttribute('data-positioned');node.removeAttribute('data-nav-legal');continue;}
      const monster=node.dataset.fighter?alive.find(m=>String(m.uid)===uid):undefined;
      // All newly activated actors immediately switch to actual contact,
      // regardless of their distance. Never complete an obsolete ingress path.
      if(a.entering&&monster){a.entering=false;a.aggro=true;a.intercepted=true;a.contactTarget=undefined;a.revision=-1;}
      if(a.entering&&!a.aggro&&(!pending||stage!=='travel')){
       a.aggro=true;a.fraction=Math.max(fraction,.001);
       a.anchor={...h.point};
       const occupied=[...actors.values()].filter(b=>b!==a&&b.aggro).map(b=>b.goal);
       const end=contactSlot(nav,h.point,a.point,alive.length?120:68,occupied)??a.point;
       a.contactTarget={...h.point};plan(nav,a,end,true);
      }
      const desired=authoredAround(cell,a.anchor??{x:activeAnchor,y:H*.49});
      if(a.aggro){
       if(a.entering){
        // Engine activation retains the same physical route, actor and world
        // coordinate, rather than resetting to the newly assigned hex cell.
        a.cell=cell;
        const meet=pending&&rendezvous?.key===key?rendezvous:undefined;
        const contact=meet?.hero??h.point;
        // Replan only for a changed physical encounter or obstructed route.
        // Every member aims for the near side of the same moving player, never a stale rally.
        if(pending&&(!a.contactTarget||dist(a.contactTarget,contact)>35||a.revision<0)){
         const occupied=[...actors.values()].filter(b=>b!==a&&b.aggro).map(b=>b.goal);
         const end=meet?.goals.get(uid)??contactSlot(nav,contact,a.point,meet?68:120,occupied)??a.point;
         a.contactTarget={...contact};a.fraction=Math.max(fraction,.001);plan(nav,a,end,true);
        }
        if(a.revision<0||a.revision!==nav.revision&&!nav.segmentWalkable(a.point,advanceRoute(a.path,Math.min(a.length,a.travel+20))??a.point)){
         const goal=a.goal;plan(nav,a,goal,true);a.fraction=Math.max(fraction,.001);
        }
       }else if((!monster||monster.isBoss)&&!a.pack&&!a.intercepted&&(a.cell!==cell||a.revision!==nav.revision)){
        a.cell=cell;const end=nav.nearest(desired,h.point);if(end)plan(nav,a,end,true);
       }
      }
      let speed=a.aggro?FOE_SPEED:0,stop=0;
      // Real melee units close on the physical moving hero once within engine
      // reach (or after intercepting a pack). Other world members retain their
      // tile position until their own approach begins.
      if(!a.entering&&monster&&!monster.isBoss){
       const radius=monster.attackKind==='spell'?W*.145:68;
       // Casters retain a legal firing position if the hero comes to them;
       // they do not retreat endlessly merely to preserve a nominal radius.
       const targetMoved=!a.contactTarget||dist(a.contactTarget,h.point)>25;
       if(a.revision<0||targetMoved&&(monster.attackKind!=='spell'||dist(a.point,h.point)>radius+25)||!a.contactTarget){
        const occupied=[...actors.values()].filter(b=>b!==a&&hostile(b)).map(b=>b.goal);
        const end=contactSlot(nav,h.point,a.point,radius,occupied)??a.point;
        a.contactTarget={...h.point};plan(nav,a,end,true);
       }
       stop=0;a.cell=cell;
      }
      if(a.entering&&a.aggro&&pending){
       // Only the short engine-owned approach stage interpolates toward
       // physical contact. The longer exploration phase has no on-screen mob.
       const left=Math.max(0,a.length-a.travel);
       speed=left>0?limit(left/contactSeconds,FOE_SPEED*.65,FOE_SPEED*2.7):0;
      }
      const guards=hostile(a)?[{point:h.point,radius:CONTACT_CLEARANCE}]:[];
      const moving=step(nav,a,Math.min(speed,600)*dt,stop,guards);
      a.node.dataset.navLegal='true';a.node.dataset.navMoving=String(moving);if(import.meta.env.DEV){a.node.dataset.navDistance=String(a.travel);a.node.dataset.navLength=String(a.length);a.node.dataset.navRemaining=String(fraction);a.node.dataset.navGoal=JSON.stringify(a.goal);a.node.dataset.navPath=JSON.stringify(a.path);}
     }
     for(const [uid,a] of actors)if(!seen.has(uid)&&!a.node.isConnected)actors.delete(uid);
     // Keep the adjacent terrain around every currently occupied tile loaded.
     // The set is bounded by the actual engine field cap, not elapsed time.
     const occupied=new Set<number>();
     for(const a of actors.values()){
      const chunk=Math.floor(a.point.x/W);occupied.add(chunk);occupied.add(chunk-1);occupied.add(chunk+1);
     }
     for(const group of groups.values())if(group.placement&&!group.members.every(m=>actors.has(String(m.uid))))occupied.add(group.placement.chunk);
     const retain=[...occupied].sort((a,b)=>a-b),signature=retain.join(',');
     if(strip&&signature!==retainedKey){retainedKey=signature;strip.dispatchEvent(new CustomEvent('worldretain',{detail:retain}));}
     // Real combat focus takes priority. Once it clears, do not walk back to
     // the previous fight's stale anchor: pursue the nearest reachable incoming
     // actor, including one that was already visible while the pack was alive.
     const target=alive.find(m=>m.uid===(c.closingUid??c.targetUid??c.lockedUid));
     let foe=target?actors.get(String(target.uid)):undefined;
     const kind=alive.length?'active':incoming?'incoming':'explore';
     if(!foe&&kind!=='explore'&&!c.fleeing){
      const members=alive.length?alive:incoming?.members??[];
      const ids=members.map(m=>String(m.uid));
      if(kind!==pursuitKind||(pursuitId!==undefined&&!ids.includes(pursuitId))||time-pursuitAt>140||pursuitRevision!==nav.revision){
       const options=ids.flatMap(id=>{const actor=actors.get(id);return actor&&actor.node.isConnected?[{id,point:actor.point}]:[]});
       const chosen=chooseIncoming(nav,h.point,options,kind===pursuitKind?pursuitId:undefined,view);
       pursuitId=chosen?.id;pursuitAt=time;pursuitRevision=nav.revision;pursuitKind=kind;
      }
      if(kind==='incoming'&&rendezvous?.key===key&&actors.has(rendezvous.uid))pursuitId=rendezvous.uid;
      foe=pursuitId?actors.get(pursuitId):undefined;
     }else if(foe){pursuitId=String(target!.uid);pursuitKind='active';}
     else{pursuitId=undefined;pursuitKind=kind;}
     let goal:NavPoint=h.point,stop=0;
     const ranged=['mage','ranger'].includes(s.character.classId),reach=ranged?W*.145:W*.057;
     if(kind==='incoming'&&foe&&pursuitId&&!c.fleeing&&stage!=='travel'){
      // Meet partway along the actual connected path. Both actors walk toward
      // distinct contact points for the real remaining encounter distance;
      // the crab never marches through the warrior to an obsolete anchor.
      if(rendezvous?.key!==key||!actors.has(rendezvous.uid)){
       const path=nav.route(h.point,foe.point),end=path.at(-1),length=routeLength(path);
       if(end&&dist(end,foe.point)<.05){
        const heroShare=Math.max(0,length-reach)*heroSpeed/(heroSpeed+FOE_SPEED);
        const hp=advanceRoute(path,heroShare),fp=advanceRoute(path,Math.min(length,heroShare+reach));
        if(hp&&fp){
         const goals=new Map<string,NavPoint>([[pursuitId,fp]]);
         rendezvous={uid:pursuitId,key,hero:hp,foe:fp,goals};
         for(const member of incoming!.members){
          const id=String(member.uid),a=actors.get(id);if(!a)continue;
          const end=goals.get(id)??contactSlot(nav,hp,a.point,member.attackKind==='spell'?W*.145:reach,[...goals.values()])??a.point;
          goals.set(id,end);a.aggro=true;a.intercepted=true;a.contactTarget={...hp};plan(nav,a,end,true);
         }
         plan(nav,h,hp,true);
        }
       }
      }
     }else rendezvous=undefined;
     if(c.fleeing){goal={x:h.point.x-W*.8,y:h.point.y};heading=-1;exploreGoal=undefined;}
     else if(foe){goal=rendezvous?.hero??foe.point;stop=rendezvous?0:reach;exploreGoal=undefined;}
     else if(!alive.length){
      // When no rendered enemy is yet available, keep exploring dry ground.
      // Successive legal waypoints carry the actual world camera forward.
      const direction=stage==='travel'&&incoming?groups.get(key)?.side??heading:heading;
      if(direction!==heading){heading=direction;exploreGoal=undefined;}
      if(!exploreGoal||dist(h.point,exploreGoal)<35||!nav.isWalkable(exploreGoal))exploreGoal=nextWorldTile(nav,h.point,heading,exploreGoal)??undefined;
      if(exploreGoal)goal=exploreGoal;
     }
     arena.dataset.routeMode=c.fleeing?'flee':foe?kind:'explore';
     arena.dataset.pursuing=pursuitId??'';
     // Do not freeze in an obsolete attack recovery after the last real enemy
     // has died. Preserve the actual contact pose, then resume the run sheet.
     if(!alive.length)releaseHeroAttack(hero,time);
     const busy=heroBusy(hero,time);
     let moving=false,travelDelta=0;
     if(!busy){
      plan(nav,h,goal);
      let speed:number=c.fleeing?418:heroSpeed;
      if(rendezvous&&kind==='incoming'){
       const drawable=Math.max(0,h.length-h.travel-stop);
       speed=drawable?limit(drawable/contactSeconds,heroSpeed*.65,Math.min(600,heroSpeed*1.65)):0;
      }
      const old={...h.point};
      const guards=[...actors.values()].filter(hostile).map(a=>({point:a.point,radius:CONTACT_CLEARANCE}));
      moving=step(nav,h,speed*dt,stop,guards);
      travelDelta=dist(old,h.point);
      if(moving)heading=h.facing;
     }
     if(!nav.isWalkable(h.point)){player.removeAttribute('data-positioned');}
     else{
      // Camera follows the actual legal ground route; it never scrolls to the
      // unprojected target. Initial approach retains the original left framing.
      const desiredCamera=h.point.x-W*.5;
      const movingLeft=heading<0&&(moving||!!foe);
      const [minCamera,maxCamera]=nav.cameraRange(h.point.x);
      const wantedCamera=limit(camera===0&&desiredCamera<0&&!c.fleeing&&!movingLeft?0:desiredCamera,minCamera,maxCamera);
      camera=less?wantedCamera:camera+(wantedCamera-camera)*(1-Math.exp(-dt*5.8));
      camera=limit(camera,minCamera,maxCamera);
      if(Math.abs(camera-wantedCamera)<.02)camera=wantedCamera;
      const pan=-camera/W*100,chunk=Math.floor(camera/W);
      if(strip&&chunk!==lastChunk){strip.dispatchEvent(new CustomEvent('worldchunk',{detail:chunk}));lastChunk=chunk;}
      if(strip&&(Math.abs(pan-lastPan)>.0001||Number.isNaN(lastPan))){strip.style.transform=`translate3d(${pan}%,0,0)`;lastPan=pan;}
      // Props share the exact camera displacement and feet-based stacking order
      // with actors. Only non-solid atmospheric layers move at a slower ratio.
      const sceneryPan=-camera/W*width;
      if(sceneryPan!==lastScenePan||less!==lastSceneReduced){
       lastScenePan=sceneryPan;lastSceneReduced=less;
       sceneryLayer?.style.setProperty('--prop-pan',sceneryPan+'px');
       arena.dataset.reducedScenery=String(less);
       const layerPan=(ratio:number)=>less?0:-(((camera*ratio%W)+W)%W)/W*100/3;
       if(distant)distant.style.transform=`translate3d(${layerPan(.22)}%,0,0)`;
       if(near)near.style.transform=`translate3d(${layerPan(.43)}%,0,0)`;
      }
      // Reproject already planned actor positions after the camera update.
      // One transform per actor, no CSS movement that could cross a wall.
      for(const a of actors.values())if(a.node.isConnected&&nav.isWalkable(a.point))visual(a,a.node.dataset.navMoving==='true');
      h.node.dataset.navLegal='true';visual(h,moving);
      // Keep each approved name/red-bar pair together. Only nudge vertically
      // when actual screen rectangles clash; never relocate a world actor.
      // Read all labels then write offsets, eight times per second, not per RAF.
      if(time-plateAt>=125){
       plateAt=time;
       const plates=[...actors.values()].flatMap(a=>{
        const token=a.node.querySelector<HTMLElement>('.bf-token:not(.minion)'),head=token?.querySelector<HTMLElement>('.bf-token-head'),bar=token?.querySelector<HTMLElement>(':scope > .bar:not(.thin)');
        if(!token||!head||!bar||!a.node.isConnected||a.point.x<camera-100||a.point.x>camera+W+100)return [];
        const previous=plateOffsets.get(token)??{x:0,y:0},hr=head.getBoundingClientRect(),br=bar.getBoundingClientRect();
        return [{token,left:Math.min(hr.left,br.left)-previous.x,right:Math.max(hr.right,br.right)-previous.x,top:Math.min(hr.top,br.top)+previous.y,bottom:Math.max(hr.bottom,br.bottom)+previous.y}];
       }).sort((a,b)=>b.bottom-a.bottom);
       const placed:typeof plates=[],bounds=arena.getBoundingClientRect();
       for(const plate of plates){
        const maxLift=plate.top-bounds.top-3,center=(plate.left+plate.right)/2;
        // If the natural label is already above the field, move the paired
        // name/life bar inward. Otherwise lift only as far as the edge permits.
        // Crowded labels may stagger sideways instead of clipping.
        const shifts=[0,-40,40,-80,80,-120,120];
        let best:{x:number;y:number;score:number}|undefined;
        for(const raw of shifts){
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
        const actual={x:Math.round(best?.x??0),y:Math.round(best?.y??0)},prior=plateOffsets.get(plate.token);
        if(prior?.x!==actual.x||prior?.y!==actual.y){plate.token.style.setProperty('--plate-lift',actual.y+'px');plate.token.style.setProperty('--plate-shift',actual.x+'px');plateOffsets.set(plate.token,actual);}
        placed.push({...plate,left:plate.left+actual.x,right:plate.right+actual.x,top:plate.top-actual.y,bottom:plate.bottom-actual.y});
       }
      }
      arena.dataset.heroX=String((h.point.x-camera)/W*100);arena.dataset.heroY=String(h.point.y/H*100);arena.dataset.cameraWorld=String(camera);
      if(!busy){const direction=moving?h.facing:foe?facingDirection(h.point.x,foe.point.x,hero.dataset.facing==='-1'?-1:1):data.direction;faceHero(hero,direction);}
      advanceHeroPose(hero,time,moving,s.settings.movement==='walk',!!foe,false,travelDelta);
     }
     if(cellRevision!==nav.revision||!cellAnchor||dist(cellAnchor,h.point)>40){
      projectedCells=new Map();cellRevision=nav.revision;cellAnchor={...h.point};
      for(const node of cells){const i=Number(node.dataset.fieldCell);const p=nav.nearest(authoredAround(i,cellAnchor),h.point);if(p)projectedCells.set(i,p);}
     }
     for(const node of cells){
      const i=Number(node.dataset.fieldCell),occupant=alive.find(m=>m.cell===i),a=occupant?actors.get(String(occupant.uid)):undefined,p=a?.point??projectedCells.get(i);
      if(!p)continue;
      const x=(p.x-camera)/W*width,y=p.y/H*height,dx=x-parseFloat(node.style.left)/100*width,dy=y-parseFloat(node.style.top)/100*height;
      const transform=`translate3d(calc(-50% + ${dx}px),calc(-50% + ${dy}px),0)`;
      if(node.style.transform!==transform)node.style.transform=transform;
      if(node.dataset.visualX!==String(x/width*100))node.dataset.visualX=String(x/width*100);if(node.dataset.visualY!==String(y/height*100))node.dataset.visualY=String(y/height*100);
     }
     arena.dataset.exploring=String(!alive.length&&(roaming||moving||!!foe));
    }
   }
   last=time;raf=requestAnimationFrame(frame);
  };
  frame(performance.now());
  return ()=>{cancelAnimationFrame(raf);resize.disconnect();strip?.style.removeProperty('transform');player?.style.removeProperty('transform');delete arena.dataset.exploring;delete arena.dataset.navigation;delete arena.dataset.reducedScenery;delete arena.dataset.encounterStage;sceneryLayer?.style.removeProperty('--prop-pan');};
 },[field,zoneId]);
}
