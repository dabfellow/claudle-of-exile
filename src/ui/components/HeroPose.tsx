import { memo, useLayoutEffect, useRef } from 'react';
import type { GameState } from '../../engine/types';
import type { StrikeKind } from './Strike';
import metadata from './heroMotion.json';
type ClassId=GameState['character']['classId'];
type Clip='ready'|'run'|'entry'|'departure'|'attack';
type ClassMotion={id:string;fps:number;runFps:number;frames:number[];holdMs?:Record<string,number>};
const classes:Record<string,ClassMotion>=metadata.classes;
const sheets=import.meta.glob('../../assets/class-motion/*.webp',{eager:true,import:'default',query:'?url'}) as Record<string,string>;
export function heroSheet(id:string,clip:Clip){return sheets['../../assets/class-motion/'+id+(clip==='attack'?'':'-'+clip)+'.webp'];}
const clips:readonly Clip[]=['ready','run','entry','departure','attack'];
type LoadedSheet={image:HTMLImageElement;decoded:boolean;failedAt?:number;promise:Promise<boolean>};
// Keep the actual decoded image alive, rather than assuming that a cached URL
// is ready to paint. Only the selected class (and one previous class) is held.
const classSheets=new Map<string,Map<Clip,LoadedSheet>>();
function cacheFor(id:string){
  let cache=classSheets.get(id);
  if(!cache)cache=new Map();
  else classSheets.delete(id);
  classSheets.set(id,cache);if(classSheets.size>2)classSheets.delete(classSheets.keys().next().value!);
  return cache;
}
function loadSheet(id:string,clip:Clip):LoadedSheet|undefined{
  if(typeof Image==='undefined')return;
  const url=heroSheet(id,clip);if(!url)return;
  const cache=cacheFor(id),old=cache.get(clip);
  if(old&&(old.failedAt===undefined||performance.now()-old.failedAt<2000))return old;
  const image=new Image();image.decoding='async';
  let done:(ok:boolean)=>void=()=>{};
  const entry:LoadedSheet={image,decoded:false,promise:new Promise(resolve=>{done=resolve;})};
  cache.set(clip,entry);
  const failed=()=>{entry.failedAt=performance.now();done(false);};
  image.onerror=failed;
  image.onload=()=>{
    if(!image.naturalWidth){failed();return;}
    const decoded=typeof image.decode==='function'?image.decode():Promise.resolve();
    decoded.then(()=>{entry.decoded=true;done(true);},failed);
  };
  image.src=url;
  return entry;
}
/** Call during character selection or loading so the first encounter has every pose ready. */
export function preloadHeroMotion(id:ClassId){
  return Promise.all(clips.map(clip=>loadSheet(id,clip)?.promise??Promise.resolve(false)));
}
type Pose={clip:Clip;n:number;ms:number};
/** Signature run cycle was authored at this world-distance speed (world px/s). */
export const HERO_STRIDE_SPEED=418;
/** The engine's next blow: ms left until it lands, out of the whole action. */
export type NextBlow={remaining:number;total:number};
type Animator={mode:'idle'|'start'|'run'|'entry'|'windup'|'attack'|'resume'|'stop';wound?:boolean;started:number;sequence:Pose[];wasMoving:boolean;lastClip?:Clip;lastFrame?:number;attackUntil:number;attackContact:number;runPhase:number;class:ClassMotion};
const animators=new WeakMap<HTMLElement,Animator>();
const part=(clip:Clip,start:number,end:number,fps:number,holds?:Record<string,number>):Pose[]=>Array.from({length:end-start+1},(_,i)=>({clip,n:start+i,ms:1000/fps+(holds?.[String(start+i)]??0)}));
const duration=(seq:Pose[])=>seq.reduce((sum,p)=>sum+p.ms,0);
function stateFor(hero:HTMLElement):Animator{
  let state=animators.get(hero);
  const cls=classes[hero.dataset.rig??'warrior']??classes.warrior;
  if(!state||state.class.id!==cls.id){state={mode:'idle',started:performance.now(),sequence:[],wasMoving:false,attackUntil:0,attackContact:0,runPhase:0,class:cls};animators.set(hero,state);}
  return state;
}
function draw(hero:HTMLElement,state:Animator,clip:Clip,n:number){
  const sprite=hero.querySelector<HTMLElement>('.hero-sprite');if(!sprite)return;
  const cast=hero.querySelector<HTMLElement>('.hero-cast-sprite');
  if(state.lastClip!==clip){
    let next=loadSheet(state.class.id,clip);
    // Do not touch the previous sheet or its crop while the new sheet is loading.
    // On the first frame, an already-decoded ready pose is a safe fallback.
    if(!next?.decoded){if(state.lastClip)return;clip='ready';n=0;next=loadSheet(state.class.id,clip);if(!next?.decoded)return;}
    sprite.style.backgroundImage='url("'+next.image.src+'")';
    sprite.style.backgroundSize=clip==='entry'?'600% 200%':'600% 400%';if(cast){cast.style.backgroundImage=sprite.style.backgroundImage;cast.style.backgroundSize=sprite.style.backgroundSize;}state.lastClip=clip;state.lastFrame=-1;
  }
  if(state.lastFrame!==n){sprite.style.backgroundPosition=(n%6*20)+'% '+Math.floor(n/6)*(clip==='entry'?100:100/3)+'%';if(cast)cast.style.backgroundPosition=sprite.style.backgroundPosition;state.lastFrame=n;sprite.dataset.frame=String(n);sprite.dataset.clip=clip;}
  hero.dataset.spriteReady='true';
}
function select(seq:Pose[],elapsed:number){for(const p of seq){if(elapsed<p.ms)return p;elapsed-=p.ms;}return seq.at(-1);}
export const HeroPose=memo(function HeroPose({id}:{id:ClassId}){
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const hero=ref.current;if(!hero)return;
    let mounted=true;animators.delete(hero);delete hero.dataset.spriteReady;
    // Never show an old class pose or floating bars on character change.
    const sprite=hero.querySelector<HTMLElement>('.hero-sprite');if(sprite){sprite.style.backgroundImage='none';delete sprite.dataset.clip;delete sprite.dataset.frame;}
    const st=stateFor(hero);void preloadHeroMotion(id);
    draw(hero,st,'ready',0);
    void loadSheet(id,'ready')?.promise.then(ok=>{if(ok&&mounted&&hero.dataset.rig===id&&st.lastClip===undefined)draw(hero,st,'ready',0);});
    return ()=>{mounted=false;};
  },[id]);
  return <div ref={ref} className="field-hero" data-rig={id} data-facing="1"><div className="field-model class-model" aria-hidden><div className="ground-cast hero-cast"><span className="hero-cast-sprite"/></div><div className="hero-facing"><span className="hero-sprite"/></div></div></div>;
});
export function faceHero(hero:HTMLElement,direction:1|-1){
  if(hero.dataset.facing!==String(direction)){hero.dataset.facing=String(direction);const facing=hero.querySelector<HTMLElement>('.hero-facing');if(facing)facing.style.transform=direction<0?'scaleX(-1)':'none';hero.querySelector<HTMLElement>('.hero-cast')?.style.setProperty('--face',String(direction));}
}
export function heroBusy(hero:HTMLElement,time=performance.now()){return time<stateFor(hero).attackUntil;}
/** If the last enemy is gone, finish the actual contact pose but discard the
 * otherwise idle aftermath. The next movement frame resumes the run sheet. */
