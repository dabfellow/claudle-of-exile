import { HeroPose, poseAttack, faceHero, type AttackPoseTiming } from './HeroPose';
import { facingDirection } from './fieldTravel';
import { contactMs } from './Strike';
import { effectGems, enemyEffect, skillFamily, weaponEffect } from './skillEffects';
import { castLayer } from './skillCanvas';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { ZoneTerrain } from '../../data/zones';
import { paintTerrain, type TerrainNav } from './fieldTerrain';
import { FieldNavigation, NAV_CHUNK_WIDTH } from './fieldNavigation';
import { placeFieldProps, type FieldProp } from './fieldProps';
import { drawFieldProp, propSpriteSize } from './fieldPropArt';
import { detailGround, GROUND_DETAIL } from './terrainDetail';
export const landscapeNavigation = new WeakMap<HTMLElement, FieldNavigation>();
import { fieldAudio } from './fieldAudio';
import { battlefield } from './battlefields';
import { CELLS } from '../../engine/battlefield';
import { itemName } from '../../engine/items';
import type { GameState, MonsterInstance } from '../../engine/types';
import { game, useGameEvent } from '../../game';
import { EnemyMotion } from './EnemyMotion';
import './field-scene.css';

// Fan each engine ring around an isometric ellipse, keeping adjacent gates in order.
const points = CELLS.map((cell, i) => {
  const ring = cell.ring;
  const count = 3 * ring + 1;
  const angle = ((i - CELLS.findIndex(p => p.ring === ring) + .5) / count) * Math.PI * 2;
  const r = .31 + (ring - 1) * .195;
  return { x: 50 - Math.sin(angle) * r * 45, y: 49 + Math.cos(angle) * r * 35 };
});
export function position(cell?: number) {
  const { x, y } = points[cell ?? -1] ?? { x: 50, y: 49 };
  return { left: x + '%', top: y + '%' };
}

