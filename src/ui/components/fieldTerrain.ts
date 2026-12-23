import { lighting, type Scene } from './battlefields';

function hash(x: number, y: number) {
  let k = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number) {
  const a = Math.floor(x), b = Math.floor(y);
  const u = x - a, v = y - b;
  return (hash(a,b)*(1-u) + hash(a+1,b)*u)*(1-v)
    + (hash(a,b+1)*(1-u) + hash(a+1,b+1)*u)*v;
}


// Gradient noise drives large contours. Fine value noise is shared with the orb renderer.
function gradient(i:number,j:number,x:number,y:number) {
  const k = (hash(i,j)*8)|0;
  return ((k&1)?x:-x) + ((k&2)?y:-y)*((k&4)?.36:1);
}
function perlin(x:number,y:number) {
  const i=Math.floor(x), j=Math.floor(y), a=x-i,b=y-j;
  const u=a*a*(3-2*a),v=b*b*(3-2*b);
  return (1-v)*((1-u)*gradient(i,j,a,b)+u*gradient(i+1,j,a-1,b))
    + v*((1-u)*gradient(i,j+1,a,b-1)+u*gradient(i+1,j+1,a-1,b-1));
}
const sat=(n:number)=>Math.max(0,Math.min(1,n));
const mod=(n:number,d:number)=>((n%d)+d)%d;

/** Walkable tiles sampled from the exact projected terrain pixels. Row-major, 1 = ground. */
export interface TerrainNav { cols:number; rows:number; cells:Uint8Array }
const NAV_TILE=20;
function navigation(raster:Uint8Array,w:number,h:number):TerrainNav {
  const cols=Math.ceil(w/NAV_TILE),rows=Math.ceil(h/NAV_TILE),cells=new Uint8Array(cols*rows);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x0=col*NAV_TILE,y0=row*NAV_TILE,x1=Math.min(x0+NAV_TILE,w),y1=Math.min(y0+NAV_TILE,h);
    let open=1;
    for(let y=y0;y<y1&&open;y++)for(let x=x0;x<x1;x++)if(raster[y*w+x]!==1){open=0;break;}
    cells[row*cols+col]=open;
  }
  return {cols,rows,cells};
}

/** A fixed, three-tile-wide connector at the midpoint of every horizontal
 * terrain chunk. Adjacent chunks agree on the port without sharing state or
 * generation order. Rows are clipped only for tiny test rasters. */
export function terrainConnectorRows(rows:number):number[]{
  const mid=Math.floor(rows/2);
  return [mid-1,mid,mid+1].filter(row=>row>=0&&row<rows);
}

// 0 = projected void, 1 = ground, 2 = water, 3 = cliff, 4 = lava.
// Keep the hazard type until the last projected pixel is painted so repairs
// can pick an appropriate visible deck rather than secretly open a collider.
function terrainRoute(nav:TerrainNav,allowHazards:boolean):number[] {
  const {cols,rows,cells}=nav,count=cols*rows;
  if(!count)return [];
  const mid=Math.floor(rows/2),start=mid*cols,end=start+cols-1;
  const cost=new Int32Array(count).fill(0x3fffffff),prev=new Int32Array(count).fill(-1);
  const done=new Uint8Array(count),queue=[start];let head=0;
  cost[start]=0;
  while(true){
    // The regular terrain path is a linear BFS. For rare disconnections
    // use a weighted shortest path over the small 60x32 navigation raster.
    let n=-1;
    if(allowHazards){
      let best=0x3fffffff;
      for(let i=0;i<count;i++)if(!done[i]&&cost[i]<best){best=cost[i];n=i;}
    }else if(head<queue.length)n=queue[head++];
    if(n<0)break;
    if(done[n])continue;done[n]=1;
    if(n===end)break;
    const x=n%cols,y=Math.floor(n/cols);
    for(const p of [x+1<cols?n+1:-1,x?n-1:-1,y?n-cols:-1,y+1<rows?n+cols:-1]){
      if(p<0||done[p]||(!allowHazards&&!cells[p]))continue;
      // Crossing a blocked tile costs more than any possible natural route.
      const c=cost[n]+(cells[p]?1:count+1);
      if(c<cost[p]){cost[p]=c;prev[p]=n;if(!allowHazards)queue.push(p);}
    }
  }
  if(!done[end])return [];
  const route=[end];
  while(route[route.length-1]!==start)route.push(prev[route[route.length-1]]);
  route.reverse();return route;
}

