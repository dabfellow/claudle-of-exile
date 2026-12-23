import {afterEach,describe,expect,it,vi} from 'vitest';
import {advanceHeroPose,heroBusy,poseAttack,preloadHeroMotion,releaseHeroAttack} from '../src/ui/components/HeroPose';

class DelayedImage {
  static images:DelayedImage[]=[];
  src='';naturalWidth=0;decoding='';onload:(()=>void)|null=null;onerror:(()=>void)|null=null;
  private decoded!:()=>void;
  private decodePromise=new Promise<void>(resolve=>{this.decoded=resolve;});
  constructor(){DelayedImage.images.push(this);}
  load(){this.naturalWidth=1536;this.onload?.();}
  decode(){return this.decodePromise;}
  finish(){this.decoded();}
}
function fakeHero(rig='warrior'){
  const sprite={style:{backgroundImage:'',backgroundSize:'',backgroundPosition:''},dataset:{} as Record<string,string>};
  const facing={style:{transform:''}};
  const hero={dataset:{rig,facing:'1'} as Record<string,string>,querySelector:(selector:string)=>selector==='.hero-sprite'?sprite:facing} as unknown as HTMLElement;
  return {hero,sprite};
}
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

describe('hero motion sheet display',()=>{
  it('preloads exactly five class sheets and does not replace a visible pose before the new sheet has decoded',async()=>{
    vi.stubGlobal('Image',DelayedImage);DelayedImage.images=[];
    const all=preloadHeroMotion('warrior');void preloadHeroMotion('warrior');
    expect(DelayedImage.images).toHaveLength(5);
    const ready=DelayedImage.images.find(i=>i.src.includes('warrior-ready'))!;
    const run=DelayedImage.images.find(i=>i.src.includes('warrior-run'))!;
    const {hero,sprite}=fakeHero();
    advanceHeroPose(hero,1,false,false,false);
    expect(hero.dataset.spriteReady).toBeUndefined();
    ready.load();advanceHeroPose(hero,10,false,false,false);
    expect(sprite.style.backgroundImage).toBe('');
    ready.finish();await Promise.resolve();advanceHeroPose(hero,20,false,false,false);
    expect(hero.dataset.spriteReady).toBe('true');expect(sprite.dataset.clip).toBe('ready');
    advanceHeroPose(hero,30,true,false,false);
    const lastImage=sprite.style.backgroundImage,lastPosition=sprite.style.backgroundPosition;
    advanceHeroPose(hero,400,true,false,false);
    expect(sprite.style.backgroundImage).toBe(lastImage);expect(sprite.style.backgroundPosition).toBe(lastPosition);
    run.load();advanceHeroPose(hero,500,true,false,false);
    expect(sprite.style.backgroundImage).toBe(lastImage);expect(sprite.dataset.clip).toBe('ready');
    run.finish();await Promise.resolve();advanceHeroPose(hero,600,true,false,false);
    expect(sprite.dataset.clip).toBe('run');expect(sprite.style.backgroundImage).toContain('warrior-run');expect(hero.dataset.spriteReady).toBe('true');
    for(const image of DelayedImage.images){if(!image.naturalWidth)image.load();image.finish();}
    expect(await all).toEqual([true,true,true,true,true]);
  });
  it('releases attack recovery only after contact and its brief aftermath',()=>{
    vi.spyOn(performance,'now').mockReturnValue(1000);
    const {hero}=fakeHero('warrior');
    const timing=poseAttack(hero,1,true,'sword');
    releaseHeroAttack(hero,1000);
    expect(heroBusy(hero,1000+timing.contact+79)).toBe(true);
    expect(heroBusy(hero,1000+timing.contact+81)).toBe(false);
    releaseHeroAttack(hero,2000);
    expect(heroBusy(hero,2000)).toBe(false);
  });
});
