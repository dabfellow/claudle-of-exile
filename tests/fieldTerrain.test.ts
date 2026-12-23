import { describe, expect, it } from 'vitest';
import { battlefields } from '../src/ui/components/battlefields';
import { paintTerrain, connectTerrainRaster, terrainConnectorRows, type TerrainNav } from '../src/ui/components/fieldTerrain';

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
function portsConnected(nav:TerrainNav) {
  const {cols,rows,cells}=nav,mid=Math.floor(rows/2),start=mid*cols,end=start+cols-1;
  if(!terrainConnectorRows(rows).every(y=>cells[y*cols]&&cells[y*cols+cols-1]))return false;
  const queue=[start],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const n=queue[i],x=n%cols,y=Math.floor(n/cols);if(n===end)return true;
    for(const p of [x?n-1:-1,x<cols-1?n+1:-1,y?n-cols:-1,y<rows-1?n+cols:-1])
      if(p>=0&&cells[p]&&!seen.has(p)){seen.add(p);queue.push(p);}
  }
  return false;
}
function artificial(tile:(x:number,y:number)=>number,w=300,h=200) {
  const raster=new Uint8Array(w*h),frame=new Uint8ClampedArray(w*h*4),wash=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,type=tile(Math.floor(x/20),Math.floor(y/20));raster[i]=type;
    frame.set(type===1?[75,64,48,255]:type===4?[249,105,10,255]:[8,160,164,255],i*4);
    wash[i*4+3]=type===1?0:128;
  }
  return {raster,frame,wash,w,h};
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

describe('procedural chunk connectors',()=>{
  it('leaves the exact rendered pixels and mask unchanged if natural ground joins the standard ports',()=>{
    const a=artificial(()=>1),before=a.frame.slice(),wash=a.wash.slice();
    const nav=connectTerrainRaster(a.raster,a.frame,a.wash,a.w,a.h,battlefields.mudflats);
    expect(portsConnected(nav)).toBe(true);
    expect(a.frame).toEqual(before);expect(a.wash).toEqual(wash);
    expect(nav.cells.every(x=>x===1)).toBe(true);
  });
  it.each([['mudflats',2],['bellfoundry',4]] as const)('paints a real %s connector across an entirely disconnected hazard barrier', (zone,type)=>{
    const a=artificial(x=>x>=5&&x<=8?type:1),before=a.frame.slice();
    const nav=connectTerrainRaster(a.raster,a.frame,a.wash,a.w,a.h,battlefields[zone],-1200,764);
    expect(portsConnected(nav)).toBe(true);
    let painted=0,untouched=0;
    for(let y=0;y<a.h;y++)for(let x=5*20;x<9*20;x++){
      const i=y*a.w+x,offset=i*4,open=nav.cells[Math.floor(y/20)*nav.cols+Math.floor(x/20)];
      const changed=a.frame.slice(offset,offset+4).some((v,j)=>v!==before[offset+j]);
      if(open){expect(changed).toBe(true);expect(a.raster[i]).toBe(1);expect(a.wash[offset+3]).toBe(0);painted++;}
      else{expect(changed).toBe(false);expect(a.wash[offset+3]).toBe(128);untouched++;}
    }
    expect(painted).toBeGreaterThan(4000);expect(untouched).toBeGreaterThan(4000);
  });
  it('can build across a fully blocked ocean tile and align exactly with different adjacent terrain',()=>{
    const a=artificial(()=>2),b=artificial(()=>4);
    const left=connectTerrainRaster(a.raster,a.frame,a.wash,a.w,a.h,battlefields.mudflats,0,81);
    const right=connectTerrainRaster(b.raster,b.frame,b.wash,b.w,b.h,battlefields.bellfoundry,a.w,123);
    expect(portsConnected(left)&&portsConnected(right)).toBe(true);
    expect(terrainConnectorRows(left.rows).every(y=>left.cells[y*left.cols+left.cols-1]&&right.cells[y*right.cols])).toBe(true);
    expect(left.cells.filter(Boolean).length).toBe(left.cols*3);
    expect(right.cells.filter(Boolean).length).toBe(right.cols*3);
    expect(a.frame.slice(0,4)).toEqual(new Uint8ClampedArray([8,160,164,255]));
    const i=((Math.floor(left.rows/2)*20+10)*a.w+Math.floor(a.w/2))*4;
    expect(a.frame.slice(i,i+4)).not.toEqual(new Uint8ClampedArray([8,160,164,255]));
    expect(b.frame.slice(i,i+4)).not.toEqual(new Uint8ClampedArray([249,105,10,255]));
  });
  it('aligns the very same port rows through neighboring chunks from unlike biomes, seeds and distant positions',()=>{
    const zones=['mudflats','brinecaves','crypt','bellfoundry','stormcliffs','blackreed','wreckline','brokenreach','frostwastes'].filter(zone=>zone in battlefields);
    // Include additional authored terrain kinds without coupling expectations
    // to their names. Different seeds/chunks must expose the same seam ports.
    for(const [zone,scene] of Object.entries(battlefields))
      if(!zones.some(z=>battlefields[z][0]===scene[0]))zones.push(zone);
    for(const [i,zone] of zones.entries()){
      const a=render(zone,177+i*97,-40+i).nav,b=render(zone,791+i*83,-39+i).nav;
      expect(portsConnected(a),zone+' left').toBe(true);
      expect(portsConnected(b),zone+' right').toBe(true);
      expect(terrainConnectorRows(a.rows).every(y=>a.cells[y*a.cols+a.cols-1]&&b.cells[y*b.cols]),zone+' seam').toBe(true);
    }
  },45000);
});