export const Landscape = memo(function Landscape({ id, terrain }: { id:string; terrain?: ZoneTerrain }) {
  const scene = battlefield(id,terrain);
  const [kind] = scene;
  const track=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const strip=track.current!,field=strip.closest<HTMLElement>('.field-scene')!;
    const seed=Array.from(id).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,5381)%100000,sound=fieldAudio(kind);
    const nav=new FieldNavigation();landscapeNavigation.set(field,nav);
    const tiles=new Map<number,HTMLCanvasElement>(),scenery=new Map<number,HTMLCanvasElement[]>();
    const actors=field.querySelector<HTMLElement>('.battle-actors');
    const putProps=(index:number,props:FieldProp[])=>{
      if(!actors||closed)return;
      for(const sprite of scenery.get(index)??[])sprite.remove();
      const nodes:HTMLCanvasElement[]=[];
      for(const prop of props){
        const sprite=document.createElement('canvas'),{width,height,anchorX,anchorY}=propSpriteSize(prop);
        sprite.width=width;sprite.height=height;drawFieldProp(sprite,prop,scene);
        sprite.className='field-prop';sprite.setAttribute('aria-hidden','true');
        const worldX=index*NAV_CHUNK_WIDTH+prop.x;
        const units=(n:number)=>`calc(var(--wu,1px) * ${n})`;
        sprite.style.left=units(worldX-anchorX);sprite.style.top=units(prop.y-anchorY);
        sprite.style.width=units(width);sprite.style.height=units(height);sprite.style.zIndex=String(Math.round(prop.y));
        sprite.dataset.propId=prop.id;sprite.dataset.propKind=prop.kind;sprite.dataset.worldX=String(worldX);sprite.dataset.worldY=String(prop.y);
        sprite.dataset.blocking=String(prop.blocking);sprite.dataset.footprint=String(prop.footprint);sprite.dataset.chunk=String(index);
        actors.append(sprite);nodes.push(sprite);
      }
      scenery.set(index,nodes);
    };
    let worker:Worker|null=null,closed=false,cameraChunk=0;
    let retained=new Set<number>();
    try{
      if(typeof OffscreenCanvas!=='undefined'){
        worker=new Worker(new URL('./terrainWorker.ts',import.meta.url),{type:'module'});
        worker.onmessage=({data}:{data:{index:number;image:ImageBitmap;nav?:TerrainNav;props?:FieldProp[]}})=>{
          const canvas=tiles.get(data.index);
          if(canvas&&!closed){canvas.getContext('2d')?.drawImage(data.image,0,0);if(data.nav){putProps(data.index,data.props??[]);nav.setChunk(data.index,data.nav);canvas.dataset.ready='true';}}
          data.image.close();
        };
      }
    }catch{worker=null;}
    const ensure=(index:number)=>{
      if(tiles.has(index))return;
      const canvas=document.createElement('canvas');canvas.width=1200*GROUND_DETAIL;canvas.height=640*GROUND_DETAIL;
      canvas.className='terrain-plane roaming-terrain';
      canvas.style.left=index*100+'%';canvas.dataset.chunk=String(index);
      strip.append(canvas);tiles.set(index,canvas);
      if(worker)worker.postMessage({index,scene,seed});
      else setTimeout(()=>{
        if(closed||!tiles.has(index))return;
        const make=(w:number,h:number)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
        const ground=make(1200,640),wash=make(1200,640);
        const mask=paintTerrain(ground,wash,scene,seed,index*1200);ground.getContext('2d')?.drawImage(wash,0,0);detailGround(canvas,ground,make);if(mask){const props=placeFieldProps(scene,seed,index,mask);putProps(index,props);nav.setChunk(index,mask);canvas.dataset.ready='true';}
      },0);
    };
    const prefetch=(index:number)=>{
      cameraChunk=index;
      for(const i of [index,index+1,index-1,index+2,index-2,...retained])ensure(i);
      for(const [i,tile] of tiles)if(Math.abs(i-index)>3&&!retained.has(i)){tile.remove();tiles.delete(i);for(const sprite of scenery.get(i)??[])sprite.remove();scenery.delete(i);nav.removeChunk(i);}
    };
    // A real occupied world tile remains generated even if the camera moves
    // on. Actors don't disappear and get rerolled at a new camera-relative gate.
    const onRetain=(e:Event)=>{retained=new Set((e as CustomEvent<number[]>).detail.filter(Number.isInteger));prefetch(cameraChunk);};
    const onCamera=(e:Event)=>prefetch((e as CustomEvent<number>).detail);
    strip.addEventListener('worldchunk',onCamera);strip.addEventListener('worldretain',onRetain);prefetch(0);
    let last = -Infinity;
    const touch = (event:PointerEvent) => {
      if(event.button!==0||performance.now()-last<320||
        (event.target as Element).closest('button,.bf-unit,.field-player,.field-drop'))return;
      last=performance.now();
      sound.tap();
      if(matchMedia('(prefers-reduced-motion:reduce)').matches||!!game.state.settings.reducedMotion)return;
      const ripple=document.createElement('i');
      ripple.className='field-ripple';
      ripple.style.left=event.clientX-field.getBoundingClientRect().left+'px';
      ripple.style.top=event.clientY-field.getBoundingClientRect().top+'px';
      field.querySelector('.landscape')?.append(ripple);
      ripple.addEventListener('animationend',()=>ripple.remove(),{once:true});
    };
    field.addEventListener('pointerdown',touch);
    return ()=>{closed=true;nav.clear();landscapeNavigation.delete(field);worker?.terminate();strip.removeEventListener('worldchunk',onCamera);strip.removeEventListener('worldretain',onRetain);field.removeEventListener('pointerdown',touch);sound.dispose();for(const tile of tiles.values())tile.remove();for(const nodes of scenery.values())for(const sprite of nodes)sprite.remove();};
  }, [id,kind,scene]);
  return <div className={'landscape '+kind} aria-hidden>
    <div className="world-strip" ref={track} />
    {['fen','kiln','rift','laboratory','cavern'].includes(kind) && Array.from({length:14},(_,i) =>
      <i key={i} className="mote" style={{left:((i*37)%96+2)+'%', top:((i*53)%80+12)+'%',animationDelay:-i*1.37+'s'}}/>)}
  </div>;
});

