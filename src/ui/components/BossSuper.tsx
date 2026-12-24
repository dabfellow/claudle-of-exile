import { useLayoutEffect, useRef } from 'react';
import { game } from '../../game';
import type { MonsterInstance } from '../../engine/types';
import { isGiant } from './EnemyMotion';

const sheets=import.meta.glob('../../assets/boss-super/*.webp',{eager:true,import:'default',query:'?url'}) as Record<string,string>;
export const superSheet=(id:string,clip:'build'|'blow')=>sheets[`../../assets/boss-super/${id}-${clip}.webp`];

/** The set piece is drawn this many world units wide, around the hero's feet. */
const SPREAD=580;
/** The light spills past the arena's edge, so a shaken floor never shows a gap. */
const EDGE=16;
/** Where the hero's feet are in a drawn frame, as a share of its height. */
const FEET=199/256;
/** The build plays over the end of the wind-up, and quickens as the blow falls. */
const BUILD_MS=2500,DROP_MS=720,BLOW_MS=1800;

type Scene='fault'|'toll'|'flood'|'sun'|'moon'|'blades'|'mirror'|'plan'|'void';
type Theme={scene:Scene;dark:string;hot:string;glow:string;scrap:string};
/** Colours are bare r,g,b so each layer can choose its own strength. */
export const SUPERS:Record<string,Theme>={
 boss_ossuar:{scene:'fault',dark:'26,12,6',hot:'255,214,140',glow:'255,106,26',scrap:'120,108,96'},
 boss_mother_vael:{scene:'toll',dark:'22,17,6',hot:'255,246,206',glow:'255,204,84',scrap:'214,178,96'},
 boss_undertow:{scene:'flood',dark:'2,18,28',hot:'222,250,250',glow:'64,186,204',scrap:'190,232,236'},
 boss_twin_regents:{scene:'sun',dark:'40,12,2',hot:'255,240,186',glow:'255,146,32',scrap:'255,190,84'},
 boss_regent_luna:{scene:'moon',dark:'8,12,40',hot:'240,250,255',glow:'124,178,255',scrap:'206,232,255'},
 boss_crownless:{scene:'blades',dark:'16,8,30',hot:'244,230,255',glow:'168,118,255',scrap:'226,186,96'},
 boss_first_exile:{scene:'mirror',dark:'28,6,20',hot:'255,236,248',glow:'255,104,184',scrap:'200,214,236'},
 boss_architect_ruin:{scene:'plan',dark:'4,16,30',hot:'232,250,255',glow:'104,204,255',scrap:'178,164,140'},
 boss_void_sovereign:{scene:'void',dark:'4,0,12',hot:'246,232,255',glow:'146,84,255',scrap:'70,48,120'},
};

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const u=clamp(v);return u*u*(3-2*u);};
/** The same scatter every time, so nothing flickers between frames. */
const pick=(n:number)=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x);};
/** 0..23 through the build, given how much of the wind-up is left. */
export function buildFrame(remain:number,total:number){
 const span=Math.min(BUILD_MS,total*.92),lead=Math.max(1,span-DROP_MS);
 if(remain>=span)return -1;
 return Math.min(23,Math.floor(remain>DROP_MS?12*(1-(remain-DROP_MS)/lead):12+12*(1-remain/DROP_MS)));
}
/** 0..23 through the blow, slowing as the dust settles. */
export function blowFrame(since:number){return since<640?Math.floor(since/640*12):Math.min(23,12+Math.floor((since-640)/(BLOW_MS-640)*12));}

type P={x:number;y:number};
type Paint={g:CanvasRenderingContext2D;w:number;h:number;u:number;hero:P;boss:P;t:Theme;charge:number;blow:number;now:number};

