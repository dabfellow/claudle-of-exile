export const WORLD_WIDTH=3.18;
const ROUTE=[.66,1.60,2.52,1.60,.66];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const smooth=(p:number)=>p*p*(3-2*p);
export type TravelFrame={hero:number;camera:number;direction:1|-1;moving:boolean};
type Tour={route:number;start:number;stop:number;searchMax:number;searching:boolean;frame:TravelFrame};
export const createTour=():Tour=>({route:0,start:.16,stop:ROUTE[0],searchMax:0,searching:false,frame:{hero:.16,camera:0,direction:1,moving:false}});
export function advanceTour(tour:Tour,searching:boolean,remainingMs:number,fleeing:boolean,dt:number,reduced=false):TravelFrame {
  const f=tour.frame;
  if(reduced)return {hero:f.camera+.5,camera:f.camera,direction:f.direction,moving:false};
  if(fleeing){
    if(tour.searching){tour.searching=false;tour.route=(tour.route+1)%ROUTE.length;}
    const camera=clamp(f.camera-.24*dt,0,WORLD_WIDTH-1);
    tour.stop=camera+.5;
    tour.frame={hero:camera+.5,camera,direction:-1,moving:!reduced};
    return tour.frame;
  }
  if(searching){
    if(!tour.searching){
      tour.start=f.hero; tour.stop=ROUTE[tour.route];
      if(Math.abs(tour.start-tour.stop)<.12){tour.route=(tour.route+1)%ROUTE.length;tour.stop=ROUTE[tour.route];}
      tour.searchMax=Math.max(1,remainingMs);tour.searching=true;
    }
    const progress=clamp(1-remainingMs/tour.searchMax,0,1);
    const direction=tour.stop>=tour.start?1:-1;
    const hero=tour.start+(tour.stop-tour.start)*smooth(progress);
    const pan=smooth(clamp((progress-.19)/.66,0,1));
    const beginCam=clamp(tour.start-.5,0,WORLD_WIDTH-1),endCam=clamp(tour.stop-.5,0,WORLD_WIDTH-1);
    const camera=beginCam+(endCam-beginCam)*pan;
    tour.frame={hero,camera,direction,moving:progress<.99};
  }else{
    if(tour.searching){tour.searching=false;tour.route=(tour.route+1)%ROUTE.length;}
    const center=clamp(tour.stop,.5,WORLD_WIDTH-.5),camera=center-.5;
    tour.frame={hero:center,camera,direction:f.direction,moving:false};
  }
  return tour.frame;
}
/** A signed horizontal aim; the tiny dead zone keeps the current facing on a vertical strike. */
export function facingDirection(heroX:number,targetX:number,previous:1|-1=1):1|-1{
  return Math.abs(targetX-heroX)<.002?previous:targetX<heroX?-1:1;
}