export function Hero({ s }: { s: GameState }) {
  return <HeroPose id={s.character.classId}/>;
}

// Separate weapon, mantle and body geometry so attacks can swing independently.
function Knight({mage=false,bow=false,enemy=false,boss=false}: {mage?:boolean;bow?:boolean;enemy?:boolean;boss?:boolean}) {
  return <svg aria-hidden viewBox="0 0 80 96" className="field-model">
    <ellipse cx="37" cy="87" rx="31" ry="7" fill="#120e1d" opacity=".44"/>
    <path fill="#100f1b" d="M28 34 3 83 14 80 12 89 36 79 61 88 51 36Z"/>
    <path fill="currentColor" d="M29 32 9 82 22 72 16 86 42 63 57 81 50 31Z"/>
    <path fill="#131421" d="M28 56 20 84 15 89 30 89 36 68 42 89 56 89 50 82 45 56Z"/>
    <path fill="#3b3c4c" d="M25 68 33 67 26 84 21 84ZM40 68 48 68 50 84 46 84Z"/>
    <path fill="#222335" d="M20 32 35 25 52 31 48 52 55 76 39 70 35 77 20 73 25 51Z"/>
    <path fill="currentColor" d="M22 33 36 42 52 31 45 49 33 58 27 50ZM28 54 34 57 23 72ZM40 57 46 55 51 72Z"/>
    <path fill="#171622" d="M20 32 11 55 18 63 29 36ZM49 32 51 53 64 55 64 46 58 45 55 35Z"/>
    <path fill="#9f8769" d="M16 46 22 50 19 57 12 53ZM51 46 60 46 58 54 51 52ZM25 51 46 51 46 55 25 55Z"/>
    <path fill="#636479" d="M12 40 18 30 28 28 34 39 23 38ZM42 30 52 28 60 38 48 36 40 40Z"/>
    <path fill="#eed29b" d="M12 40 17 30 28 27 30 30 19 32ZM43 29 52 27 60 37 51 31ZM31 52 36 48 40 53 36 58Z"/>
    <path fill="#181927" d="M21 28 24 12 34 4 46 12 50 28 36 40Z"/>
    <path fill="currentColor" d="M20 30 23 12 34 3 46 10 50 28 36 17Z"/>
    <path fill="#fff" opacity=".45" d="M20 30 23 12 34 3 28 13Z"/>
    <path fill="#080810" d="M26 26 35 16 45 25 37 35Z"/>
    <path className="eye-light" fill={enemy?'#ff8044':'#a6ffff'} d="M28 23 35 25 34 28 30 27ZM38 25 44 23 41 27 38 28Z"/>
    {boss && <path fill="#dcb475" d="M27 19 11 13 5 0 7 19 25 28ZM42 18 57 13 63 0 61 19 46 28Z"/>}
    <g className="held">
      {mage ? <>
        <path fill="#382424" d="M59 84 62 21 54 9 64 16 74 8 66 24 62 84Z"/>
        <path fill="#e4bf77" d="M61 24 66 25 65 31 61 29ZM54 9 62 17 73 8 66 22 61 22Z"/>
        <path className="eye-light" fill="#a4ffff" d="M59 10 64 1 69 10 64 16Z"/>
      </> : bow ? <>
        <path fill="none" stroke="#e7ba75" strokeWidth="3" d="M55 13Q83 48 55 83"/>
        <path fill="none" stroke="#fff7" d="M55 13V83"/>
      </> : <>
        <path fill="#bf9557" d="M57 59 64 34 68 35 61 60ZM52 33 78 40 76 44 52 37Z"/>
        <path fill="#dce9f4" d="M61 35 76 1 69 37Z"/><path fill="#64758a" d="M66 36 76 1 70 37Z"/>
      </>}
    </g>
  </svg>;
}
export function Creature({m,approaching=false}:{m?:MonsterInstance;approaching?:boolean}) {
  if (!m) return <div className="creature ally-sprite" style={{color:'#68dbea'}}><Knight /></div>;
  return <div className="creature">
    <div className="field-model"><EnemyMotion monster={m} approaching={approaching}/> </div>
  </div>;
}

