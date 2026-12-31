const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const WORLD_HEIGHT=640;

/** Pixels per world unit. One scale for both axes, close enough that the hero
 * reads clearly and the view is smaller than the map, so there is ground to
 * walk over in every direction. */
export function fieldScale(width:number,height:number,span=1):number{
  return Math.max(height/WORLD_HEIGHT,Math.min(height/390,width/430,2.1)/span);
}

/** One axis of the follow camera: a critically damped spring, so it eases in,
 * trails a little behind the hero and settles without overshoot at any frame rate. */
export type CameraAxis={at:number;speed:number};
export function followCamera(axis:CameraAxis,target:number,smoothTime:number,dt:number):CameraAxis{
  if(dt<=0)return axis;
  const omega=2/smoothTime,x=omega*dt,decay=1/(1+x+.48*x*x+.235*x*x*x);
  const change=axis.at-target,push=(axis.speed+omega*change)*dt;
  return {at:target+(change+push)*decay,speed:(axis.speed-omega*push)*decay};
}
/** Keep the view on the map. Hitting an edge also stops the spring. */
export function boundCamera(axis:CameraAxis,min:number,max:number):CameraAxis{
  const at=clamp(axis.at,min,Math.max(min,max));
  return at===axis.at?axis:{at,speed:0};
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
