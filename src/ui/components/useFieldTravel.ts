import { useLayoutEffect } from 'react';
import { game } from '../../game';
import { MOVEMENT, incomingApproachRate, inReach } from '../../engine/battlefield';
import { zoneDef } from '../../data/zones';
import { position, landscapeNavigation } from './FieldScene';
import { advanceTour,createTour,facingDirection,createTravelClock,sampleTravelClock } from './fieldTravel';
import { advanceHeroPose,faceHero,heroBusy } from './HeroPose';
import { advanceRoute, nextRouteStep, routeLength, NAV_CHUNK_WIDTH as W, NAV_HEIGHT as H, type NavPoint, type NavSide, type FieldNavigation } from './fieldNavigation';

const dist=(a:NavPoint,b:NavPoint)=>Math.hypot(a.x-b.x,a.y-b.y);
const same=(a:NavPoint,b:NavPoint)=>dist(a,b)<.05;
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
type Walker={point:NavPoint;goal:NavPoint;path:NavPoint[];length:number;travel:number;revision:number;cell?:number;entering?:boolean;fraction?:number;foot:number;node:HTMLElement;facing:1|-1};
function walker(node:HTMLElement,point:NavPoint,foot:number):Walker{return{point,goal:point,path:[point],length:0,travel:0,revision:-1,foot,node,facing:1};}
function plan(nav:FieldNavigation,a:Walker,goal:NavPoint,force=false){
 if(!force&&a.revision===nav.revision&&dist(a.goal,goal)<20)return;
 a.goal=goal;a.revision=nav.revision;a.path=nav.route(a.point,goal);a.travel=0;a.length=routeLength(a.path);
}
/** Even on a corner, two rendered frames must not take a shortcut through a blocked tile. */
function step(nav:FieldNavigation,a:Walker,distance:number,stop=0){
 const previous=a.point;
 const {point,travel}=nextRouteStep(a.path,a.travel,distance,stop);
 if(!point||!nav.isWalkable(point)||!nav.segmentWalkable(previous,point)){a.revision=-1;return false;}
 a.travel=travel;a.point=point;
 if(Math.abs(point.x-previous.x)>.05)a.facing=point.x<previous.x?-1:1;
 return !same(previous,point);
}
function authoredPoint(cell:number,anchor:number):NavPoint{const p=position(cell);return{x:anchor+(parseFloat(p.left)/100-.5)*W,y:parseFloat(p.top)/100*H};}
function approachSide(p:NavPoint,anchor:number):NavSide{const x=(p.x-anchor)/W,y=(p.y-H*.49)/H;return Math.abs(x)>Math.abs(y)*.65?(x<0?'left':'right'):(y<0?'top':'bottom');}

/** Visual world navigation is derived from the exact terrain drawn by Landscape.
 * The battle engine's 50ms ticks, cells, incoming IDs, map counters, saves and
 * offline simulation continue unchanged. Visual walkers route those same IDs
 * through ground, and never cut through unloaded or unwalkable terrain. */
