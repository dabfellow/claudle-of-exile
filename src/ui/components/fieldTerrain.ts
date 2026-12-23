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
const smooth=(a:number,b:number,n:number)=>{const t=sat((n-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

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
        const px=wx,py=y,course=Math.floor(py/33);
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
/** Autotile material transitions on the final projected pixels, with a 2px
 * overscan supplied by the world generator on both horizontal edges. A
 * material identifies the dry surface (1 soil, 5 timber, 6 stone) or hazard
 * (2 water, 3 wall/cliff, 4 lava). Layout and walkability never change here.
 * The same material-neighbor pattern produces the same texture across seams. */
export function paintTerrainMaterialJoins(frame:Uint8ClampedArray,materials:Uint8Array,w:number,h:number,pad:number,world=0,seed=0){
  const stride=w+2*pad;
  const dry=(m:number)=>m===1||m===5||m===6;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const m=materials[y*stride+x+pad];
    if(!m)continue;
    // A cardinal-neighbour mask determines the edge material. Look one and
    // two pixels out, mirroring no absent sample at the world chunk boundary.
    const a=y*stride+x+pad;
    let neighbor=0,distance=3;
    for(let radius=1;radius<=2&&distance===3;radius++){
      const l=materials[a-radius],r=materials[a+radius],t=y>=radius?materials[a-radius*stride]:m,b=y+radius<h?materials[a+radius*stride]:m;
      // Same cardinal order on both sides of a chunk seam. Avoid allocating
      // temporary arrays for each of the 768,000 projected pixels.
      if(l&&l!==m){neighbor=l;distance=radius;}
      if(r&&r!==m&&(!neighbor||!dry(r)&&dry(neighbor))){neighbor=r;distance=radius;}
      if(t&&t!==m&&(!neighbor||!dry(t)&&dry(neighbor))){neighbor=t;distance=radius;}
      if(b&&b!==m&&(!neighbor||!dry(b)&&dry(neighbor))){neighbor=b;distance=radius;}
    }
    if(!neighbor)continue;
    const i=(y*w+x)*4,noise=.8+.2*hash(world+x,y+seed),fade=distance===1?1:.45;
    let scale=1,rr=0,gg=0,bb=0;
    if(dry(m)){
      if(neighbor===2){scale=1-.18*fade;gg=4*fade;bb=5*fade;} // wet coping/silt
      else if(neighbor===3)scale=1-.30*fade; // wall foot, contact shadow
      else if(neighbor===4){scale=1-.19*fade;rr=6*fade;} // cooled slag rim
      else if(m===5&&neighbor===6){scale=1-.20*fade;} // wooden threshold
      else if(m===6&&neighbor===5){scale=1+.12*fade;} // beveled stone edge
    }else if(m===2&&dry(neighbor)){rr=7*fade;gg=12*fade;bb=13*fade;}
    else if(m===3&&dry(neighbor))scale=1+.11*fade;
    else if(m===4&&dry(neighbor))scale=1-.17*fade;
    frame[i]=frame[i]*scale+rr*noise;frame[i+1]=frame[i+1]*scale+gg*noise;frame[i+2]=frame[i+2]*scale+bb*noise;
  }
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
  // A small overscan gives the autotile pass the true adjacent world pixels
  // at x=0 and x=w-1, without loading or depending on another chunk.
  const pad=2,stride=w+2*pad,projected=new Uint8Array(stride*h),materials=new Uint8Array(stride*h);
  const [ground,accent]=lighting[light];
  const previous=new Float32Array(stride);
  const phase=seed%763, flip=seed%2===1;
  const offset=hash(phase,7)*.07;
  const snow=light==='frost'||light==='ice';
  const defaultFloorMaterial=(['canal','crypt','kiln','laboratory','chapel','street','stair'].includes(kind))?6:1;
  const tufts:number[]=[];
  const macroU=new Float64Array(stride),macroA=new Float64Array(stride);
  for(let col=0;col<stride;col++){
    const raw=(col-pad+world)/w;
    macroU[col]=macroX(raw,kind==='beach');
    macroA[col]=macroX(flip?1-raw:raw,kind==='beach');
  }
  // Sample in world space, then project each height column back-to-front.
  // Geometry is independent of the simulation and never advances the combat RNG.
  for(let y=0;y<h+106;y++){
    let left=0;
    const v=y/h;
    for(let col=0;col<stride;col++){
      const x=col-pad,wx=x+world;
      const u=macroU[col], a=macroA[col];
      const X=wx+phase*13,Y=y+phase*7;
      const n=perlin(X/114,Y/67), fine=noise(X/14,Y/8)-.5, grain=hash(X,Y);
      const rough=n*.078+fine*.022+(grain-.5)*.003;
      let r:number=ground[0],g:number=ground[1],b:number=ground[2];
      let z=2*n+fine+.19*grain, shade=1, pulse=0, glow=0, water=-1, grass=0, cliff=0, blocked=false, wall=false;
      let floorMaterial=defaultFloorMaterial;
      const axis=v+.42*(a-.5);
      const bank=axis+rough;
      const px=wx+2400, py=y+2400;  // orthographic world-space material courses
      switch(kind){
        case 'beach': {
          // A continuous headland and a tidal shelf running out of frame.
          const shore=.901-.22*(v-.5)-offset*.35+.041*Math.sin(v*7+phase);
          const shelf=.86-.29*Math.max(0,v-.65);
          water=a-(shore+shelf+Math.sqrt((shore-shelf)**2+.001))*.5-rough*.77;
          if(motif==='inlet')water=Math.max(water,.15-v-.19*a+rough);
          // The coast remains a coast at every world position: a shallow
          // tidal margin at the lower edge, well outside the broad dry path.
          water=Math.max(water,v-.93+.025*Math.sin(wx/270+phase)+rough*.43);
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
          if(water<0 && Math.abs(water+.024)<.015 && grain>.982)if(x>=0&&x<w)tufts.push(x,y);
          shade+=n*.34;
          break;
        }
        case 'canal': {
          if(motif==='warehouse'){
            // A drowned dockside building, viewed straight down. All geometry
            // is in absolute world coordinates so warehouse bays and the quay
            // continue cleanly through a scrolling chunk seam.
            const bankNoise=perlin(X/290,phase/17);
            const tideTop=.125+.024*Math.sin(wx/270+phase)+bankNoise*.055;
            const tideBottom=.875+.027*Math.sin(wx/320+phase*.6)+bankNoise*.05;
            water=Math.max(tideTop-v,v-tideBottom)+rough*.32;
            const alongBuilding=wx+phase*2,unit=344;
            const bayIndex=Math.floor(alongBuilding/unit),bay=mod(alongBuilding,unit),side=v<.5?1:2;
            const roomSeed=phase+side*149;
            // Each room has its own loading opening, floor and partition;
            // opposite sides need not mirror one another.
            const doorCentre=105+134*hash(bayIndex,roomSeed),doorHalf=37+39*hash(bayIndex+37,roomSeed);
            const door=Math.abs(bay-doorCentre)<doorHalf;
            const horizontal=Math.min(Math.abs(v-.222),Math.abs(v-.778))*h;
            const partitionIndex=Math.round(alongBuilding/unit);
            const vertical=Math.abs(alongBuilding-partitionIndex*unit);
            const partitionKind=hash(partitionIndex,roomSeed+81);
            const partitionReach=.31+.09*hash(partitionIndex,roomSeed+21);
            const crossWall=partitionKind>.22&&vertical<8+partitionKind*5&&((v>.225&&v<partitionReach)||(v>1-partitionReach&&v<.775));
            const outerWall=horizontal<9+2*hash(bayIndex,roomSeed+11)&&!door;
            wall=(crossWall||outerWall)&&water<0;
            if(wall){
              // Solid masonry wall tops, weathered capstones, dark bevels and
              // mortar. A door is an actual opening, not just a painted door.
              const edge=crossWall?11-vertical:10-horizontal;
              const along=crossWall?py:px,across=crossWall?px:py;
              const stone=Math.floor(along/34),joint=mod(along+Math.floor(across/18)*17,34);
              r=78;g=79;b=73;
              shade=.88+.14*hash(stone,phase)+.09*n;
              if(joint<1.8)shade*=.61;
              if(edge<2)shade*=.64;else if(edge<4)shade*=1.15;
              z+=8;blocked=true;
              break;
            }
            const upper=.385+.023*perlin(wx/420,phase/27),lower=.61+.026*perlin(wx/440,phase/31+8);
            const aisle=smooth(upper-.01,upper+.012,v)*(1-smooth(lower-.012,lower+.01,v));
            const quay=1-smooth(.211,.235,v)+smooth(.765,.789,v);
            const roomStone=hash(bayIndex,roomSeed+219)>.72;
            const roomDepth=(side===1?v-.222:.778-v)*h;
            const loadingPad=door&&roomDepth>0&&roomDepth<45+45*hash(bayIndex,roomSeed+48);
            const apron=sat(Math.max(aisle,quay,(door&&horizontal<18)||loadingPad||roomStone?1:0));
            floorMaterial=apron>.5?6:5;
            const rotated=hash(bayIndex,roomSeed+78)>.68;
            const boardAlong=rotated?py:px,boardAcross=rotated?px:py;
            const plankY=mod(boardAcross,22),course=Math.floor(boardAcross/22);
            const boardX=mod(boardAlong+hash(course,phase)*90,124),board=Math.floor((boardAlong+hash(course,phase)*90)/124);
            const grainLine=rotated?noise(X/3.6,Y/64)*.14:noise(X/64,Y/3.6)*.14;
            const boardTone=.84+.22*hash(course,board)+grainLine+.09*n;
            let woodShade=boardTone;
            if(plankY<1.5||boardX<1.6)woodShade*=.62;
            else if(plankY<3)woodShade*=1.08;
            const nail=(boardX<5||boardX>119)&&Math.abs(plankY-11)<1.2;
            if(nail)woodShade*=.54;
            // Water rot, chipped/superseded boards, and damp stone are subtle
            // material repairs, not deep holes or invisible collisions.
            const damage=perlin(X/84,Y/71)+.14*perlin(X/23,Y/27);
            const rot=smooth(.13,.43,damage);
            woodShade*=1-.23*rot;
            const repairAlong=mod(boardAlong,62),repairAcross=mod(boardAcross,44);
            if(rot>.62&&repairAlong>7&&repairAlong<53&&repairAcross>4&&repairAcross<40)woodShade*=.83;
            const row=Math.floor(py/29),tileX=mod(px+mod(row,2)*29,58),tileY=mod(py,29);
            const tile=Math.floor((px+mod(row,2)*29)/58);
            const grout=Math.min(tileX,58-tileX,tileY,29-tileY);
            let stoneShade=.89+.18*hash(row,tile)+.07*n+.04*fine;
            if(grout<1.2)stoneShade*=.57;else if(grout<2.6)stoneShade*=1.12;
            stoneShade*=1-.13*smooth(.2,.44,damage);
            r=mix(99*woodShade,83*stoneShade,apron);
            g=mix(80*woodShade,86*stoneShade,apron);
            b=mix(63*woodShade,79*stoneShade,apron);
            // Roughly dressed coping stones separate the warehouse from the
            // outside dock; loading thresholds and the central aisle stay flat.
            shade=.96+.12*n+.06*grain;
            z+=mix(1.2,2.5,apron);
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
              blocked=true;z=-3; const heat=sat(.65+n+fine*.65+grain*.2);
              const crust=sat(1-Math.max(0,Math.min(-d,.093+d))*92);
              r=mix(171+56*heat,112,crust*.55);g=mix(47+84*heat,47,crust*.5);b=15+13*heat;
              pulse=.26*heat;
            }
          }
          glow=.27*sat(1-Math.abs(d+.04)*5)**2;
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
            glow+=damp*.22;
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
        if(grain>.991&&grass>.48&&water<0&&cliff<.1)if(x>=0&&x<w)tufts.push(x,y-z);
      }
      if(cliff>0){
        const block=seam(X/49,Y/26);
        z+=cliff*(27+(n+.6)*29+Math.min(9,block*26));
        r=snow?143:63;g=snow?161:62;b=snow?181:69;
        shade*=.86+block*.36;
      }
      // Signed procedural water edges are shared by the visible material and
      // the collision raster. Blend a narrow damp/eroded margin on the land,
      // preserving dry footing; no bright cutout line or blue halo on ground.
      if(water<0&&water>-.09&&!wall&&cliff===0){
        const wet=smooth(-.09,0,water),dirt=.45+.55*noise(X/17,Y/13);
        const amount=wet*(.24+.14*dirt);
        r=mix(r,r*.57+9,amount);g=mix(g,g*.69+8,amount);b=mix(b,b*.82+6,amount);
        shade*=1-.12*wet;
      }
      if(water>=0){
        z=0;
        const fen=kind==='fen',ice=kind==='glacier';
        const depth=sat(water*6+n*.13),wave=noise(X/39,Y/5.5);
        const crest=water+.004*(wave-.5);
        // Restrained foamy ridges, interrupted by the same world-coherent
        // wave field; the shore is contiguous rather than clipped neon pools.
        const foam=fen?.035:.43*sat(1-crest*105)*(.45+.55*wave)+.16*sat(1-Math.abs(crest-.035)*105)*wave;
        pulse=fen?wave*.025:.075*sat(1-Math.abs(crest-.019)*54)*wave;
        const shallow=1-depth;
        r=(fen?31:ice?47:26)+shallow*11+foam*88;
        g=(fen?61:ice?80:67)+shallow*25+foam*77;
        b=(fen?49:ice?98:72)+shallow*27+foam*76;
        shade=.83+.19*wave+.075*grain;
        glow=0;
      }
      // Classify the surface before projection and copy the classification
      // in the identical writes as the color pixel. Water, lava and void,
      // as well as visibly raised cliff faces, are never traversable. Low
      // floor seams, steps, grass and walkway bevels remain ground.
      const walkable=!blocked&&water<0&&cliff===0;
      const back=previous[col];
      const slope=(z-(col?left:z))*.4+(z-back)*.35;
      previous[col]=left=z;
      shade*=Math.max(.32,Math.min(1.64,1+.24*n+.18*fine+.13*(grain-.5)+slope));
      const end=Math.min(h,Math.round(y-z)+1);
      for(let j=Math.max(0,Math.round(y-Math.max(z,back)));j<end;j++){
        const pi=j*stride+col,category=walkable?1:water>=0?2:cliff>0||wall?3:kind==='kiln'?4:0;
        projected[pi]=category;materials[pi]=walkable?floorMaterial:category;
        if(x<0||x>=w)continue;
        const i=(j*w+x)*4,value=j<end-1?shade*.72:shade;
        frame.data[i]=r*value+accent[0]*glow;
        frame.data[i+1]=g*value+accent[1]*glow;
        frame.data[i+2]=b*value+accent[2]*glow;
        frame.data[i+3]=255;
        wash.data[i+3]=0;
        if(pulse>0){
          wash.data[i]=water>=0?122:accent[0]*2;
          wash.data[i+1]=water>=0?160:accent[1]*2;
          wash.data[i+2]=water>=0?165:accent[2]*2;
          wash.data[i+3]=pulse*160;
        }
      }
    }
  }
  paintTerrainMaterialJoins(frame.data,materials,w,h,pad,world,seed);
  const raster=new Uint8Array(w*h);
  for(let y=0;y<h;y++)raster.set(projected.subarray(y*stride+pad,y*stride+pad+w),y*w);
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