/** Connector repairs run after height projection: the visible deck, collision
 * classification and emitted-light overlay are altered in exactly the same
 * pixel writes. Natural ground is retained whenever the standard ports
 * already connect. Only a disconnected chunk needs an interior bridge. */
export function connectTerrainRaster(raster:Uint8Array,frame:Uint8ClampedArray,wash:Uint8ClampedArray,w:number,h:number,scene:Scene,world=0,seed=0):TerrainNav{
  const nav=navigation(raster,w,h),{cols,rows,cells}=nav;
  if(!cols||!rows)return nav;
  const [kind,light]=scene,repair=new Uint8Array(cells.length);
  const ports=terrainConnectorRows(rows);
  const fallback=kind==='kiln'?4:kind==='beach'||kind==='fen'||kind==='canal'||kind==='glacier'?2:3;
  const hazard=(col:number,row:number)=>{
    const sums=[0,0,0,0,0];
    for(let y=row*NAV_TILE;y<Math.min(h,(row+1)*NAV_TILE);y++)
      for(let x=col*NAV_TILE;x<Math.min(w,(col+1)*NAV_TILE);x++)sums[raster[y*w+x]]++;
    let type=fallback,max=0;
    for(const i of [2,3,4,0])if(sums[i]>max){max=sums[i];type=i===0?fallback:i;}
    return type;
  };
  const deck=(col:number,row:number,type:number,radius=1)=>{
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      const x=col+dx,y=row+dy;if(x<0||x>=cols||y<0||y>=rows)continue;
      const n=y*cols+x;
      // One consistent surface across the deck and its shallow landings.
      if(!repair[n])repair[n]=type;
      cells[n]=1;
    }
  };
  // A shared 60px seam connector guarantees overlap even between different
  // procedural landscapes. If natural ground already covers the port, do
  // nothing. Otherwise build a small landing extending into the chunk.
  for(const x of [0,cols-1]){
    const blocked=ports.find(row=>!cells[row*cols+x]);
    if(blocked!==undefined)deck(x,Math.floor(rows/2),hazard(x,blocked));
  }
  let route=terrainRoute(nav,false);
  if(!route.length){
    route=terrainRoute(nav,true);
    // Capture obstructed tiles before opening the repair neighborhood.
    const obstructed=route.filter(n=>!cells[n]);
    for(const n of obstructed){const x=n%cols,y=Math.floor(n/cols);deck(x,y,hazard(x,y));}
  }
  if(!repair.some(Boolean))return nav;
  const [ground]=lighting[light];
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const n=row*cols+col,type=repair[n];if(!type)continue;
    const wood=type===2&&kind!=='crypt'&&kind!=='glacier'&&kind!=='cavern';
    const lava=type===4;
    // Warm weathered planks over water; basalt across slag; local stone for
    // cliff, vault and rift causeways. Absolute world coordinates preserve
    // grain and masonry at seams without randomly changing adjacent decks.
    const base=wood?[112,87,63]:lava?[81,70,64]:[ground[0]*.68+35,ground[1]*.68+35,ground[2]*.68+35];
    for(let y=row*NAV_TILE;y<Math.min(h,(row+1)*NAV_TILE);y++)for(let x=col*NAV_TILE;x<Math.min(w,(col+1)*NAV_TILE);x++){
      const wx=x+world,pi=y*w+x,i=pi*4;
      const edge=Math.min(
        row===0||!repair[n-cols]?y-row*NAV_TILE:Infinity,
        row===rows-1||!repair[n+cols]?(row+1)*NAV_TILE-1-y:Infinity,
        col>0&&!repair[n-1]?x-col*NAV_TILE:Infinity,
        col<cols-1&&!repair[n+1]?(col+1)*NAV_TILE-1-x:Infinity);
      let shade=.88+.17*hash(wx,y+seed)+.13*noise(wx/23,y/9);
      if(wood){
        const course=Math.floor(y/13),join=mod(wx+course*29,51);
        shade+=.07*Math.sin((wx+course*47)/7)+.08*hash(course,Math.floor(wx/51));
        if(mod(y,13)<1||join<1)shade*=.52;
      }else{
        const px=wx+2*y,py=wx-2*y,course=Math.floor(py/33);
        if(mod(py,33)<1.5||mod(px+mod(course,2)*29,58)<1.5)shade*=.60;
        shade+=.18*hash(course,Math.floor(px/58));
      }
      if(edge<2)shade*=.65;
      else if(edge<4)shade*=1.14;
      frame[i]=base[0]*shade;frame[i+1]=base[1]*shade;frame[i+2]=base[2]*shade;frame[i+3]=255;
      wash[i]=wash[i+1]=wash[i+2]=wash[i+3]=0;
      raster[pi]=1;
    }
  }
  // Re-derive from the final projected and painted pixels, never from an
  // optimistic path flag. The center ports and repair route are now dry.
  return navigation(raster,w,h);
}
// A smooth bounded coordinate for the large contours keeps actual ground in
// every scrolling chunk. Fine surface detail still samples absolute world X.
// Shore's broad cliff-and-sand composition gets slightly more dry land, with
// the angle mirrored by seed just as in the original preview.
function macroX(raw:number,shore:boolean){
  return shore ? .43+.31*Math.sin((raw-.43)*3.2) : .5+.36*Math.sin((raw-.5)*2.6);
}

