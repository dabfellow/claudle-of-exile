import {afterEach,describe,expect,it,vi} from 'vitest';
import {advanceHeroPose,attackContactMs,heroBusy,poseAttack,preloadHeroMotion,releaseHeroAttack,HERO_STRIDE_SPEED} from '../src/ui/components/HeroPose';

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
  it('advances run phase by actual distance, independent of time and selected pace',async()=>{
    vi.stubGlobal('Image',DelayedImage);DelayedImage.images=[];
    const sheets=preloadHeroMotion('ranger');
    for(const image of DelayedImage.images){image.load();image.finish();}
    expect(await sheets).toEqual([true,true,true,true,true]);
    const slow=fakeHero('ranger'),fast=fakeHero('ranger');
    for(const h of [slow.hero,fast.hero]){
      advanceHeroPose(h,10,true,true,false,false,0);
      advanceHeroPose(h,300,true,true,false,false,0);
    }
    expect(slow.sprite.dataset.clip).toBe('run');expect(slow.sprite.dataset.frame).toBe('0');
    const distance=HERO_STRIDE_SPEED/41*5;
    advanceHeroPose(slow.hero,1800,true,true,false,false,distance/2);
    advanceHeroPose(slow.hero,3800,true,true,false,false,distance/2);
    advanceHeroPose(fast.hero,350,true,false,false,false,distance);
    expect(slow.sprite.dataset.frame).toBe('5');expect(fast.sprite.dataset.frame).toBe('5');
    advanceHeroPose(slow.hero,8800,true,false,false,false,0);
    expect(slow.sprite.dataset.frame).toBe('5');
    advanceHeroPose(slow.hero,8820,true,false,false,false,HERO_STRIDE_SPEED/41*24);
    expect(slow.sprite.dataset.frame).toBe('5');
  });
  it('draws the weapon back before the engine lands the hit, holds it, then strikes from there',async()=>{
    vi.stubGlobal('Image',DelayedImage);DelayedImage.images=[];
    const sheets=preloadHeroMotion('templar');for(const image of DelayedImage.images){image.load();image.finish();}await sheets;
    let now=1000;vi.spyOn(performance,'now').mockImplementation(()=>now);
    const {hero,sprite}=fakeHero('templar'),total=1500,frames:number[]=[];
    for(let left=600;left>0;left-=16){now+=16;advanceHeroPose(hero,now,false,false,true,false,0,{remaining:left,total});if(sprite.dataset.clip==='attack')frames.push(Number(sprite.dataset.frame));}
    expect(frames[0]).toBe(0);expect(frames.at(-1)).toBe(8);expect([...frames].sort((a,b)=>a-b)).toEqual(frames);
    const timing=poseAttack(hero,1,false,'mace',total);
    advanceHeroPose(hero,now,false,false,true,false,0);
    expect(sprite.dataset.frame).toBe('9');
    expect(timing.contact).toBeGreaterThan(0);expect(timing.contact).toBeLessThan(200);
    expect(attackContactMs('templar',false,total)).toBeCloseTo(timing.contact);
  });
  it('fits both halves of a swing inside a fast build\'s action time',()=>{
    vi.spyOn(performance,'now').mockReturnValue(1000);
    const {hero}=fakeHero('duelist');poseAttack(hero,1,false,'sword',400);
    expect(heroBusy(hero,1399)).toBe(false);expect(heroBusy(hero,1200)).toBe(true);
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
