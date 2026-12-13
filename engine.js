// Local vehicle sound synthesis. Profiles share the dashboard RPM curve.
const engineSound = (() => {
  'use strict';
  const baseRPM = 2400;
  // One bank entry per ignition in 720 crank degrees. Arrival offsets model
  // unequal exhaust paths. Harmonic weights are relative to crankshaft speed.
  const profiles = {
    v8: {label:'V8 · 低沉浑厚', banks:[1,-1,1,1,-1,1,-1,-1],
      pressure:[1,.84,.96,.76,.98,.87,.95,.8], offsets:[9,-9,9,9,-9,9,-9,-9],
      bass:95, resonance:213, edge:470, air:.68, decay:1, drive:1.4,
      harmonics:[.18,.26,.12], brightness:1, flutter:12, volume:1},
    i4: {label:'直四 · 短促劲脆', banks:[1,1,1,1], pressure:[1,.94,1,.95],
      bass:148, resonance:314, edge:870, air:1.15, decay:1.52, drive:2.2,
      harmonics:[.06,.23,0,.21,0,.14], brightness:1.34, flutter:9, volume:.73},
    h4: {label:'水平对置四缸 · 鼓点', banks:[1,-1,1,-1], pressure:[1,.76,.95,.84],
      offsets:[0,88,0,96], bass:79, resonance:155, edge:380, air:.49,
      decay:.84, drive:1.9, harmonics:[.28,.06,.1], brightness:.73, flutter:18, volume:.8},
    i6: {label:'直六 · 绵密顺滑', banks:[0,0,0,0,0,0], pressure:[1,.99,.97,1,.98,.99],
      bass:117, resonance:235, edge:496, air:.39, decay:.85, drive:1.1,
      harmonics:[.03,.04,.32,0,0,.12], brightness:.84, flutter:5, volume:.66},
    v10: {label:'V10 · 高转尖啸', banks:[1,-1,1,-1,1,-1,1,-1,1,-1],
      pressure:[1,.87,.94,.84,1,.86,.97,.9,.95,.82], bass:188, resonance:414,
      edge:1010, air:.8, decay:1.38, drive:1.55, harmonics:[0,.04,0,0,.33,0,0,0,0,.2],
      brightness:1.42, flutter:10, volume:.61},
    v12: {label:'V12 · 饱满高亢', banks:[1,-1,1,-1,1,-1,1,-1,1,-1,1,-1],
      pressure:[1,.96,.92,.95,.94,1,.97,.93,1,.92,.94,.98], bass:132, resonance:278,
      edge:704, air:.5, decay:.96, drive:1.22, harmonics:[.04,.08,.29,0,0,.26,0,0,.1],
      brightness:1.12, flutter:6, volume:.73},
    electric: {label:'电车 · 电驱啸音', brightness:.91, flutter:2, volume:.88, synth:motor},
    rotary: {label:'转子 · 高转蜂鸣', brightness:1.28, flutter:8, volume:.83, synth:rotor},
    nitro: {label:'S车 · 氮气变形', brightness:1.16, flutter:5, volume:.81, synth:jet}
  };
  const normalize=id=>typeof id==='string' && Object.hasOwn(profiles,id) ? id : 'v8';
  const options=Object.entries(profiles).map(([id,p])=>({id,label:p.label}));
  let enabled=false, ctx, voice, selected='v8', previewTimer, onPreviewEnd;
  let blocked=false, sleepTimer;
  const samples=new Map();

  function exhaust(context,p) {
    const rate=24000;
    const buffer=context.createBuffer(1,rate*2,rate);
    const data=buffer.getChannelData(0);
    const period=120*rate/baseRPM;
    const cylinders=p.banks.length;
    const wave=(hz,t)=>Math.sin(2*Math.PI*hz*t);
    // A repeatable pulse variation keeps audition and playback identical.
    let seed=7382;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const scatter=cylinders===6 || cylinders===12 ? .3 : 1;
    for(let hit=0;hit<40*cylinders;hit++) {
      const i=hit%cylinders, bank=p.banks[i];
      const start=Math.round(hit*period/cylinders+(p.offsets?.[i]||0)+(random()-.5)*9*scatter);
      const power=p.pressure[i]*(.995+.35*scatter*(random()-.5))*(1+bank*.22);
      const resonance=p.resonance+bank*25+random()*14*scatter;
      for(let j=0;j<rate*.026;j++) {
        const t=j/rate, d=t*p.decay;
        const pulse=wave(p.bass,t)*Math.exp(-160*d)+.73*wave(resonance,t)*Math.exp(-245*d)
          + .38*wave(p.edge+bank*63,t)*Math.exp(-345*d);
        const air=(random()-.5)*p.air*Math.exp(-380*d);
        data[(start+j+data.length)%data.length]+=power*(pulse+air)*(1-Math.exp(-4600*t));
      }
    }
    let mean=0;
    for(let i=0;i<data.length;i++) {
      let value=data[i]-.45*cylinders/8;
      for(let k=0;k<p.harmonics.length;k++) {
        if(p.harmonics[k]) value+=p.harmonics[k]*wave((k+1)*baseRPM/60,i/rate);
      }
      data[i]=Math.tanh(p.drive*value);
      mean+=data[i]/data.length;
    }
    for(let i=0;i<data.length;i++) data[i]-=mean;
    return buffer;
  }

  // Procedural loops use whole cycles over two seconds. Keep the edge of
  // the jet and motor soft enough to play at over three times base pitch.
  const tau=2*Math.PI;
  const sin=Math.sin;
  function loop(context,signal) {
    const rate=24000, buffer=context.createBuffer(1,rate*2,rate);
    const data=buffer.getChannelData(0);
    let seed=3801;
    for(let i=0;i<data.length;i++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const t=i/rate;
      data[i]=signal(t,tau*baseRPM/60*t,seed/2147483648-1);
    }
    return buffer;
  }

  function motor(context) {
    // Smooth motor orders, a drifting inverter overtone and quiet road air.
    return loop(context,(t,x,noise)=>{
      const whine=8*x+.36*sin(2*x)+.12*sin(tau*3*t);
      return .34*sin(2*x)+.28*sin(4*x)+.23*sin(whine)
        +.095*sin(whine*1.5+tau*1.5*t)+.055*sin(20*x)+.08*noise;
    });
  }

  function rotor(context) {
    // Paired exhaust pulses and port rasp over a sustained high harmonic.
    return loop(context,(t,x,noise)=>{
      const pair=x/Math.PI, hit=Math.floor(pair);
      const d=pair-hit, pressure=(hit%2 ? .84 : 1)*(1+.14*sin(tau*4.5*t));
      const pulse=pressure*Math.exp(-5.2*d)*sin(Math.PI*d)*5;
      const bark=pulse*(sin(4*x)+.53*sin(10*x)+.39*noise);
      return Math.tanh(1.45*(bark+.29*sin(2*x)+.21*sin(6*x+.35*sin(x))+.12*sin(12*x)));
    });
  }

  function jet(context) {
    let air=0;
    return loop(context,(t,x,noise)=>{
      air=.82*air+.18*noise;
      return .35*sin(2*x)+.23*sin(3*x)+.13*sin(7*x+.55*sin(tau*5*t))
        +.095*sin(10*x+tau*3*t)+.68*air+.13*noise;
    });
  }

  // The charge, two servo latches and boost blast run once in real time.
  // Only the underlying turbine follows the continuously changing tachometer.
  function transform(context) {
    const rate=24000, buffer=context.createBuffer(1,rate*2,rate);
    const data=buffer.getChannelData(0);
    let air=0, rumble=0, seed=1906;
    for(let i=0;i<data.length;i++) {
      const t=i/rate;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=seed/2147483648-1;
      air=.68*air+.32*noise;
      rumble=.95*rumble+.05*noise;
      let value=0;
      if(t<.56) {
        const charge=tau*(180*t+1180*t*t);
        value=sin(Math.PI*t/.56)*(.36*sin(charge)+.13*sin(1.5*charge)+.42*air);
      }
      for (const latch of [.36,.57]) {
        const d=t-latch;
        if(d<0 || d>.26) continue;
        const servo=tau*((latch<.5?440:630)*d-700*d*d);
        value+=sin(Math.PI*d/.26)*(.27*sin(servo)+.14*sin(3*servo)+.45*air);
        value+=(1-Math.exp(-2200*d))*Math.exp(-28*d)*
          (noise+.56*sin(tau*1260*d)+.91*sin(tau*208*d));
      }
      const u=t-.72;
      if(u>0) {
        const blast=(1-Math.exp(-90*u))*Math.exp(-2.75*u);
        value+=blast*(2.2*rumble+1.05*air+.24*noise+.63*sin(tau*(69*u+5*(1-Math.exp(-18*u))))
          +.31*sin(tau*(485*u+16*(1-Math.exp(-12*u)))));
      }
      data[i]=Math.tanh(value)*Math.min(1,(2-t)*15);
    }
    return buffer;
  }

  function rest() {
    clearTimeout(sleepTimer);
    sleepTimer=setTimeout(()=>{
      if (!voice && ctx?.state==='running') ctx.suspend().catch(()=>{});
    },2500);
  }

  // Prepare the audio session on a gesture, before the long-press timer fires.
  // No engine source is started on tap or swipe.
  function prime() {
    if (!enabled || document.hidden) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!ctx || ctx.state==='closed') {
        ctx = new Audio({latencyHint:'interactive'});
        samples.clear();
      }
      if (ctx.state!=='running') ctx.resume().catch(()=>{});
      if (!voice) rest();
    } catch { /* Silent fallback keeps the shortcut and gauges usable. */ }
  }

  function start(id) {
    if (!enabled || document.hidden) return;
    prime();
    if (!ctx || voice) return;
    try {
      const profile=profiles[id];
      if (!samples.has(id)) samples.set(id,profile.synth ? profile.synth(ctx) : exhaust(ctx,profile));
      const src=ctx.createBufferSource(), body=ctx.createBiquadFilter();
      const tone=ctx.createBiquadFilter(), volume=ctx.createGain();
      // Mild pitch ripple keeps the limiter from sounding like a static note.
      const ripple=ctx.createOscillator(), depth=ctx.createGain();
      ripple.frequency.value=7.7;
      depth.gain.value=profile.flutter;
      ripple.connect(depth).connect(src.detune);
      src.buffer=samples.get(id);
      src.loop=true;
      src.playbackRate.value=850/baseRPM;
      body.type='highpass';
      body.frequency.value=39;
      body.Q.value=.68;
      tone.type='lowpass';
      tone.frequency.value=450;
      tone.Q.value=.74;
      volume.gain.value=0;
      src.connect(body).connect(tone).connect(volume).connect(ctx.destination);
      if (id==='nitro' && !samples.has('transform')) samples.set('transform',transform(ctx));
      src.onended=()=>{ ripple.disconnect(); depth.disconnect(); src.disconnect(); body.disconnect(); tone.disconnect(); volume.disconnect(); };
      src.start();
      ripple.start();
      voice={src,tone,volume,ripple,profile,id};
      blocked=ctx.state!=='running';
    } catch { voice=null; }
  }

  function endEffect() {
    if (!voice?.effect) return;
    const {source,level}=voice.effect;
    voice.effect=null;
    if (ctx.state!=='running' || document.hidden) {
      level.disconnect();
      source.stop();
    } else {
      level.gain.setTargetAtTime(0,ctx.currentTime,.012);
      source.stop(ctx.currentTime+.07);
    }
  }

  function playEffect() {
    const source=ctx.createBufferSource(), level=ctx.createGain();
    source.buffer=samples.get('transform');
    level.gain.value=.32;
    source.connect(level).connect(ctx.destination);
    const effect={source,level};
    source.onended=()=>{
      source.disconnect();
      level.disconnect();
      if (voice?.effect===effect) voice.effect=null;
    };
    source.start();
    voice.effect=effect;
  }

  function stop() {
    const done=onPreviewEnd;
    clearTimeout(previewTimer);
    onPreviewEnd=null;
    if (done) done(blocked && ctx?.state!=='running' && !document.hidden);
    if (!voice) return;
    endEffect();
    const {src,volume,ripple}=voice;
    voice=null;
    const now=ctx.currentTime;
    if (ctx.state!=='running' || document.hidden) {
      volume.disconnect();
      src.stop();
      ripple.stop();
    } else {
      freeze(volume.gain,now);
      volume.gain.setTargetAtTime(0,now,.009);
      src.stop(now+.055);
      ripple.stop(now+.055);
    }
    rest();
    if (!done && blocked && ctx.state!=='running' && !document.hidden) {
      const hint=document.getElementById('gesture');
      hint.textContent='轻点车图启用声音，再长按加速';
    }
    blocked=false;
  }

  function freeze(param,time) {
    const value=param.value;
    param.cancelScheduledValues(time);
    param.setValueAtTime(value,time);
  }

  // Schedule on the audio clock so frame drops cannot cause steps in the pitch.
  // On release or another press replace only the remaining part of the curve.
  function follow(mode,duration,revsAt,coastingAt,id=selected) {
    if (mode!=='preview') stopPreview();
    if (mode!=='release') start(id);
    if (!voice) return;
    if (mode==='release' && ctx.state!=='running') return stop();
    const {src,tone,volume,profile}=voice;
    const now=ctx.currentTime;
    try {
      endEffect();
      if (voice.id==='nitro' && mode!=='release') playEffect();
      const pitch=src.playbackRate, cutoff=tone.frequency, gain=volume.gain;
      for (const param of [pitch,cutoff,gain]) freeze(param,now);
      const steps=Math.ceil(duration/25);
      for(let i=1;i<=steps;i++) {
        const t=duration*i/steps, at=now+t/1000;
        const rpm=revsAt(t), coasting=coastingAt(t);
        pitch.linearRampToValueAtTime(Math.max(850,8000*rpm)/baseRPM,at);
        cutoff.linearRampToValueAtTime(profile.brightness*((coasting?390:660)+(coasting?1650:3550)*rpm),at);
        gain.linearRampToValueAtTime(profile.volume*(coasting ? .235*Math.sqrt(rpm) : .155+.22*rpm),at);
      }
    } catch { stop(); }
  }

  function select(value) {
    const id=normalize(value);
    if (id!==selected) stop();
    selected=id;
  }
  function stopPreview() {
    if (onPreviewEnd) stop();
  }
  // Preview is transient. It never changes the garage selection or launches a shortcut.
  function preview(value,done) {
    stop();
    if (!enabled) return '请在设置中开启「发动机音效」后试听。';
    const duration=2700, peak=1650;
    const rpm=t=>{
      const x=t<=peak ? t/peak : (duration-t)/(duration-peak);
      return x*x*(3-2*x);
    };
    follow('preview',duration,rpm,t=>t>peak,normalize(value));
    if (!voice) return '当前浏览器无法播放音效。';
    onPreviewEnd=done;
    previewTimer=setTimeout(stop,duration);
    return '';
  }

  function enable(value) {
    enabled=value;
    if (!enabled) stop();
  }
  window.addEventListener('pagehide',stop);
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  return {enable,prime,follow,stop,options,normalize,select,preview,stopPreview};
})();
