import type { Scene, Layout } from './battlefields';
import { terrainConnectorRows, type TerrainNav } from './fieldTerrain';
import { NAV_TILE } from './fieldNavigation';

export type PropKind = 'crate'|'barrel'|'beam'|'debris'|'rock'|'wreck'|'pillar'|'sarcophagus'|'rubble'|'basalt'|'vent'|'stump'|'bush'|'reed'|'log'|'ice'|'crystal'|'obelisk'|'machine'|'fence'|'bone';
export interface FieldProp {
  id:string;
  /** Local projected world coordinates, anchored at the object's ground foot. */
  x:number;
  y:number;
  kind:PropKind;
  /** Sprite body diameter in projected world pixels. */
  size:number;
  blocking:boolean;
  /** Circular ground-foot radius in world pixels; zero means passable decor. */
  footprint:number;
}
type PropSize=readonly [minimum:number,maximum:number,radiusRatio:number];
const specs:Record<PropKind,PropSize>={
  crate:[35,45,.43],barrel:[30,39,.43],beam:[42,54,.44],debris:[18,30,0],
  rock:[36,49,.40],wreck:[44,58,.45],pillar:[38,49,.39],sarcophagus:[45,58,.45],rubble:[20,34,0],
  basalt:[39,54,.42],vent:[30,43,.42],stump:[32,43,.40],bush:[33,45,.39],reed:[18,30,0],
  log:[38,49,.44],ice:[34,48,.40],crystal:[32,45,.39],obelisk:[38,50,.40],machine:[43,57,.45],
  fence:[43,55,.45],bone:[19,31,0],
};
type Profile={density:number;kinds:readonly PropKind[]};
const profiles:Record<Layout,Profile>={
  beach:{density:.39,kinds:['rock','wreck','wreck','log','debris','bone']},
  cavern:{density:.47,kinds:['rock','rock','crystal','rubble','bone']},
  grove:{density:.54,kinds:['stump','bush','bush','log','rock','bone']},
  fen:{density:.51,kinds:['reed','reed','stump','bush','log','debris']},
  crypt:{density:.49,kinds:['pillar','pillar','sarcophagus','rubble','bone']},
  canal:{density:.48,kinds:['crate','barrel','reed','wreck','debris','rock']},
  road:{density:.39,kinds:['rock','fence','stump','crate','bone','debris']},
  flats:{density:.33,kinds:['rock','crystal','rubble','bone']},
  farm:{density:.45,kinds:['stump','fence','bush','log','crate','debris']},
  street:{density:.54,kinds:['crate','barrel','pillar','rubble','beam','debris']},
  pass:{density:.43,kinds:['rock','rock','ice','bone','rubble']},
  kiln:{density:.48,kinds:['basalt','basalt','vent','machine','rubble']},
  chapel:{density:.52,kinds:['pillar','obelisk','sarcophagus','rubble','bone']},
  stair:{density:.37,kinds:['pillar','rock','rubble','bone']},
  glacier:{density:.42,kinds:['ice','ice','crystal','rock','bone']},
  laboratory:{density:.53,kinds:['machine','machine','barrel','beam','debris','crystal']},
  rift:{density:.47,kinds:['crystal','obelisk','basalt','rubble','bone']},
};
const warehouse:Profile={density:.67,kinds:['crate','crate','barrel','barrel','beam','crate','debris']};
function biome(scene:Scene):Profile{
  const [layout,light,motif]=scene;
  if(motif==='warehouse')return warehouse;
  if(layout==='pass'&&light!=='frost'&&light!=='ice')return {density:.43,kinds:['rock','rock','bone','rubble','fence']};
  if(layout==='cavern'&&light==='frost')return {density:.47,kinds:['ice','rock','crystal','rubble','bone']};
  return profiles[layout];
}

