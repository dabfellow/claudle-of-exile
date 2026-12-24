type Canvas=HTMLCanvasElement|OffscreenCanvas;
type Make=(width:number,height:number)=>Canvas;
/** The camera sits closer than one pixel per world unit, so ground is stored at
 * twice its painted size with fine grit added, matching the fighters' sharpness. */
export const GROUND_DETAIL=2;
const GRIT=256;
let grit:Canvas|undefined;
function gritTile(make:Make):Canvas|undefined{
  if(grit)return grit;
  const tile=make(GRIT,GRIT),ctx=tile.getContext('2d') as CanvasRenderingContext2D|null;if(!ctx)return;
  const image=ctx.createImageData(GRIT,GRIT),level=new Float32Array(GRIT*GRIT);
  let n=77713;const rnd=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
  for(let i=0;i<level.length;i++)level[i]=(rnd()-.5)*34;
  // Grit: a lit upper-left edge and a shaded lower-right one, wrapping at the borders.
  for(let k=0;k<620;k++){
    const x=Math.floor(rnd()*GRIT),y=Math.floor(rnd()*GRIT),w=1+Math.floor(rnd()*3),h=1+Math.floor(rnd()*2),lift=22+rnd()*38;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++)level[((y+j)%GRIT)*GRIT+(x+i)%GRIT]+=i===w||j===h?-lift:lift*.7;
  }
  for(let i=0;i<level.length;i++){const v=128+level[i];image.data[i*4]=image.data[i*4+1]=image.data[i*4+2]=v;image.data[i*4+3]=255;}
  ctx.putImageData(image,0,0);
  return grit=tile;
}
/** Draw one painted ground section onto its larger display canvas. */
export function detailGround(target:Canvas,source:Canvas,make:Make):void{
  const ctx=target.getContext('2d') as CanvasRenderingContext2D|null;if(!ctx)return;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,0,0,target.width,target.height);
  const tile=gritTile(make),pattern=tile&&ctx.createPattern(tile,'repeat');
  if(!pattern)return;
  ctx.globalCompositeOperation='overlay';ctx.globalAlpha=.55;ctx.fillStyle=pattern;
  ctx.fillRect(0,0,target.width,target.height);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
}
