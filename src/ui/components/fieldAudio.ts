import { music, subscribeMusicPrefs } from '../music';
import type { Layout } from './battlefields';

// Noise band, resonant accent, seconds between calls. Short envelopes keep the
// ambience behind the score and avoid a conspicuous repeating sample.
const voices: Record<Layout, [number,number,number]> = {
  beach:[830,0,5], canal:[540,730,7], fen:[290,1170,6], grove:[1240,1640,8],
  kiln:[185,83,4], laboratory:[460,327,7], chapel:[350,392,11], crypt:[160,147,10],
  road:[610,0,8], farm:[1070,1320,9], flats:[720,0,7], street:[405,247,10],
  glacier:[900,988,9], pass:[520,195,7], stair:[210,196,10], cavern:[230,659,7], rift:[135,110,6],
};

export function fieldAudio(kind:Layout) {
  let audio:AudioContext|undefined, master:GainNode|undefined, buffer:AudioBuffer|undefined;
  let timer=0;
  const [band,pitch,period]=voices[kind];
  const enabled=()=>!document.hidden && !music.prefs.muted && music.prefs.volume>0;
  function sound(tap=false) {
    if(!enabled()||!audio||!master||!buffer||audio.state!=='running') return;
    const t=audio.currentTime, length=tap?.54:Math.min(5,period);
    const src=audio.createBufferSource(), filter=audio.createBiquadFilter(), gain=audio.createGain();
    src.buffer=buffer;src.loop=true;src.playbackRate.value=.78+Math.random()*.42;
    filter.type='bandpass';filter.frequency.value=band*(tap?2:1);
    filter.frequency.linearRampToValueAtTime(band*.43,t+length);
    gain.gain.value=0;
    gain.gain.linearRampToValueAtTime(tap?.27:.115,t+length*(tap?.05:.39));
    gain.gain.linearRampToValueAtTime(0,t+length);
    src.connect(filter).connect(gain).connect(master);src.start();src.stop(t+length);
    if(!pitch&&!tap)return;
    const osc=audio.createOscillator(), env=audio.createGain();
    const hz=(pitch||510)*(.95+.1*Math.random())*(tap?1.5:1);
    osc.frequency.value=hz;
    osc.frequency.exponentialRampToValueAtTime(hz*(tap?.55:kind==='fen'?1.45:.97),t+length*.42);
    env.gain.value=0;
    env.gain.linearRampToValueAtTime(tap?.039:.013,t+(tap?.012:.16));
    env.gain.exponentialRampToValueAtTime(.00001,t+(kind==='fen'?.46:length));
    osc.connect(env).connect(master);osc.start();osc.stop(t+length);
  }
  function loop(){
    sound();
    timer=window.setTimeout(loop,period*(1000+Math.random()*430));
  }
  function sync(){
    if(!enabled()){
      if(master)master.gain.value=0;
      if(audio?.state==='running')void audio.suspend().catch(()=>{});
      return;
    }
    if(!audio&&typeof AudioContext!=='undefined'){
      try {
        audio=new AudioContext();master=audio.createGain();master.connect(audio.destination);
        buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
        const samples=buffer.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
        audio.onstatechange=()=>{if(audio?.state==='running'&&!timer)loop();};
      } catch { return; }
    }
    if(master)master.gain.value=music.prefs.volume;
    if(audio?.state==='suspended')void audio.resume().catch(()=>{});
    if(audio?.state==='running'&&!timer)loop();
  }
  const unlock=()=>{if(!audio||audio.state==='suspended')sync();};
  const off=subscribeMusicPrefs(sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pointerdown',unlock);
  window.addEventListener('keydown',unlock);
  if(navigator.userActivation?.hasBeenActive)sync();
  return {
    tap:()=>sound(true),
    dispose(){
      off();document.removeEventListener('visibilitychange',sync);
      window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);
      clearTimeout(timer);
      if(audio){audio.onstatechange=null;void audio.close().catch(()=>{});}
    },
  };
}
