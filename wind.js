// Screen-space streamlines for the projected car. Axes are in a 1000 x 611 frame.
// Upper silhouette, near-side shoulder and underbody sampled from nose to tail.
const windTunnel = (() => {
  'use strict';
  const outlines = {
    car: [
      [374,279,220,180,139,103,76,52,41,109,134],
      [426,422,389,333,290,248,212,179,151,140,123],
      [469,481,523,526,520,506,468,437,398,368,339], .30, '#46eafa'],
    renault: [
      [257,187,137,100,62,49,48,48,64,115,165],
      [366,347,307,278,259,250,237,223,211,214,223],
      [451,511,520,499,489,514,548,536,481,467,458], .99, '#40bdff'],
    armor: [
      [384,307,212,155,124,92,51,48,90,159,196],
      [444,436,396,356,298,259,228,208,198,205,209],
      [468,493,505,520,518,493,457,430,399,378,364], .70, '#5ee9ff'],
    ultimate: [
      [369,294,220,172,123,93,59,63,96,99,109],
      [429,416,384,340,294,251,224,197,165,144,127],
      [470,485,509,515,509,480,442,414,395,365,350], .51, '#558fff'],
    supreme: [
      [347,258,192,150,129,97,79,69,74,92,119],
      [434,417,381,333,294,254,217,190,166,150,143],
      [481,511,522,533,527,495,461,439,408,376,354], .61, '#ffb239']
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(a,b,k)=>a+(b-a)*k;
  const cache=new WeakMap();
  // Only sample a small local copy on the first acceleration after a photo change.
  // Isolated highlights and dim floor reflections are excluded from the envelope.
  function trace(img) {
    const fallback=[[350,288,220,167,123,111,110,135,174,210,235],
      [422,406,371,336,310,296,284,271,266,263,257],
      [466,491,510,514,513,503,485,461,450,436,418],.53,'#54dbff'];
    const sample=document.createElement('canvas');
    sample.width=200; sample.height=122;
    const c=sample.getContext('2d',{willReadFrequently:true});
    const scale=Math.min(200/img.naturalWidth,122/img.naturalHeight);
    const w=img.naturalWidth*scale, h=img.naturalHeight*scale;
    c.drawImage(img,(200-w)/2,(122-h)/2,w,h);
    const pixels=c.getImageData(0,0,200,122).data;
    const roof=[],floor=[];
    for(let i=0;i<=10;i++){
      const highs=[],lows=[];
      for(let x=Math.max(0,i*20-14);x<Math.min(200,i*20+14);x++){
        let first=-1,last=0,run=0;
        for(let y=0;y<112;y++){
          const p=(y*200+x)*4;
          const luma=(pixels[p]+pixels[p+1]*2+pixels[p+2])/4;
          run=luma>38 && pixels[p+3]>100 ? run+1 : 0;
          if(run>=3){
            if(first<0)first=y-2;
            if (y<91 || luma>79) last=y;
          }
        }
        if(first>=0 && last-first>5){highs.push(first);lows.push(last);}
      }
      const quantile=(a,q)=>a.length>3?a.sort((a,b)=>a-b)[Math.floor(a.length*q)]*5:null;
      roof.push(quantile(highs,.17));floor.push(quantile(lows,.74));
    }
    if(roof.filter(v=>v!=null).length<5 || roof.filter(v=>v!==null&&v<10).length>4)return fallback;
    for(const a of [roof,floor]){
      for(let i=0;i<a.length;i++)if(a[i]==null) a[i]=a[i-1]??a.find(v=>v!=null);
    }
    // A low nose and higher cabin hint at the direction of an uploaded profile.
    const reverse=roof[8]+roof[9]>roof[1]+roof[2]+92;
    if(reverse){roof.reverse();floor.reverse();}
    const smooth=a=>a.map((v,i)=>(2*v+(a[i-1]??v)+(a[i+1]??v))/4);
    const top=smooth(roof),base=smooth(floor);
    const bluff=clamp((top[2]-top[5]+40)/260);
    const shoulder=top.map((v,i)=>mix(v,base[i],.61-.21*i/10));
    return [top,shoulder,base,.85-.55*bluff,'#5bdfff',reverse];
  }

  // Cubic spline with continuous tangent so highlights round the windscreen.
  function spline(a,x) {
    const t=clamp(x/1000)*10,i=Math.min(9,Math.floor(t)),u=t-i;
    const b=a[i],c=a[i+1],m=(c-(a[i-1]??b))/2,n=((a[i+2]??c)-b)/2;
    return b+u*(m+u*(3*(c-b)-2*m-n+u*(2*(b-c)+m+n)));
  }

  const layer=document.createElement('canvas');
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  const g=layer.getContext('2d');
  let car, source, speed=0, active=true, raf=0, last=0, travel=0, paths;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const enabled=()=>active && !motion.matches && !!g;
  function clear(){
    cancelAnimationFrame(raf);
    raf=0;last=0;
    layer.remove();
  }
  function select(vehicle) {
    if(vehicle===car && source===vehicle?.source)return;
    clear();
    car=vehicle;source=vehicle?.source;paths=null;speed=0;
  }
  function prepare(img){
    let shape=outlines[car.key];
    if(car.local || source.startsWith('blob:') || !shape){
      const entry=cache.get(img);
      if(entry?.source===source)shape=entry.shape;
      else {
        try {shape=trace(img);} catch {shape=outlines.ultimate;}
        cache.set(img,{source,shape});
      }
    }
    const [roof,side,base,drag,hue,reverse]=shape;
    const lanes=[];
    // Split the stream at the nose. The roof constricts it, the tail sheds waves.
    function lane(curve,offset,kind,factor) {
      const i=lanes.length;
      const y=new Float32Array(101);
      for(let j=0;j<=100;j++){
        const x=j*10, t=j/100;
        const squeeze=kind===0 ? .51+.49*(1-Math.sin(Math.PI*t)) : 1;
        const outer=kind===0?clamp(-offset/180):0;
        let v=spline(curve,x)+offset*squeeze;
        if(kind===0)v=mix(v,64+155*(1-t),outer*.38);
        if(kind===2)v+=12;
        if(kind===3)v=mix(v,curve[8]+offset,clamp((t-.8)*5));
        // Pack the outer streamlines closer to high roofs, keeping them on screen.
        if(kind===0 && v<55)v=6+49*Math.exp((v-55)/49);
        y[j]=v;
      }
      // Smooth the trailing end where the envelope meets the free stream.
      for(let j=100;j>=80;j--)y[j]=mix(y[j],y[Math.max(0,j-6)],(j-80)/36);
      lanes.push({y,kind,factor,seed:(i*.618034+.12)%1,rate:.82+(i*17%13)/34});
    }
    [-175,-122,-81,-50,-30,-16,-7].forEach((o,i)=>lane(roof,o,0,[.3,.49,.69,.9,.54,1,.53][i]));
    [-37,-11,0,28,68].forEach((o,i)=>lane(side,o,1,[.36,.38,.77,.46,.33][i]));
    [1,17,47].forEach((o,i)=>lane(base,o,2,[.81,.61,.36][i]));
    for(let i=0;i<7;i++)lane(side,(i-2)*32,3,.45+drag*.36);
    return {lanes,drag,hue,reverse};
  }

  let fade;
  function draw(time){
    raf=0;
    if(!enabled() || !car || speed<=0 || document.hidden)return clear();
    const img=car.frame.querySelector('img');
    if(!img.complete || !img.naturalWidth){
      if(!img.complete)raf=requestAnimationFrame(draw);
      return;
    }
    if(!paths)paths=prepare(img);
    if(!layer.parentNode){
      const width=Math.min(1250,Math.max(620,Math.round(car.frame.clientWidth*Math.min(3,devicePixelRatio))));
      layer.width=width;layer.height=Math.round(width*.611);
      car.frame.append(layer);
      g.setTransform(width/1000,0,0,width/1000,0,0);
      fade=g.createLinearGradient(0,0,1000,0);
      fade.addColorStop(0,'transparent');
      fade.addColorStop(.09,'#000');
      fade.addColorStop(.925,'#000');
      fade.addColorStop(1,'transparent');
    }
    const {lanes,drag,hue,reverse}=paths;
    travel+=Math.min(50,last?time-last:0)*(.11+1.54*speed);
    last=time;
    const unit=layer.width/1000;
    g.setTransform(reverse?-unit:unit,0,0,unit,reverse?layer.width:0,0);
    g.clearRect(0,0,1000,613);
    g.globalCompositeOperation='lighter';
    g.lineCap='round';g.lineJoin='round';
    const power=Math.sqrt(speed),scale=1-.075*speed;
    const stroke=(width,color,alpha)=>{
      g.globalAlpha=clamp(alpha);g.strokeStyle=color;g.lineWidth=width;g.stroke();
    };
    for(let i=0;i<lanes.length;i++){
      const {y,kind,seed,rate,factor}=lanes[i];
      const wake=kind===3;
      const alpha=factor*power*clamp((speed-(wake ? .36 : 0)-.34*(1-factor))*3.2);
      if(alpha<=0)continue;
      const phase=travel*rate;
      const wave=(x)=>{
        const pos=clamp(x/1000)*100;
        const k=Math.min(99,pos|0);
        const aft=clamp((x-690)/310);
        const swirl=(wake?29:12)*drag*aft*aft*speed;
        const a=(x-phase*.78)*.019+seed*16;
        return 305+(mix(y[k],y[k+1],pos-k)-305)*scale+
          Math.sin(a*.42)*(1.8+speed*2)+swirl*(Math.sin(a)+.34*Math.sin(a*2.4));
      };
      const start=wake?695+seed*126:0;
      // A fine continuous tracer underneath the moving, tapered streaks.
      if(!wake){
        g.beginPath();
        for(let x=0;x<=1000;x+=10)g.lineTo(x,wave(x));
        stroke(8,hue,alpha*.052);
        stroke(1.6,hue,alpha*.32);
      }
      const period=wake?345:690+seed*235;
      const length=(wake?55:94)+(wake?149:355)*speed;
      for(let head=start+((phase+seed*period)%period);head-length<1000;head+=period){
        const tail=head-length;
        const left=Math.max(start,tail),right=Math.min(1000,head);
        if(left>=right)continue;
        const fade=clamp((head-start)/(wake?96:150));
        g.beginPath();
        for(let x=left;x<right;x+=8)g.lineTo(x,wave(x));
        g.lineTo(right,wave(right));
        const ink=g.createLinearGradient(tail,0,head,0);
        ink.addColorStop(0,hue+'00');ink.addColorStop(.52,hue+'70');
        ink.addColorStop(.84,hue);ink.addColorStop(.954,'#f0ffff');ink.addColorStop(1,hue+'00');
        const a=alpha*fade;
        stroke(15,ink,.085*a);stroke(6,ink,.20*a);
        stroke(1.4+1.2*speed,ink,.99*a);
        // Faster tracer filaments in the shear layer.
        if(speed>.38 && !wake){
          const x=head-length*.12;
          g.globalAlpha=clamp(a*(speed-.38)*1.38);
          g.strokeStyle='#e6ffff';
          g.lineWidth=1.7;
          g.beginPath();
          const dy=seed*19-10;
          for(let j=0;j<=4;j++)g.lineTo(x+j*7,wave(x+j*7)+dy);
          g.stroke();
        }
      }
    }
    g.globalCompositeOperation='destination-in';
    g.globalAlpha=1;
    g.fillStyle=fade;
    g.fillRect(0,0,1000,613);
    raf=requestAnimationFrame(draw);
  }
  function power(value){
    speed=value;
    if(!enabled() || !car || speed<.005 || document.hidden) {
      if(raf || layer.parentNode)clear();
    } else if(!raf)raf=requestAnimationFrame(draw);
  }
  function refresh(){
    document.getElementById('stage').toggleAttribute('data-wind',enabled());
    power(speed);
  }
  motion.addEventListener?.('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',clear);
  return {select,power,enabled,enable(on){active=on;refresh();}};
})();