function radial({g,w,h}:Paint,at:P,r:number,rgb:string,alpha:number,squash=1){
 if(alpha<=.003||r<=1)return;
 g.save();g.translate(at.x,at.y);g.scale(1,squash);
 const f=g.createRadialGradient(0,0,0,0,0,r);f.addColorStop(0,`rgba(${rgb},${alpha})`);f.addColorStop(.45,`rgba(${rgb},${alpha*.4})`);f.addColorStop(1,`rgba(${rgb},0)`);
 g.fillStyle=f;g.fillRect(-Math.min(r,w*2),-Math.min(r,h*4),Math.min(r,w*2)*2,Math.min(r,h*4)*2);g.restore();
}
/** One drawn twice: a wide soft pass for the light, a thin hot one for the core. */
function lit(g:CanvasRenderingContext2D,t:Theme,width:number,alpha:number,path:()=>void){
 if(alpha<=.004)return;
 g.lineCap='round';g.lineJoin='round';
 for(const [k,rgb,a] of [[4.2,t.glow,.22],[1.9,t.glow,.55],[.7,t.hot,.95]] as const){g.lineWidth=Math.max(.6,width*k);g.strokeStyle=`rgba(${rgb},${a*alpha})`;g.beginPath();path();g.stroke();}
}
function crackPath(g:CanvasRenderingContext2D,from:P,angle:number,length:number,seed:number,squash:number,reach:number){
 let x=from.x,y=from.y,a=angle;g.moveTo(x,y);
 for(let i=0;i<14;i++){
  const part=clamp(reach*14-i);if(!part)break;
  a+=(pick(seed+i*3.1)-.5)*1.1;a+=(angle-a)*.45;const l=length/14*part;
  x+=Math.cos(a)*l;y+=Math.sin(a)*l*squash;g.lineTo(x,y);
  if(i%4===2&&part===1){const b=a+(pick(seed+i)>.5?.8:-.8);g.lineTo(x+Math.cos(b)*l*1.8,y+Math.sin(b)*l*1.8*squash);g.moveTo(x,y);}
 }
}

/** Under the fighters: the arena goes dark and the floor itself takes part. */
function paintFloor(p:Paint){
 const {g,w,h,u,hero,t,charge,blow,now}=p,on=blow>=0?1-smooth((blow-.55)/.45):smooth(charge*1.6),run=blow>=0?1:smooth((charge-.35)/.65);
 g.fillStyle=`rgba(${t.dark},${.7*on})`;g.fillRect(0,0,w,h);
 g.globalCompositeOperation='lighter';
 const pulse=.8+.2*Math.sin(now/90);
 radial(p,hero,u*(180+260*run),t.glow,(blow>=0?.75*(1-blow):.42*run*pulse),.46);
 const far=Math.max(w,h)*.75;
 if(t.scene==='fault'||t.scene==='blades'||t.scene==='mirror'||t.scene==='sun'){
  const n=t.scene==='mirror'?15:11;
  for(let i=0;i<n;i++)lit(g,t,u*(t.scene==='mirror'?1.6:3.4),on*(blow>=0?1:.35+.6*run)*pulse,()=>crackPath(g,hero,i*Math.PI*2/n+.3,far*(.65+.5*pick(i)),i*17+3,.5,blow>=0?1:run*.55));
 }else if(t.scene==='plan'){
  // The whole floor is ruled like a drawing, outwards from the mark.
  g.lineWidth=1.2;const s=u*46,ext=far*1.25*run;
  for(let i=-24;i<=24;i++){const o=i*s;if(Math.abs(o)>ext)continue;const c=Math.sqrt(Math.max(0,ext*ext-o*o)),a=on*(i%4?.24:.62);
   g.strokeStyle=`rgba(${t.glow},${a})`;g.beginPath();g.moveTo(hero.x+o-c*.35,hero.y-c*.5);g.lineTo(hero.x+o+c*.35,hero.y+c*.5);g.moveTo(hero.x-c+o*.35,hero.y+o*.5);g.lineTo(hero.x+c+o*.35,hero.y+o*.5);g.stroke();}
 }else if(t.scene==='void'||t.scene==='flood'){
  const dir=blow>=0?-1:1;
  for(let i=0;i<9;i++)lit(g,t,u*2.6,on*.7*run,()=>{for(let k=0;k<=26;k++){const v=k/26,a=i*Math.PI*2/9+v*3.4*dir+now/(t.scene==='void'?420:760),r=far*(1.05-v)*(blow>=0?.4+blow:1),x=hero.x+Math.cos(a)*r,y=hero.y+Math.sin(a)*r*.48;k?g.lineTo(x,y):g.moveTo(x,y);}});
 }else for(let i=0;i<5;i++){
  const v=((now/1500+i/5)%1),r=far*(blow>=0?v:1-v);lit(g,t,u*2.4,on*run*.75*Math.sin(Math.PI*v),()=>g.ellipse(hero.x,hero.y,r,r*.48,0,0,Math.PI*2));
 }
 g.globalCompositeOperation='source-over';
}

