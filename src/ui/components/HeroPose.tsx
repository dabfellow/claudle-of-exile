import { memo } from 'react';
import type { GameState } from '../../engine/types';
import { releaseMs, type StrikeKind } from './Strike';

type ClassId = GameState['character']['classId'];
const sheets = import.meta.glob('../../assets/attacks/*.webp', {
  eager: true, import: 'default', query: '?url',
}) as Record<string, string>;

// One row-major, six by four atlas per move. Sample whole cells, including
// the transparent margin for the trailing blade and overhead hammer.
function buildClip(heavy:boolean, holdMs=0) {
  const step=releaseMs(heavy)/10;
  const duration=step*23+holdMs;
  const frames: Keyframe[] = Array.from({length:24}, (_,i) => ({
    transform: `translate(${-(i%6)*100/6}%,${-Math.floor(i/6)*25}%)`,
    offset:(i*step+(i>10 ? holdMs : 0))/duration,
    easing:'steps(1, end)',
  }));
  return {frames,duration};
}

const normalClip=buildClip(false);
const heavyClip=buildClip(true);
const heavyMeleeClip=buildClip(true,42);

export const HeroPose = memo(function HeroPose({id}:{id:ClassId}) {
  const base = '../../assets/attacks/' + id;
  return <div className="field-hero" data-rig={id} data-facing="1">
    <div className="field-model class-model" aria-hidden>
      {sheets[base+'-run.webp'] && <div className="hero-travel" style={{backgroundImage:'url('+sheets[base+'-run.webp']+')'}} />}
      <div className="hero-facing">
        <img className="hero-normal" alt="" draggable={false} src={sheets[base+'.webp']}/>
        <img className="hero-heavy" alt="" draggable={false} src={sheets[base+'-heavy.webp']}/>
      </div>
    </div>
  </div>;
});

export function faceHero(hero:HTMLElement,direction:1|-1){
  hero.dataset.facing=String(direction);
  hero.style.setProperty('--hero-direction',String(direction));
  const facing=hero.querySelector<HTMLElement>('.hero-facing');
  if(facing)facing.style.transform=direction<0?'scaleX(-1)':'none';
}
export function poseAttack(hero: HTMLElement, dx:number, heavy:boolean, kind:StrikeKind) {
  const facing=hero.querySelector<HTMLElement>('.hero-facing')!;
  faceHero(hero, dx<0?-1:1);
  const normal=facing.querySelector<HTMLImageElement>('.hero-normal')!;
  const strong=facing.querySelector<HTMLImageElement>('.hero-heavy')!;
  const sprite=heavy && strong.naturalWidth ? strong : normal;
  for (const img of [normal,strong]) {
    for (const a of img.getAnimations()) if (a.id==='combat-pose') a.cancel();
    img.style.visibility=img===sprite?'visible':'hidden';
  }
  // A melee impact holds the contact pose while the target flashes.
  // Projectiles continue through release. Only the sprite's recovery is delayed.
  const casting=kind==='staff'||kind==='wand'||kind==='spell'||kind==='bow';
  const clip=!heavy ? normalClip : casting ? heavyClip : heavyMeleeClip;
  sprite.animate(clip.frames,{id:'combat-pose',duration:clip.duration});
}