type Effect = { id: number; cell: number; label: string; rarity: string; targetPoint?:number[] };
/** Leave the fallen on the field just long enough for the blow to reach them. */
function fall(unit:HTMLElement,layer:HTMLElement,away:number,delay:number){
  const ghost=unit.cloneNode(true) as HTMLElement;
  for(const key of ['fighter','incoming','cell'])delete ghost.dataset[key];
  ghost.querySelectorAll('.bf-token-head,.bar,.bf-pips,.bf-approach,.floaters').forEach(n=>n.remove());
  ghost.querySelector('.bf-token')?.classList.remove('targeted','locked','casting');
  ghost.classList.add('fallen');layer.append(ghost);
  const body=ghost.querySelector<HTMLElement>('.creature')??ghost;
  body.animate([
    {opacity:1,translate:'0 0',rotate:'0deg'},
    {opacity:1,translate:away*14+'% 0',rotate:away*9+'deg',offset:.3},
    {opacity:0,translate:away*20+'% 6%',rotate:away*16+'deg'}
  ],{duration:420,delay,easing:'ease-out',fill:'both'}).finished.then(()=>ghost.remove(),()=>ghost.remove());
}
export function FieldEffects() {
  const canvas=useRef<HTMLCanvasElement>(null);
  const floor=useRef<HTMLCanvasElement>(null);
  const layer=useRef<ReturnType<typeof castLayer>>();
  useLayoutEffect(()=>{
    const current=layer.current=castLayer(canvas.current!,floor.current!);
    return ()=>current.stop();
  },[]);
  const [effects, setEffects] = useState<Effect[]>([]);
  const last = useRef<number>();
  const lastPoint=useRef<number[]>();
  const anchor=useRef<HTMLSpanElement>(null);
  const gesture=useRef(-Infinity),contactAt=useRef(-Infinity),fallen=useRef<HTMLSpanElement>(null);
  const serial = useRef(0);
  useGameEvent(e => {
    const c = game.state.combat;
    if (!c) return;
    const show = (effect: Omit<Effect, 'id'>) => {
      const id = ++serial.current;
      setEffects(list => [...list.slice(-23), { ...effect, id }]);
      setTimeout(() => setEffects(list => list.filter(x => x.id !== id)), 2050);
    };
    if (e.t === 'kill'){last.current=e.cell;const cell=anchor.current?.parentElement?.querySelector<HTMLElement>(`[data-field-cell="${e.cell}"]`);lastPoint.current=cell?.dataset.visualX?[Number(cell.dataset.visualX)*10,Number(cell.dataset.visualY)*5]:undefined;
      const field=anchor.current?.parentElement;
      const unit=field?.querySelector<HTMLElement>(`[data-fighter="${e.monsterUid}"][data-positioned]`),layer=fallen.current;
      if(unit&&layer&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&!game.state.settings.reducedMotion){
        const away=Number(unit.dataset.worldX)<Number(field?.querySelector<HTMLElement>('.field-player')?.dataset.worldX)?-1:1;
        fall(unit,layer,away,Math.max(0,Number(unit.dataset.contactAt??contactAt.current)-performance.now()));
      }
    }
    if (e.t === 'loot' && e.item && !e.hidden && !e.salvaged) {
      show({ cell:last.current ?? -1, label:itemName(e.item), rarity:e.item.rarity,targetPoint:lastPoint.current });
    }
    if(e.t==='hit'&&!e.dot&&e.target!=='monster'){
      const source=e.target==='player'?e.monsterUid:e.attackerUid;
      const actor=source==null?null:anchor.current?.parentElement?.querySelector<HTMLElement>(`[data-fighter="${source}"],[data-incoming="${source}"]`);
      if(actor)actor.dataset.strikeTime=String(performance.now());
    }
    const field=anchor.current?.parentElement;
    const arena=field?.closest<HTMLElement>('.field-scene');
    const unitSize=parseFloat(arena?.style.getPropertyValue('--wu')??'')||1;
    const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches||!!game.state.settings.reducedMotion;
    function point(selector:string){
      const rect=field?.getBoundingClientRect(),box=field?.querySelector(selector)?.getBoundingClientRect();
      if(rect?.width&&rect.height&&box?.width)return [(box.left+box.width/2-rect.left)*1000/rect.width,(box.top+box.height/2-rect.top)*500/rect.height];
    }
    if((e.t==='skill'||e.t==='area')&&!reduced()){
      const gem=effectGems.get(e.gemId),family=skillFamily.get(e.gemId);
      if(!gem||!family)return;
      if(e.t==='area'&&family==='curse'){
        for(const m of c.monsters)if(e.cells.includes(m.cell)){
          const to=point('[data-fighter="'+m.uid+'"]');
          if(to)layer.current?.play({id:gem.id,family,color:gem.color,to,from:to,unit:unitSize,delay:100});
        }
      }else if(e.t==='skill'&&family!=='curse'&&(!gem.tags.includes('hit')||gem.role==='summon'||gem.role==='guard')){
        const to=point('.field-hero');
        if(to)layer.current?.play({id:gem.id,family:gem.role==='summon'?'summon':gem.id==='eye_of_the_storm'?'ward':family,
          color:gem.color,to,from:to,unit:unitSize,delay:90});
      }
    }
    if(e.t==='hit'&&!e.dot&&e.target==='minion'&&e.attackerUid!=null&&!reduced()){
      const m=c.monsters.find(x=>x.uid===e.attackerUid);
      const from=point('[data-fighter="'+e.attackerUid+'"]'),to=point('[data-ally="'+e.monsterUid+'"]');
      if(m&&from&&to)layer.current?.play({...enemyEffect(m,e.dmgType),from,to,unit:unitSize,hostile:true,delay:m.attackKind==='spell'?210:90});
    }
    if (e.t === 'hit' && !e.dot && e.target !== 'minion') {
      const unit = c.monsters.find(m => m.uid === e.monsterUid);
      const cell=e.hitCell??unit?.cell;
      if(cell===undefined)return;
      const incoming=e.target==='player';
      const gem=e.gemId?effectGems.get(e.gemId):undefined;
      const family=gem&&skillFamily.get(gem.id);
      const enemy=incoming&&unit?enemyEffect(unit,e.dmgType,e.enemyCast):undefined;
      const rangedEnemy=enemy&&(unit?.attackKind==='spell'||!!e.enemyCast||['arrow','dart','rain','wave','lightning'].includes(enemy.family));
      const kind=incoming?(rangedEnemy?'spell':'claw'):e.riposte?'riposte':e.strike??(gem?.tags.includes('spell')?'spell':gem?.tags.includes('projectile')?'bow':'impact');

      const heavy=!incoming && !!(e.heavyHit || e.crit || e.mega);
      const element=e.element??e.dmgType;
      const quiet=reduced();
      const target=field?.querySelector(incoming?'.class-model':`[data-fighter="${e.monsterUid}"] .enemy-icon`);
      const raw=position(cell),cellNode=field?.querySelector<HTMLElement>(`[data-field-cell="${cell}"]`);
      const p=cellNode?.dataset.visualX?{left:cellNode.dataset.visualX+'%',top:cellNode.dataset.visualY+'%'}:raw;
      const hero=field?.querySelector<HTMLElement>('.field-hero');
      const fighter=field?.querySelector<HTMLElement>('[data-fighter="'+e.monsterUid+'"]');
      // Combat remains engine-authoritative; suppress impossible visual strikes
      // while a real actor is still offscreen or traversing obstructed terrain.
      const player=field?.querySelector<HTMLElement>('.field-player');
      if(arena?.dataset.navigation==='true'){
        if(!player?.dataset.positioned||!fighter?.dataset.positioned)return;
        const from={x:Number(player.dataset.worldX),y:Number(player.dataset.worldY)},to={x:Number(fighter.dataset.worldX),y:Number(fighter.dataset.worldY)};
        const ranged=e.allyUid!=null||gem?.tags.includes('area')||gem?.tags.includes('projectile')||['staff','bow','wand','spell','riposte'].includes(kind);
        const nav=landscapeNavigation.get(arena);
        if(!ranged&&(!nav?.segmentWalkable(from,to)||Math.hypot(to.x-from.x,to.y-from.y)>160))return;
      }
      const rect=field?.getBoundingClientRect(), hr=hero?.getBoundingClientRect(), fr=fighter?.getBoundingClientRect();
      const heroPoint=rect&&hr&&rect.width&&rect.height?[(hr.left+hr.width/2-rect.left)/rect.width*1000,(hr.top+hr.height/2-rect.top)/rect.height*500]:[500,245];
      const targetPoint=rect&&fr&&rect.width&&rect.height?[(fr.left+fr.width/2-rect.left)/rect.width*1000,(fr.top+fr.height/2-rect.top)/rect.height*500]:[parseFloat(p.left)*10,parseFloat(p.top)*5];
      const dx=(targetPoint[0]-heroPoint[0])/10,dy=(targetPoint[1]-heroPoint[1])/5;
      const now=performance.now();
      // One swing at a time: never spin round for a second victim mid-blow.
      const primary=!incoming&&!e.riposte&&e.allyUid==null&&(!!e.strike||!!e.evaded||!!e.blocked)&&(c.targetUid==null||c.targetUid===e.monsterUid)&&now>Math.max(gesture.current+140,contactAt.current+90);
      const direction=facingDirection(heroPoint[0],targetPoint[0],hero?.dataset.facing==='-1'?-1:1);
      if(primary&&hero)faceHero(hero,direction);
      // A miss is still a swing; only the impact is left out.
      let timing:AttackPoseTiming|undefined;
      const melee=!['bow','staff','wand','spell'].includes(kind)&&!['ranger','mage'].includes(hero?.dataset.rig??'');
      if(primary&&hero){
        gesture.current=now;timing=poseAttack(hero,direction,heavy,kind,c.actionTotal);contactAt.current=now+timing.contact;
        if(!quiet&&field){
          // Put the body behind it: step into a melee blow, rock back from a shot.
          const vx=dx/100*field.clientWidth,vy=dy/100*field.clientHeight,gap=Math.hypot(vx,vy)||1,push=melee?Math.min(gap*.24,hero.offsetWidth*(heavy?.3:.22)):-hero.offsetWidth*.05;
          const at=`${(vx/gap*push).toFixed(1)}px ${(vy/gap*push).toFixed(1)}px`,length=timing.contact+(heavy?330:260);
          for(const layer of hero.querySelectorAll('.hero-facing,.hero-cast'))layer.animate([
            {translate:'0px 0px',easing:'cubic-bezier(.5,0,.9,.6)'},
            {translate:at,offset:timing.contact/length},{translate:at,offset:Math.min(.95,(timing.contact+70)/length),easing:'ease-in-out'},
            {translate:'0px 0px'}
          ],{id:'lunge',duration:length});
        }
      }
      if(quiet)return;
      // Anyone else caught by the same swing reacts in the same instant.
      const delay=e.allyUid!=null?150:timing?.contact??(!incoming&&!e.riposte&&e.strike&&contactAt.current>=now?contactAt.current-now:contactMs(kind,element,heavy,incoming));
      const skill=enemy??(gem&&family&&family!=='weapon'&&!e.riposte?{family,id:gem.id,color:gem.color}:weaponEffect(kind,element,hero?.dataset.rig));
      // Project the original class release point to the effect viewBox.
      let source:number[]|undefined;
      if(!incoming && hero && field?.clientWidth && field.clientHeight && ['bow','staff','wand','spell'].includes(kind)){
        const mage=hero.dataset.rig==='mage';
        if(mage || hero.dataset.rig==='ranger'){
          // Projected distances from the hero centre in units of model width.
          const [x,y]=mage ? (heavy?[.643,.477]:[.598,.515]) : (heavy?[.468,.222]:[.459,.239]);
          const width=hero.offsetWidth;
          source=[heroPoint[0]+direction*width*x*1000/field.clientWidth,
            heroPoint[1]-width*y*500/field.clientHeight];
        }
      }
      const ally=e.allyUid!=null?point('[data-ally="'+e.allyUid+'"]'):undefined;
      const launch=['arrow','dart','spear','flame','lightning','void'].includes(skill.family)?source:undefined;
      const from=incoming?targetPoint:ally??launch??heroPoint,to=incoming?heroPoint:targetPoint;
      const body=incoming?hr:fr,feet=body?body.height*.37/unitSize:undefined;
      layer.current?.play({...skill,from,to,unit:unitSize,delay,heavy:heavy||!!e.enemyCast,hostile:incoming,
        missed:e.evaded,blocked:e.blocked,floor:feet});
      if(e.blocked || e.evaded || e.amount<=0)return;
      if(fighter&&!incoming)fighter.dataset.contactAt=String(now+delay);
      if(kind==='claw'&&fr&&hr){
        const x=hr.left+hr.width/2-fr.left-fr.width/2,y=hr.top+hr.height/2-fr.top-fr.height/2;
        const amount=Math.min(.16,fr.width*.2/Math.max(1,Math.hypot(x,y)));
        fighter?.querySelector('.motion-enemy')?.animate([
          {translate:'0 0'},{translate:`${x*amount}px ${y*amount}px`,offset:.24},{translate:'0 0'}
        ],{duration:250});
      }
      if(timing?.first!==undefined&&timing.first!==timing.contact)
        layer.current?.play({...weaponEffect('impact',element),from:heroPoint,to:targetPoint,unit:unitSize,delay:timing.first,floor:feet});
      const force=(incoming?-1:1)*(heavy?7:3)/Math.max(1,Math.hypot(dx,dy));
      // Keep the contact pose for a few frames. Only the struck sprite moves.
      if(target && !target.getAnimations().some(a=>a.id==='hit-reaction')){
        const recoil=`${dx*force}px ${dy*force}px`;
        const tint=getComputedStyle(target).filter;
        const bright=(tint==='none'?'':tint+' ')+'brightness(1.75) saturate(.8)';
        target.animate([
          {filter:bright,translate:'0px 0px'},
          {filter:bright,translate:'0px 0px',offset:.16},
          {filter:tint,translate:recoil,offset:.36},
          {filter:tint,translate:recoil,offset:.46},
          {filter:tint,translate:'0px 0px'}
        ],{id:'hit-reaction',duration:heavy?330:205,delay});
      }
      // Shake the ground and everything standing on it as one picture.
      if(timing&&heavy)for(const layer of [field,arena?.querySelector('.world-strip')])layer?.animate([
        {translate:'0px 0px'},{translate:'2px -1px'},{translate:'-2px 1px'},{translate:'1px 0px'},{translate:'0px 0px'}
      ],{duration:145,delay});
    }
  });
  return <><span hidden ref={anchor}/><canvas ref={floor} className="skill-effects on-ground" aria-hidden/><canvas ref={canvas} className="skill-effects" aria-hidden/><span className="field-fallen" ref={fallen}/>{effects.map(e => {
    const end = e.targetPoint?{left:e.targetPoint[0]/10+'%',top:e.targetPoint[1]/5+'%'}:position(e.cell);
    return <span key={e.id} className={'field-drop rarity-' + e.rarity} style={end}>{e.rarity} · {e.label}</span>;
  })}</>;
}
