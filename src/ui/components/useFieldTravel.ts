import { useLayoutEffect } from 'react';
import { game } from '../../game';
import { nextArrival } from '../../engine/combat';
import { advanceTour, createTour, WORLD_WIDTH, facingDirection } from './fieldTravel';
import { faceHero } from './HeroPose';
export function useFieldTravel(field:{current:HTMLDivElement|null},zoneId:string){
  useLayoutEffect(()=>{
    const arena=field.current;
    if(!arena)return;
    const tour=createTour();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let raf=0,last=0;
    const frame=(time:number)=>{
      const state=game.state,c=state.combat;
      if(c && c.zoneId===zoneId){
        const alive=c.monsters.some(m=>m.life>0&&!m.dead);
        const arriving=!alive?nextArrival(state):null;
        const searching=!alive&&!c.fleeing&&(!!arriving||c.spawnMs>0);
        const remaining=c.bossFarm?c.bossRespawnMs??0:c.spawnMs;
        const data=advanceTour(tour,searching,remaining,!!c.fleeing,last?Math.min(.08,(time-last)/1000):0,reduced.matches);
        arena.style.setProperty('--world-pan',(-data.camera*100/WORLD_WIDTH)+'%');
        arena.style.setProperty('--hero-x',((data.hero-data.camera)*100)+'%');
        arena.dataset.exploring=String(data.moving);
        const hero=arena.querySelector<HTMLElement>('.field-hero');
        if(hero){
          if(data.moving){
            hero.classList.add('traveling');
            const n=Math.floor(time*(state.settings.movement==='walk'?.025:.04))%24;
            hero.style.setProperty('--run-x',(n%6*20)+'%');
            hero.style.setProperty('--run-y',(Math.floor(n/6)*100/3)+'%');
            faceHero(hero,data.direction);
          }else{
            hero.classList.remove('traveling');
            const aim=c.targetUid??c.lockedUid;
            const target=aim==null?null:arena.querySelector<HTMLElement>('[data-fighter="'+aim+'"]');
            const active=hero.querySelector('.hero-facing img')?.getAnimations().some(a=>a.id==='combat-pose'&&a.playState==='running')
              || hero.querySelector('.hero-heavy')?.getAnimations().some(a=>a.id==='combat-pose'&&a.playState==='running');
            if(target&&!active){
              const a=hero.getBoundingClientRect(),b=target.getBoundingClientRect();
              faceHero(hero,facingDirection(a.left+a.width/2,b.left+b.width/2,hero.dataset.facing==='-1'?-1:1));
            }
          }
        }
      }
      last=time;raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
    return ()=>{cancelAnimationFrame(raf);arena.style.removeProperty('--world-pan');arena.style.removeProperty('--hero-x');delete arena.dataset.exploring;};
  },[field,zoneId]);
}
