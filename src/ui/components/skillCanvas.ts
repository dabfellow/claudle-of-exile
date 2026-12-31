import type { Family } from './skillEffects';

export interface Cast {
  id: string;
  family: Family;
  color: string;
  from: number[];
  to: number[];
  delay: number;
  unit: number;
  heavy?: boolean;
  hostile?: boolean;
  missed?: boolean;
  blocked?: boolean;
  floor?: number;
  seed?: number;
}

type RGB = readonly [number,number,number];
type G = CanvasRenderingContext2D;
const tau = Math.PI * 2;
/** How far a circle on the ground is flattened by the camera. */
const SQUASH = .46;
const clamp = (p:number) => Math.max(0, Math.min(1,p));
const ease = (p:number) => 1 - (1-clamp(p))**3;
/** The same scatter every frame, so nothing flickers. */
const pick = (n:number) => { const x=Math.sin(n*127.1+11.7)*43758.5453; return x-Math.floor(x); };
const mix = (a:RGB,b:RGB,p:number):RGB => [0,1,2].map(i=>Math.round(a[i]+(b[i]-a[i])*p)) as unknown as RGB;
const css = (c:RGB,a=1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const parse = (hex:string):RGB => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)) as unknown as RGB;

// Matter takes the terrain's own dull, warm greys; only energy carries the skill's colour.
const DUST:RGB=[126,112,96], SMOKE:RGB=[58,53,56], SOOT:RGB=[14,10,12], WARM:RGB=[255,236,206], STEEL:RGB=[176,178,180], WOOD:RGB=[74,54,38];

/** Soft light and ragged smoke, tinted once per colour and then stamped. */
const stamps = new Map<string,HTMLCanvasElement>();
function stamp(kind:'glow'|'puff', color:RGB) {
  const key=kind+color.join();
  const known=stamps.get(key);
  if(known)return known;
  const s=document.createElement('canvas');s.width=s.height=96;
  const g=s.getContext('2d')!;
  function blob(x:number,y:number,r:number,a:number) {
    const f=g.createRadialGradient(x,y,0,x,y,r);
    f.addColorStop(0,css(color,a));f.addColorStop(.4,css(color,a*.45));f.addColorStop(1,css(color,0));
    g.fillStyle=f;g.fillRect(x-r,y-r,2*r,2*r);
  }
  if(kind==='glow')blob(48,48,48,1);
  else for(let i=0;i<26;i++){
    const a=pick(i)*tau,r=pick(i+40)*26;
    blob(48+Math.cos(a)*r,48+Math.sin(a)*r,9+pick(i+80)*12,.34);
  }
  if(stamps.size>90)stamps.clear();
  stamps.set(key,s);
  return s;
}

/**
 * One moment of one attack. Time zero is contact, so a flight stretches to match
 * the hero's own release. `air` is over the fighters and `ground` is under them.
 */
