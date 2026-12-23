import { describe, expect, it } from 'vitest';
import { battlefields } from '../src/ui/components/battlefields';
import { paintTerrain, type TerrainNav } from '../src/ui/components/fieldTerrain';

/** The rasterization does not depend on browser state. Capture the exact base
 * image and mask using a minimal canvas, so this also tests worker inputs. */
function render(zone:string, seed:number,index=0) {
  let pixels:Uint8ClampedArray|undefined;
  const canvas = (capture=false) => ({width:1200,height:640,getContext:()=>({
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}),
    putImageData:(image:ImageData)=>{if(capture)pixels=image.data;},
    beginPath(){},moveTo(){},lineTo(){},stroke(){},
  })}) as unknown as HTMLCanvasElement;
  const nav=paintTerrain(canvas(true),canvas(),battlefields[zone],seed,index*1200)!;
  return {nav,pixels:pixels!};
}
function spans(nav:TerrainNav){
  const {cols,rows,cells}=nav,seen=new Set<number>(),q:number[]=[];
  for(let y=0;y<rows;y++)if(cells[y*cols]){seen.add(y*cols);q.push(y*cols);}
  for(let i=0;i<q.length;i++){
    const n=q[i],x=n%cols,y=Math.floor(n/cols);
    if(x===cols-1)return true;
    for(const p of [x?n-1:-1,x<cols-1?n+1:-1,y?n-cols:-1,y<rows-1?n+cols:-1])
      if(p>=0&&cells[p]&&!seen.has(p)){seen.add(p);q.push(p);}
  }
  return false;
}
function sample(nav:TerrainNav,pixels:Uint8ClampedArray,x:number,y:number){
  const i=((y*20+10)*1200+x*20+10)*4;
  return {walkable:nav.cells[y*nav.cols+x],rgb:Array.from(pixels.slice(i,i+3))};
}

describe('battlefield generated navigation',()=>{
  it('derives a deterministic, conservative walkability grid from the displayed terrain',()=>{
    const a=render('crypt',763),b=render('crypt',763);
    expect(a.nav.cols).toBe(60);expect(a.nav.rows).toBe(32);expect(a.nav.cells).toEqual(b.nav.cells);
    expect(a.nav.cells.every(x=>x===0||x===1)).toBe(true);
    // In the Tidebound Vault, these two rows are actual rendered ocean.
    for(const y of [1,30]){
      const {walkable,rgb:[r,g,b]}=sample(a.nav,a.pixels,30,y);
      expect(g).toBeGreaterThan(120);expect(b).toBeGreaterThan(140);expect(r).toBeLessThan(40);expect(walkable).toBe(0);
    }
    expect(sample(a.nav,a.pixels,30,16).walkable).toBe(1);expect(spans(a.nav)).toBe(true);
  });
  it('excludes actual molten lava and cliff pixels while keeping ground walkable',()=>{
    const {nav,pixels}=render('bellfoundry',764);
    for(const [x,y] of [[3,3],[3,26],[57,28]]){
      const {walkable,rgb:[r,g,b]}=sample(nav,pixels,x,y);
      expect(r).toBeGreaterThan(200);expect(r).toBeGreaterThan(g);expect(b).toBeLessThan(30);expect(walkable).toBe(0);
    }
    expect(sample(nav,pixels,30,16).walkable).toBe(1);expect(spans(nav)).toBe(true);
    const shore=render('mudflats',763),cliff=sample(shore.nav,shore.pixels,54,3);
    expect(cliff.rgb.every(v=>v<70)).toBe(true);expect(cliff.walkable).toBe(0);
  });
  it('has continuous legal terrain across the initial shore seam and far in both directions',()=>{
    const a=render('mudflats',763,-1).nav,b=render('mudflats',763,0).nav;
    expect(spans(a)&&spans(b)).toBe(true);
    expect(Array.from({length:32},(_,y)=>a.cells[y*60+59]&&b.cells[y*60]).some(Boolean)).toBe(true);
    for(const zone of ['mudflats','brinecaves','crypt','bellfoundry'])for(const i of [-40,40])
      expect(spans(render(zone,764,i).nav)).toBe(true);
  },15000);
});
