import { useLayoutEffect, useRef } from 'react';
import { EnemyIcon, enemyIcons } from './EnemyIcon';
import type { MonsterInstance } from '../../engine/types';
import manifest from './enemyMotion.json';
import { facingDirection } from './fieldTravel';
import { enemyPose } from './enemyPose';
type Motion = {key:string;family:string;cycle:number;size:number;stride:number;gap:number;reach:number;reviewed:boolean;recolor:boolean;giant?:boolean};
const models: Record<string,Motion> = manifest;
/** The Hard and Uber bosses are drawn several times larger than anything else. */
export const isGiant=(id:string)=>!!models[id]?.giant;
const sheets = import.meta.glob('../../assets/enemy-motion/*.webp', {eager:true,import:'default',query:'?url'}) as Record<string,string>;
// Each model keeps its authored cycle at a nominal physical march speed.
export const ENEMY_STRIDE_SPEED=180;
export function advanceEnemyWalkPhase(phase:number,distance:number,cycle:number){
  if(!Number.isFinite(distance)||distance<=0||cycle<=0)return phase;
  return (phase+distance*1000/(ENEMY_STRIDE_SPEED*cycle))%1;
}
export function motionSheet(id: string, clip: 'walk'|'attack') {
  const model = models[id];
  return model && sheets['../../assets/enemy-motion/'+model.key+'-'+clip+'.webp'];
}
export function EnemyMotion({monster,approaching=false}:{monster:MonsterInstance;approaching?:boolean}) {
  const node=useRef<HTMLSpanElement>(null),cast=useRef<HTMLSpanElement>(null);
  const state=useRef(monster);
  const pending=useRef(approaching);pending.current=approaching;
  const moving=useRef(0);
  state.current=monster;
  const model=models[monster.defId];
  const cell=monster.cell;
  useLayoutEffect(()=>{const token=node.current?.closest<HTMLElement>('.bf-token');if(token&&model)token.style.setProperty('--gap',model.gap+'%');return ()=>{token?.style.removeProperty('--gap');};},[model]);
  const attack=motionSheet(monster.defId,'attack');
  const walk=motionSheet(monster.defId,'walk');
  useLayoutEffect(()=>{
    const el=node.current;
    if(!el)return;
    const unit=el.closest<HTMLElement>('.bf-unit');
    const duration=unit ? parseFloat(getComputedStyle(unit).transitionDuration)*1000 : 600;
    moving.current=performance.now()+(Number.isFinite(duration)?duration:600);
  },[cell]);
  useLayoutEffect(()=>{
    const el=node.current;
    if(!el||!attack||!walk||!model)return;
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    let raf=0,lastFrame=-1;
    const unit=el.closest<HTMLElement>('.bf-unit'),arena=unit?.closest<HTMLElement>('.field-scene'),token=el.closest<HTMLElement>('.bf-token');
    let lastLunge=NaN,previousY=NaN,phase=0,lastTime=0,worldX=NaN,worldY=NaN;
    const images=[new Image(),new Image()];
    images[0].src=attack;images[1].src=walk;
    const draw=(now:number)=>{
      const m=state.current;
      const navigated=arena?.dataset.navigation==='true';
      const isMoving=navigated?unit?.dataset.navMoving==='true':pending.current||now<moving.current;
      if(navigated){
        const x=Number(unit?.dataset.worldX),y=Number(unit?.dataset.worldY);
        // Measure the actual integrated world position; camera pan is not
        // walking. Retain the phase when a route is blocked or no step occurs.
        if(Number.isFinite(x)&&Number.isFinite(y)){
          if(isMoving&&Number.isFinite(worldX)&&Number.isFinite(worldY))phase=advanceEnemyWalkPhase(phase,Math.hypot(x-worldX,y-worldY),model.cycle);
          worldX=x;worldY=y;
        }else{worldX=NaN;worldY=NaN;}
      }else if(isMoving&&lastTime)phase=(phase+Math.min(60,now-lastTime)/model.cycle)%1;
      lastTime=now;
      const recover=Number(unit?.dataset.strikeTime??-Infinity);
      const remain=m.casting>=0?m.casting:m.attackMs-m.attackTimer;
      const pose=enemyPose(remain,m.casting>=0?m.castTotal:m.attackMs,Math.max(0,now-recover),isMoving,
        !!unit?.dataset.aim&&!pending.current&&m.stunMs<=0&&m.frozenMs<=0);
      const walking=pose.stage==='walk'&&!(model.giant&&m.casting>=0);
      if(unit){
        if(unit.dataset.pose!==pose.stage)unit.dataset.pose=pose.stage;
        const aim=unit.dataset.aim;
        const ally=aim&&aim!=='player'?arena?.querySelector<HTMLElement>(`[data-ally="${aim}"]`):null;
        const face=facingDirection(parseFloat(unit.dataset.visualX??unit.style.left),walking&&unit.dataset.navFacing ? parseFloat(unit.dataset.visualX??unit.style.left)+Number(unit.dataset.navFacing)*10 : Number(ally?.dataset.visualX??arena?.dataset.heroX??50),el.dataset.facing==='-1'?-1:1);
        if(el.dataset.facing!==String(face)){el.dataset.facing=String(face);el.style.setProperty('--enemy-facing',String(face));cast.current?.style.setProperty('--enemy-facing',String(face));}
      }
      // A giant rears back for its whole wind-up and holds there, shaking, until the blow.
      const wind=model.giant&&m.casting>=0?1-m.casting/Math.max(1,m.castTotal):-1;
      const frame=walking?Math.floor(phase*24)%24:
        wind>=0?(remain<=110?15:remain<=230?14:wind<.35?8+Math.floor(wind/.35*4):12+Math.floor(now/150)%2):
        pose.stage==='idle'?Math.floor(now/175)%8:pose.frame;
      const clip=walking?'walk':'attack';if(el.dataset.motion!==clip)el.dataset.motion=clip;
      if(token&&unit&&arena){
        let lungeX=0,lungeY=0;
        if(!navigated&&!isMoving&&!reduced.matches&&model.reach&&m.attackKind!=='spell'&&frame>=8){
          const pct=frame<=15?Math.max(0,Math.min(1,1-(remain-82)/500)):Math.max(0,1-(now-recover)/692);
          const mix=pct*pct*(3-2*pct),wx=arena.clientWidth,hy=arena.clientHeight;
          const heroX=Number(arena.dataset.heroX??50)*wx/100,heroY=Number(arena.dataset.heroY??49)*hy/100;
          const direction=Number(el.dataset.facing??1),x=parseFloat(unit.style.left)*wx/100,y=parseFloat(unit.style.top)*hy/100;
          const desired=heroX-direction*model.reach*model.size*unit.offsetWidth;
          lungeX=Math.max(-50,Math.min(50,(desired-x)*mix));lungeY=Math.max(-35,Math.min(35,(heroY-y)*mix));
        }
        if(Math.abs(lungeX-lastLunge)>.1||Math.abs(lungeY-previousY)>.1||Number.isNaN(lastLunge)){
          token.style.translate=lungeX+'px '+lungeY+'px';lastLunge=lungeX;previousY=lungeY;
        }
      }
      const image=images[walking?1:0];
      if(image.complete&&image.naturalWidth){
        const sheet=image.src;
        const shade=cast.current;
        if(el.dataset.sheet!==sheet){el.style.backgroundImage='url("'+sheet+'")';if(shade)shade.style.backgroundImage=el.style.backgroundImage;el.dataset.sheet=sheet;lastFrame=-1;}
        if(lastFrame!==frame){el.style.backgroundPosition=(frame%6*20)+'% '+Math.floor(frame/6)*100/3+'%';if(shade)shade.style.backgroundPosition=el.style.backgroundPosition;el.dataset.frame=String(frame);lastFrame=frame;}
      }
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(raf);
  },[attack,walk,model]);
  if(!model||!attack||!walk)return <EnemyIcon id={monster.defId}/>;
  const pose='translateY('+(50-22.27*model.size)+'%) scale(calc(var(--enemy-facing,1) * '+model.size+'),'+model.size+')';
  // The shadow is this same frame laid flat along the ground from the feet.
  return <><span className="ground-cast enemy-cast" ref={cast} aria-hidden="true" style={{backgroundImage:'url("'+attack+'")',backgroundSize:'600% 400%',backgroundPosition:'0% 0%',
      transform:'translateY(50%) skewX(-50deg) scaleY(.36) translateY(-50%) '+pose}}/>
  <span className={"enemy-icon motion-enemy"+(model.giant?" giant":"")} ref={node} aria-hidden="true" data-model={model.key} data-family={model.family} data-reviewed={model.reviewed}
    style={{display:'block',width:'100%',aspectRatio:'1',backgroundImage:'url("'+attack+'")',
      backgroundSize:'600% 400%',backgroundPosition:'0% 0%',
      transform:pose,
      filter:model.recolor?enemyIcons.get(monster.defId)?.filter:undefined}}/></>;
}