export function paintCast(air:G, ground:G, fx:Cast, ms:number, width:number, height:number) {
  const {family:f,id,unit,missed,blocked,seed=0}=fx;
  const lead=Math.min(275,Math.max(1,fx.delay));
  if(ms< -lead)return;
  const age=Math.max(0,ms), p=clamp(1+ms/lead), fade=1-clamp(age/560);
  // The wide camera shrinks everything; hold effects a little larger and stronger so they still read.
  const small=clamp((1.15-unit)/.65), strength=1+.45*small;
  const scale=unit*(1+.4*small)*(fx.heavy?1.15:fx.hostile?.85:1);
  const dx=(fx.to[0]-fx.from[0])*width/1000/scale, dy=(fx.to[1]-fx.from[1])*height/500/scale;
  const angle=Math.atan2(dy,dx), reach=Math.hypot(dx,dy), side=dx<0?-1:1;
  const floor=(fx.floor??22)*unit/scale;
  const raw=parse(fx.color), grey=raw[0]*.3+raw[1]*.59+raw[2]*.11;
  const color=mix(raw,[grey,grey,grey],.22), hot=mix(color,WARM,.62);
  const rock=/rockslide|meteor|avalanche|doomsday/.test(id), frost=/ice_|frost|glacial|avalanche/.test(id);
  const impact=ms>=0&&!missed&&!blocked;
  const rnd=(n:number)=>pick(n+seed*7.3);

  for(const g of [air,ground]){
    g.save();
    g.translate(fx.to[0]*width/1000,fx.to[1]*height/500);g.scale(scale,scale);
    g.lineCap='round';g.lineJoin='round';
    g.globalAlpha=missed?.5:1;
  }
  function on(g:G,alpha:number,light:boolean,draw:()=>void) {
    if(alpha<=.01)return;
    g.save();g.globalAlpha*=clamp(alpha*strength);if(light)g.globalCompositeOperation='lighter';
    draw();g.restore();
  }
  function glow(g:G,x:number,y:number,r:number,a:number,tint=color,squash=1) {
    on(g,a,true,()=>g.drawImage(stamp('glow',tint),x-r,y-r*squash,2*r,2*r*squash));
  }
  /** Light falling on the terrain beneath something bright. */
  const pool=(x:number,y:number,r:number,a:number,tint=color)=>glow(ground,x,y,r,a,tint,SQUASH);
  function puff(g:G,x:number,y:number,r:number,a:number,tint:RGB,turn=0,light=false,squash=1) {
    on(g,a,light,()=>{g.translate(x,y);g.scale(1,squash);g.rotate(turn);g.drawImage(stamp('puff',tint),-r,-r,2*r,2*r);});
  }
  /** A tapered smear: nothing at the tail, brightest just behind the tip. */
  function streak(g:G,x0:number,y0:number,x1:number,y1:number,wide:number,a:number,tint=color,tip=hot,light=true) {
    const l=Math.hypot(x1-x0,y1-y0);
    if(l<.5)return;
    on(g,a,light,()=>{
      g.translate(x1,y1);g.rotate(Math.atan2(y1-y0,x1-x0));
      const s=g.createLinearGradient(-l,0,0,0);
      s.addColorStop(0,css(tint,0));s.addColorStop(.65,css(tint,.5));s.addColorStop(1,css(tip,.9));
      g.fillStyle=s;g.beginPath();g.moveTo(-l,0);g.quadraticCurveTo(-l*.25,-wide,0,0);g.quadraticCurveTo(-l*.25,wide,-l,0);g.fill();
    });
  }
  /** Energy drawn as light: a wide faint pass, then a thin warm one. */
  function lit(g:G,wide:number,a:number,path:()=>void,tint=color) {
    for(const [w,c,k] of [[4.5,tint,.13],[2,tint,.32],[.7,mix(tint,WARM,.6),.7]] as const)
      on(g,a*k,true,()=>{g.lineWidth=wide*w;g.strokeStyle=css(c);g.beginPath();path();g.stroke();});
  }
  /** A blade's motion blur: a crescent that fades back along the way it came. */
  function sweep(cx:number,cy:number,r:number,start:number,span:number,time:number,a:number) {
    const turn=span*ease(time/.6), out=1-clamp((time-.45)/.55), dir=Math.sign(span);
    if(time<=0||time>=1||Math.abs(turn)<.05)return;
    on(air,a*out,true,()=>{
      air.translate(cx,cy);air.rotate(side*-.32);air.scale(side,.62*dir);
      const from=start*dir, part=Math.min(.99,Math.abs(turn)/tau);
      for(const [thick,tint,k] of [[15,color,.34],[8,color,.36],[3,hot,.6]] as const){
        const s=air.createConicGradient(from,0,0);
        s.addColorStop(0,css(tint,0));s.addColorStop(part*.45,css(tint,k*.22));s.addColorStop(part*.93,css(tint,k));s.addColorStop(part,css(tint,0));s.addColorStop(1,css(tint,0));
        air.fillStyle=s;air.beginPath();
        for(let i=0;i<=24;i++){const t=from+Math.abs(turn)*i/24;air.lineTo(Math.cos(t)*(r+5),Math.sin(t)*(r+5));}
        for(let i=24;i>=0;i--){const t=from+Math.abs(turn)*i/24,q=r+5-thick*Math.sin(Math.PI*(i/24)**.7);air.lineTo(Math.cos(t)*q,Math.sin(t)*q);}
        air.fill();
      }
    });
  }
  /** Sparks or chips thrown off a hit, falling back to the ground. */
  function spray(count:number,speed:number,a:number,tint=hot,chips=false) {
    const t=age/1000;
    if(t>.5)return;
    for(let i=0;i<count;i++){
      const dir=chips?-Math.PI*(.08+.84*rnd(i)):angle+(rnd(i)-.5)*2.6, v=speed*(.45+.75*rnd(i+20));
      const at=(q:number)=>[Math.cos(dir)*v*q,Math.sin(dir)*v*q*.75+(chips?floor:0)+330*q*q];
      const [x,y]=at(t),[bx,by]=at(Math.max(0,t-.035));
      const land=Math.min(y,floor+rnd(i+9)*8), al=a*(1-t/(.28+.22*rnd(i+5)));
      if(chips)on(air,al*1.3,false,()=>{
        const s=1.3+2.3*rnd(i+60);air.translate(x,land);air.rotate(t*14*(rnd(i)-.5)+i);
        air.fillStyle=css(mix(SOOT,DUST,.35));air.fillRect(-s,-s*.7,2*s,1.4*s);
        air.fillStyle=css(DUST,.7);air.fillRect(-s,-s*.7,1.5*s,.5*s);
      });
      else streak(air,bx,Math.min(by,land),x,land,.9,al,tint,WARM);
    }
  }
  /** Dirt knocked loose at the feet. */
  function dust(x:number,y:number,size:number,count:number,a:number,time=age,tint=DUST) {
    const v=ease(time/620), out=1-clamp(time/620);
    for(let i=0;i<count;i++){
      const t=tau*(i+rnd(i))/count;
      puff(air,x+Math.cos(t)*size*(.3+v*.8),y+Math.sin(t)*size*SQUASH*(.3+v*.7)-v*size*.24*rnd(i+3),size*(.28+.42*v)*(.7+.5*rnd(i+8)),a*out*out,tint,t+v);
    }
  }
  function cracks(size:number,arms:number) {
    const open=ease(age/170), hold=1-clamp((age-190)/370), ember=1-clamp(age/330);
    puff(ground,0,floor,size*.95*open,.8*hold,SOOT,seed,false,SQUASH);
    ground.save();ground.translate(0,floor);
    for(let i=0;i<arms;i++){
      const points:number[][]=[[0,0]];
      let a=tau*(i+.7*rnd(i))/arms,x=0,y=0;
      const l=size*(.6+.6*rnd(i+30))*open/6;
      for(let k=0;k<6;k++){a+=(rnd(i*9+k)-.5)*1.05;x+=Math.cos(a)*l;y+=Math.sin(a)*l*SQUASH;points.push([x,y]);}
      const trace=()=>points.forEach(([x,y],k)=>k?ground.lineTo(x,y):ground.moveTo(x,y));
      for(let k=1;k<points.length;k++)on(ground,hold*.85,false,()=>{
        ground.strokeStyle=css(SOOT);ground.lineWidth=3.6*(1-k/7);
        ground.beginPath();ground.moveTo(points[k-1][0],points[k-1][1]);ground.lineTo(points[k][0],points[k][1]);ground.stroke();
      });
      // The far lip of the crack catches the light.
      on(ground,hold*.3,false,()=>{ground.translate(0,1.4);ground.strokeStyle=css(DUST);ground.lineWidth=.7;ground.beginPath();trace();ground.stroke();});
      lit(ground,.8,ember*.34,trace);
    }
    ground.restore();
    pool(0,floor,size*1.1,.26*ember);
  }
  function arrow(x:number,y:number,turn:number,size:number,a:number,knife=false,buried=0) {
    on(air,a,false,()=>{
      air.translate(x,y);air.rotate(turn);air.scale(size,size);
      const tail=knife?-15:-30;
      if(buried){air.beginPath();air.rect(-44,-9,44-buried,18);air.clip();}
      air.strokeStyle=css(knife?SMOKE:WOOD);air.lineWidth=knife?2.4:1.7;air.beginPath();air.moveTo(tail,0);air.lineTo(-5,0);air.stroke();
      air.strokeStyle=css(DUST,.75);air.lineWidth=.6;air.beginPath();air.moveTo(tail,-.6);air.lineTo(-6,-.6);air.stroke();
      const s=air.createLinearGradient(0,-3,0,3);s.addColorStop(0,css(STEEL));s.addColorStop(1,css(SMOKE));
      air.fillStyle=s;air.beginPath();air.moveTo(1,0);air.lineTo(knife?-13:-7,-2.5);air.lineTo(knife?-13:-6,2.5);air.fill();
      if(!knife){air.fillStyle=css(mix(color,DUST,.6),.9);air.beginPath();air.moveTo(-22,0);air.lineTo(-26,-2.8);air.lineTo(-33,-2.8);air.lineTo(-30,0);air.lineTo(-33,2.8);air.lineTo(-26,2.8);air.fill();}
    });
  }
  function boulder(x:number,y:number,r:number,a:number) {
    on(air,a,false,()=>{
      air.translate(x,y);air.rotate(ms*.006+seed);
      const s=air.createRadialGradient(-r*.4,-r*.5,r*.1,0,0,r*1.1), lightSide=frost?[150,178,192] as RGB:DUST;
      s.addColorStop(0,css(lightSide));s.addColorStop(.55,css(mix(lightSide,SOOT,.55)));s.addColorStop(1,css(SOOT));
      air.fillStyle=s;air.beginPath();
      for(let i=0;i<9;i++){const q=r*(.78+.3*rnd(i+70)),t=i*tau/9;air.lineTo(Math.cos(t)*q,Math.sin(t)*q);}
      air.fill();
    });
  }
  function bolt(points:number[][],wide:number,a:number) {
    lit(air,wide,a,()=>points.forEach(([x,y],i)=>i?air.lineTo(x,y):air.moveTo(x,y)));
  }
  function ring(r:number,wide:number,a:number,x=0,y=floor,arc=Math.PI,turn=0) {
    if(r<=1||a<=.01)return;
    // A band of light with no edge of its own, uneven like light on rough ground.
    on(ground,a,true,()=>{
      ground.translate(x,y);ground.scale(1,SQUASH);
      const band=wide*5+r*.07, out=r+band, s=ground.createRadialGradient(0,0,Math.max(0,r-band*1.6),0,0,out);
      s.addColorStop(0,css(color,0));s.addColorStop(.6,css(color,.42));s.addColorStop(.72,css(hot,.4));s.addColorStop(1,css(color,0));
      ground.fillStyle=s;
      for(let i=0;i<24;i++){
        const t=turn-arc+2*arc*i/24, edge=arc<Math.PI?Math.sin(Math.PI*(i+.5)/24):1;
        ground.save();ground.globalAlpha*=(.55+.45*rnd(i+90))*edge;
        ground.beginPath();ground.moveTo(0,0);ground.arc(0,0,out,t,t+2*arc/24);ground.fill();ground.restore();
      }
    });
  }
  /** Small lights lifting off the ground around the body. */
  function motes(count:number,r:number,rise:number,a:number) {
    for(let i=0;i<count;i++){
      const v=clamp((age+lead*p)/620*(.7+.6*rnd(i+4))), t=tau*rnd(i)+v*1.4, x=Math.cos(t)*r*(.5+.6*rnd(i+12)), y=floor+Math.sin(t)*r*SQUASH-rise*v;
      streak(air,x,y+8*(1-v),x,y,1,a*Math.sin(Math.PI*v));glow(air,x,y,4,a*.6*Math.sin(Math.PI*v));
    }
  }
  /** Where a shot is along its flight, and its shadow on the ground below it. */
  function flight(t:number,bend=0) {
    const q=Math.sin(t*Math.PI)*bend;
    return [-dx*(1-t)-Math.sin(angle)*q,-dy*(1-t)+Math.cos(angle)*q];
  }
  const shade=(x:number,y:number,r:number,a:number)=>on(ground,a,false,()=>ground.drawImage(stamp('glow',SOOT),x-r,y-r*.4,2*r,.8*r));

  if(f==='rain'){
    const count=/meteor|doomsday/.test(id)?1:rock?5:8;
    for(let i=0;i<count;i++){
      const t=ms-i*24, q=clamp(1+t/lead), h=190*(1-q**1.5);
      const x=i?(rnd(i)-.5)*66:0, y=floor+(i?(rnd(i+15)-.5)*30:0), r=count===1?17:6+4*rnd(i);
      const px=x+side*h*.24, py=y-h;
      if(t< -lead)continue;
      shade(x,y,rock?r*2:7,.65*q*(1-clamp(t/420)));
      if(rock){
        if(t<0){
          for(let k=5;k>0;k--)puff(air,px+side*k*r*.17,py-k*r*.75,r*(1.25-k*.12),.3,k<3&&!frost?color:frost?[170,190,200]:SMOKE,k+ms*.004,k<3&&!frost);
          if(!frost)glow(air,px,py,r*2.2,.4);
          boulder(px,py,r,clamp((t+lead)/70));
        }else if(!missed){dust(x,y,r*1.9,5,.42,t);if(!frost)pool(x,y,r*4,.55*(1-clamp(t/260)));}
      }else{
        const turn=Math.PI/2+side*.235;
        if(t<0)streak(air,px+side*13,py-55,px,py,1.7,.32,mix(color,DUST,.5),mix(color,WARM,.4));
        arrow(px,py,turn,.95,clamp((t+lead)/50)*(1-clamp((t-180)/260)),id==='rain_of_daggers',t>=0?5:0);
        if(t>=0&&!missed)dust(x,y,8,3,.32,t*1.5);
      }
    }
    if(impact&&rock)cracks(count===1?62:36,count===1?9:6);
  }else if(f==='slam'||f==='hammer'){
    if(f==='hammer'){
      const y=floor-150*(1-p*p), a=p*(1-clamp(age/190));
      streak(air,0,y-120,0,y,11,a*.55);glow(air,0,y-8,26,a*.5);pool(0,floor,46*p,a*.5);
    }
    if(impact){
      cracks(f==='hammer'?46:64,f==='hammer'?7:10);
      dust(0,floor,f==='hammer'?32:46,9,.46);spray(f==='hammer'?6:12,190,1,hot,true);
    }
  }else if(f==='slash'||f==='rush'||f==='claw'){
    if(f==='rush'){
      for(let i=-1;i<=1;i++)streak(air,-dx,-dy+i*6+6,-dx*(1-p),-dy*(1-p)+i*6+6,4,.28*(1-age/260),mix(color,DUST,.5));
      for(let i=0;i<4;i++)puff(air,-dx*i/4,-dy*i/4+floor,11+age*.02,.25*p*fade,DUST,i);
    }
    if(f==='claw')for(let i=-1;i<=1;i++){
      const t=clamp((ms+70-Math.abs(i)*14)/130), a=1-clamp((ms-60)/170), x=i*8;
      on(air,1,false,()=>{air.translate(x,i*-2);air.rotate(side*.45);
        streak(air,0,-20,0,-20+41*t,3.4,.55*a,SOOT,[92,22,18],false);streak(air,.8,-20,.8,-20+41*t,1.2,.6*a);});
    }else{
      const n=/twin|lacerate|rend/.test(id)?2:1;
      for(let i=0;i<n;i++)sweep(-side*20,2-i*7,34,i?1.2:-1.35,i?-2.5:2.5,(ms+120-i*70)/330,.85);
    }
  }else if(f==='thrust'){
    const t=clamp((ms+90)/100), a=1-clamp((ms-20)/150), back=Math.min(reach,46);
    const x=Math.cos(angle), y=Math.sin(angle);
    streak(air,-x*back,-y*back,x*(12*t-back*(1-t)),y*(12*t-back*(1-t)),4,.8*a);
  }else if(f==='bite'){
    const shut=ease((ms+110)/130), a=clamp((ms+110)/60)*(1-clamp((ms-30)/170));
    for(const s of [1,-1])for(let i=-2;i<=2;i++){
      const x=i*6.5, root=s*(23-i*i*1.4), tip=s*(19-18*shut-i*i);
      streak(air,x*1.15,root,x,tip,2.8,.5*a,SOOT,[70,20,18],false);streak(air,x*1.15-.6,root,x-.6,tip,1.2,.75*a,DUST,WARM);
    }
  }else if(f==='fist'){
    const [x,y]=flight(p);
    streak(air,x-Math.cos(angle)*30,y-Math.sin(angle)*30,x,y,7,.35*(1-age/120),mix(color,DUST,.5));
    if(impact){puff(air,0,0,9+age*.07,.4*fade*fade,DUST,seed);glow(air,0,0,20,.5*(1-age/140),hot);}
  }else if(f==='lightning'){
    const sky=id==='thunderhead', flash=Math.floor(ms/42), a=p*p*(1-clamp(age/230))*(.65+.35*pick(flash+seed));
    const sx=sky?side*24:-dx, sy=sky?-190:-dy, n=Math.round(Math.max(11,Math.min(34,Math.hypot(sx,sy)/17))), points:number[][]=[];
    for(let i=0;i<=n;i++){
      const v=i/n, off=(pick(flash*13+i+seed)-.5)*24*Math.sin(Math.PI*v), l=Math.hypot(sx,sy)||1;
      points.push([sx*(1-v)+off*-sy/l,sy*(1-v)+off*sx/l]);
    }
    bolt(points,1.5,a);
    for(const k of [Math.round(n*.36),Math.round(n*.64)]){
      const [x,y]=points[k], t=Math.atan2(-sy,-sx)+(pick(flash+k)-.5)*2.2;
      bolt([[x,y],[x+Math.cos(t)*11,y+Math.sin(t)*11],[x+Math.cos(t+.5)*20,y+Math.sin(t+.5)*20]],.7,a*.6);
    }
    pool(0,floor,58,a*.6);if(!sky)pool(-dx,-dy+floor,34,a*.3);glow(air,0,0,20,a*.5,hot);
  }else if(f==='whip'){
    const a=p*(1-clamp(age/190));
    for(let i=0;i<(id==='scourge'?3:1);i++)on(air,1,false,()=>{
      air.rotate(angle);
      const bow=(1-p)*60+14-i*12, path=()=>{air.moveTo(-reach,0);air.bezierCurveTo(-reach*.65,-bow,-reach*.25,bow*.6,3,i*7-5);};
      on(air,a*.85,false,()=>{air.strokeStyle=css(WOOD);air.lineWidth=2;air.beginPath();path();air.stroke();});
      on(air,a*.4,false,()=>{air.strokeStyle=css(DUST);air.lineWidth=.6;air.beginPath();path();air.stroke();});
    });
    if(impact)glow(air,0,0,13,.6*(1-age/110),hot);
  }else if(f==='nova'||f==='cry'||f==='wave'){
    const arc=f==='wave'?.75:Math.PI, r=reach*ease(p)+age*.13, a=p*(1-clamp(age/360));
    const cx=-dx, cy=-dy+floor, turn=Math.atan2(dy/SQUASH,dx);
    ring(r,f==='cry'?1.6:2.4,a*(f==='cry'?.5:.9),cx,cy,arc,turn);
    if(f==='nova')pool(cx,cy,r*1.2,.3*a);
    const n=f==='wave'?13:16, tint=f==='wave'?mix(color,[196,212,214],.45):f==='cry'?DUST:color;
    for(let i=0;i<n;i++){
      const t=turn+(f==='wave'?(i/(n-1)-.5)*2*arc:tau*i/n), q=r*(.93+.1*rnd(i));
      const x=cx+Math.cos(t)*q, y=cy+Math.sin(t)*q*SQUASH;
      puff(air,x,y-5,f==='wave'?15:10,a*(f==='wave'?.46:.24),tint,i+ms*.003,f==='nova');
      if(f!=='cry')streak(air,x,y,x+Math.cos(t)*5,y-9-8*rnd(i+2),1.6,a*.5);
    }
  }else if(['seal','curse','ward','summon','aura','veil'].includes(f)){
    const a=Math.min(1,p*fade*1.5), r=25+9*ease((ms+100)/300);
    if(f==='veil'){
      for(let i=0;i<9;i++){const t=tau*rnd(i)+ms*.0011;puff(air,Math.cos(t)*r*.7,floor*.4+Math.sin(t)*13-age*.03*rnd(i+3),17+age*.022,.36*a,i%3?SMOKE:mix(color,SMOKE,.55),t);}
    }else{
      pool(0,floor,r*1.7,.3*a);ring(r,1.1,.85*a);
      if(f==='seal'||f==='curse'){
        ring(r*.62,.5,.4*a);
        for(let i=0;i<6;i++){
          const t=i*tau/6+ms*.0012, c=Math.cos(t), s=Math.sin(t)*SQUASH;
          lit(ground,.8,.35*a,()=>{ground.moveTo(c*r*.7,floor+s*r*.7);ground.lineTo(c*r*.97,floor+s*r*.97);});
        }
        if(f==='curse')for(let i=0;i<5;i++){const t=tau*i/5+ms*.003;puff(air,Math.cos(t)*14,-age*.025+Math.sin(t)*7,12,.3*a,mix(color,SOOT,.62),t);}
        motes(5,r,24,.55*a);
      }else if(f==='ward'){
        // Light gathers at the rim of a shell, as it would on glass.
        on(air,.5*a,true,()=>{
          air.scale(1,1.18);const q=r*.98, s=air.createRadialGradient(-q*.1,-q*.12,q*.45,0,0,q);
          s.addColorStop(0,css(color,0));s.addColorStop(.72,css(color,.1));s.addColorStop(.94,css(color,.55));s.addColorStop(1,css(color,0));
          air.fillStyle=s;air.beginPath();air.arc(0,0,q,0,tau);air.fill();
        });
        glow(air,-r*.42,-r*.62,9,.45*a,hot);
      }else motes(f==='summon'?13:9,r,f==='summon'?56:36,.75*a);
      if(f==='summon')dust(0,floor,24,6,.32);
    }
  }else if(f==='drain'){
    for(let i=0;i<7;i++){
      const t=clamp((ms+60-i*28)/330);
      if(t<=0||t>=1)continue;
      const bend=(rnd(i)-.5)*56, at=(v:number)=>[-dx*v-Math.sin(angle)*bend*Math.sin(v*Math.PI),-dy*v+Math.cos(angle)*bend*Math.sin(v*Math.PI)];
      const [x,y]=at(t),[bx,by]=at(Math.max(0,t-.16)), a=Math.sin(Math.PI*t);
      streak(air,bx,by,x,y,2.4,.6*a);glow(air,x,y,7,.55*a);pool(x,y+floor,16,.18*a);
    }
  }else if(f!=='impact'&&f!=='weapon'){
    const n=/fan|gale|barrage|horse_archers/.test(id)?3:1;
    for(let i=0;i<n;i++){
      const t=clamp(p+(ms>0?ms/lead:0)-i*.19), bend=n>1?(i-1)*22:0, a=clamp(t*6)*(1-clamp((ms-i*.19*lead)/80));
      if(a<=0)continue;
      const [x,y]=flight(t,bend),[bx,by]=flight(Math.max(0,t-.2),bend), turn=Math.atan2(y-by,x-bx)||angle;
      shade(x,y+floor,f==='arrow'||f==='dart'?7:11,.45*a);
      if(f==='arrow'||f==='dart'){
        streak(air,bx,by,x,y,1.5,.36*a,mix(color,DUST,.5),mix(color,WARM,.4));
        arrow(x,y,turn,f==='dart'?.8:.85,a,f==='dart');
      }else if(f==='spear'){
        const l=id==='frost_needle'?17:30;
        for(let k=1;k<5;k++){const [mx,my]=flight(Math.max(0,t-k*.06),bend);puff(air,mx,my,7-k*.7,.2*a,frost?[176,198,206]:mix(color,SMOKE,.4),k);}
        streak(air,bx,by,x,y,2.2,.4*a);
        on(air,.92*a,false,()=>{
          air.translate(x,y);air.rotate(turn);
          const s=air.createLinearGradient(0,-4,0,4);s.addColorStop(0,css(hot,.95));s.addColorStop(.45,css(color,.8));s.addColorStop(1,css(mix(color,SOOT,.65),.9));
          air.fillStyle=s;air.beginPath();air.moveTo(3,0);air.lineTo(-l*.4,-3.6);air.lineTo(-l,-1);air.lineTo(-l*.8,2);air.lineTo(-l*.3,3.4);air.fill();
        });
        pool(x,y+floor,24,.24*a);
      }else{
        // Fire, void and water are bodies of vapour with light inside them.
        const dark=f==='void', body=f==='vortex'?mix(color,[190,210,214],.35):color;
        for(let k=7;k>0;k--){
          const [mx,my]=flight(Math.max(0,t-k*.045),bend), drift=(rnd(k+i*9)-.5)*k*1.6;
          puff(air,mx,my+drift-(f==='flame'?k*.6:0),10-k*.75,(dark?.5:.42)*a,dark?mix(color,SOOT,.6):k>5?mix(color,SMOKE,.5):body,k+ms*.012,!dark&&k<6);
        }
        glow(air,x,y,21,.5*a);
        if(dark)puff(air,x,y,8,.95*a,SOOT,ms*.01);
        else{puff(air,x,y,8,.9*a,hot,ms*.013,true);glow(air,x,y,6,.7*a,WARM);}
        pool(x,y+floor,44,.42*a);
      }
    }
    if((f==='vortex'||f==='void')&&impact){
      const a=fade*clamp(age/60);
      puff(ground,0,floor,34,.55*a,SOOT,0,false,SQUASH);
      for(let i=0;i<5;i++)lit(ground,1.1,.55*a,()=>{for(let k=0;k<=14;k++){const v=k/14,t=i*tau/5+v*2.6+ms*.009,r=33*(1-v*.85);const x=Math.cos(t)*r,y=floor+Math.sin(t)*r*SQUASH;k?ground.lineTo(x,y):ground.moveTo(x,y);}});
    }
    if(f==='flame'&&impact){
      for(let i=0;i<6;i++){const v=clamp(age/(260+150*rnd(i))), t=tau*rnd(i+8);puff(air,Math.cos(t)*15*ease(v),Math.sin(t)*9-v*24*rnd(i+4),7+9*v,.5*(1-v),v<.45?color:mix(color,SMOKE,.7),t+v,v<.45);}
      puff(ground,0,floor,26,.5*fade,SOOT,seed,false,SQUASH);
    }
  }

  if(f==='impact'&&id==='riposte'){
    const a=1-clamp((ms-20)/170);
    streak(air,-dx,-dy,-dx*(1-p),-dy*(1-p),3.4,.7*a);
  }
  if(ms>=0&&blocked){
    // Sparks skitter off a guard on the side the blow came from.
    const x=-Math.cos(angle)*13, y=-Math.sin(angle)*13;
    glow(air,x,y,15,.6*(1-age/170),STEEL);
    on(air,1,false,()=>{air.translate(x,y);spray(6,120,.8,STEEL);});
  }
  if(impact&&!['aura','cry','veil','summon','ward','curse','seal','drain','rain'].includes(f)){
    const quick=1-clamp(age/130);
    glow(air,0,0,fx.heavy?24:15,.42*quick,hot);
    pool(0,floor,fx.heavy?52:32,.32*quick);
    if(f!=='slam'){
      spray(fx.heavy?11:6,fx.heavy?200:140,.85,frost?[196,224,232]:hot);
      dust(0,floor,fx.heavy?20:12,4,.24);
    }
  }
  air.restore();ground.restore();
}

