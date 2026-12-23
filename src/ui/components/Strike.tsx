import type { CSSProperties } from 'react';
import type { AttackPoseTiming } from './HeroPose';
import type { DamageType, GameEvent } from '../../engine/types';

export type StrikeKind = NonNullable<Extract<GameEvent,{t:'hit'}>['strike']> | 'claw' | 'impact';
const hue:Record<DamageType,string> = {
  phys:'#ffe1ac', fire:'#ff681c', cold:'#61e8ff', light:'#a7a2ff', chaos:'#cd72ff',
};

// Local visual time only. Feet, projectile launch and melee contact share frame 10.
export const releaseMs = (heavy:boolean) => heavy ? 295 : 200;
function motion(kind:StrikeKind, element:DamageType, heavy:boolean, incoming:boolean) {
  const flight = kind==='staff'||kind==='bow'||((kind==='wand'||kind==='spell') && element!=='light');
  const lead = flight ? 210 : kind==='axe' ? 155 : kind==='sword' ? 105 : kind==='sceptre' ? 120 : 60;
  const windup = incoming ? 0 : releaseMs(heavy) - (flight ? 0 : lead);
  return {windup, contact:windup+lead};
}
export function contactMs(kind:StrikeKind, element:DamageType, heavy:boolean, incoming=false) {
  return motion(kind,element,heavy,incoming).contact;
}