/** Over the fighters: power drawn in, then everything thrown back out. */
function paintSky(p:Paint,bright:boolean){
 const {g,w,h,u,hero,boss,t,charge,blow,now}=p,far=Math.hypot(w,h);
 g.globalCompositeOperation='lighter';
 if(blow<0){
  const k=smooth(charge*1.5);
  // Light pulled in from every corner of the arena.
  for(let i=0;i<46;i++){
   const v=(now/(900-380*charge)+pick(i))%1,a=pick(i+50)*Math.PI*2,r=(1-v*v)*far*.55*(.5+.6*pick(i+90)),x=boss.x+Math.cos(a+v)*r,y=boss.y+Math.sin(a+v)*r*.72,q=1-Math.min(1,v+.09),r2=(1-(1-q)*(1-q))*far*.55*(.5+.6*pick(i+90));
   const al=k*Math.sin(Math.PI*v);g.strokeStyle=`rgba(${i%3?t.glow:t.hot},${al*.8})`;g.lineWidth=u*(.8+2.2*pick(i+7));g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(boss.x+Math.cos(a+v+.08)*r2,boss.y+Math.sin(a+v+.08)*r2*.72);g.stroke();
  }
  radial(p,boss,u*(90+110*charge)*(1+.08*Math.sin(now/60)),t.glow,.42*k);
  if(t.scene==='sun'||t.scene==='moon'||t.scene==='toll')for(let i=0;i<7;i++){
   // Shafts standing down from the sky onto the mark.
   const x=hero.x+(pick(i)-.5)*w*.5*(1-charge*.75),s=u*(14+26*pick(i+4)),a=.2*k*(.6+.4*Math.sin(now/240+i*2)),f=g.createLinearGradient(0,0,0,hero.y);f.addColorStop(0,`rgba(${t.hot},${a})`);f.addColorStop(1,`rgba(${t.glow},${a*.25})`);
   g.fillStyle=f;g.beginPath();g.moveTo(x-s*.5,0);g.lineTo(x+s*.5,0);g.lineTo(hero.x+(x-hero.x)*.4+s*1.3,hero.y);g.lineTo(hero.x+(x-hero.x)*.4-s*1.3,hero.y);g.fill();
  }
 }else{
  const fade=1-blow,early=clamp(1-blow/.16);
  if(bright){g.fillStyle=`rgba(${t.hot},${.26*early*early})`;g.fillRect(0,0,w,h);}
  radial(p,{x:hero.x,y:hero.y-u*30},far*(.25+.5*blow),t.glow,.7*fade*fade);
  for(let i=0;i<4;i++){const v=clamp((blow-i*.055)/.5);if(v>0&&v<1)lit(g,t,u*(9-i*1.6)*(1-v)+.5,(1-v)*.95,()=>g.ellipse(hero.x,hero.y,far*.62*(1-(1-v)**2.2),far*.62*(1-(1-v)**2.2)*.46,0,0,Math.PI*2));}
  // Spears of light, thrown hard and gone at once.
  const spear=clamp(1-blow/.34);
  if(spear)for(let i=0;i<22;i++){const a=i*Math.PI*2/22+pick(i)*.25,r0=far*.06+far*.35*(1-spear),r1=r0+far*(.12+.3*pick(i+30))*spear,s=u*(3+9*pick(i+60))*spear;
   g.fillStyle=`rgba(${i%2?t.glow:t.hot},${.62*spear})`;g.beginPath();g.moveTo(hero.x+Math.cos(a)*r0-Math.sin(a)*s,hero.y+(Math.sin(a)*r0+Math.cos(a)*s)*.7);g.lineTo(hero.x+Math.cos(a)*r1,hero.y+Math.sin(a)*r1*.7);g.lineTo(hero.x+Math.cos(a)*r0+Math.sin(a)*s,hero.y+(Math.sin(a)*r0-Math.cos(a)*s)*.7);g.fill();}
  if(t.scene==='mirror')for(let i=0;i<13;i++)lit(g,t,u*1.3,fade*fade,()=>crackPath(g,{x:hero.x,y:hero.y-u*70},i*Math.PI*2/13+.2,far*.8,i*9+1,1,clamp(blow/.07)));
  if(t.scene==='blades'||t.scene==='moon')for(let i=0;i<34;i++){
   // Everything that did not land on the hero lands on the rest of the arena.
   const v=clamp((blow-pick(i)*.5)/.14);if(v<=0||v>=1)continue;const x=pick(i+20)*w,y=h*(.3+.68*pick(i+40)),l=h*.55,z=y-(1-v)*h;lit(g,t,u*2.6,.9*(1-v*.4),()=>{g.moveTo(x+(z-l-y)*.12,z-l);g.lineTo(x+(z-y)*.12,z);});radial(p,{x,y},u*40,t.glow,.7*v,.45);
  }
  if(t.scene==='flood')for(const side of [-1,1]){
   // Two walls of water going out to either edge.
   const v=clamp(blow/.62),x=hero.x+side*(u*70+(w*.72)*v),tall=h*.62*Math.sin(Math.PI*Math.min(1,.2+v*.85)),q=u*120;
   g.globalCompositeOperation='source-over';const f=g.createLinearGradient(x-side*q,0,x+side*q*.35,0);f.addColorStop(0,`rgba(${t.glow},0)`);f.addColorStop(.75,`rgba(${t.glow},${.5*(1-v)})`);f.addColorStop(1,`rgba(${t.hot},${.42*(1-v)})`);g.fillStyle=f;
   g.beginPath();g.moveTo(x-side*q*1.7,h);g.bezierCurveTo(x-side*q*.6,h,x-side*q*.55,h-tall*.95,x+side*q*.12,h-tall);g.bezierCurveTo(x+side*q*.42,h-tall*1.02,x+side*q*.62,h-tall*.86,x+side*q*.56,h-tall*.7);g.bezierCurveTo(x+side*q*.45,h-tall*.84,x+side*q*.2,h-tall*.8,x+side*q*.14,h-tall*.55);g.bezierCurveTo(x+side*q*.08,h-tall*.3,x+side*q*.2,h-tall*.1,x+side*q*.42,h);g.fill();
   g.globalCompositeOperation='lighter';
  }
  if(t.scene==='fault'||t.scene==='sun')for(let i=0;i<9;i++){
   // Fire standing up out of the cracks, further away each time.
   const v=clamp((blow-.05-i*.035)/.3);if(v<=0||v>=1)continue;const side=i%2?1:-1,x=hero.x+side*u*(110+i*52),y=hero.y+(pick(i)-.4)*u*70,tall=u*(130+90*pick(i+3))*Math.sin(Math.PI*v),s=u*(15+9*pick(i+5));
   for(let k=0;k<4;k++){
    const q=(k-1.5)*s*.55,l=tall*(k===1?1:.55+.3*pick(i*4+k)),b=s*(k===1?.85:.6),sway=Math.sin(now/55+i+k*2)*s*.9,f=g.createLinearGradient(0,y+b*.5,0,y-l);
    f.addColorStop(0,`rgba(${t.glow},0)`);f.addColorStop(.14,`rgba(${t.hot},.6)`);f.addColorStop(.5,`rgba(${t.glow},.5)`);f.addColorStop(1,`rgba(${t.glow},0)`);g.fillStyle=f;
    g.beginPath();g.moveTo(x+q,y+b*.5);g.bezierCurveTo(x+q-b*1.5,y,x+q-b*.5+sway*.4,y-l*.45,x+q+sway,y-l);g.bezierCurveTo(x+q+b*.6+sway*.3,y-l*.5,x+q+b*1.5,y,x+q,y+b*.5);g.fill();
   }
  }
  if(t.scene==='fault'||t.scene==='plan'||t.scene==='blades'||t.scene==='toll'){
   // Dust rolling out low along the ground.
   g.globalCompositeOperation='source-over';
   for(let i=0;i<26;i++){const v=clamp(blow/(.6+.4*pick(i+2))),a=i*Math.PI*2/26+pick(i)*.3,r=far*(.06+.4*(1-(1-v)**2.4)),s=u*(34+70*v)*(.7+.6*pick(i+8));radial(p,{x:hero.x+Math.cos(a)*r,y:hero.y+Math.sin(a)*r*.45-u*26*v},s,t.scrap,.5*Math.sin(Math.PI*Math.min(1,v+.12)),.7);}
  }
  // Scraps in the scene's own colour, with sparks among them.
  for(let i=0;i<70;i++){
   const life=.55+.45*pick(i+11),v=blow/life;if(v>=1)continue;
   const a=pick(i)*Math.PI*2,r=far*(.1+.5*pick(i+21))*(1-(1-v)**2),x=hero.x+Math.cos(a)*r,y=hero.y+Math.sin(a)*r*.42-u*(70+190*pick(i+31))*4*v*(1-v),s=u*(1.4+4.6*pick(i+41))*(1-v*.6);
   const spark=i%3===0;g.globalCompositeOperation=spark?'lighter':'source-over';g.fillStyle=`rgba(${spark?t.hot:t.scrap},${1-v*v})`;
   g.save();g.translate(x,y);g.rotate(a+v*9*(pick(i+51)-.5));g.beginPath();g.moveTo(-s,-s*.35);g.lineTo(s*.3,-s);g.lineTo(s,s*.2);g.lineTo(-s*.2,s*.8);g.fill();g.restore();
  }
 }
 g.globalCompositeOperation='source-over';
}

