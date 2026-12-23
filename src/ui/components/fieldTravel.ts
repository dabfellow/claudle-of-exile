/** Real world coordinates in viewport-width units, unbounded in either direction. */
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const smooth=(p:number)=>p*p*(3-2*p);
export type TravelFrame={hero:number;camera:number;direction:1|-1;moving:boolean};
type Tour={start:number;stop:number;searchMax:number;searching:boolean;frame:TravelFrame};
export const createTour=():Tour=>({start:.16,stop:.66,searchMax:0,searching:false,frame:{hero:.16,camera:0,direction:1,moving:false}});
export function advanceTour(tour:Tour,searching:boolean,remainingDistance:number,fleeing:boolean,dt:number,reduced=false):TravelFrame{
  const f=tour.frame;
  if(reduced)return {hero:f.camera+.5,camera:f.camera,direction:f.direction,moving:false};
  if(fleeing){
    tour.searching=false;
    const camera=f.camera-.24*dt;
    tour.stop=camera+.5;
    tour.frame={hero:camera+.5,camera,direction:-1,moving:true};
    return tour.frame;
  }
  if(searching){
    if(!tour.searching){
      tour.start=f.hero;
      tour.stop=tour.start+(tour.start<.5 && f.camera===0 ? .50 : .94);
      tour.searchMax=Math.max(.000001,remainingDistance);tour.searching=true;
    }
    const progress=clamp(1-remainingDistance/tour.searchMax,0,1);
    const hero=tour.start+(tour.stop-tour.start)*smooth(progress);
    const pan=smooth(clamp((progress-.19)/.66,0,1));
    const beginCam=tour.start-.5<0&&f.camera>=0?0:tour.start-.5,endCam=tour.stop-.5;
    const camera=beginCam+(endCam-beginCam)*pan;
    tour.frame={hero,camera,direction:1,moving:progress<.99};
  }else{
    tour.searching=false;
    tour.frame={hero:tour.stop,camera:tour.stop-.5,direction:f.direction,moving:false};
  }
  return tour.frame;
}
/** Approach ray starts fully beyond the field edge and ends at the real gate. */
export function approachPoint(x:number,y:number,remainingFraction:number):[number,number]{
  const dx=x-50,dy=y-49;
  const outside=Math.min(Math.abs(dx)>.001?65/Math.abs(dx):Infinity,Math.abs(dy)>.001?65/Math.abs(dy):Infinity);
  const factor=1+(Math.max(1,outside)-1)*clamp(remainingFraction,0,1);
  return [50+dx*factor,49+dy*factor];
}
/** A signed horizontal aim; the tiny dead zone keeps the current facing on a vertical strike. */
export function facingDirection(heroX:number,targetX:number,previous:1|-1=1):1|-1{
  return Math.abs(targetX-heroX)<.002?previous:targetX<heroX?-1:1;
}

/** A render-only clock. The simulation updates every 50ms; interpolate its
 * remaining search time at display refresh without ever advancing gameplay.
 * A small bounded lead prevents an indefinitely paused simulation from moving. */
export type TravelClock={remaining:number;sample:number;sampleAt:number;updatedAt:number;rate:number};
export const createTravelClock=():TravelClock=>({remaining:0,sample:-1,sampleAt:0,updatedAt:0,rate:1});
export function sampleTravelClock(clock:TravelClock,remaining:number,now:number,rate:number,active:boolean):number{
  if(!active){clock.sample=-1;return remaining;}
  if(clock.sample<0||remaining>clock.sample+1||rate!==clock.rate||now-clock.updatedAt>250){
    clock.remaining=remaining;clock.sample=remaining;clock.sampleAt=clock.updatedAt=now;clock.rate=rate;return remaining;
  }
  const dt=Math.max(0,Math.min(80,now-clock.updatedAt));
  if(remaining!==clock.sample){clock.sample=remaining;clock.sampleAt=now;}
  // Advance continuously, and absorb small simulation/RAF clock skew over the
  // next frames instead of popping to the latest 50ms sample.
  const predicted=clock.remaining-dt*rate;
  const expected=clock.sample-Math.min(75,Math.max(0,now-clock.sampleAt))*rate;
  const corrected=predicted+(expected-predicted)*(1-Math.exp(-dt/130));
  clock.remaining=Math.max(0,Math.min(clock.remaining,Math.max(clock.sample-85*rate,corrected)));
  clock.updatedAt=now;return clock.remaining;
}
