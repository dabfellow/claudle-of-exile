import {describe,expect,it} from 'vitest';
import {battlefields} from '../src/ui/components/battlefields';
import {placeFieldProps, propFootCells, SCENERY_MIN_SPACING, type FieldProp} from '../src/ui/components/fieldProps';
import {paintTerrain,terrainConnectorRows,type TerrainNav} from '../src/ui/components/fieldTerrain';

const COLS=60,ROWS=32,W=1200,H=640,TILE=20;
function mask(open:(col:number,row:number)=>boolean=()=>true):TerrainNav{
  const cells=new Uint8Array(COLS*ROWS);
  for(let row=0;row<ROWS;row++)for(let col=0;col<COLS;col++)cells[row*COLS+col]=open(col,row)?1:0;
  return {cols:COLS,rows:ROWS,cells};
}
const clone=(nav:TerrainNav):TerrainNav=>({...nav,cells:nav.cells.slice()});
function connected(nav:TerrainNav){
  const {cols,rows,cells}=nav,start=Math.floor(rows/2)*cols,q:number[]=[],seen=new Set<number>();
  if(cells[start]){q.push(start);seen.add(start);}
  for(let i=0;i<q.length;i++){
    const n=q[i],x=n%cols,y=Math.floor(n/cols);
    for(const p of [x?n-1:-1,x<cols-1?n+1:-1,y?n-cols:-1,y<rows-1?n+cols:-1])
      if(p>=0&&cells[p]&&!seen.has(p)){seen.add(p);q.push(p);}
  }
  return seen;
}
function verify(before:TerrainNav,after:TerrainNav,props:FieldProp[]){
  const changed=new Set<number>();
  const originalReachable=connected(before),nowReachable=connected(after);
  for(const prop of props){
    expect(prop.x).toBeGreaterThan(0);expect(prop.x).toBeLessThan(W);
    expect(prop.y).toBeGreaterThan(0);expect(prop.y).toBeLessThan(H);
    const cell=Math.floor(prop.y/TILE)*COLS+Math.floor(prop.x/TILE);
    expect(before.cells[cell]).toBe(1);
    const footprint=propFootCells(prop,after.cols,after.rows);
    if(prop.blocking){
      expect(prop.footprint).toBeGreaterThan(0);expect(footprint.length).toBeGreaterThan(0);
      for(const n of footprint){expect(before.cells[n]).toBe(1);expect(after.cells[n]).toBe(0);changed.add(n);}
    }else{
      expect(prop.footprint).toBe(0);expect(footprint).toEqual([]);expect(after.cells[cell]).toBe(1);
    }
  }
  for(let n=0;n<before.cells.length;n++){
    expect(after.cells[n]).toBe(changed.has(n)?0:before.cells[n]);
    if(originalReachable.has(n)&&after.cells[n])expect(nowReachable.has(n)).toBe(true);
  }
  for(const row of terrainConnectorRows(ROWS)){
    expect(after.cells[row*COLS]).toBe(1);expect(after.cells[row*COLS+COLS-1]).toBe(1);
  }
  expect(nowReachable.has(Math.floor(ROWS/2)*COLS+COLS-1)).toBe(true);
}
function actual(zone:string,seed:number,index:number){
  const canvas=()=>({width:W,height:H,getContext:()=>({
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    putImageData(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
  })}) as unknown as HTMLCanvasElement;
  return paintTerrain(canvas(),canvas(),battlefields[zone],seed,index*W);
}

describe('world-anchored biome scenery',()=>{
  it('generates repeatable props and masks independently of chunk generation order',()=>{
    const first=new Map<number,{props:FieldProp[];nav:TerrainNav}>();
    for(const index of [-3,-2,-1,0,1,2,3]){
      const nav=mask(),props=placeFieldProps(battlefields.sanctum,7733,index,nav);first.set(index,{props,nav});
    }
    for(const index of [3,0,-3,2,-2,1,-1]){
      const nav=mask(),props=placeFieldProps(battlefields.sanctum,7733,index,nav);
      expect(props).toEqual(first.get(index)!.props);expect(nav.cells).toEqual(first.get(index)!.nav.cells);
    }
    const total=[...first.values()].reduce((n,a)=>n+a.props.length,0);expect(total).toBeGreaterThan(35);
    expect(new Set([...first.values()].flatMap(a=>a.props.map(p=>p.kind))).size).toBeGreaterThan(3);
    const other=placeFieldProps(battlefields.sanctum,117,indexForTest,mask());
    expect(other.map(p=>p.id)).not.toEqual(first.get(indexForTest)!.props.map(p=>p.id));
  });
  it('retains Poisson minimum spacing across negative/positive chunks and unlike biome densities',()=>{
    for(const seed of [1,50793,82683,11895,987654]){
      const all:Array<{x:number;y:number;id:string}>=[];
      for(const index of [-2,-1,0,1,2]){
        const zone=index%2===0?'mudflats':'sanctum';
        all.push(...placeFieldProps(battlefields[zone],seed,index,mask()).map(p=>({x:p.x+index*W,y:p.y,id:p.id})));
      }
      expect(all.length).toBeGreaterThan(15);expect(new Set(all.map(p=>p.id)).size).toBe(all.length);
      for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)
        expect(Math.hypot(all[i].x-all[j].x,all[i].y-all[j].y)).toBeGreaterThanOrEqual(SCENERY_MIN_SPACING-1e-7);
    }
  });
  it('marks exactly blocker footprint cells, leaves low debris passable, and protects every reachable tile',()=>{
    const before=mask((x,y)=>x<16||x>20||y>10&&y<22||y===4||y===27);
    const after=clone(before),props=placeFieldProps(battlefields.sanctum,7733,0,after);
    expect(props.length).toBeGreaterThan(3);
    expect(props.some(p=>p.blocking)).toBe(true);expect(props.some(p=>!p.blocking)).toBe(true);
    verify(before,after,props);
  });
  it('does not decorate water, disconnected islands, or a narrow dry connector across a hazard',()=>{
    // Only a three-cell dry causeway and two disconnected islands.
    const before=mask((x,y)=>y>=15&&y<=17||x>=2&&x<=10&&y>=3&&y<=7||x>39&&y>=24&&y<29);
    const after=clone(before);
    for(const seed of [1,2,3,4,5]){
      const fresh=clone(before),props=placeFieldProps(battlefields.crypt,seed,0,fresh);
      expect(props).toEqual([]);expect(fresh.cells).toEqual(before.cells);
    }
    expect(after.cells).toEqual(before.cells);
  });
  it('uses distinct authored warehouse/coastal/vault/lava prop families on actual generated ground',()=>{
    const allowed:Record<string,Set<string>>={
      sanctum:new Set(['crate','barrel','beam','debris']),
      mudflats:new Set(['rock','wreck','log','debris','bone']),
      crypt:new Set(['pillar','sarcophagus','rubble','bone']),
      bellfoundry:new Set(['basalt','vent','machine','rubble']),
    };
    for(const zone of Object.keys(allowed)){
      const propKinds=new Set<string>();let count=0;
      const seed=Array.from(zone).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,5381)%100000;
      for(const index of [-1,0,1]){
        const before=actual(zone,seed,index),after=clone(before),props=placeFieldProps(battlefields[zone],seed,index,after);
        verify(before,after,props);
        for(const p of props){expect(allowed[zone].has(p.kind)).toBe(true);propKinds.add(p.kind);count++;}
      }
      expect(count,zone).toBeGreaterThan(5);expect(propKinds.size,zone).toBeGreaterThan(1);
    }
  },30000);
});
const indexForTest=0;
