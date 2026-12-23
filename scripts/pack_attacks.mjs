// node scripts/pack_attacks.mjs <Blender output folder>
import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const dest='src/assets/attacks';
await mkdir(dest,{recursive:true});
for(const id of ['warrior','mage','ranger','duelist','shadow','templar','exile']){
  for(const variant of ['', '-heavy']){
    const file=id+variant;
    const input=sharp(join(process.argv[2],file+'.png'));
    const {data,info:{width,height,channels}}=await input.raw().toBuffer({resolveWithObject:true});
    if(width!==2304||height!==1536||channels!==4)throw Error(file+' expected 6 x 4 RGBA frames');
    // Inspect the source before downsampling. Any crossing contaminates adjacent frames.
    const margins=Array(24).fill(384);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(data[(y*width+x)*4+3]<8)continue;
      const i=Math.floor(y/384)*6+Math.floor(x/384);
      margins[i]=Math.min(margins[i],x%384,383-x%384,y%384,383-y%384);
    }
    const bad=margins.map((m,i)=>m<4||m===384?i:null).filter(i=>i!==null);
    if(bad.length){console.error(file,'unsafe cells',bad);process.exitCode=1;continue}
    // The last pose must return to guard. Compare alpha coverage, allowing
    // for different subpixel samples along the silhouette in each cell.
    let overlap=0,union=0;
    const last=(height-384)*width+width-384;
    for(let y=0;y<384;y++)for(let x=0;x<384;x++){
      const first=(y*width+x)*4+3;
      const a=data[first],b=data[first+last*4];
      overlap+=Math.min(a,b);
      union+=Math.max(a,b);
    }
    if(overlap<union*.95)throw Error(file+' does not return to guard');
    // libvips filters RGBA with premultiplied alpha. Keep transparent padding at every scale.
    await input.resize(1152,768,{kernel:'lanczos3'}).webp({quality:93,alphaQuality:100,smartSubsample:true}).toFile(join(dest,file+'.webp'));
    console.log(file,Math.min(...margins));
  }
}
