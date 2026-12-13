// The instruments simulate a stationary showroom demo. No vehicle data is read.
const instruments = (() => {
  const host = document.getElementById('instruments');
  const surface = document.getElementById('stage');
  const svg = (tag, attrs, parent = host, content) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (content != null) el.textContent = content;
    parent.append(el);
    return el;
  };
  const aqua = '#80f5f3', snow = '#f4fcff', muted = '#a2b6bc';
  const label = (x,y,size,str,color=snow,weight=500,parent=host) =>
    svg('text',{x,y,fill:color,'font-size':size,'font-weight':weight,'text-anchor':'middle'},parent,str);
  const line = (x1,y1,x2,y2,stroke,width=1,parent=host) =>
    svg('line',{x1,y1,x2,y2,stroke,'stroke-width':width},parent);
  let style, speed, gear, rpmFill, level=0, phase='idle', raf=0;
  const dials=[];
  function dial(cx,cy,r,arc,tach=false) {
    const group = svg('g',{transform:'translate('+cx+' '+cy+')'});
    const start=arc ? -153 : -222, span=arc ? 126 : 264;
    const at=(angle,radius)=>[Math.cos(angle*Math.PI/180)*radius,Math.sin(angle*Math.PI/180)*radius];
    const path='M'+at(start,r)+' A'+r+' '+r+' 0 '+(span>180?1:0)+' 1 '+at(start+span,r);
    if(!arc) svg('circle',{r:r+3,fill:'#050b0d',stroke:'#2a3c41'},group);
    svg('path',{d:path,stroke:arc?'#34888b':'#40565f',fill:'none','stroke-width':arc?2:1.3},group);
    const trail=svg('path',{d:path,stroke:aqua,fill:'none','stroke-width':arc?3:2.5,
      'stroke-linecap':'round',class:'meter-light'},group);
    const length=r*span*Math.PI/180;
    trail.setAttribute('stroke-dasharray',length+' '+length);
    const count=arc?6:tach?8:10;
    for(let i=0;i<=count*5;i++){
      const a=start+span*i/(count*5), major=i%5===0;
      const color=i>=count*5-5?'#ff9566':major?snow:'#769398';
      line(...at(a,r-4),...at(a,r-(major?arc?17:13:8)),color,major?1.8:1,group);
      if(major)label(...at(a,r-(arc?32:24)).map((v,k)=>v+(k?arc?5:3.5:0)),
        arc?14:10.5,i/5*(tach?1:300/count),color,550,group);
    }
    const pointer=svg('g',{},group);
    svg('path',{d:'M'+(r+2)+' 0 l-16 -3 v6Z',fill:aqua,class:'meter-light'},pointer);
    if(!arc)line(37,0,r-33,0,aqua,1.7,pointer);
    dials.push({start,span,pointer,trail,length,tach});
  }
  // Build once on selection. Only the readings and moving parts change per frame.
  let drawVariant;
  function panel(height) {
    host.setAttribute('viewBox','0 0 400 '+height);
  }
  function gradient(id,colors,attrs={}) {
    const grad=svg('linearGradient',{id,...attrs},svg('defs',{}));
    colors.forEach((color,i)=>svg('stop',{offset:i/(colors.length-1),'stop-color':color},grad));
    return 'url(#'+id+')';
  }
  function classic() {
    panel(184);
    const ivory='#fff0ce', brass='#c6aa7e', red='#ff4839';
    const metal=gradient('bezel',['#fef3d5','#80694e','#352e26','#f6dfb7','#655944'],{x2:0,y2:1});
    const face=gradient('dial-face',['#282522','#0d0e10','#171615'],{x2:0,y2:1});
    for(const transform of ['','translate(400 0) scale(-1 1)']){
      const wing=svg('g',{transform});
      for(let i=0;i<3;i++)line(8+12*i,66-4*i,124,66-4*i,brass,1,wing);
      line(30,125,124,125,'#796749',1,wing);
    }
    label(66,87,12,'GEAR',brass,600);
    const drive=label(66,116,28,'P',ivory,650);
    label(334,87,12,'RPM',brass,600);
    const rev=label(334,116,24,0,ivory,600);
    const dial=svg('g',{transform:'translate(200 92)'});
    svg('circle',{r:88,stroke:metal,'stroke-width':5,fill:face},dial);
    svg('circle',{r:82,stroke:'#766a55',fill:'none'},dial);
    for(let i=0;i<=60;i++){
      const deg=i*4-210, a=deg*Math.PI/180;
      const major=i%6===0, color=i>=50?red:ivory;
      const tick=svg('g',{transform:'rotate('+deg+')'},dial);
      line(major?67:i%3?75:71,0,80,0,color,major?2.2:1,tick);
      if(major){
        const mark=label(55*Math.cos(a),55*Math.sin(a)+4,12,i*5,color,600,dial);
        mark.setAttribute('paint-order','stroke');
        mark.setAttribute('stroke','#161415');
        mark.setAttribute('stroke-width','2');
      }
    }
    const needle=svg('g',{},dial);
    // Keep scale labels legible when the hand sweeps across them.
    dial.insertBefore(needle,dial.querySelector('text'));
    svg('path',{d:'M-14 -3L79 -0.8V0.8L-14 3Z',fill:red},needle);
    svg('circle',{r:9,stroke:metal,'stroke-width':3,fill:'#2c2721'},dial);
    const number=label(200,140,32,0,ivory,650);
    label(200,157,12,'km/h',brass);
    return (v,rpm,n,mode)=>{
      needle.setAttribute('transform','rotate('+(v*240-210)+')');
      number.textContent=n;
      drive.textContent=mode;
      rev.textContent=Math.round(8000*rpm);
    };
  }
  function shift() {
    panel(134);
    const lime='#c1ff40';
    const back=gradient('race-panel',['#202629','#0a0d10'],{x2:0,y2:1});
    svg('path',{d:'M5 34L26 6H374L395 34L371 125H29Z',fill:back,stroke:'#50585a','stroke-width':1.2});
    const lamps=[];
    for(let i=0;i<15;i++){
      const color=i<6?'#51ff93':i<10?'#ffdc35':'#ff4249';
      const x=32+i*24;
      svg('circle',{cx:x,cy:23,r:8,fill:'#060708',stroke:'#394143'});
      lamps.push(svg('circle',{cx:x,cy:23,r:6,fill:color,opacity:.21}));
    }
    line(16,39,384,39,'#404b50');
    svg('path',{d:'M23 49H108L96 115H40Z',fill:lime});
    const drive=label(67,103,56,'P','#0b1008',850);
    const number=label(196,96,64,0,snow,800);
    number.setAttribute('font-style','italic');
    label(196,114,13,'KM/H',muted,650);
    label(325,62,13,'RPM',muted,650);
    const rev=label(323,92,29,0,snow,700);
    svg('path',{d:'M283 105h78l-3 8h-78z',fill:'#35403c'});
    const bar=svg('rect',{x:304,y:105,height:8,width:0,transform:'skewX(-12)',fill:lime});
    let count=0;
    return (v,rpm,n,mode)=>{
      const next=Math.round(rpm*15);
      while(count<next)lamps[count++].setAttribute('opacity',1);
      while(count>next)lamps[--count].setAttribute('opacity',.21);
      bar.setAttribute('width',78*rpm);
      bar.setAttribute('fill',rpm>=.9?'#ff4249':lime);
      number.textContent=n;
      drive.textContent=mode;
      rev.textContent=Math.round(8000*rpm);
    };
  }
  function retro() {
    panel(136);
    const amber='#ffbe47', dark='#492810';
    const cells=[];
    for(let i=0;i<40;i++){
      const x=16+i*5, h=2+Math.round(11*Math.sin(Math.min(i/30,1)*Math.PI/2)**2);
      const color=i>=35?'#ff5625':amber;
      const d='M'+x+' 97v-'+(h*5);
      svg('path',{d,stroke:dark,'stroke-width':3.6,'stroke-dasharray':'3.5 1.5'});
      cells.push(svg('path',{d,stroke:color,'stroke-width':3.6,'stroke-dasharray':'3.5 1.5',opacity:0}));
      if(!(i%5))label(x,90-h*5,12,i/5,color,600);
    }
    label(216,25,12,'8','#ff5625',600);
    line(13,102,216,102,amber);
    label(60,122,13,'RPM × 1000',amber,650);
    svg('rect',{x:142,y:107,width:74,height:19,rx:2,fill:amber});
    const drive=label(179,121,14,'P','#2d1505',800);
    // Seven-segment display, clockwise from the top, middle bar last.
    const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg',''];
    const digits=[0,1,2].map(i=>{
      const digit=svg('g',{transform:'translate('+(242+49*i)+' 20) skewX(-6)'});
      const paths=['M5 0H33','M38 5V33','M38 43V71','M5 76H33','M0 43V71','M0 5V33','M5 38H33'];
      paths.forEach(d=>svg('path',{d,stroke:'#321b0d','stroke-width':7},digit));
      const lit=svg('path',{stroke:amber,'stroke-width':7},digit);
      let last;
      return digitValue=>{
        if(last===digitValue)return;
        last=digitValue;
        lit.setAttribute('d',Array.from(segments[digitValue],key=>paths[key.charCodeAt(0)-97]).join(' '));
      };
    });
    label(354,123,16,'km/h',amber,700);
    line(234,117,320,117,dark,2);
    let count=0;
    return (v,rpm,n,mode)=>{
      const next=Math.round(rpm*40);
      while(count<next)cells[count++].setAttribute('opacity',1);
      while(count>next)cells[--count].setAttribute('opacity',0);
      drive.textContent=mode;
      digits[0](n>=100?Math.floor(n/100):10);
      digits[1](n>=10?Math.floor(n/10)%10:10);
      digits[2](n%10);
    };
  }
  function hud() {
    panel(130);
    const ice='#8bfff1';
    const fade=gradient('hud-rail',['#0a272c','#55dbce','#c3fff8']);
    const ruler=svg('svg',{x:22,y:0,width:356,height:37,overflow:'hidden'});
    const tape=svg('g',{},ruler);
    for(let i=0;i<=60;i++){
      const x=178+i*16;
      line(x,32,x,i%4?26:20,i%4?'#478889':ice,1.4,tape);
      if(i%4===0)label(x,14,13,i*5,ice,500,tape);
    }
    const edge=gradient('hud-edge',['#000','#000']);
    host.querySelector('#hud-edge stop:last-child').setAttribute('stop-opacity',0);
    for(const transform of ['','translate(400 0) scale(-1 1)']){
      svg('rect',{x:21,y:0,width:45,height:36,fill:edge,transform});
    }
    svg('path',{d:'M200 30l-6 9h12Z',fill:ice});
    const number=label(200,97,68,0,'#dcfffd',500);
    number.setAttribute('class','meter-light');
    label(200,119,15,'km/h',ice);
    const drive=label(95,82,22,'P',ice,650);
    for(const transform of ['','translate(400 0) scale(-1 1)']){
      const rails=svg('g',{transform});
      svg('path',{d:'M6 59H110L120 44H143M6 94H110L120 109H143',stroke:fade,fill:'none','stroke-width':1.5},rails);
    }
    const charge=svg('g',{transform:'translate(280 0) skewX(-18)'});
    for(let i=0;i<8;i++)line(30+9*i,68,30+9*i,86,'#1d4246',5,charge);
    const rev=svg('path',{d:'M27.5 77h72',stroke:ice,'stroke-width':18,'stroke-dasharray':'5 4'},charge);
    return (v,rpm,n,mode)=>{
      tape.setAttribute('transform','translate('+(-960*v)+' 0)');
      number.textContent=n;
      drive.textContent=mode;
      rev.setAttribute('d','M27.5 77h'+(72*rpm));
    };
  }
  const variants={classic,shift,retro,hud};
  function choose(next) {
    if(style===next)return;
    reset();
    style=next;
    surface.dataset.meter=style;
    host.replaceChildren();
    dials.length=0;
    speed=gear=rpmFill=drawVariant=null;
    const arch=style==='arch';
    if(style==='off')return;
    if(variants[style]){
      drawVariant=variants[style]();
      paint(0);
      return;
    }
    host.setAttribute('viewBox',arch?'0 0 400 165':style==='twin'?'0 0 400 184':'0 0 400 122');
    if(arch) {
      dial(200,224,211,true);
      speed=label(200,100,57,'0',snow,650);
      label(200,121,15,'km/h',muted);
    } else if(style==='twin') {
      dial(90,92,84,false);
      dial(310,92,84,false,true);
      speed=label(90,101,32,'0',snow,650);
      label(90,120,12,'km/h',muted);
      rpmFill=label(310,101,30,'0',snow,650);
      label(310,120,11,'×1000 rpm',muted);
    } else {
      label(30,18,12,'RPM',muted,650);
      for(let i=0;i<=80;i++){
        const x=18+i*4.55;
        line(x,42,x,i%10?31:25,i>=70?'#ff9458':'#51666c',2.8);
        if(i && i%10===0)label(x,18,13,i/10);
      }
      rpmFill=svg('rect',{x:18,y:46,width:0,height:3,fill:aqua,class:'meter-light'});
      speed=label(61,105,51,'0',snow,650);
      label(129,103,15,'km/h',muted);
      line(169,73,169,105,'#394d52');
      line(314,73,314,105,'#394d52');
      svg('path',{d:'M193 97h16m-14 0V80h12v17m-11-10h10m1 1h3v5q4 4 4 0v-9l-4-4',stroke:muted,'stroke-width':2,fill:'none'});
      for(let i=0;i<6;i++)svg('rect',{x:226+i*12,y:85,width:9,height:8,rx:2,fill:i<4?aqua:'#3c5056'});
      svg('rect',{x:336,y:71,width:38,height:36,rx:7,stroke:muted,fill:'none','stroke-width':1.6});
    }
    gear=arch?document.getElementById('arch-gear'):label(style==='twin'?200:355,100,25,'P',aqua,650);
    paint(0);
  }
  const revs = speedFraction => Math.pow(speedFraction,.74);
  function paint(v) {
    level=Math.max(0,Math.min(1,v));
    surface.style.setProperty('--power',level.toFixed(3));
    if(!style||style==='off')return;
    const rpm=revs(level);
    const n=Math.round(level*300), mode=level>.001?'D':'P';
    if(drawVariant){drawVariant(level,rpm,n,mode);return;}
    speed.textContent=n;
    gear.textContent=mode;
    for(const {pointer,trail,start,span,length,tach} of dials) {
      const fraction=tach?rpm:level;
      pointer.setAttribute('transform','rotate('+(start+fraction*span)+')');
      trail.setAttribute('stroke-dashoffset',length*(1-fraction));
    }
    if(style==='bar')rpmFill.setAttribute('width',364*rpm);
    if(style==='twin')rpmFill.textContent=rpm?(8*rpm).toFixed(1):'0';
  }
  function reset(){
    cancelAnimationFrame(raf);
    engineSound.stop();
    trajectory=null;
    phase='idle';
    paint(0);
  }
  let trajectory=null;
  function run(mode) {
    cancelAnimationFrame(raf);
    phase=mode;
    const now=performance.now();
    const from=trajectory ? trajectory(now) : level;
    const release=mode==='release', launch=mode==='launch';
    const duration=release ? 320+850*from : launch ? 3950 : 2300*(1-from)+120;
    const ease=x=>x*x*(3-2*x);
    const speedAt=t=>{
      if (release) return from * (1-t/duration)**2;
      if (launch && t>2100) return 1-ease(Math.max(0,(t-2360)/1590));
      return from+(1-from)*ease(t/(launch?2100:duration));
    };
    if(style!=='off') {
      engineSound.follow(mode,duration,t=>revs(speedAt(t)),t=>release || (launch && t>2360));
    }
    const start=performance.now();
    trajectory=time=>speedAt(Math.max(0,Math.min(duration,time-start)));
    function tick(time) {
      paint(trajectory(time));
      if (time-start>=duration) {
        if (mode!=='hold') reset();
        return;
      }
      raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }
  return {choose,reset,hold(){run('hold')},release(){if(phase==='hold')run('release')},
    launch(){if(!host.hasAttribute('hidden'))run('launch')},enabled:()=>style!=='off'};
})();