export function releaseHeroAttack(hero:HTMLElement,time=performance.now()){
  const state=stateFor(hero);
  if(state.mode==='attack')state.attackUntil=Math.min(state.attackUntil,Math.max(time,state.attackContact+80));
}
/** Exact approved entry, departure, run, idle and attack sheets; only presentation timing is interpolated. */
export function advanceHeroPose(hero:HTMLElement,time:number,moving:boolean,walking:boolean,approaching:boolean,reduced=false,travelDelta?:number,next?:NextBlow){
  const st=stateFor(hero),cls=st.class;
  if(reduced){draw(hero,st,'ready',0);return;}
  if(st.mode==='attack'&&time<st.attackUntil){
    const p=select(st.sequence,time-st.started);if(p)draw(hero,st,p.clip,p.n);
    return;
  }
  if(st.mode==='attack'){st.mode=moving?'resume':'idle';st.started=time;st.sequence=moving?part('departure',0,11,cls.runFps):[];}
  // Draw the weapon back so the pose is ready exactly as the hit lands.
  if(next&&!moving){
    const {back}=attackPlan(cls,false,next.total),length=duration(back);
    if(next.remaining>length)st.wound=false;
    else if(st.mode!=='windup'&&!st.wound){st.mode='windup';st.wound=true;st.started=time-(length-Math.max(0,next.remaining));st.sequence=back;}
    // Hold it there while the engine takes one more look, then lower it again.
    if(st.mode==='windup'&&time-st.started<duration(st.sequence)+560){
      const p=select(st.sequence,time-st.started);if(p)draw(hero,st,p.clip,p.n);
      st.wasMoving=false;return;
    }
  }
  if(st.mode==='windup'){st.mode='idle';st.started=time;}
  if(moving&&!st.wasMoving&&st.mode!=='resume'){st.mode='start';st.started=time;st.sequence=part('ready',12,17,26);}
  else if(!moving&&st.wasMoving){st.mode=approaching?'entry':'stop';st.started=time;st.sequence=approaching?part('entry',0,11,cls.runFps):part('departure',12,23,cls.runFps);}
  st.wasMoving=moving;
  if(st.mode==='start'||st.mode==='resume'||st.mode==='entry'||st.mode==='stop'){
    if(time-st.started<duration(st.sequence)){const p=select(st.sequence,time-st.started);if(p)draw(hero,st,p.clip,p.n);return;}
    st.mode=moving?'run':'idle';st.started=time;st.runPhase=0;
  }
  if(moving){
    if(st.mode!=='run'){st.mode='run';st.started=time;st.runPhase=0;}
    // World displacement, not an elapsed stopwatch, owns the stride.
    // A blocked or slowed mover therefore never jogs in place; fast fleeing
    // moves the exact authored run poses at the matching physical cadence.
    if(travelDelta!==undefined){
      const delta=Number.isFinite(travelDelta)?Math.max(0,travelDelta):0;
      st.runPhase=(st.runPhase+delta*cls.runFps/HERO_STRIDE_SPEED)%24;
      draw(hero,st,'run',Math.floor(st.runPhase+1e-8)%24);
    }else draw(hero,st,'run',Math.floor((time-st.started)*cls.runFps/(walking?2350:1000))%24);
  }
  else{st.mode='idle';draw(hero,st,'ready',Math.floor(time*7/1000)%12);}
}
export type AttackPoseTiming={contact:number;release:number;first?:number};
/** One attack in two halves. The weapon comes back while the engine's action runs
 * down; the blow falls the moment the engine lands the hit. Both halves together
 * fit the real action time, so a fast build swings faster rather than skipping. */
