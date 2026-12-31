// Attack sheet rows contain idle (0–7), anticipation (8–15) and follow-through
// (16–23). A ready timer can stay full while walking. Only a combat event
// may advance the animation through contact.
export function enemyPose(remaining:number, period:number, elapsed:number, moving:boolean, ready:boolean) {
  const windup=Math.min(650,period*.48);
  const recovery=Math.min(480,period*.42);
  if(elapsed>=0 && elapsed<recovery){
    return {stage:'strike',frame:16+Math.floor(8*elapsed/recovery)};
  }
  if(ready && remaining<=windup){
    return {stage:'windup',frame:Math.min(15,8+Math.floor(8*(1-remaining/windup)))};
  }
  return {stage:moving?'walk':'idle',frame:0};
}
