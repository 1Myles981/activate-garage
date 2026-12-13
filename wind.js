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

  // The visible layer is SVG, like the gauges. Canvas is optional and used
  // only for estimating the outline of a user-supplied photo.
  const svg=(tag,parent,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
    if(parent)parent.append(node);
    return node;
  };
  const layer=svg('svg',null,{viewBox:'0 0 1000 611',preserveAspectRatio:'none',
    'aria-hidden':'true',focusable:'false',class:'wind-streams'});
  const stage=document.getElementById('stage');
  let car, source, active=false, last=0, travel=0, paths;
  const enabled=()=>active;
  function clear(){
    last=0;
    layer.remove();
  }
  function select(vehicle) {
    if(vehicle===car && source===vehicle?.source)return;
    clear();
    car=vehicle;source=vehicle?.source;paths=null;
  }
  function prepare(img){
    let shape=outlines[car.key];
    if(car.local || source.startsWith('blob:') || !shape){
      if(!img.complete || !img.naturalWidth)shape=outlines.ultimate;
      else {
        const entry=cache.get(img);
        if(entry?.source===source)shape=entry.shape;
        else {
          try {shape=trace(img);} catch {shape=outlines.ultimate;}
          cache.set(img,{source,shape});
        }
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

  function build(img) {
    const profile=prepare(img);
    const {lanes,hue,reverse}=profile;
    layer.replaceChildren();
    const defs=svg('defs',layer,{});
    const root=svg('g',layer,{'stroke-linecap':'round','stroke-linejoin':'round',
      fill:'none',transform:reverse?'translate(1000 0) scale(-1 1)':'translate(0 0)'});
    const body=svg('g',root,{});
    for(const [index,lane] of lanes.entries()){
      const {kind,y,seed}=lane;
      const wake=kind===3;
      const start=wake?Math.round(70+seed*12):0;
      let d='M'+start*10+' '+y[start].toFixed(1);
      for(let i=start+1;i<=100;i++)d+=' L'+(i*10)+' '+y[i].toFixed(1);
      const group=svg('g',body,{stroke:hue});
      // Keep an independent, solid-color trace visible even during a repaint
      // of the moving gradients on mobile browsers.
      if(!wake)svg('path',group,{d,'stroke-width':2.3,opacity:.46});
      const id='air-ribbon-'+index;
      const gradient=svg('linearGradient',defs,{id,gradientUnits:'userSpaceOnUse',
        spreadMethod:'repeat',x1:0,x2:620,y1:0,y2:0});
      for(const [offset,color,opacity] of [[0,hue,0],[.13,hue,0],[.6,hue,.48],
          [.86,hue,1],[.94,'#f2ffff',1],[1,hue,0]]){
        svg('stop',gradient,{offset,'stop-color':color,'stop-opacity':opacity});
      }
      const stroke='url(#'+id+')';
      svg('path',group,{d,stroke,'stroke-width':18,opacity:.11});
      svg('path',group,{d,stroke,'stroke-width':7,opacity:.29});
      svg('path',group,{d,stroke,'stroke-width':wake?3.4:3});
      const glint=svg('path',group,{d,stroke:'#eaffff','stroke-width':1.9,opacity:.92});
      Object.assign(lane,{group,gradient,glint});
    }
    return {...profile,body,ready:img.complete && !!img.naturalWidth};
  }

  function power(speed,time=performance.now()){
    if(!active || !car || speed<.002 || document.hidden){
      if(layer.parentNode)clear();
      return;
    }
    const img=car.frame.querySelector('img');
    if(!paths || (!paths.ready && img.complete && img.naturalWidth))paths=build(img);
    if(layer.parentNode!==car.frame)car.frame.append(layer);
    const {body,lanes,drag}=paths;
    const dt=last?Math.max(0,Math.min(80,time-last)):0;
    travel+=dt*(.14+1.36*speed);
    last=time;
    const scale=1-.075*speed;
    body.setAttribute('transform','translate(0 '+(305*(1-scale))+') scale(1 '+scale+')');
    const strength=clamp(Math.sqrt(speed)*1.5);
    for(const lane of lanes){
      const {group,gradient,glint,rate,seed,kind,factor}=lane;
      const wake=kind===3;
      const onset=wake ? .28+seed*.22 : (1-factor)*.17;
      const alpha=factor*strength*clamp((speed-onset)/(wake ? .32 : .065));
      group.setAttribute('opacity',alpha.toFixed(3));
      if(!alpha)continue;
      const phase=travel*rate;
      const period=(wake?230:470)+seed*155;
      const head=(phase+seed*period)%period;
      gradient.setAttribute('gradientTransform','translate('+(head-period).toFixed(1)+' 0) scale('+
        (period/620).toFixed(4)+' 1)');
      glint.setAttribute('stroke-dasharray',(7+53*speed)+' '+(period-7-53*speed));
      glint.setAttribute('stroke-dashoffset',(-head).toFixed(1));
      const sway=Math.sin(phase*.015+seed*28)*speed*(wake?drag*15:2.4);
      group.setAttribute('transform','translate(0 '+sway.toFixed(2)+')');
    }
  }
  function enable(on){
    active=!!on;
    stage.toggleAttribute('data-wind',active);
    if(!active)clear();
  }
  window.addEventListener('pagehide',clear);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  return {select,power,enabled,enable};
})();