// Coordinates follow the battlefield's percentage anchors. Weapon silhouettes
// stay the same size regardless of how far the target is from the caster.
export function Strike({kind,element,x,y,incoming,heavy,source,origin,approvedTiming}:{
  kind:StrikeKind; element:DamageType; x:number; y:number; incoming?:boolean; heavy?:boolean; source?:number[]; origin?:number[]; approvedTiming?:AttackPoseTiming;
}) {
  const [sx,sy,tx,ty]=incoming?[x,y,origin?.[0]??500,origin?.[1]??245]:[source?.[0]??origin?.[0]??500,source?.[1]??origin?.[1]??245,x,y];
  const dx=tx-sx,dy=ty-sy;
  const length=Math.hypot(dx,dy);
  const projectile=['bow','wand','spell','staff'].includes(kind);
  const arc=kind==='wand' || kind==='spell';
  const bolt=element==='light' && arc;
  const smash=kind==='mace'||kind==='unarmed';
  const defaultTiming=motion(kind,element,!!heavy,!!incoming);
  const timing=approvedTiming?{contact:approvedTiming.contact,windup:projectile?approvedTiming.release:Math.max(0,approvedTiming.contact-105)}:defaultTiming;
  const flightDuration=Math.max(40,timing.contact-timing.windup);
  const delay=timing.contact+'ms';
  const windup=timing.windup+'ms';
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const path=kind==='staff' ? `M0 0 Q${length/2} -28 ${length} 0` : bolt
    ? `M0 0 L${length*.32} -10 l-4 14 L${length*.66} -4 l-4 12 L${length} 0`
    : `M0 0 Q${length/2} ${arc?-36:0} ${length} 0`;
  return <svg className={'strike-fx strike-'+kind+' element-'+element+(heavy?' heavy-hit':'')} viewBox="0 0 1000 500" preserveAspectRatio="none"
    aria-hidden style={{color:hue[element],'--windup':windup,'--impact-delay':delay} as CSSProperties}>
    <g transform={`translate(${sx} ${sy}) rotate(${angle})`}>
      {projectile && <g className="flight">
        {kind==='staff' && <>
          <circle r="16" strokeWidth="3"/>
          <path pathLength="1" className="trace" d={`M0 0 Q${length/2} 28 ${length} 0`}/>
        </>}
        <path d={path} pathLength="1" className={bolt?'chain':'trace'} />
        {bolt ? <path className="chain core" pathLength="1" d={path}/> :
          <g>
            <animateMotion begin={windup} dur={flightDuration/1000+'s'} fill="freeze" path={path} rotate="auto"/>
            {kind==='staff'? <g><circle r="11" fill="currentColor"/><circle r="6" fill="white"/><ellipse rx="16" ry="8" transform="rotate(-45)" stroke="white"/></g> :
             kind==='bow'? <path fill="#fff0d0" stroke="none" d="M-37 -1H-9L-12 -5L3 0L-12 5L-9 1H-37L-43 4L-40 0L-43 -4Z"/> :
             kind==='wand'? <path fill="#fff" d="M-18 0L-4 -6L5 0L-4 6Z"/> : <circle r="8" fill="#fff"/>}
          </g>}
      </g>}
      <g transform={`translate(${length} 0) scale(${heavy?1.28:1})`}>
        {approvedTiming&&<g className="signature-impact">
          {Array.from({length:13},(_,i)=>{
            const n=Math.sin(i*83.23+61)*25324,length=i===0?51:i===6?42:14+Math.abs(n)%21;
            return <g key={i} transform={`rotate(${i*360/13-18})`}><path d={`M0 -4L${length} 0L0 4Z`} fill={element==='cold'?'#0086d2':'#e54b08'} stroke="none"/><path d={`M0 -2L${length*.83} 0L0 2Z`} fill={element==='cold'?'#abfaff':'#ffcf53'} stroke="none"/></g>;
          })}
          <circle r="7" fill="#fffbe1" stroke="none"/>
        </g>}
        {kind==='sword' && <g className="cut">
          <path pathLength="1" d="M-47 34 Q-5 10 37 -39" strokeWidth="6"/>
          <path pathLength="1" d="M-47 34 Q-5 10 37 -39" stroke="#fffbe1" strokeWidth="2"/>
          <path pathLength="1" d="M-32 32 Q-7 16 12 -5" strokeWidth="1"/>
        </g>}
        {kind==='axe' && <g transform={`rotate(${-angle})`}>
          <g className="cleave">
            <path d="M-28 -56Q17 -36 9 15Q6 -20 -28 -56Z" fill="currentColor" stroke="none"/>
            <path d="M-28 -56Q17 -36 9 15" stroke="#fff1c6" strokeWidth="2"/>
          </g>
          <path className="splinter" d="M0 12L-16 17L-18 14L-31 21M2 12L14 18L19 16L29 21"/>
        </g>}
        {kind==='sceptre' && <g transform={`rotate(${-angle})`}>
          <g className="edict">
            <path d="M0 -54L5 -28L0 8L-5 -28Z" fill="currentColor"/>
            <path d="M0 -50V4" stroke="#fffde8" strokeWidth="2"/>
          </g>
          <g className="sigil">
            <ellipse rx="35" ry="14" strokeWidth="1.5"/>
            <path d="M-28 0L0 -10L28 0L0 10Z" stroke="#fff3c8" strokeWidth="1"/>
          </g>
        </g>}
        {(kind==='dagger'||kind==='claw') && <g className="thrust">
          <path d="M-53 -6L18 1M-46 7L12 8" strokeWidth="3"/>
          {kind==='claw' && <path d="M-38 16L9 15"/>}
        </g>}
        {smash && <g className="slam">
          <ellipse rx="40" ry="33" strokeWidth="4"/>
          {kind!=='unarmed' && <path strokeWidth="4" d="M0 0L-27 17L-25 9L-42 12M0 0L18 20L24 19L31 35M0 0L11 -20L4 -29L12 -41"/>}
        </g>}
        <g className="contact" style={{animationDelay:delay}}>
          {heavy && <g className="shards" strokeWidth="2.4">
            {Array.from({length:9},(_,i)=><path key={i} transform={`rotate(${40*i})`} d={i%2?'M0 -23L3 -42':'M0 -30L-2 -55'}/>)}
          </g>}
          <path fill="white" d="M-5 -4L0 -19L3 -5L17 0L4 4L0 16L-3 5L-20 0Z"/>
          {element!=='phys' && Array.from({length:6},(_,i)=><g key={i} transform={`rotate(${60*i})`}>
            {element==='fire'? <path fill="currentColor" d="M0 -9Q-10 -20 6 -33Q0 -23 6 -19Z"/> :
             element==='light'? <path d="M0 -10L6 -22H0L8 -37"/> :
             element==='cold'? <path fill="#d3faff" d="M0 -9L-4 -18L0 -35L4 -18Z"/> :
             <circle cy="-21" r="5"/>}
          </g>)}
        </g>
      </g>
    </g>
  </svg>;
}
