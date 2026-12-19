import { expect, it } from 'vitest';
import { ZONES } from '../src/data/zones';
import { battlefield, battlefields, layouts } from '../src/ui/components/battlefields';

import { paintTerrain } from '../src/ui/components/fieldTerrain';

it('assigns every campaign area a generator and preserves it in maps', () => {
  expect(Object.keys(battlefields).sort()).toEqual(ZONES.map(z => z.id).sort());
  for (const {id,terrain} of ZONES) {
    const scene = battlefield(id,terrain);
    expect(layouts).toContain(scene[0]);
    expect(battlefield('map_'+id+'_t5',terrain)).toEqual(scene);
    expect(battlefield('map_doomed_'+id+'_t10',terrain)).toEqual(scene);
  }
});
function render(zone:string,seed:number) {
  const data=new Uint8ClampedArray(144*80*4);
  function canvas(bytes:Uint8ClampedArray) {
    return {width:144,height:80,getContext:()=>({
      createImageData:()=>({data:bytes}),putImageData(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
    })} as unknown as HTMLCanvasElement;
  }
  paintTerrain(canvas(data),canvas(data.slice()),battlefields[zone],seed);
  return data;
}

it('keeps the view stable for a seed and changes geometry on re-entry',()=>{
  for(const zone of ['mudflats','blackreed','cinderkey','shatteredthrone']) {
    const a=render(zone,5), b=render(zone,5), c=render(zone,42);
    expect(a.every((v,i)=>v===b[i])).toBe(true);
    expect(a.some((v,i)=>Math.abs(v-c[i])>48)).toBe(true);
  }
});

it('fills the entire view across every generator',()=>{
  for(const zone of Object.keys(battlefields)){
    const data=render(zone,87);
    expect(data.filter((v,i)=>i%4===3&&!v).length,zone).toBe(0);
  }
});