export function useFieldTravel(field:{current:HTMLDivElement|null},zoneId:string){
 useLayoutEffect(()=>{
  const arena=field.current;if(!arena)return;
  const tour=createTour(),clock=createTravelClock(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const strip=arena.querySelector<HTMLElement>('.world-strip'),player=arena.querySelector<HTMLElement>('.field-player'),hero=player?.querySelector<HTMLElement>('.field-hero');
  const actors=new Map<string,Walker>(),pendingSeen=new Set<string>();
  const cells=Array.from(arena.querySelectorAll<HTMLElement>('[data-field-cell]'));
  let projectedCells=new Map<number,NavPoint>(),cellRevision=-1,cellAnchor=NaN;
  let heroWalker:Walker|undefined,width=arena.clientWidth,height=arena.clientHeight,raf=0,last=0,camera=0,lastChunk=0,lastPan=NaN,packKey='',anchoredKey='',bossAnchored=false,hadActor=false,activeAnchor=tour.stop*W;
  let sizeDirty=true,navRevision=-1;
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
   a.node.style.zIndex=String(Math.round(a.point.y));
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
    for(const m of incoming?.members??[])pendingSeen.add(String(m.uid));
    const zone=zoneDef(c.zoneId),scale=Math.max(800,zone.spawnEveryMs);
    const remaining=incoming?sampleTravelClock(clock,incoming.distance*scale,time,incomingApproachRate(pace.spawnRate,alive.length>0,incoming.distance),true)/scale:sampleTravelClock(clock,0,time,1,false);
    const fraction=incoming?limit(remaining/incoming.totalDistance,0,1):0;
    const bossTravel=!alive.length&&!incoming&&c.spawnMs>0&&c.spawnMs<60000;
    const data=advanceTour(tour,roaming||bossTravel,roaming?remaining:c.spawnMs,!!c.fleeing,dt,less);
    if(!hadActor&&!heroWalker){
     const initial=nav.nearest({x:alive.length?W*.5:data.hero*W,y:H*.52},undefined,{left:0,right:W,top:20,bottom:H-20});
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
     const seen=new Set<string>();
     const nodes=arena.querySelectorAll<HTMLElement>('[data-incoming],[data-fighter],[data-ally]');
     for(const node of nodes){
      const uid=node.dataset.incoming??node.dataset.fighter??'ally-'+node.dataset.ally;
      if(!uid)continue;seen.add(uid);
      const pending=!!node.dataset.incoming,cell=Number(node.dataset.cell??0);
      const desired=authoredPoint(cell,activeAnchor);
      let a=actors.get(uid);
      if(!a){
       // Ground endpoint must belong to the hero's connected component.
       const end=nav.nearest(desired,h.point);if(!end)continue;
       const fromOffscreen=pending||pendingSeen.has(uid);
       // Never use a fake gate inside the visible area: wait for the actual
       // neighbouring terrain chunks if there is not yet a legal entrance.
       const gate=fromOffscreen?nav.offscreenGate(end,approachSide(desired,activeAnchor),view,Math.max(60,80*W/width)):end;
       if(!gate)continue;
       a=walker(node,gate,foot(node));a.cell=cell;a.entering=fromOffscreen;a.fraction=Math.max(.01,fraction);actors.set(uid,a);
       plan(nav,a,end,true);
      }else if(a.node!==node){a.node=node;a.foot=foot(node);}
      if(!nav.isWalkable(a.point)){node.removeAttribute('data-positioned');node.removeAttribute('data-nav-legal');actors.delete(uid);pendingSeen.add(uid);continue;}
      if(a.cell!==cell||a.revision<0||(!a.entering&&a.revision!==nav.revision)||a.entering&&a.revision!==nav.revision&&!nav.segmentWalkable(a.point,advanceRoute(a.path,Math.min(a.length,a.travel+20))??a.point)){
       a.cell=cell;const end=nav.nearest(desired,h.point);if(end){plan(nav,a,end,true);if(a.entering)a.fraction=Math.max(fraction,.01);}
      }
      let speed=235,stop=0;
      const monster=node.dataset.fighter?alive.find(m=>String(m.uid)===uid):undefined;
      // Melee reach follows the physical hero once the engine has brought a
      // creature into its inner ring. It must not stay at a fixed shore cell
      // while the hero walks away. Scripted bosses/ranged actors retain cells.
      if(!a.entering&&monster&&!monster.isBoss&&monster.attackKind!=='spell'&&inReach(monster)){
       plan(nav,a,h.point);stop=68;
      }
      if(a.entering){
       // Arc-length progress follows the real engine's arrival distance, not
       // a CSS fade, and continues to the actual gate even if the simulation
       // has already activated the ID before a late-rendering chunk arrives.
       const progress=pending?1-fraction/(a.fraction??1):1;
       const wanted=a.length*limit(progress,0,1);
       speed=pending?Math.max(0,(wanted-a.travel)/Math.max(dt,.001)):Math.max(420,(a.length-a.travel)*3);
      }
      const moving=step(nav,a,Math.min(speed,1900)*dt,stop);
      if(a.entering&&!pending&&a.travel>=a.length-.1){a.entering=false;a.revision=-1;}
      a.node.dataset.navLegal='true';a.node.dataset.navMoving=String(moving);if(import.meta.env.DEV){a.node.dataset.navDistance=String(a.travel);a.node.dataset.navLength=String(a.length);a.node.dataset.navRemaining=String(fraction);a.node.dataset.navGoal=JSON.stringify(a.goal);a.node.dataset.navPath=JSON.stringify(a.path);}
     }
     for(const [uid,a] of actors)if(!seen.has(uid)&&!a.node.isConnected){actors.delete(uid);pendingSeen.delete(uid);}
     // The real focused/closing monster determines the hero's next route.
     const target=c.monsters.find(m=>m.uid===(c.closingUid??c.targetUid??c.lockedUid)&&m.life>0&&!m.dead);
     const foe=target?actors.get(String(target.uid)):undefined;
     let goal:NavPoint={x:activeAnchor,y:H*.52},stop=0;
     if(c.fleeing)goal={x:h.point.x-W*.8,y:h.point.y};
     else if(foe){goal=foe.point;stop=['mage','ranger'].includes(s.character.classId)?W*.145:W*.057;}
     else if(roaming||bossTravel)goal={x:activeAnchor,y:H*.52};
     else goal=h.point;
     const busy=heroBusy(hero,time);
     let moving=false;
     if(!busy||less){
      plan(nav,h,goal);
      const speed=less?0:c.fleeing||s.settings.movement==='run'?510:335;
      moving=step(nav,h,speed*dt,stop);
     }
     if(!nav.isWalkable(h.point)){player.removeAttribute('data-positioned');}
     else{
      // Camera follows the actual legal ground route; it never scrolls to the
      // unprojected target. Initial approach retains the original left framing.
      const desiredCamera=h.point.x-W*.5;
      const wantedCamera=camera===0&&desiredCamera<0&&!c.fleeing?0:desiredCamera;
      if(!less)camera+=(wantedCamera-camera)*(1-Math.exp(-dt*5.8));
      if(Math.abs(camera-wantedCamera)<.02&&!less)camera=wantedCamera;
      const pan=-camera/W*100,chunk=Math.floor(camera/W);
      if(strip&&chunk!==lastChunk){strip.dispatchEvent(new CustomEvent('worldchunk',{detail:chunk}));lastChunk=chunk;}
      if(strip&&(Math.abs(pan-lastPan)>.0001||Number.isNaN(lastPan))){strip.style.transform=`translate3d(${pan}%,0,0)`;lastPan=pan;}
      // Reproject already planned actor positions after the camera update.
      // One transform per actor, no CSS movement that could cross a wall.
      for(const a of actors.values())if(a.node.isConnected&&nav.isWalkable(a.point))visual(a,a.node.dataset.navMoving==='true');
      h.node.dataset.navLegal='true';visual(h,moving);
      arena.dataset.heroX=String((h.point.x-camera)/W*100);arena.dataset.heroY=String(h.point.y/H*100);arena.dataset.cameraWorld=String(camera);
      if(!busy){const direction=moving?h.facing:foe?facingDirection(h.point.x,foe.point.x,hero.dataset.facing==='-1'?-1:1):data.direction;faceHero(hero,direction);}
      advanceHeroPose(hero,time,!less&&moving,s.settings.movement==='walk',!!target,less);
     }
     if(cellRevision!==nav.revision||Math.abs(cellAnchor-activeAnchor)>1){
      projectedCells=new Map();cellRevision=nav.revision;cellAnchor=activeAnchor;
      for(const node of cells){const i=Number(node.dataset.fieldCell);const p=nav.nearest(authoredPoint(i,activeAnchor),h.point);if(p)projectedCells.set(i,p);}
     }
     for(const node of cells){
      const i=Number(node.dataset.fieldCell),occupant=alive.find(m=>m.cell===i),a=occupant?actors.get(String(occupant.uid)):undefined,p=a?.point??projectedCells.get(i);
      if(!p)continue;
      const x=(p.x-camera)/W*width,y=p.y/H*height,dx=x-parseFloat(node.style.left)/100*width,dy=y-parseFloat(node.style.top)/100*height;
      const transform=`translate3d(calc(-50% + ${dx}px),calc(-50% + ${dy}px),0)`;
      if(node.style.transform!==transform)node.style.transform=transform;
      if(node.dataset.visualX!==String(x/width*100))node.dataset.visualX=String(x/width*100);if(node.dataset.visualY!==String(y/height*100))node.dataset.visualY=String(y/height*100);
     }
     arena.dataset.exploring=String(roaming||moving&&!alive.length);
    }
   }
   last=time;raf=requestAnimationFrame(frame);
  };
  frame(performance.now());
  return ()=>{cancelAnimationFrame(raf);resize.disconnect();strip?.style.removeProperty('transform');player?.style.removeProperty('transform');delete arena.dataset.exploring;delete arena.dataset.navigation;};
 },[field,zoneId]);
}