function attackPlan(cls:ClassMotion,heavy:boolean,actionMs?:number){
  const windup=cls.frames[1],releaseFrame=cls.frames[2];
  const ranged=cls.id==='mage'||cls.id==='ranger',hitFrame=releaseFrame+(ranged?3:cls.id==='shadow'?4:cls.id==='templar'?-1:0);
  // An archer waits at full draw; a fighter waits with the weapon back.
  const strikeFrom=ranged?releaseFrame:windup;
  const back=part('attack',0,strikeFrom-1,cls.fps,cls.holdMs),strike=part('attack',strikeFrom,23,cls.fps,cls.holdMs);
  if(heavy){const hit=strike.find(p=>p.n===hitFrame);if(hit)hit.ms+=76;}
  const rate=actionMs&&actionMs>0?Math.max(.25,Math.min(1,actionMs/(duration(back)+duration(strike)))):1;
  for(const p of [...back,...strike])p.ms*=rate;
  const until=(frame:number)=>duration(strike.filter(p=>p.n<frame));
  const timing:AttackPoseTiming={release:until(releaseFrame),contact:until(hitFrame),first:cls.id==='shadow'?until(releaseFrame):undefined};
  return {back,strike,timing};
}
/** When the blow visibly lands, in ms after the engine's hit. */
export function attackContactMs(id:ClassId,heavy:boolean,actionMs?:number){return attackPlan(classes[id]??classes.warrior,heavy,actionMs).timing.contact;}
export function poseAttack(hero:HTMLElement,dx:number,heavy:boolean,_kind:StrikeKind,actionMs?:number):AttackPoseTiming{
  const st=stateFor(hero);faceHero(hero,dx<0?-1:1);
  const now=performance.now(),{strike,timing}=attackPlan(st.class,heavy,actionMs);
  st.mode='attack';st.started=now;st.sequence=strike;st.attackUntil=now+duration(strike);st.attackContact=now+timing.contact;st.wasMoving=false;st.wound=true;
  return timing;
}