export function castLayer(canvas:HTMLCanvasElement, floor:HTMLCanvasElement) {
  const layers=[canvas,floor], contexts=layers.map(c=>c.getContext('2d'));
  const actors=canvas.parentElement!;
  let queue: Array<{fx:Cast; contact:number}> = [];
  let frame=0, count=0;
  function draw(now:number) {
    frame=0;
    const [air,ground]=contexts;
    if(!air||!ground)return;
    // The sprites are soft at this size; a sharper overlay would sit on top of them.
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,1.25);
    // The actor layer travels indefinitely. Keep the bitmaps viewport-sized,
    // then project the same world anchors as the actors into the visible area.
    const camera=new DOMMatrix(actors.style.transform||undefined);
    layers.forEach((layer,i)=>{
      const g=contexts[i]!;
      if(layer.width!==Math.round(w*dpr))layer.width=Math.round(w*dpr);
      if(layer.height!==Math.round(h*dpr))layer.height=Math.round(h*dpr);
      g.setTransform(dpr,0,0,dpr,0,0);
      g.clearRect(0,0,w,h);
      layer.style.transform='translate3d('+(-camera.e)+'px,'+(-camera.f)+'px,0)';
      g.translate(camera.e,camera.f);
    });
    queue=queue.filter(e=>now-e.contact<610);
    for(const e of queue)paintCast(air,ground,e.fx,now-e.contact,w,h);
    if(queue.length)frame=requestAnimationFrame(draw);
  }
  return {
    play(fx:Cast) {
      const contact=performance.now()+fx.delay;
      // Simultaneous repeats share one accent, never one per damage roll.
      if(queue.some(q=>q.fx.id===fx.id&&Math.abs(q.contact-contact)<55&&
        Math.hypot(q.fx.to[0]-fx.to[0],q.fx.to[1]-fx.to[1])<3))return;
      if(queue.length>=24)queue.shift();
      queue.push({fx:{...fx,seed:++count%97},contact});
      if(!frame)frame=requestAnimationFrame(draw);
    },
    stop(){cancelAnimationFrame(frame);queue=[];},
  };
}
