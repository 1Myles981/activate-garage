// Local four-stroke V8 sound. The dashboard is the only clock for RPM and throttle.
const engineSound = (() => {
  'use strict';
  const baseRPM = 2400;
  let enabled = false, ctx, sample, voice;
  let blocked = false, sleepTimer;

  // Synthesize 40 complete 720° cycles. Wrap pulse tails across the loop boundary.
  function exhaust(context) {
    const rate = 24000;
    const buffer = context.createBuffer(1, rate * 2, rate);
    const data = buffer.getChannelData(0);
    const period = 120 * rate / baseRPM;
    const banks = [1,-1,1,1,-1,1,-1,-1];
    const pressure = [1,.84,.96,.76,.98,.87,.95,.8];
    const wave = (hz,t) => Math.sin(2*Math.PI*hz*t);
    for (let hit=0; hit<320; hit++) {
      const bank = banks[hit%8];
      const start = Math.round(hit*period/8 + bank*9 + (Math.random()-.5)*9);
      const power = pressure[hit%8] * (.82+.35*Math.random()) * (1+bank*.22);
      const resonance = 213 + bank*25 + Math.random()*14;
      for (let j=0; j<rate*.026; j++) {
        const t = j/rate;
        const pulse = wave(95,t)*Math.exp(-160*t) + .73*wave(resonance,t)*Math.exp(-245*t)
          + .38*wave(470+bank*63,t)*Math.exp(-345*t);
        const air = (Math.random()-.5)*.68*Math.exp(-380*t);
        data[(start+j+data.length)%data.length] += power*(pulse+air)*(1-Math.exp(-4600*t));
      }
    }
    // Blend lower crank orders with the firing pulses, then saturate gently.
    let mean=0;
    for (let i=0;i<data.length;i++) {
      const t=i/rate;
      data[i]=Math.tanh(1.4*(data[i]-.45+.18*wave(40,t)+.26*wave(80,t)+.12*wave(120,t)));
      mean+=data[i]/data.length;
    }
    for (let i=0;i<data.length;i++) data[i]-=mean;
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
        sample = null;
      }
      if (ctx.state!=='running') ctx.resume().catch(()=>{});
      if (!voice) rest();
    } catch { /* Silent fallback keeps the shortcut and gauges usable. */ }
  }

  function start() {
    if (!enabled || document.hidden) return;
    prime();
    if (!ctx || voice) return;
    try {
      sample ||= exhaust(ctx);
      const src=ctx.createBufferSource(), body=ctx.createBiquadFilter();
      const tone=ctx.createBiquadFilter(), volume=ctx.createGain();
      // Mild pitch ripple keeps the limiter from sounding like a static note.
      const ripple=ctx.createOscillator(), depth=ctx.createGain();
      ripple.frequency.value=7.7;
      depth.gain.value=12;
      ripple.connect(depth).connect(src.detune);
      src.buffer=sample;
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
      src.onended=()=>{ ripple.disconnect(); depth.disconnect(); src.disconnect(); body.disconnect(); tone.disconnect(); volume.disconnect(); };
      src.start();
      ripple.start();
      voice={src,tone,volume,ripple};
      blocked=ctx.state!=='running';
    } catch { voice=null; }
  }

  function stop() {
    if (!voice) return;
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
    if (blocked && ctx.state!=='running' && !document.hidden) {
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
  function follow(mode,duration,revsAt,coastingAt) {
    if (mode!=='release') start();
    if (!voice) return;
    if (mode==='release' && ctx.state!=='running') return stop();
    const {src,tone,volume}=voice;
    const now=ctx.currentTime;
    try {
      const pitch=src.playbackRate, cutoff=tone.frequency, gain=volume.gain;
      for (const param of [pitch,cutoff,gain]) freeze(param,now);
      const steps=Math.ceil(duration/25);
      for(let i=1;i<=steps;i++) {
        const t=duration*i/steps, at=now+t/1000;
        const rpm=revsAt(t), coasting=coastingAt(t);
        pitch.linearRampToValueAtTime(Math.max(850,8000*rpm)/baseRPM,at);
        cutoff.linearRampToValueAtTime((coasting?390:660)+(coasting?1650:3550)*rpm,at);
        gain.linearRampToValueAtTime(coasting ? .235*Math.sqrt(rpm) : .155+.22*rpm,at);
      }
    } catch { stop(); }
  }

  function enable(value) {
    enabled=value;
    if (!enabled) stop();
  }
  window.addEventListener('pagehide',stop);
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  return {enable,prime,follow,stop};
})();