// Every global grid cell owns one independent jittered candidate. Matérn-II
// thinning (lowest seeded priority within R wins) gives Poisson disk spacing
// without needing neighboring terrain or chunk generation order. The same
// candidate is always rejected if an earlier-priority candidate is too close,
// even if the latter later proves unsuitable for its own geometry.
const SPACING=128,MIN_DISTANCE=106,POISSON_POOL=.74;
export const SCENERY_MIN_SPACING=MIN_DISTANCE;
function rand(seed:number,x:number,y:number,salt:number):number{
  let v=(seed ^ Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^Math.imul(salt,0x27d4eb2d))|0;
  v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/4294967296;
}
type Candidate={gx:number;gy:number;x:number;y:number;priority:number;eligible:boolean};
function candidate(seed:number,gx:number,gy:number,density:number):Candidate{
  return {gx,gy,x:(gx+rand(seed,gx,gy,1))*SPACING,y:(gy+rand(seed,gx,gy,2))*SPACING,
    priority:rand(seed,gx,gy,3),eligible:rand(seed,gx,gy,4)<density};
}
function earlier(a:Candidate,b:Candidate){
  return a.priority<b.priority || a.priority===b.priority&&(a.gx<b.gx||a.gx===b.gx&&a.gy<b.gy);
}
function wins(seed:number,c:Candidate,height:number){
  if(!c.eligible||c.y<0||c.y>=height)return false;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    if(!dx&&!dy)continue;
    const other=candidate(seed,c.gx+dx,c.gy+dy,POISSON_POOL);
    if(!other.eligible||other.y<0||other.y>=height||!earlier(other,c))continue;
    if((other.x-c.x)**2+(other.y-c.y)**2<MIN_DISTANCE**2)return false;
  }
  return true;
}
function adjacent(n:number,cols:number,rows:number):number[]{
  const x=n%cols,y=Math.floor(n/cols);
  return [x?n-1:-1,x+1<cols?n+1:-1,y?n-cols:-1,y+1<rows?n+cols:-1];
}
function flood(cells:Uint8Array,cols:number,rows:number,start:number){
  const reached=new Uint8Array(cells.length),prev=new Int32Array(cells.length).fill(-1),queue:number[]=[];
  if(cells[start]===1){reached[start]=1;queue.push(start);}
  for(let i=0;i<queue.length;i++){
    const n=queue[i];
    for(const p of adjacent(n,cols,rows))if(p>=0&&cells[p]===1&&!reached[p]){
      reached[p]=1;prev[p]=n;queue.push(p);
    }
  }
  return {reached,prev};
}
function touchedCells(x:number,y:number,r:number,cols:number,rows:number){
  const out:number[]=[];
  for(let row=Math.floor((y-r)/NAV_TILE);row<=Math.floor((y+r)/NAV_TILE);row++)
    for(let col=Math.floor((x-r)/NAV_TILE);col<=Math.floor((x+r)/NAV_TILE);col++){
      const dx=Math.max(col*NAV_TILE-x,0,x-(col+1)*NAV_TILE),dy=Math.max(row*NAV_TILE-y,0,y-(row+1)*NAV_TILE);
      if(dx*dx+dy*dy>r*r)continue;
      if(col<0||row<0||col>=cols||row>=rows)return [];
      out.push(row*cols+col);
    }
  return out;
}
/** Marks exactly the projected foot cells intersecting the physical radius.
 * Decorative props have no collider, regardless of the size of their art. */
