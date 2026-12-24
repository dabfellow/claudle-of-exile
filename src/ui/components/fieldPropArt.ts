import { lighting, type Scene } from './battlefields';
import type { FieldProp, PropKind } from './fieldProps';

type Ctx=CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D;
type Point=readonly [number,number];
type RGB=readonly [number,number,number];
const heights:Partial<Record<PropKind,number>>={pillar:1.65,obelisk:1.65,machine:1.12,crate:1.13,barrel:.88,stump:.72,reed:1.05,bush:.8,rock:.75,basalt:1.1,crystal:1.1,ice:.9,sarcophagus:.68,wreck:.95,fence:.94,vent:.76,log:.56,beam:.48,bone:.48,rubble:.53,debris:.45};
/** World pixel bounds; the anchor is the prop's physical ground centre.
 * Shadows and vertical art can extend upward or beyond this ground footprint. */
export function propSpriteSize(prop:FieldProp){
 const size=Math.max(12,prop.size),foot=Math.max(prop.footprint||0,size*.18);
 const width=Math.ceil(size*1.5+8),anchorX=width/2,anchorY=Math.ceil(size*(heights[prop.kind]??.85)+8),height=anchorY+Math.ceil(foot*.75+7);
 return {width,height,anchorX,anchorY};
}
function random(id:string){let n=2166136261;for(let i=0;i<id.length;i++)n=Math.imul(n^id.charCodeAt(i),16777619)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function path(c:Ctx,ps:readonly Point[]){c.beginPath();c.moveTo(ps[0][0],ps[0][1]);for(let i=1;i<ps.length;i++)c.lineTo(ps[i][0],ps[i][1]);c.closePath();}
function line(c:Ctx,ps:readonly Point[],stroke:string,w=.012){c.beginPath();c.moveTo(ps[0][0],ps[0][1]);for(let i=1;i<ps.length;i++)c.lineTo(ps[i][0],ps[i][1]);c.lineWidth=w;c.strokeStyle=stroke;c.stroke();}
function ellipse(c:Ctx,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){c.beginPath();c.ellipse(x,y,Math.max(.001,rx),Math.max(.001,ry),0,0,Math.PI*2);c.fillStyle=fill;c.fill();}
export function drawFieldProp(canvas:HTMLCanvasElement|OffscreenCanvas,prop:FieldProp,scene:Scene):void{
 const {width,height,anchorX,anchorY}=propSpriteSize(prop);canvas.width=width;canvas.height=height;
 const context=canvas.getContext('2d') as Ctx|null;if(!context)return;const c:Ctx=context;
 const size=Math.max(12,prop.size),rnd=random(prop.id),ground=lighting[scene[1]][0],cold=['frost','ice','storm'].includes(scene[1]);
 const aqua=['brine','canal','fen'].includes(scene[1]);
 const stone:RGB=cold?[100,113,119]:aqua?[69,84,79]:[91,84,72];
 const wood:RGB=cold?[83,76,60]:[103,71,43],metal:RGB=[67,77,74],moss:RGB=aqua?[54,79,48]:[64,72,37],bone:RGB=[158,147,112],basalt:RGB=[48,46,49];
 const color=(rgb:RGB,amount=0,alpha=1)=>`rgba(${rgb.map((n,i)=>Math.round(Math.max(0,Math.min(255,n*.89+ground[i]*.11+amount)))).join(',')},${alpha})`;
 const mix=(a:RGB,b:RGB,k:number):RGB=>[a[0]*(1-k)+b[0]*k,a[1]*(1-k)+b[1]*k,a[2]*(1-k)+b[2]*k];
 c.translate(anchorX,anchorY);c.scale(size,size);c.lineJoin='round';c.lineCap='round';
 // Keep the world-plane grounding ellipse inside the declared blocker radius.
 // Taller shoulders, plumes and broken beams may overhang the perimeter.
 const base=prop.blocking&&prop.footprint>0?Math.min(.46,prop.footprint/size):.42;
 c.save();c.translate(.05,.045);c.scale(1,.38);const shadow=c.createRadialGradient(0,0,.02,0,0,base*1.24);shadow.addColorStop(0,'rgba(10,11,14,.59)');shadow.addColorStop(.55,'rgba(11,12,14,.32)');shadow.addColorStop(1,'rgba(12,12,16,0)');ellipse(c,0,0,base*1.24,base*1.18,shadow);c.restore();
 c.scale(base/.46,1);
 function texture(ps:readonly Point[],rgb:RGB,budget=48){
  const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  c.save();path(c,ps);c.clip();
  for(let i=0;i<budget;i++){
   const x=x0+(x1-x0)*rnd(),y=y0+(y1-y0)*rnd(),w=(.006+rnd()*.018),h=(.004+rnd()*.009);
   c.fillStyle=color(rgb,rnd()>.45?22:-34,.15+rnd()*.3);c.fillRect(x,y,w,h);
  }c.restore();
 }
 function face(ps:readonly Point[],rgb:RGB,light=0,budget=35,edge=true){
  const ys=ps.map(p=>p[1]),x0=ps[0][0],y0=Math.min(...ys),y1=Math.max(...ys);
  const g=c.createLinearGradient(x0,y0,x0+.13,y1+.001);g.addColorStop(0,color(rgb,light+15));g.addColorStop(.45,color(rgb,light));g.addColorStop(1,color(rgb,light-13));
  path(c,ps);c.fillStyle=g;c.fill();if(edge){c.lineWidth=.014;c.strokeStyle=color(rgb,-38,.9);c.stroke();}texture(ps,rgb,budget);
 }
 function chip(x:number,y:number,rx:number,ry:number,rgb:RGB,shade=0){
  const ps:Point[]=[];for(let i=0;i<7;i++){const a=i/7*Math.PI*2+.16,k=.76+rnd()*.25;ps.push([x+Math.cos(a)*rx*k,y+Math.sin(a)*ry*k]);}face(ps,rgb,shade,10);return ps;
 }
 function block(cx:number,cy:number,w:number,d:number,h:number,rgb:RGB,style:'crate'|'stone'|'metal'='stone'){
  const a:Point=[cx-w*.5,cy-d*.10],b:Point=[cx+w*.08,cy-d*.53],cc:Point=[cx+w*.5,cy-d*.12],dd:Point=[cx-w*.08,cy+d*.49];
  const high=(p:Point):Point=>[p[0],p[1]-h];const A=high(a),B=high(b),C=high(cc),D=high(dd);
  const left:Point[]=[A,D,dd,a],right:Point[]=[D,C,cc,dd],top:Point[]=[A,B,C,D];
  face(left,rgb,-4,50);face(right,rgb,-22,50);face(top,rgb,18,52);
  line(c,[A,B,C],color(rgb,45,.78),.015);line(c,[A,D,dd],color(rgb,22,.42),.011);
  if(style==='crate'){
   // Side plank seams + aged grain, reinforced diagonally with iron nails.
   for(let j=1;j<5;j++){const t=j/5,y=j/5*h;line(c,[[A[0],A[1]+y],[D[0],D[1]+y]],color(rgb,-34,.73),.012);line(c,[[D[0],D[1]+y],[C[0],C[1]+y]],color(rgb,-41,.8),.012);line(c,[[A[0],A[1]+y+.016],[D[0],D[1]+y+.016]],color(rgb,31,.3),.008);const l:Point=[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t],r:Point=[D[0]+(C[0]-D[0])*t,D[1]+(C[1]-D[1])*t];line(c,[l,r],color(rgb,-35,.72),.01);}
   const rim=.041;for(const [u,v] of [[A,D],[D,C],[A,a],[D,dd],[C,cc],[a,dd],[dd,cc]] as [Point,Point][]){line(c,[u,v],color(rgb,-36),rim);line(c,[u,v],color(rgb,7),rim*.63);}
   line(c,[A,dd],color(rgb,-33),.052);line(c,[A,dd],color(rgb,1),.029);line(c,[D,cc],color(rgb,-35),.049);line(c,[D,cc],color(rgb,-6),.025);for(const p of [A,D,C,dd,a,cc])ellipse(c,p[0],p[1],.012,.008,color(metal,-23));
  }else{
   const n=style==='metal'?2:Math.round(2+rnd()*2);for(let j=1;j<n;j++){const y=h*j/n;line(c,[[A[0],A[1]+y],[D[0],D[1]+y],[C[0],C[1]+y]],color(rgb,-26,.8),.014);}
   line(c,[[A[0]+w*.15,A[1]+h*.15],[A[0]+w*.2,A[1]+h*.39],[A[0]+w*.32,A[1]+h*.48]],color(rgb,-30,.65),.01);
  }
  return {a,b,cc,dd,A,B,C,D};
 }
 function barrel(cx:number,cy:number,w:number,h:number,rgb:RGB){
  const r=w/2,y=cy-h,ry=w*.23;
  c.beginPath();c.moveTo(cx-r*.83,y);c.bezierCurveTo(cx-r*1.12,y+h*.4,cx-r*1.08,cy-h*.25,cx-r*.79,cy);c.ellipse(cx,cy,r*.79,ry*.78,0,Math.PI,0,true);c.bezierCurveTo(cx+r*1.08,cy-h*.25,cx+r*1.12,y+h*.4,cx+r*.83,y);c.closePath();
  const g=c.createLinearGradient(cx-r,y,cx+r,y);g.addColorStop(0,color(rgb,-22));g.addColorStop(.32,color(rgb,22));g.addColorStop(.68,color(rgb,-2));g.addColorStop(1,color(rgb,-30));c.fillStyle=g;c.fill();c.lineWidth=.015;c.strokeStyle=color(rgb,-44);c.stroke();
  c.save();c.clip();for(let i=-4;i<=4;i++){const x=cx+i*r*.205;line(c,[[x,y],[cx+(x-cx)*1.17,y+h*.46],[x,cy+ry]],color(rgb,-31,.77),.01);line(c,[[x+.012,y],[cx+(x-cx)*1.18+.012,y+h*.42],[x+.012,cy+ry]],color(rgb,32,.3),.006);}for(let i=0;i<74;i++)c.fillStyle=color(rgb,rnd()>.5?-29:30,.25),c.fillRect(cx-r+2*r*rnd(),y+h*rnd(),.009+.009*rnd(),.016+.02*rnd());c.restore();
  ellipse(c,cx,y,r*.87,ry,color(rgb,-25));ellipse(c,cx-.01,y-.012,r*.77,ry*.85,color(rgb,17));for(let j=-2;j<=2;j++)line(c,[[cx-r*.56,y+j*ry*.25],[cx+r*.58,y+j*ry*.25+.034]],color(rgb,-27,.78),.01);
  for(const offset of [.16,.73]){c.beginPath();c.ellipse(cx,y+h*offset,r*(1.015-(offset>.65?.04:0)),ry*.9,0,.13,Math.PI-.13);c.lineWidth=.047;c.strokeStyle=color(metal,-18);c.stroke();c.lineWidth=.012;c.strokeStyle=color(metal,34);c.stroke();for(const x of [-.42,0,.42])ellipse(c,cx+x*w,y+h*offset+ry*.77,.012,.010,color(metal,30));}
  ellipse(c,cx-.17*r,y-.025,w*.043,w*.025,color(rgb,-36));
 }
 function rock(cx:number,cy:number,w:number,h:number,rgb:RGB,facets=1){
  const x=cx,y=cy;const a:Point=[x-w*.47,y-w*.04],b:Point=[x-w*.35,y-h*.56],d:Point=[x-w*.09,y-h*(.82+rnd()*.16)],e:Point=[x+w*.32,y-h*.73],f:Point=[x+w*.47,y-w*.14],g:Point=[x+w*.18,y+w*.10],k:Point=[x-w*.27,y+w*.14],q:Point=[x-w*.09,y-h*.39];
  face([a,b,d,q,k],rgb,3,46);face([d,e,f,q],rgb,16,41);face([q,f,g,k],rgb,-18,48);if(facets>0){face([b,d,q],rgb,29,25,false);face([e,f,q],rgb,-9,25,false);line(c,[b,d,e],color(rgb,38,.54),.009);line(c,[q,[x,y-h*.2],g],color(rgb,-34,.7),.012);}
  if(!cold&&rnd()>.35){for(let i=0;i<9;i++){const px=x-w*.26+rnd()*w*.29,py=y-h*.2+rnd()*h*.12;ellipse(c,px,py,w*(.025+rnd()*.035),w*.016,color(moss,rnd()*22-10,.8));}}
 }
 function timber(cx:number,cy:number,w:number,h:number,broken=true){
  const a:Point=[cx-w*.47,cy+.08],b:Point=[cx+w*.41,cy-.20],cc:Point=[cx+w*.48,cy-.09],d:Point=[cx-w*.38,cy+.17],A:Point=[a[0],a[1]-h],B:Point=[b[0],b[1]-h],C:Point=[cc[0],cc[1]-h],D:Point=[d[0],d[1]-h];
  face([A,B,C,D],wood,18,50);face([D,C,cc,d],wood,-19,48);face([A,D,d,a],wood,-4,16);line(c,[A,B],color(wood,40,.65),.014);
  for(let i=0;i<6;i++){const k=(i+1)/7;line(c,[[A[0]+(D[0]-A[0])*k,A[1]+(D[1]-A[1])*k],[B[0]+(C[0]-B[0])*k,B[1]+(C[1]-B[1])*k]],color(wood,-24,.62),.007);}
  if(broken){face([[B[0]-.07,B[1]],[B[0]+.045,B[1]-.025],[C[0]-.005,C[1]+.02],[B[0]-.15,B[1]+.03]],wood,34,12);}
 }
 function leaves(cx:number,cy:number,w:number,h:number,baseColor=moss){
  for(let i=0;i<65;i++){const a=rnd()*Math.PI*2,r=Math.sqrt(rnd()),x=cx+Math.cos(a)*w*.47*r,y=cy-h*.35+Math.sin(a)*h*.53*r;const rw=w*(.055+rnd()*.09),rh=rw*(.42+rnd()*.5),shade=Math.round((1-(y-(cy-h))/(h+.02))*25+rnd()*26-25);ellipse(c,x,y,rw,rh,color(baseColor,shade,.94));if(i%7===0)line(c,[[x-rw*.65,y],[x+rw*.32,y-rh*.43]],color(baseColor,45,.48),.007);}
 }
 function reeds(){for(let i=0;i<23;i++){const x=(rnd()-.5)*.7,y=(rnd()-.5)*.12,dx=(rnd()-.5)*.45,h=.25+rnd()*.65;line(c,[[x,y],[x+dx*.25,y-h*.45],[x+dx,y-h]],color(moss,-10+rnd()*45),.012+rnd()*.009);if(i%3===0){ellipse(c,x+dx,y-h,.022,.055,color(wood,15+rnd()*24));line(c,[[x+dx,y-h+.02],[x+dx-.015,y-h-.055]],color(wood,32,.6),.008);}}}
 function pillar(obelisk=false){
  block(0,.02,.74,.42,.12,stone);block(0,-.035,.58,.33,.12,stone);
  const w=obelisk?.34:.47,h=1.04+rnd()*.24,cy=-.23;
  if(obelisk){const A:Point=[-w*.5,cy-h+.17],B:Point=[.02,cy-h-.08],C:Point=[w*.5,cy-h+.18],d:Point=[.03,cy+.02],a:Point=[-w*.64,cy-.02],cc:Point=[w*.62,cy-.04];face([a,A,B,d],stone,3,55);face([B,C,cc,d],stone,-24,52);face([A,B,C,[.03,cy-h+.29]],stone,17,22);for(let j=0;j<5;j++){const yy=cy-.19-j*.145;line(c,[[.07,yy],[-.044,yy+.02],[.012,yy-.074]],color(stone,32,.64),.012);}}
  else{
   const y=cy-h;const left:Point[]=[[-w*.52,cy],[-w*.50,y+.07],[-w*.22,y-.025],[-.04,y+.08],[w*.18,y-.04],[w*.49,y+.095],[w*.49,cy],[.06,cy+.075]];
   face(left,stone,1,84);for(let j=-3;j<=3;j++){const x=j*w/7.5;line(c,[[x-.016,cy],[x,y+.12]],color(stone,-27,.8),.026);line(c,[[x+.008,cy-.013],[x+.014,y+.15]],color(stone,29,.53),.010);}for(const k of [.18,.61])line(c,[[-w*.51,cy-h*k],[.01,cy-h*k+.06],[w*.49,cy-h*k]],color(stone,-21,.85),.016);face([[-w*.50,y+.07],[-w*.22,y-.025],[-.04,y+.08],[w*.18,y-.04],[w*.49,y+.095],[.06,y+.17]],stone,24,35);line(c,[[-w*.27,y-.019],[-.10,y+.08],[.02,y+.058]],color(stone,44,.6),.011);
  }
 }
 switch(prop.kind){
  case 'crate':{
   block(-.10,.02,.61,.42,.52,wood,'crate');if(rnd()>.25)block(.28,.04,.33,.29,.31,mix(wood,[123,89,53],.35),'crate');if(rnd()>.38)block(-.13,-.50,.42,.34,.35,wood,'crate');break;
  }
  case 'barrel': barrel(-.06,.02,.73,.61,wood);if(rnd()>.62)barrel(.29,.05,.33,.32,mix(wood,[86,62,40],.3));break;
  case 'beam': timber(.0,-.02,.92,.19);timber(-.07,.09,.48,.08);break;
  case 'wreck': {
   timber(-.08,.08,.86,.12);timber(.06,-.01,.74,.15);face([[-.43,.06],[-.45,-.36],[-.27,-.68],[-.20,-.60],[-.24,-.35],[-.2,.01]],wood,13,50);face([[.16,-.03],[.19,-.57],[.31,-.65],[.35,-.55],[.32,-.15],[.36,-.03]],wood,-7,38);line(c,[[-.34,-.53],[-.26,-.26],[-.30,-.07]],color(wood,33,.65),.011);break;
  }
  case 'pillar':pillar(false);break;
  case 'obelisk':pillar(true);break;
  case 'sarcophagus':{
   const shape=block(0,.035,.79,.43,.26,stone);block(0,-.20,.83,.45,.10,mix(stone,[132,125,108],.3));const {A,D,C}=shape;line(c,[[A[0]+.07,A[1]-.04],[D[0],D[1]-.065],[C[0]-.07,C[1]-.03]],color(stone,-25,.8),.021);ellipse(c,-.19,-.35,.072,.029,color(stone,-16));line(c,[[-.12,-.32],[.16,-.42],[.20,-.39],[.06,-.25]],color(stone,27,.7),.029);for(let i=0;i<9;i++)ellipse(c,-.37+rnd()*.75,-.03+rnd()*.1,.02+rnd()*.04,.012,color(moss,10,.8));break;
  }
  case 'rock': rock(.05,.0,.83,.69,stone);if(rnd()>.35)rock(-.3,.06,.35,.27,mix(stone,basalt,.12));break;
  case 'rubble':for(let i=0;i<8;i++){const x=(rnd()-.5)*.77,y=(rnd()-.5)*.20;rock(x,y,.16+rnd()*.20,.11+rnd()*.24,stone);}break;
  case 'basalt':rock(-.16,.02,.66,.76,basalt);rock(.22,-.02,.46,.94,mix(basalt,stone,.1));rock(.30,.06,.28,.36,basalt);break;
  case 'vent':{
   const heat:RGB=[178,73,24];rock(-.07,.015,.76,.48,basalt);ellipse(c,-.04,-.25,.25,.115,color(basalt,-32));ellipse(c,-.055,-.253,.15,.058,color(heat,-12));line(c,[[-.19,-.25],[-.07,-.29],[.0,-.23],[.11,-.27]],color(heat,60,.8),.02);for(let i=0;i<6;i++){const x=-.13+rnd()*.27,y=-.29-rnd()*.16;ellipse(c,x,y,.008+rnd()*.013,.013+rnd()*.017,color(heat,60+rnd()*45,.40+rnd()*.39));}break;
  }
  case 'stump':{
   barrel(0,.015,.62,.39,mix(wood,stone,.18));ellipse(c,-.012,-.39,.287,.135,color(wood,23));for(let i=1;i<5;i++){c.beginPath();c.ellipse(-.01,-.391,.052*i,.022*i,.025,0,Math.PI*2);c.lineWidth=.010;c.strokeStyle=color(wood,-21,.68);c.stroke();}line(c,[[-.15,-.49],[-.07,-.39],[-.16,-.30]],color(wood,-34),.014);for(let i=0;i<6;i++){const x=(rnd()-.5)*.57,y=.04+rnd()*.07;face([[x-.035,y], [x+.04,y-.18],[x+.085,y+.012]],wood,-7,12);}break;
  }
  case 'bush':leaves(0,.03,.9,.75,aqua?moss:mix(moss,wood,.12));break;
  case 'reed':reeds();break;
  case 'log':{
   timber(0,.0,.93,.29,false);ellipse(c,-.39,-.01,.086,.15,color(wood,19));for(let i=1;i<4;i++){c.beginPath();c.ellipse(-.39,-.01,i*.023,i*.037,0,0,Math.PI*2);c.strokeStyle=color(wood,-27,.76);c.lineWidth=.009;c.stroke();}for(let i=0;i<4;i++)ellipse(c,-.2+rnd()*.32,-.25+rnd()*.08,.04,.022,color(moss,11,.8));break;
  }
  case 'ice':case 'crystal':{
   const rgb:RGB=prop.kind==='ice'?[125,164,174]:scene[1]==='seal'?[98,77,137]:[73,120,117];
   for(const [x,y,w,h] of [[-.26,.04,.28,.51],[.04,.035,.36,.91],[.30,.06,.27,.59]]){
    const top:Point=[x+w*.13,y-h],l:Point=[x-w*.46,y-h*.45],r:Point=[x+w*.5,y-h*.5],m:Point=[x+.03,y-h*.36],a:Point=[x-w*.32,y+.06],b:Point=[x+w*.3,y+.05],c0:Point=[x+.035,y+.12];face([top,l,a,m],rgb,12,22);face([top,r,b,m],rgb,-12,21);face([a,m,b,c0],rgb,-25,18);line(c,[l,top,r],color(rgb,67,.76),.012);line(c,[top,m,c0],color(rgb,40,.45),.008);
   }break;
  }
  case 'machine':{
   block(0,.08,.9,.53,.31,metal,'metal');block(-.09,-.21,.52,.37,.39,mix(metal,basalt,.17),'metal');barrel(.29,-.18,.32,.46,metal);const accent:RGB=scene[1]==='kiln'?[164,74,27]:[68,132,135];ellipse(c,-.06,-.45,.17,.095,color(metal,-30));ellipse(c,-.06,-.45,.12,.063,color(accent,26));line(c,[[-.35,-.26],[-.35,-.58],[-.24,-.69],[-.12,-.69]],color(metal,-28),.08);line(c,[[-.35,-.26],[-.35,-.58],[-.24,-.69],[-.12,-.69]],color(metal,26),.027);for(let i=0;i<6;i++)ellipse(c,-.36+i*.14,-.094,.018,.014,color(metal,37));break;
  }
  case 'fence':{
   for(const x of [-.39,.20])block(x,.03,.13,.13,.72,wood,'crate');timber(-.06,-.30,.85,.12);timber(-.06,-.50,.85,.10);line(c,[[-.39,-.65],[.20,-.24]],color(wood,-16),.035);break;
  }
  case 'bone':{
   for(let i=0;i<5;i++){const x=(rnd()-.5)*.6,y=(rnd()-.5)*.2,dx=.09+rnd()*.18,dy=-.12+rnd()*.11;line(c,[[x-dx,y-dy],[x,y],[x+dx,y+dy]],color(bone,-10+rnd()*25),.044);ellipse(c,x-dx,y-dy,.043,.023,color(bone,19));ellipse(c,x+dx,y+dy,.04,.027,color(bone,4));}ellipse(c,.08,-.09,.133,.105,color(bone,24));ellipse(c,.055,-.09,.027,.025,color(bone,-75));ellipse(c,.134,-.075,.026,.023,color(bone,-68));line(c,[[.027,-.014],[.123,.002]],color(bone,-36),.027);break;
  }
  case 'debris':default:{
   timber(.03,.015,.62,.08);for(let i=0;i<6;i++)chip((rnd()-.5)*.8,(rnd()-.5)*.20,.05+rnd()*.075,.03+rnd()*.05,i%2?wood:stone,rnd()*25-12);break;
  }
 }
}
