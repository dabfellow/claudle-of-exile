/** Presentation-only deterministic routing over the rasterised terrain. Coordinates
 * are absolute world pixels, not engine combat cells or viewport percentages. */
export type NavPoint = { x: number; y: number };
export type NavViewport = { left: number; right: number; top: number; bottom: number };
export type NavSide = 'left' | 'right' | 'top' | 'bottom';
export type NavMask = { cols: number; rows: number; cells: Uint8Array };
export const NAV_CHUNK_WIDTH = 1200;
export const NAV_HEIGHT = 640;
export const NAV_TILE = 20;
const COLS = NAV_CHUNK_WIDTH / NAV_TILE, ROWS = NAV_HEIGHT / NAV_TILE;
const EPS = 1e-8;
const valid = (p: NavPoint) => Number.isFinite(p.x) && Number.isFinite(p.y);
const key = (col: number, row: number) => col * ROWS + row;
const colOf = (id: number) => Math.floor(id / ROWS);
const rowOf = (id: number) => id - colOf(id) * ROWS;
const center = (id: number): NavPoint => ({ x: (colOf(id) + .5) * NAV_TILE, y: (rowOf(id) + .5) * NAV_TILE });
const distance = (a: NavPoint, b: NavPoint) => Math.hypot(a.x-b.x, a.y-b.y);
const inside = (p: NavPoint,b:NavViewport) => p.x>=b.left && p.x<=b.right && p.y>=b.top && p.y<=b.bottom;
const orthogonal = [[1,0],[0,1],[-1,0],[0,-1]] as const;
const diagonal = [[1,1],[-1,1],[-1,-1],[1,-1]] as const;
const neighbors = [...orthogonal, ...diagonal];

type Entry = { id:number; score:number; order:number; cost:number };
/** Small stable binary heap: equal scores resolve in deterministic insertion order. */
class Queue {
  private items: Entry[] = [];
  private before(a:Entry,b:Entry) { return a.score < b.score || (a.score === b.score && a.order < b.order); }
  push(value:Entry) {
    let i=this.items.length;this.items.push(value);
    while(i>0) { const p=(i-1)>>1;if(!this.before(value,this.items[p]))break;this.items[i]=this.items[p];i=p; }
    this.items[i]=value;
  }
  pop():Entry|undefined {
    const root=this.items[0];const last=this.items.pop();
    if(!last||!this.items.length)return root;
    let i=0;
    while(i*2+1<this.items.length) {
      let child=i*2+1;const right=child+1;
      if(right<this.items.length&&this.before(this.items[right],this.items[child]))child=right;
      if(!this.before(this.items[child],last))break;
      this.items[i]=this.items[child];i=child;
    }
    this.items[i]=last;return root;
  }
}

