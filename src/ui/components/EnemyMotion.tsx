import { useLayoutEffect, useRef } from 'react';
import { EnemyIcon, enemyIcons } from './EnemyIcon';
import type { MonsterInstance } from '../../engine/types';
import manifest from './enemyMotion.json';
import { facingDirection } from './fieldTravel';
type Motion = {key:string;cycle:number;size:number;gap:number;reviewed:boolean;recolor:boolean};
const models: Record<string,Motion> = manifest;
const sheets = import.meta.glob('../../assets/enemy-motion/*.webp', {eager:true,import:'default',query:'?url'}) as Record<string,string>;
export function motionSheet(id: string, clip: 'walk'|'attack') {
  const model = models[id];
  return model && sheets['../../assets/enemy-motion/'+model.key+'-'+clip+'.webp'];
}
export function EnemyMotion({monster}:{monster:MonsterInstance}) {
  const node=useRef<HTMLSpanElement>(null);
  const state=useRef(monster);
  const moving=useRef(0);
  state.current=monster;
  const model=models[monster.defId];
  const cell=monster.cell;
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
    let raf=0, previous=state.current.attackTimer, previousCasting=state.current.casting, recover=-Infinity;
    const images=[new Image(),new Image()];
    images[0].src=attack;images[1].src=walk;
    const draw=(now:number)=>{
      const m=state.current;
      const isMoving=now<moving.current;
      const unit=el.closest<HTMLElement>('.bf-unit'),arena=unit?.closest<HTMLElement>('.field-scene');
      const tip=arena?.querySelector<HTMLElement>('.field-player');
      if(unit&&tip){
        const face=facingDirection(parseFloat(unit.style.left),parseFloat(getComputedStyle(tip).left)/(arena?.clientWidth||1)*100,el.dataset.facing==='-1'?-1:1);
        if(el.dataset.facing!==String(face)){el.dataset.facing=String(face);el.style.setProperty('--enemy-facing',String(face));}
      }
      const remain=m.casting>=0?m.casting:m.attackMs-m.attackTimer;
      if(previous>m.attackTimer || previousCasting>=0&&m.casting<0)recover=now;
      previous=m.attackTimer;previousCasting=m.casting;
      const frame=reduced.matches?0:isMoving?Math.floor(now/model.cycle*24)%24:
        remain<=800?Math.min(15,8+Math.max(0,Math.floor((800-remain)/100))):
        now-recover<760?Math.min(23,16+Math.floor((now-recover)/95)):Math.floor(now/175)%8;
      const image=images[isMoving&&!reduced.matches?1:0];
      if(image.complete&&image.naturalWidth){
        const sheet=image.src;
        if(el.dataset.sheet!==sheet){el.style.backgroundImage='url("'+sheet+'")';el.dataset.sheet=sheet;}
        el.style.backgroundPosition=(frame%6*20)+'% '+Math.floor(frame/6)*100/3+'%';
        el.dataset.frame=String(frame);
      }
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(raf);
  },[attack,walk,model]);
  if(!model||!attack||!walk)return <EnemyIcon id={monster.defId}/>;
  return <span className="enemy-icon motion-enemy" ref={node} aria-hidden="true" data-model={model.key}
    style={{display:'block',width:'100%',aspectRatio:'1',backgroundImage:'url("'+attack+'")',
      backgroundSize:'600% 400%',backgroundPosition:'0% 0%',
      transform:'translateY('+(50-22.27*model.size)+'%) scale(calc(var(--enemy-facing,1) * '+model.size+'),'+model.size+')',
      filter:model.recolor?enemyIcons.get(monster.defId)?.filter:undefined}}/>;
}
