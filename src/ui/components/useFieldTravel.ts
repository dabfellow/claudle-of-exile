import { useLayoutEffect } from 'react';
import { game } from '../../game';
import { MOVEMENT } from '../../engine/battlefield';
import { zoneDef } from '../../data/zones';
import { position } from './FieldScene';
import { advanceTour,createTour,facingDirection,createTravelClock,sampleTravelClock,approachPoint } from './fieldTravel';
import { advanceHeroPose,faceHero,heroBusy } from './HeroPose';
export function useFieldTravel(field:{current:HTMLDivElement|null},zoneId:string){
 useLayoutEffect(()=>{
  const arena=field.current;if(!arena)return;
  const tour=createTour(),clock=createTravelClock(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const strip=arena.querySelector<HTMLElement>('.world-strip'),layer=arena.querySelector<HTMLElement>('.battle-actors');
  const player=arena.querySelector<HTMLElement>('.field-player'),hero=player?.querySelector<HTMLElement>('.field-hero');
  let width=arena.clientWidth,height=arena.clientHeight,raf=0,last=0,lastPan=NaN,lastHeroX=NaN,lastHeroY=NaN,lastLayer=NaN,lastChunk=0;
  let offsetX=0,offsetY=0,camOffset=0,lastIncoming='',pendingNodes:HTMLElement[]=[];
  const resize=new ResizeObserver(entries=>{width=entries[0].contentRect.width;height=entries[0].contentRect.height;lastHeroX=lastHeroY=NaN;});resize.observe(arena);
  const frame=(time:number)=>{
   const s=game.state,c=s.combat;
   if(c&&c.zoneId===zoneId){
    const dt=last?Math.min(.08,(time-last)/1000):0,less=reduced.matches||!!s.settings.reducedMotion;
    const pace=MOVEMENT[s.settings.movement??'walk'],incoming=c.incomingPack;
    const key=incoming?.members.map(m=>m.uid).join(',')??'';
    if(key!==lastIncoming||pendingNodes.length!==(incoming?.members.length??0)||pendingNodes.some(n=>!n.isConnected)){
     const changed=key!==lastIncoming;
     for(const node of pendingNodes){if(!node.dataset.incoming){node.style.removeProperty('transform');delete node.dataset.visualX;delete node.dataset.visualY;delete node.dataset.positioned;}}
     pendingNodes=Array.from(arena.querySelectorAll<HTMLElement>('[data-incoming]'));
     if(changed)clock.sample=-1;lastIncoming=key;
    }
    const zone=zoneDef(c.zoneId),scale=Math.max(800,zone.spawnEveryMs);
    const visual=incoming?sampleTravelClock(clock,incoming.distance*scale,time,pace.spawnRate,true)/scale:sampleTravelClock(clock,0,time,1,false);
    const fraction=incoming?visual/incoming.totalDistance:0;
    for(const node of pendingNodes){
     if(!node.dataset.incoming)continue;
     const x=parseFloat(node.style.left),y=parseFloat(node.style.top);
     const [px,py]=approachPoint(x,y,fraction);
     const dx=(px-x)*width/100,dy=(py-y)*height/100;
     node.style.transform='translate3d(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px),0)';
     node.dataset.visualX=String(px);node.dataset.visualY=String(py);node.dataset.positioned='true';
    }
    const alive=c.monsters.some(m=>m.life>0&&!m.dead);
    const roaming=!alive&&!!incoming&&!c.fleeing;
    const bossTravel=!alive&&!incoming&&c.spawnMs>0&&c.spawnMs<60000;
    const data=advanceTour(tour,roaming||bossTravel,roaming?visual:c.spawnMs,!!c.fleeing,dt,less);
    const target=c.monsters.find(m=>m.uid===(c.closingUid??c.targetUid??c.lockedUid)&&m.life>0&&!m.dead);
    let wantedX=0,wantedY=0;
    if(target&&!less&&!c.fleeing){
     const p=position(target.cell),dx=(parseFloat(p.left)-50)*width/100,dy=(parseFloat(p.top)-49)*height/100;
     // Actual engine targets determine the physical pursuit. Keep weapon
     // reach in front of the opponent; the camera follows the fighter.
     const ranged=['mage','ranger'].includes(s.character.classId);
     const range=width*(ranged?.145:.057);
     const dist=Math.hypot(dx,dy*1.5),walk=Math.max(0,dist-range);
     if(dist>0){wantedX=dx*walk/dist;wantedY=dy*walk/dist;}
     wantedX=Math.max(-width*.25,Math.min(width*.25,wantedX));wantedY=Math.max(-height*.18,Math.min(height*.18,wantedY));
    }
    // Never slide the feet during an approved contact animation.
    const busy=hero?heroBusy(hero,time):false;
    if(!busy||less){
     const ease=less?1:1-Math.exp(-dt*(s.settings.movement==='run'?8:5));
     offsetX+=(wantedX-offsetX)*ease;offsetY+=(wantedY-offsetY)*ease;
    }
    if(!alive){offsetX*=Math.exp(-dt*10);offsetY*=Math.exp(-dt*10);}
    camOffset+=(offsetX*.64-camOffset)*(less?1:1-Math.exp(-dt*7));
    const camera=data.camera+camOffset/width,pan=-camera*100;
    const chunk=Math.floor(camera);
    if(strip&&chunk!==lastChunk){strip.dispatchEvent(new CustomEvent('worldchunk',{detail:chunk}));lastChunk=chunk;}
    if(strip&&(Math.abs(pan-lastPan)>.0001||Number.isNaN(lastPan))){strip.style.transform='translate3d('+pan+'%,0,0)';lastPan=pan;}
    if(layer&&(Math.abs(camOffset-lastLayer)>.04||Number.isNaN(lastLayer))){layer.style.transform='translate3d('+(-camOffset)+'px,0,0)';lastLayer=camOffset;}
    const heroX=(data.hero-data.camera-.5)*width+offsetX;
    if(player&&(Math.abs(heroX-lastHeroX)>.04||Math.abs(offsetY-lastHeroY)>.04||Number.isNaN(lastHeroX))){player.style.transform='translate3d(calc(-50% + '+heroX+'px),calc(-50% + '+offsetY+'px),0)';lastHeroX=heroX;lastHeroY=offsetY;arena.dataset.heroX=String(50+heroX/width*100);arena.dataset.heroY=String(49+offsetY/height*100);}
    const targetMotion=!!target&&!busy&&Math.hypot(wantedX-offsetX,(wantedY-offsetY)*1.4)>3;
    const moving=!less&&(data.moving||targetMotion);
    if(arena.dataset.exploring!==String(roaming||data.moving))arena.dataset.exploring=String(roaming||data.moving);
    if(hero){
     if(!busy){
      const direction=target?facingDirection(50+heroX/width*100,parseFloat(position(target.cell).left),hero.dataset.facing==='-1'?-1:1):data.direction;
      faceHero(hero,direction);
     }
     advanceHeroPose(hero,time,moving,s.settings.movement==='walk',!!target,less);
    }
   }
   last=time;raf=requestAnimationFrame(frame);
  };
  frame(performance.now());
  return ()=>{cancelAnimationFrame(raf);resize.disconnect();strip?.style.removeProperty('transform');layer?.style.removeProperty('transform');player?.style.removeProperty('transform');delete arena.dataset.exploring;};
 },[field,zoneId]);
}