export class FieldNavigation {
  private chunks = new Map<number,Uint8Array>();
  private labels = new Map<number,number>();
  private nextLabel = 1;
  private epoch = 0;
  get revision() { return this.epoch; }
  /** The camera may show only contiguous, already-painted terrain. The
   * containing actor's chunk is always loaded before this is queried. */
  cameraRange(worldX:number):readonly [number,number] {
    let lo=Math.floor(worldX/NAV_CHUNK_WIDTH),hi=lo;
    while(this.chunks.has(lo-1))lo--;
    while(this.chunks.has(hi+1))hi++;
    return [lo*NAV_CHUNK_WIDTH,hi*NAV_CHUNK_WIDTH];
  }
  hasChunk(index:number):boolean { return this.chunks.has(index); }
  private changed() { this.labels.clear();this.nextLabel=1;this.epoch++; }
  setChunk(index:number,mask:NavMask) {
    if(!Number.isInteger(index)||mask.cols!==COLS||mask.rows!==ROWS||mask.cells.length!==COLS*ROWS)
      throw new Error('A terrain navigation chunk must be 60×32 tiles');
    this.chunks.set(index,mask.cells.slice());this.changed();
  }
  removeChunk(index:number) { if(this.chunks.delete(index))this.changed(); }
  clear() { if(this.chunks.size){this.chunks.clear();this.changed();} }
  private tile(col:number,row:number):boolean {
    if(row<0||row>=ROWS)return false;
    const index=Math.floor(col/COLS), local=col-index*COLS;
    return this.chunks.get(index)?.[row*COLS+local]===1;
  }
  private cellId(p:NavPoint):number|null {
    if(!valid(p))return null;
    const col=Math.floor(p.x/NAV_TILE),row=Math.floor(p.y/NAV_TILE);
    return this.tile(col,row)?key(col,row):null;
  }
  isWalkable(p:NavPoint):boolean { return this.cellId(p)!==null; }
  private label(id:number):number {
    const found=this.labels.get(id);if(found!==undefined)return found;
    const label=this.nextLabel++, pending=[id];this.labels.set(id,label);
    for(let i=0;i<pending.length;i++) {
      const x=colOf(pending[i]),y=rowOf(pending[i]);
      // Orthogonal adjacency gives precisely the components of corner-safe 8-way routing.
      for(const [dx,dy] of orthogonal) {
        const nx=x+dx,ny=y+dy,n=key(nx,ny);
        if(this.tile(nx,ny)&&!this.labels.has(n)){this.labels.set(n,label);pending.push(n);}
      }
    }
    return label;
  }
  private component(from?:NavPoint):number|null {
    if(!from)return null;
    const p=this.isWalkable(from)?from:this.nearest(from);
    const id=p?this.cellId(p):null;
    return id===null?null:this.label(id);
  }
  private closest(p:NavPoint,component:number|null,predicate:(candidate:NavPoint)=>boolean):NavPoint|null {
    if(!valid(p))return null;
    let best:NavPoint|null=null,bestDist=Infinity;
    // Numeric chunk order (including negative indices) keeps ties independent of worker completion order.
    for(const index of [...this.chunks.keys()].sort((a,b)=>a-b)) {
      const mask=this.chunks.get(index)!;
      for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++) {
        if(mask[row*COLS+col]!==1)continue;
        const id=key(index*COLS+col,row);
        if(component!==null&&this.labels.get(id)!==component)continue;
        const candidate=center(id);
        if(!predicate(candidate))continue;
        const d=(candidate.x-p.x)**2+(candidate.y-p.y)**2;
        if(d<bestDist){bestDist=d;best=candidate;}
      }
    }
    return best;
  }
  /** Nearest open position, optionally within the same connected component as from.
   * Exact legal coordinates are kept; newly projected positions lie at tile centres.
   * Bounds limit a projection to a visible region when needed. */
  nearest(p:NavPoint,from?:NavPoint,bounds?:NavViewport):NavPoint|null {
    if(!valid(p))return null;
    const component=this.component(from);
    if(from&&component===null)return null;
    const id=this.cellId(p);
    if(id!==null&&(!bounds||inside(p,bounds))&&(component===null||this.labels.get(id)===component)&&this.segmentWalkable(p,p))return {...p};
    return this.closest(p,component,candidate=>!bounds||inside(candidate,bounds));
  }
  /** Supercover traversal: crossing a corner requires both flank tiles as well as
   * the destination. Segments lying exactly on a tile seam require both sides. */
  segmentWalkable(a:NavPoint,b:NavPoint):boolean {
    if(!valid(a)||!valid(b))return false;
    const ax=a.x/NAV_TILE,ay=a.y/NAV_TILE,bx=b.x/NAV_TILE,by=b.y/NAV_TILE;
    const dx=bx-ax,dy=by-ay,sx=Math.sign(dx),sy=Math.sign(dy);
    let x=Math.floor(ax),y=Math.floor(ay);
    const endX=Math.floor(bx),endY=Math.floor(by);
    const onV=Math.abs(dx)<EPS&&Math.abs(ax-Math.round(ax))<EPS;
    const onH=Math.abs(dy)<EPS&&Math.abs(ay-Math.round(ay))<EPS;
    const open=(cx:number,cy:number)=>this.tile(cx,cy)&&(!onV||this.tile(cx-1,cy))&&(!onH||this.tile(cx,cy-1))&&(!onV||!onH||this.tile(cx-1,cy-1));
    if(!open(x,y)||!open(endX,endY))return false;
    const delX=dx?1/Math.abs(dx):Infinity,delY=dy?1/Math.abs(dy):Infinity;
    let nextX=sx>0?(x+1-ax)*delX:sx<0?(ax-x)*delX:Infinity;
    let nextY=sy>0?(y+1-ay)*delY:sy<0?(ay-y)*delY:Infinity;
    // Cross only boundaries strictly before the endpoint; its floor cell has
    // already been tested. This also avoids overshooting a negative-direction endpoint.
    while(x!==endX||y!==endY) {
      if(Math.abs(nextX-nextY)<EPS) {
        if(!open(x+sx,y)||!open(x,y+sy))return false;
        x+=sx;y+=sy;nextX+=delX;nextY+=delY;
      } else if(nextX<nextY) {x+=sx;nextX+=delX;}
      else {y+=sy;nextY+=delY;}
      if(!open(x,y))return false;
      // An end exactly on a boundary may be touched from the adjacent cell.
      // Never loop or accidentally skip ahead on an ambiguous corner.
      if((sx>0&&x>endX)||(sx<0&&x<endX)||(sy>0&&y>endY)||(sy<0&&y<endY))return false;
    }
    return true;
  }
  /** Route to a legal gate just outside the viewport. When the requested side is
   * unavailable (e.g. top/bottom at the physical map limits), use the nearest
   * other offscreen point connected to the encounter. Never fabricate a gate. */
  offscreenGate(to:NavPoint,side:NavSide,view:NavViewport,margin=NAV_TILE):NavPoint|null {
    const end=this.nearest(to);if(!end)return null;
    const component=this.component(end)!;
    const outside=(p:NavPoint,s:NavSide)=>s==='left'?p.x<=view.left-margin:s==='right'?p.x>=view.right+margin:s==='top'?p.y<=view.top-margin:p.y>=view.bottom+margin;
    const target={x:side==='left'?view.left-margin:side==='right'?view.right+margin:end.x,y:side==='top'?view.top-margin:side==='bottom'?view.bottom+margin:end.y};
    return this.closest(target,component,p=>outside(p,side))??this.closest(end,component,p=>(['left','right','top','bottom'] as const).some(s=>outside(p,s)));
  }
  /** A corner-safe shortest grid path, then string-pull only across entirely
   * walkable straight segments. Unloaded chunks behave as impassable void. */
  route(from:NavPoint,to:NavPoint):NavPoint[] {
    if(!valid(from)||!valid(to))return [];
    const start=this.nearest(from);if(!start)return [];
    if(this.segmentWalkable(start,to))return distance(start,to)<EPS?[start]:[start,{...to}];
    const end=this.nearest(to,start);if(!end)return [];
    if(this.segmentWalkable(start,end))return distance(start,end)<EPS?[start]:[start,end];
    const a=this.cellId(start)!,b=this.cellId(end)!;
    if(a===b)return [start,center(a),end];
    const ex=colOf(b),ey=rowOf(b),heap=new Queue(),score=new Map<number,number>([[a,0]]),prev=new Map<number,number>();
    const estimate=(id:number)=>{const x=Math.abs(colOf(id)-ex),y=Math.abs(rowOf(id)-ey);return Math.max(x,y)+(Math.SQRT2-1)*Math.min(x,y);};
    let order=0;heap.push({id:a,score:estimate(a),order:order++,cost:0});
    let node:Entry|undefined;
    while((node=heap.pop())) {
      const {id,cost}=node;if(cost!==score.get(id))continue;
      if(id===b)break;
      const x=colOf(id),y=rowOf(id);
      for(const [dx,dy] of neighbors) {
        const nx=x+dx,ny=y+dy;
        if(!this.tile(nx,ny)||(dx&&dy&&(!this.tile(nx,y)||!this.tile(x,ny))))continue;
        const n=key(nx,ny),next=cost+(dx&&dy?Math.SQRT2:1);
        if(next+EPS>=(score.get(n)??Infinity))continue;
        score.set(n,next);prev.set(n,id);heap.push({id:n,cost:next,score:next+estimate(n),order:order++});
      }
    }
    if(!prev.has(b))return [];
    const path=[b];while(path[path.length-1]!==a)path.push(prev.get(path[path.length-1])!);path.reverse();
    const raw=[start,...path.map(center),end];
    // String pull to the farthest directly reachable waypoint without leaving ground.
    const smooth=[start];let i=0;
    while(i<raw.length-1) {
      let j=raw.length-1;while(j>i+1&&!this.segmentWalkable(raw[i],raw[j]))j--;
      if(!this.segmentWalkable(raw[i],raw[j]))return [];
      if(distance(smooth[smooth.length-1],raw[j])>EPS)smooth.push(raw[j]);i=j;
    }
    return smooth;
  }
}
export function routeLength(route:readonly NavPoint[]):number {
  let length=0;for(let i=1;i<route.length;i++)length+=distance(route[i-1],route[i]);return length;
}
/** Arc-length sampling yields continuous motion along legal segments. */
export function advanceRoute(route:readonly NavPoint[],pixels:number):NavPoint|null {
  if(!route.length)return null;
  let remaining=Math.max(0,Number.isFinite(pixels)?pixels:0);
  for(let i=1;i<route.length;i++) {
    const a=route[i-1],b=route[i],length=distance(a,b);
    if(length>EPS&&remaining<length){const t=remaining/length;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
    remaining-=length;
  }
  return {...route[route.length-1]};
}

/** Advance no farther than the next route waypoint in a display frame. A
 * frame-to-frame line then stays on one already validated segment, even when
 * the speed would carry the actor around a corner. Do not binary-search a
 * chord across the bend: that can strand actors just short of a waypoint. */
export function nextRouteStep(route:readonly NavPoint[],travel:number,pixels:number,stop=0):{point:NavPoint|null;travel:number} {
  if(!route.length)return {point:null,travel:0};
  const length=routeLength(route),at=Math.max(0,Math.min(length,Number.isFinite(travel)?travel:0));
  let next=Math.min(at+Math.max(0,Number.isFinite(pixels)?pixels:0),Math.max(at,length-Math.max(0,stop)));
  let waypoint=0;
  for(let i=1;i<route.length;i++){
    waypoint+=distance(route[i-1],route[i]);
    if(waypoint>at+EPS){next=Math.min(next,waypoint);break;}
  }
  return {point:advanceRoute(route,next),travel:next};
}
