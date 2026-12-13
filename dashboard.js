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
  function choose(next) {
    if(style===next)return;
    reset();
    style=next;
    surface.dataset.meter=style;
    host.replaceChildren();
    dials.length=0;
    rpmFill=null;
    const arch=style==='arch';
    if(style==='off')return;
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
    windTunnel.power(level);
    if(!style||style==='off')return;
    const rpm=revs(level);
    speed.textContent=Math.round(level*300);
    gear.textContent=level>.001?'D':'P';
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
      // Keep the stream moving at the limiter without repainting gauge text.
      if(mode==='hold' && time-start>=duration && level===1){
        if(!windTunnel.enabled())return;
        windTunnel.power(1,time);
      } else {
        paint(trajectory(time));
        if(time-start>=duration && mode!=='hold'){
          reset();
          return;
        }
      }
      raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }
  return {choose,reset,hold(){run('hold')},release(){if(phase==='hold')run('release')},
    launch(){if(!host.hasAttribute('hidden'))run('launch')},enabled:()=>style!=='off' || windTunnel.enabled()};
})();
