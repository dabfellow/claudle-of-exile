import {paintTerrain} from './fieldTerrain';
import type {Scene} from './battlefields';
self.onmessage=(event:MessageEvent<{index:number;scene:Scene;seed:number}>)=>{
 const {index,scene,seed}=event.data;
 const a=new OffscreenCanvas(1200,640),b=new OffscreenCanvas(1200,640);
 const nav=paintTerrain(a,b,scene,seed,index*1200);
 a.getContext('2d')?.drawImage(b,0,0);
 const image=a.transferToImageBitmap();
 self.postMessage({index,image,nav},{transfer:[image,nav.cells.buffer]});
};