type Picture={build:HTMLImageElement;blow:HTMLImageElement;node:HTMLElement;sheet:string};
type Cast={uid:number;theme:Theme;id:string;total:number;seen:number;at:number;landed?:number;lost?:number;shaken?:boolean;struck?:P;flip:1|-1};

/** A colossal boss's slam, nova and channel each take over the whole arena.
 * Only a picture: the engine still decides when the blow lands and what it does. */
export function BossSupers({monsters}:{monsters:MonsterInstance[]}){
 const giants=monsters.filter(m=>isGiant(m.defId)&&SUPERS[m.defId]).map(m=>m.defId).join(',');
 return giants?<Supers key={giants} ids={giants}/>:null;
}
function Supers({ids}:{ids:string}){
 const floor=useRef<HTMLCanvasElement>(null),sky=useRef<HTMLCanvasElement>(null),stage=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const low=floor.current,high=sky.current,holder=stage.current,arena=low?.closest<HTMLElement>('.field-scene'),layer=low?.closest<HTMLElement>('.battle-actors');
  const lowG=low?.getContext('2d'),highG=high?.getContext('2d');
  if(!low||!high||!lowG||!highG||!holder||!arena||!layer)return;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  // Fetch the pictures as the boss appears, so the first super is ready in time.
  const art=new Map(ids.split(',').map(id=>{
   const make=(clip:'build'|'blow')=>{const image=new Image();const src=superSheet(id,clip);if(src)image.src=src;return image;};
   const node=document.createElement('div');node.className='boss-super';node.dataset.super=id;holder.append(node);
   return [id,{build:make('build'),blow:make('blow'),node,sheet:''}] as [string,Picture];
  }));
  const casts=new Map<number,Cast>();
  let raf=0,dirty=false;
  const draw=(now:number)=>{
   raf=requestAnimationFrame(draw);
   const combat=game.state.combat;if(!combat)return;
   const living=new Set<number>();
   for(const m of combat.monsters){
    const theme=SUPERS[m.defId];if(!theme||!isGiant(m.defId)||m.life<=0||m.dead)continue;
    living.add(m.uid);const c=casts.get(m.uid);
    if(m.casting>=0){
     if(!c||c.landed!==undefined||c.lost!==undefined)casts.set(m.uid,{uid:m.uid,theme,id:m.defId,total:Math.max(1,m.castTotal),seen:m.casting,at:now,flip:1});
     else if(c.seen!==m.casting){c.seen=m.casting;c.at=now;}
    }else if(c&&c.landed===undefined&&c.lost===undefined){
     // A cast that ran out has landed; one stopped with time left was broken.
     if(c.seen<=300)c.landed=now;else c.lost=now;
    }
   }
   for(const [uid,c] of casts)if(!living.has(uid)&&c.landed===undefined&&c.lost===undefined)c.lost=now;
   if(!casts.size){
    if(dirty){lowG.clearRect(0,0,low.width,low.height);highG.clearRect(0,0,high.width,high.height);dirty=false;}
    return;
   }
   dirty=true;
   const w=arena.clientWidth+EDGE*2,h=arena.clientHeight+EDGE*2;
   for(const canvas of [low,high])if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   lowG.clearRect(0,0,w,h);highG.clearRect(0,0,w,h);
   // This layer slides with the camera. The two canvases are put back over the
   // window; everything drawn on them keeps its place on the ground.
   const camera=new DOMMatrixReadOnly(layer.style.transform||undefined),left=-camera.e-EDGE,top=-camera.f-EDGE;
   for(const canvas of [low,high])canvas.style.transform=`translate3d(${left}px,${top}px,0)`;
   const u=parseFloat(arena.style.getPropertyValue('--wu'))||1,calm=reduced.matches||!!game.state.settings.reducedMotion;
   const player=arena.querySelector<HTMLElement>('.field-player');
   for(const [uid,c] of casts){
    const picture=art.get(c.id);
    // It follows the hero until it lands, then stays on the ground it struck.
    const foot=c.struck??{x:Number(player?.dataset.worldX??0),y:Number(player?.dataset.worldY??0)};
    if(c.landed!==undefined)c.struck=foot;
    const hero={x:foot.x*u-left,y:foot.y*u-top};
    const unit=arena.querySelector<HTMLElement>(`[data-fighter="${uid}"]`);
    const boss=unit?.dataset.worldX?{x:Number(unit.dataset.worldX)*u-left,y:(Number(unit.dataset.worldY)-125)*u-top}:{x:hero.x-u*113,y:hero.y-u*125};
    const gone=c.lost!==undefined?(now-c.lost)/320:0,remain=Math.max(0,c.seen-(c.lost!==undefined?0:Math.min(260,now-c.at)));
    const blow=c.landed!==undefined?(now-c.landed)/BLOW_MS:-1;
    if(blow>=1||gone>=1){casts.delete(uid);if(picture)picture.node.style.opacity='0';continue;}
    if(c.landed===undefined)c.flip=boss.x>hero.x?-1:1;
    const paint:Paint={g:lowG,w,h,u,hero,boss,t:c.theme,charge:1-remain/c.total,blow,now:calm?0:now};
    for(const g of [lowG,highG])g.globalAlpha=1-gone;
    paintFloor(paint);
    if(!calm)paintSky({...paint,g:highG},true);
    if(picture){
     const landed=c.landed!==undefined,frame=landed?blowFrame(now-c.landed!):buildFrame(remain,c.total),image=landed?picture.blow:picture.build,node=picture.node;
     if(frame<0||!image.complete||!image.naturalWidth)node.style.opacity='0';
     else{
      if(picture.sheet!==image.src){node.style.backgroundImage=`url("${image.src}")`;picture.sheet=image.src;}
      const size=SPREAD*u;
      node.style.width=node.style.height=size+'px';node.style.opacity=String(1-gone);
      node.style.transform=`translate3d(${(foot.x*u-size/2).toFixed(1)}px,${(foot.y*u-size*FEET).toFixed(1)}px,0) scaleX(${c.flip})`;
      node.style.backgroundPosition=`${frame%6*20}% ${Math.floor(frame/6)*100/3}%`;node.dataset.frame=String(frame+(landed?24:0));
     }
    }
    if(blow>=0&&!calm&&!c.shaken){
     // The floor and everyone on it jump together, then settle.
     c.shaken=true;
     const jolt=[0,1,-.85,.7,-.55,.4,-.25,.14,0].map((k,i)=>({translate:`${(k*7*u).toFixed(1)}px ${((i%2?-1:1)*Math.abs(k)*5*u).toFixed(1)}px`}));
     for(const part of [layer,arena.querySelector('.world-strip')])part?.animate(jolt,{duration:620,easing:'ease-out'});
    }
   }
   for(const g of [lowG,highG])g.globalAlpha=1;
  };
  raf=requestAnimationFrame(draw);
  return ()=>{cancelAnimationFrame(raf);holder.replaceChildren();};
 },[ids]);
 return <><canvas ref={floor} className="super-floor" aria-hidden="true"/><div ref={stage} className="super-stage" aria-hidden="true"/><canvas ref={sky} className="super-sky" aria-hidden="true"/></>;
}