// Distance between the two nearest Voronoi sites produces stone seams and ice fissures.
function seam(x:number,y:number) {
  let first=10, second=10;
  for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++) for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++) {
    const dx=i+.1+.8*hash(i,j)-x, dy=j+.1+.8*hash(j+47,i)-y;
    const d=dx*dx+dy*dy;
    if(d<first){second=first;first=d;} else if(d<second) second=d;
  }
  return second-first;
}

export function paintTerrain(canvas:HTMLCanvasElement|OffscreenCanvas, overlay:HTMLCanvasElement|OffscreenCanvas, [kind,light,motif]: Scene, seed:number, world=0) {
  const ctx=canvas.getContext('2d'), fx=overlay.getContext('2d');
  const {width:w,height:h}=canvas;
  if(!ctx||!fx){
    // A failed canvas cannot imply ground: publish a fully blocked mask.
    const cols=Math.ceil(w/NAV_TILE),rows=Math.ceil(h/NAV_TILE);
    return {cols,rows,cells:new Uint8Array(cols*rows)};
  }
  const frame=ctx.createImageData(w,h), wash=fx.createImageData(w,h);
  const raster=new Uint8Array(w*h);
  const [ground,accent]=lighting[light];
  const previous=new Float32Array(w);
  const phase=seed%763, flip=seed%2===1;
  const offset=hash(phase,7)*.07;
  const snow=light==='frost'||light==='ice';
  const tufts:number[]=[];
  const macroU=new Float64Array(w),macroA=new Float64Array(w);
  for(let x=0;x<w;x++){
    const raw=(x+world)/w;
    macroU[x]=macroX(raw,kind==='beach');
    macroA[x]=macroX(flip?1-raw:raw,kind==='beach');
  }
  // Sample in world space, then project each height column back-to-front.
  // Geometry is independent of the simulation and never advances the combat RNG.
  for(let y=0;y<h+106;y++){
    let left=0;
    const v=y/h;
    for(let x=0;x<w;x++){
      const wx=x+world;
      const u=macroU[x], a=macroA[x];
      const X=wx+phase*13,Y=y+phase*7;
      const n=perlin(X/114,Y/67), fine=noise(X/14,Y/8)-.5, grain=hash(X,Y);
      const rough=n*.078+fine*.022+(grain-.5)*.003;
      let r:number=ground[0],g:number=ground[1],b:number=ground[2];
      let z=2*n+fine+.19*grain, shade=1, pulse=0, glow=0, water=-1, grass=0, cliff=0, blocked=false;
      const axis=v+.42*(a-.5);
      const bank=axis+rough;
      const px=wx+2*y+2400, py=wx-2*y+2400;
      switch(kind){
        case 'beach': {
          // A continuous headland and a tidal shelf running out of frame.
          const shore=.901-.22*(v-.5)-offset*.35+.041*Math.sin(v*7+phase);
          const shelf=.86-.29*Math.max(0,v-.65);
          water=a-(shore+shelf+Math.sqrt((shore-shelf)**2+.001))*.5-rough*.77;
          if(motif==='inlet')water=Math.max(water,.15-v-.19*a+rough);
          grass=sat((.26-a-.35*v+rough*2+offset)*18);
          cliff=sat((.19-a-.32*v+rough*1.6)*9);
          const wet=sat(1+water*13);
          shade-=wet*.26;
          z*=1-wet;
          if(water<0) shade+=.045*Math.sin(250*water+fine*3)*wet;
          break;
        }
        case 'fen': {
          const pool=perlin(phase+u*4,v*3.7)*.21;
          water=Math.max(.14-v+pool+rough, v-.84+pool-rough, .038-a+rough+pool*.55+.066*Math.sin(v*10+phase));
          const margin=Math.max(.135-a,a-.865,.17-v,v-.82)+rough*.6;
          if(motif==='flooded')water=Math.max(.13-v+.1*(a-.5),v-.81+.1*(a-.5))+rough*.56;
          water=Math.min(water,margin);
          grass=sat(1+water*8+fine+n);
          if(water<0 && Math.abs(water+.024)<.015 && grain>.982)tufts.push(x,y);
          shade+=n*.34;
          break;
        }
        case 'canal': {
          if(motif==='warehouse'){
            // Split planks run down to the water. The incoming tide creeps
            // unevenly between courses, leaving darker waterlogged ends.
            const line=y+.26*wx, course=Math.floor(line/15);
            const joint=mod(wx-1.1*y+1200+hash(course,phase)*95,113);
            const end=.85+.14*(1-v)+.07*hash(course,phase);
            water=Math.max(a-end, .09-a+.065*Math.sin(v*6)+rough);
            const damp=sat(1+water*5);
            const grainLine=noise(X/55,line*.6);
            r=123-51*damp;g=92-23*damp;b=67+7*damp;
            shade=.72+.25*hash(course,phase)+.26*grainLine;
            if(mod(line,15)<1.4||joint<1.8){shade*=.58;z-=1;}
            if(water<0)z+=3+hash(course,phase);
            break;
          }
          const cut=a+.29*v;
          const d=Math.min(cut-.225,1.065-cut);
          water=-d;
          const lip=Math.abs(d-.022);
          z+=d>0?(d<.046?11:6):0;
          shade+=lip<.023?.31:mod(Math.floor(px/32)+Math.floor(py/63),2)*.06;
          if(d>0&&(mod(px,32)<1.6||mod(py,63)<1.6))shade-=.25;
          break;
        }
        case 'grove': case 'farm': case 'road': {
          const curve=.49+.32*(a-.5)+.12*Math.sin(a*6+phase)+rough;
          const d=Math.abs(v-curve);
          grass=sat((d-(kind==='grove'?.15:.22)+rough)*13);
          if(kind==='farm'){
            const furrow=Math.sin((px+fine*5)/5);
            z+=3*grass*furrow; shade+=grass*.14*furrow;
          } else if(kind==='road'){
            z-=sat(1-Math.abs(d-.085)*86)*1.7;
            shade+=sat(1-d*4)*.23;
          } else {
            shade+=.42*perlin(X/64,Y/68);
            z+=grass*(4+8*n);
          }
          break;
        }
        case 'pass': case 'cavern': {
          const shelf=kind==='pass' ? .26-bank : .21-v+rough+.07*Math.sin(phase+u*8);
          cliff=sat((shelf+offset)*8);
          const edge=kind==='pass'?bank-.91:Math.max(.11-a+rough,v-.88+rough*2);
          cliff=Math.max(cliff,sat(edge*8));
          if(kind==='cavern')glow=sat(1-Math.abs(shelf+.045)*9)*.66;
          if(snow)shade+=.16*Math.sin(38*bank+n*5);
          break;
        }
        case 'flats': case 'glacier': {
          const line=seam(X/84+n*.2,Y/40+fine*.03);
          const ice=kind==='glacier';
          shade+=line<.035?-.27:line<.06?.18:.12*n;
          if(ice){
            water=(.17-Math.abs(v+.4*a-.22+rough))*.85;
            glow=sat(1-line*11)*.82;
          }else shade+=.24*sat(1-Math.abs(bank-.7)*8);
          break;
        }
        case 'laboratory': {
          // Riveted metal panels, bevelled joins and inset coolant conduits.
          const section=mod(px+phase,154), panel=mod(py+phase,102);
          const edge=Math.min(section,154-section,panel,102-panel);
          const bolt=Math.hypot(Math.min(section,154-section)-9,Math.min(panel,102-panel)-9);
          shade+=.11*hash(Math.floor((px+phase)/154),Math.floor((py+phase)/102))+.07*Math.sin(py/17);
          if(edge<3){z-=1;shade*=.51;}
          if(edge>=3&&edge<5)shade+=.22;
          if(bolt<3){z+=1;shade+=.18;}
          const pipe=motif==='cascade'?v-.12:axis-.48;
          const distance=motif==='crossing'?Math.min(Math.abs(pipe-.35),Math.abs(a+.36*v-.29)):
            Math.abs(Math.abs(pipe)-.39);
          if(distance<.065){
            const rib=Math.abs(distance-.046);
            z+=rib<.009?5:2;
            shade+=rib<.004?.31:-.23;
            if(distance<.027&&distance>.008){
              glow=.88+.17*Math.sin((wx-y)/19);
              pulse=.52;
            }
          }
          glow+=.52*sat(1-distance*11);
          break;
        }
        case 'kiln': {
          // Raised brick causeway between offset runs of slag.
          const along=a+.4*v;
          const vertical=Math.min(along-.245,1.165-along);
          const across=v-.34*a;
          const horizontal=Math.min(across+.05+offset,.75-across);
          const d=motif==='crossing'?Math.min(vertical,horizontal):motif==='cascade'?
            Math.min(v-.13-offset,.85-v):horizontal;
          const row=Math.floor(py/22), joint=Math.min(mod(py,22),mod(px+mod(row,2)*23,47));
          const soot=sat(.44+n*.8+fine*.27);
          shade+=hash(row,Math.floor((px+mod(row,2)*23)/47))*.19-.1-.22*soot;
          if(joint<1.8){z-=.64*(1-soot);shade-=.25*(1-soot);}
          if(d<.045){
            const rim=Math.abs(d+.045);
            const grate=mod(px,74);
            if(d>0||rim>.048||grate<9){
              z+=5; shade=grate<9?.52:.8;
              if(grate<2||Math.abs(d-.035)<.004)shade+=.5;
            } else {
              blocked=true;z=-3; const heat=sat(.68+n+fine*.64+grain*.2);
              r=248;g=51+151*heat;b=20*heat;
              pulse=.65*heat;
            }
          }
          glow=sat(1-Math.abs(d+.04)*5)**2;
          break;
        }
        case 'rift': case 'chapel': {
          const broken=kind==='rift';
          const d=Math.hypot((u-.5)*1.26,v-.49);
          const angle=Math.atan2(v-.49,(u-.5)*1.26);
          const line=seam(X/112,Y/61);
          const ring=Math.min(Math.abs(d-.29),Math.abs(d-.31),Math.abs(d-.45));
          shade+=line<.014?-.24:n*.08;
          const engraving=motif==='seal'&&(ring<.004 || (d>.31&&d<.45&&Math.abs(Math.cos(angle*12))<.055));
          const aisle=Math.abs(axis-.5);
          if(motif==='aisle'&&aisle<.17){ r+=28; g*=.72; b*=.79; }
          if(engraving || (motif==='aisle'&&Math.abs(aisle-.16)<.006)){
            const gilt=sat(.72+n+.4*fine);r+=128*gilt;g+=88*gilt;b+=25*gilt;
          }
          if(broken){
            const split=motif?Math.min(a+.38*v-.21,1.16-a-.38*v)+rough:Math.min(bank-.084,.91-bank);
            const fissure=sat(1-line*23)*sat(1.32-split*4);
            glow=sat(1-Math.abs(split)*8)+fissure;
            pulse=glow*.42;
            if(split<0){blocked=true;r=18;g=11;b=39;z=-12;shade=.62+grain*.15;glow*=.36;}
            else z+=sat(1-split*9)*9;
          }else{
            const beam=sat(1-Math.abs(mod(px,220)-110)/64);
            glow=beam*.4;shade+=beam*.24;
          }
          break;
        }
        case 'street': case 'stair': case 'crypt': {
          if(motif==='tide'){
            // Submerged outer stairs and incised limestone.
            water=Math.max(v-.86+.105*(a-.5),.11-v-.14*(a-.5))+rough*.7;
            const ledge=Math.max(0,Math.floor((.09+water)*39));
            const row=Math.floor(py/54), seam=Math.min(mod(py,54),mod(px+mod(row,2)*42,84));
            const mark=Math.abs(mod(px+9,84)-42)+Math.abs(mod(py,54)-27);
            const damp=sat(1+water*6);
            shade=.98+.14*hash(row,Math.floor(px/84))-.37*damp;
            z+=Math.max(0,10-ledge*3);
            if(seam<2){z-=.9;shade*=.68;}
            if(mark<10&&mark>8&&hash(row,Math.floor(px/84))>.68)glow=.68;
            glow+=damp*.6;
            break;
          }
          const row=Math.floor(px/38), joint=Math.min(mod(px,38),mod(py+mod(row,2)*35,71));
          if(joint<2){z-=.9;shade-=.22;}
          shade+=.15*hash(row,Math.floor(py/71));
          if(kind==='stair'){
            const step=mod(y+.27*wx,39);
            z+=step*.22;shade+=step<4?.26:0;
          }else if(kind==='crypt'){
            const vault=mod(px,223);
            z+=vault<24?6:0;shade*=.74+.38*Math.sin(vault/72);
            glow=sat(1-Math.abs(vault-25)/45)*.52;
          }else{
            const walk=Math.abs(axis-.48);
            if(walk>.31){z+=6;shade*=.74;}
            if(Math.abs(walk-.32)<.012)shade+=.46;
          }
          break;
        }
      }
      if(grass>.01){
        const burnt=light==='ash';
        r+=(burnt?59-r:68-r)*grass;g+=((burnt?47:94)-g)*grass;b+=((burnt?43:49)-b)*grass;
        z+=grass*(grain+2*n);
        if(grain>.991&&grass>.48&&water<0&&cliff<.1)tufts.push(x,y-z);
      }
      if(cliff>0){
        const block=seam(X/49,Y/26);
        z+=cliff*(27+(n+.6)*29+Math.min(9,block*26));
        r=snow?143:63;g=snow?161:62;b=snow?181:69;
        shade*=.86+block*.36;
      }
      if(water>=0){
        z=0;
        const fen=kind==='fen';
        const depth=sat(water*6+n*.2);
        const wave=noise(X/28,Y/2.7);
        const crest=water+.008*wave;
        const foam=fen?.12: sat(1-crest*47)*1.32+.83*sat(1-Math.abs(crest-.055)*87)*wave;
        pulse=fen?wave*.12:sat(1-Math.abs(crest-.033)*45)*(.4+wave);
        r=(fen?32:8)+foam*156;g=(fen?99:156)-depth*(fen?44:100)+foam*96;
        b=(fen?70:165)-depth*(fen?29:80)+foam*78;
        shade=.83+.23*wave+.14*grain;
      }
      // Classify the surface before projection and copy the classification
      // in the identical writes as the color pixel. Water, lava and void,
      // as well as visibly raised cliff faces, are never traversable. Low
      // floor seams, steps, grass and walkway bevels remain ground.
      const walkable=!blocked&&water<0&&cliff===0;
      const back=previous[x];
      const slope=(z-(x?left:z))*.4+(z-back)*.35;
      previous[x]=left=z;
      shade*=Math.max(.32,Math.min(1.64,1+.24*n+.18*fine+.13*(grain-.5)+slope));
      const end=Math.min(h,Math.round(y-z)+1);
      for(let j=Math.max(0,Math.round(y-Math.max(z,back)));j<end;j++){
        const pi=j*w+x,i=pi*4;
        raster[pi]=walkable?1:water>=0?2:cliff>0?3:kind==='kiln'?4:0;
        const value=j<end-1?shade*.72:shade;
        frame.data[i]=r*value+accent[0]*glow;
        frame.data[i+1]=g*value+accent[1]*glow;
        frame.data[i+2]=b*value+accent[2]*glow;
        frame.data[i+3]=255;
        wash.data[i+3]=0;
        if(pulse>0){
          wash.data[i]=water>=0?191:accent[0]*2;
          wash.data[i+1]=water>=0?248:accent[1]*2;
          wash.data[i+2]=water>=0?255:accent[2]*2;
          wash.data[i+3]=pulse*160;
        }
      }
    }
  }
  const nav=connectTerrainRaster(raster,frame.data,wash.data,w,h,[kind,light,motif],world,seed);
  ctx.putImageData(frame,0,0);fx.putImageData(wash,0,0);
  for(let i=0;i<tufts.length;i+=2){
    const x=tufts[i], y=tufts[i+1];
    const size=kind==='fen'?14:7;
    for(let j=0;j<5;j++){
      ctx.strokeStyle=['#171d19a3','#445029bc','#b6a75587','#21251b91','#d7b56675'][j];
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+j*2-4,y-size*hash(i,j));ctx.stroke();
    }
  }
  return nav;
}