export function propFootCells(prop:FieldProp,cols:number,rows:number):number[]{
  return prop.blocking&&prop.footprint>0?touchedCells(prop.x,prop.y,prop.footprint,cols,rows):[];
}
function reservePortRoute(nav:TerrainNav,origin:number,destination:number,prev:Int32Array){
  const {cols,rows}=nav,reserved=new Uint8Array(cols*rows);
  const reserve=(n:number)=>{
    const x=n%cols,y=Math.floor(n/cols);
    // Leave a dry 3-tile-wide circulation lane around the connector route,
    // including diagonal corners. Actual navigation can use other lanes too.
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const c=x+dx,r=y+dy;if(c>=0&&c<cols&&r>=0&&r<rows)reserved[r*cols+c]=1;
    }
  };
  for(let n=destination;n>=0;n=prev[n]){reserve(n);if(n===origin)break;}
  for(const row of terrainConnectorRows(rows))for(let k=0;k<Math.min(4,cols);k++){
    reserved[row*cols+k]=reserved[row*cols+cols-1-k]=1;
  }
  return reserved;
}

/** Stable scenery from the world seed and chunk coordinates. Supply the fresh
 * terrain mask from paintTerrain; blockers update its cells in place. All
 * prospective feet must be dry, and no accepted obstacle disconnects any
 * previously reachable open tile or encroaches on the seam circulation lane. */
export function placeFieldProps(scene:Scene,seed:number,index:number,nav:TerrainNav):FieldProp[]{
  const {cols,rows,cells}=nav,w=cols*NAV_TILE,h=rows*NAV_TILE;
  if(!Number.isInteger(index)||cols<=0||rows<=0||cells.length!==cols*rows)return [];
  const origin=Math.floor(rows/2)*cols,destination=origin+cols-1;
  const baseline=flood(cells,cols,rows,origin);
  if(!baseline.reached[destination])return [];
  const protectedCells=reservePortRoute(nav,origin,destination,baseline.prev);
  const {density,kinds}=biome(scene),left=index*w,right=left+w;
  const candidates:Candidate[]=[];
  for(let gy=0;gy<=Math.floor(h/SPACING);gy++)
    for(let gx=Math.floor(left/SPACING);gx<=Math.floor((right-1)/SPACING);gx++){
      const c=candidate(seed,gx,gy,POISSON_POOL);
      if(c.x<left||c.x>=right||rand(seed,gx,gy,4)>=density||!wins(seed,c,h))continue;
      candidates.push(c);
    }
  // Earlier priority always gets first chance to occupy legal ground in this
  // chunk. The spacing decision itself does not depend on terrain acceptance.
  candidates.sort((a,b)=>earlier(a,b)?-1:earlier(b,a)?1:0);
  const props:FieldProp[]=[];
  for(const c of candidates){
    const kind=kinds[Math.floor(rand(seed,c.gx,c.gy,5)*kinds.length)],spec=specs[kind];
    const size=+((spec[0]+(spec[1]-spec[0])*rand(seed,c.gx,c.gy,6)).toFixed(1));
    const footprint=spec[2]?+(size*spec[2]).toFixed(1):0,blocking=footprint>0;
    const x=c.x-left,y=c.y;
    // Low passable debris still needs a dry visible base; taller blockers
    // require every tile intersecting their full grounded footprint.
    const dryRadius=blocking?footprint:Math.max(5,size*.24);
    // Keep the whole base away from the viewport border and connector. Art
    // may extend upward; these margins keep foot colliders wholly in-chunk.
    if(x<dryRadius+4||x>w-dryRadius-4||y<dryRadius+8||y>h-dryRadius-8)continue;
    const area=touchedCells(x,y,dryRadius,cols,rows);
    if(!area.length||area.some(n=>cells[n]!==1||!baseline.reached[n]||protectedCells[n]))continue;
    const prop:FieldProp={id:'prop-'+seed+'-'+c.gx+'-'+c.gy,x,y,kind,size,blocking,footprint};
    if(blocking){
      for(const n of area)cells[n]=0;
      const connected=flood(cells,cols,rows,origin).reached;
      let safe=connected[destination]===1;
      for(let n=0;safe&&n<cells.length;n++)if(baseline.reached[n]&&cells[n]===1&&!connected[n])safe=false;
      if(!safe){for(const n of area)cells[n]=1;continue;}
    }
    props.push(prop);
  }
  return props.sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id));
}
