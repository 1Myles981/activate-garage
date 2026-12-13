const attributeLabels = ['平跑极速', '加速', '操控', '稳定', '氮气'];
const attributeMaxima = [300, 100, 100, 100, 300];
function attributeStorageKey(vehicle) {
  return 'garage-attributes-v1:' + (vehicle.local ? 'local:' : 'builtin:') + vehicle.key;
}
function readVehicleAttributes(vehicle) {
  if (!vehicle) return null;
  try {
    const values = JSON.parse(localStorage.getItem(attributeStorageKey(vehicle)));
    return Array.isArray(values) && values.length === 5 &&
      values.every((value,i) => Number.isFinite(value) && value >= 0 && value <= attributeMaxima[i]) ? values : null;
  } catch { return null; }
}
function renderVehicleRadar(vehicle) {
  const root = document.getElementById('vehicle-radar');
  const values = readVehicleAttributes(vehicle);
  root.hidden = !values;
  root.replaceChildren();
  if (!values) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-20 -5 220 185');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', vehicle.name + '属性，' + attributeLabels.map((label,i)=>label + values[i]).join('，'));
  const point = (i, radius) => {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / 5;
    return [90 + Math.cos(angle) * radius, 86 + Math.sin(angle) * radius];
  };
  function shape(tag, attrs) {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key,value]) => node.setAttribute(key,value));
    svg.append(node);
    return node;
  }
  for (const radius of [18,36,54]) {
    shape('polygon', {points:attributeLabels.map((_,i)=>point(i,radius).join(',')).join(' '),fill:'none',stroke:'#29484d'});
  }
  attributeLabels.forEach((label,i)=>{
    const [x,y] = point(i,54);
    shape('line',{x1:90,y1:86,x2:x,y2:y,stroke:'#29484d'});
    const [tx,ty] = point(i,72);
    shape('text',{x:tx,y:ty,'text-anchor':'middle','dominant-baseline':'middle',fill:'#bce9eb','font-size':11}).textContent = label + '/' + attributeMaxima[i];
  });
  shape('polygon',{points:values.map((value,i)=>point(i,value / attributeMaxima[i] * 54).join(',')).join(' '),fill:'#72e5e833',stroke:'#72e5e8','stroke-width':2});
  root.append(svg);
}
const vehicles = [
  ['car','终极迈凯轮'], ['renault','爆天雷诺'], ['armor','爆天甲'],
  ['ultimate','终极爆天甲'], ['supreme','至尊爆天甲']
];
const stage = document.getElementById('stage');
const track = stage.querySelector('.track');
const dotStrip = document.querySelector('.dot-strip');
const paging = document.querySelector('.paging');
const garageIntro = document.querySelector('.garage-intro');
const gestureHint = document.getElementById('gesture');
const emptyGarage = document.getElementById('empty-garage');
const heading = document.querySelector('.garage-intro h1');
const carKind = document.getElementById('car-kind');
const carOrigin = document.getElementById('car-origin');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const slides = [];
const dots = [];

// A missing meter on older vehicles keeps following the user's existing preference.
const meterLabels = new Map(Array.from(document.querySelectorAll('#settings-form input[name="meter"]'),
  input => [input.value, input.closest('label').textContent.trim()]));
const normalizeVehicleMeter = value => meterLabels.has(value) ? value : 'default';
let defaultMeter = 'arch';
function effectiveMeter(vehicle) {
  return meterLabels.has(vehicle?.meter) ? vehicle.meter : defaultMeter;
}
function setDefaultMeter(value) {
  defaultMeter = meterLabels.has(value) ? value : 'arch';
  document.getElementById('meter-inherit-label').textContent = '跟随默认（' + meterLabels.get(defaultMeter) + '）';
  instruments.choose(effectiveMeter(slides[selected]));
  updateGesture();
}

function appendVehicle(key, name, source, local = false, grade = '', engine = 'v8', meter = 'default') {
  const slide = document.createElement('div');
  slide.className = 'slide';
  const frame = document.createElement('div');
  frame.className = 'frame';
  const poster = new Image();
  poster.src = source;
  poster.alt = name;
  poster.draggable = false;
  poster.decoding = 'async';
  frame.append(poster);
  slide.append(frame);
  track.append(slide);
  const vehicle = {key, name, source, slide, frame, local, grade, engine:engineSound.normalize(engine), meter:normalizeVehicleMeter(meter)};
  slides.push(vehicle);

  const dot = document.createElement('button');
  dot.className = 'dot';
  dot.type = 'button';
  dot.setAttribute('aria-label', '查看' + name);
  dot.onclick = () => goTo(slides.indexOf(vehicle));
  dotStrip.append(dot);
  dots.push(dot);
}

function displayStoredCars(records, reveal = false) {
  for (const {key, name, photo, grade, engine, meter} of records) {
    appendVehicle(key, name, URL.createObjectURL(photo), true, grade, engine, meter);
  }
  if (records.length) goTo(reveal ? slides.length - 1 : selected, false);
}

function removeVehicle(key) {
  const index = slides.findIndex(vehicle => vehicle.key === key);
  if (index === -1) return;
  const [vehicle] = slides.splice(index, 1);
  const [dot] = dots.splice(index, 1);
  vehicle.slide.remove();
  dot.remove();
  if (vehicle.source.startsWith('blob:')) URL.revokeObjectURL(vehicle.source);
  goTo(index < selected ? selected - 1 : selected, false);
}

for (const [slug, name] of vehicles) appendVehicle(slug, name, slug + '.webp');

let selected = 0;
let pointer = null;
let dragFrame = 0;
let collapseTimer;
let dotsExpanded = false;
const duration = 260;
const collapsedCount = 3;
const clampPage = index => Math.max(0, Math.min(slides.length - 1, index));

function showDots(expanded) {
  clearTimeout(collapseTimer);
  dotsExpanded = expanded;
  dotStrip.dataset.expanded = String(expanded);
  dotStrip.style.setProperty('--dot-count', dots.length);
  const visibleCount = Math.min(dots.length, collapsedCount);
  const first = Math.max(0, Math.min(dots.length - visibleCount, selected - 1));
  // Move the entire strip so the visible three and their highlights stay aligned.
  const shift = (dots.length - visibleCount) / 2 - first;
  dotStrip.style.setProperty('--dot-shift', expanded ? '0' : shift);
  dots.forEach((dot, index) => {
    const distanceFromWindow = Math.max(first - index, index - (first + visibleCount - 1), 0);
    // When both extra dots are on the same side, the outer one fades in slightly later.
    const enterDelay = Math.max(0, distanceFromWindow - 1) * 40;
    dot.style.setProperty('--dot-enter-delay', enterDelay + 'ms');
    const visible = expanded || distanceFromWindow === 0;
    dot.disabled = !visible;
    dot.setAttribute('aria-hidden', String(!visible));
    if (index === selected) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
  });
}

function paintDots(progress, animate) {
  dotStrip.style.setProperty('--dot-duration', animate ? duration + 'ms' : '0ms');
  dots.forEach((dot, index) => {
    const emphasis = Math.max(0, 1 - Math.abs(index - progress));
    dot.style.setProperty('--dot-ink', emphasis.toFixed(3));
    dot.style.setProperty('--dot-scale', (1 + .52 * emphasis).toFixed(3));
    dot.style.setProperty('--halo-scale', (.64 + .44 * emphasis).toFixed(3));
  });
}

function position(progress, animate) {
  const motion = !reduced.matches;
  const snap = animate && motion;
  const transition = snap ? 'transform ' + duration + 'ms cubic-bezier(.22,.7,.2,1)' : 'none';
  track.style.transition = transition;
  track.style.transform = 'translate3d(' + (-100 * progress) + '%,0,0)';
  slides.forEach((item, index) => {
    const distance = Math.min(1, Math.abs(index - progress));
    const closeness = 1 - distance;
    const ease = closeness * closeness * (3 - 2 * closeness);
    const scale = motion ? .77 + .23 * ease : 1;
    item.frame.style.transition = transition;
    item.frame.style.transform = 'scale(' + scale + ')';
  });
  paintDots(progress, snap);
}

function cancelDragFrame() {
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
}

function goTo(index, animate = true) {
  if (pointer) finish(null, true);
  settle(index, animate);
}

function updateGesture() {
  gestureHint.textContent = [slides.length > 1 && '左右滑动换车', instruments.enabled() && '长按加速'].filter(Boolean).join(' · ');
  gestureHint.hidden = !slides.length || !gestureHint.textContent;
}
function settle(index, animate) {
  if (index !== selected && !launchSequence.busy) instruments.reset();
  cancelDragFrame();
  selected = clampPage(index);
  const current = slides[selected];
  const empty = !current;
  windTunnel.select(current);
  engineSound.select(current?.engine);
  const nextMeter = effectiveMeter(current);
  if (animate && !empty && !reduced.matches && stage.dataset.meter !== nextMeter && nextMeter !== 'off') {
    document.getElementById('instruments').animate([{opacity:0},{opacity:1}],{duration:duration,easing:'ease-out'});
  }
  instruments.choose(nextMeter);
  renderVehicleRadar(current);
  emptyGarage.hidden = !empty;
  garageIntro.hidden = empty;
  track.hidden = empty;
  paging.hidden = empty;
  updateGesture();
  document.getElementById('instruments').toggleAttribute('hidden',empty);
  document.getElementById('arch-gear').hidden = empty;
  stage.tabIndex = empty ? -1 : 0;
  if (empty) {
    showDots(false);
    position(0, false);
    return;
  }

  heading.textContent = current.name;
  heading.toggleAttribute('data-local', current.local || current.name.length>6);
  carKind.textContent = current.grade || (current.local ? '本地车辆' : 'S 级赛车');
  carOrigin.hidden = current.local;
  slides.forEach((item, i) => {
    item.slide.setAttribute('aria-hidden', String(i !== selected));
  });
  const collapseAfterSnap = dotsExpanded && animate && !reduced.matches;
  showDots(collapseAfterSnap);
  position(selected, animate);
  if (collapseAfterSnap) collapseTimer = setTimeout(() => showDots(false), duration);
}

function finish(event, cancelled = false) {
  if (!pointer || (event && event.pointerId !== pointer.id)) return;
  const saved = pointer;
  pointer = null;
  cancelDragFrame();
  if (stage.hasPointerCapture(saved.id)) stage.releasePointerCapture(saved.id);
  clearTimeout(saved.timer);
  if (saved.mode === 'hold') {
    launchSequence.release();
    return;
  }
  if (cancelled || saved.mode === 'pending') {
    settle(selected, true);
    return;
  }
  const dx = event.clientX - saved.x;
  const elapsed = event.timeStamp - saved.start;
  const threshold = Math.min(52, saved.width * .11);
  const flick = elapsed < 250 && Math.abs(dx) >= 19;
  if (Math.abs(dx) >= threshold || flick) {
    settle(selected - Math.sign(dx), true);
  } else {
    settle(selected, true);
  }
}

const gestureArea = document.getElementById('garage-panel');
gestureArea.addEventListener('pointerdown', event => {
  if (!slides.length || launchSequence.busy || event.target.closest('button,a,footer,.paging') || pointer || !event.isPrimary || event.button !== 0) return;
  pointer = {
    id: event.pointerId, x: event.clientX, y:event.clientY,
    width: stage.getBoundingClientRect().width,
    start: event.timeStamp, mode: 'pending'
  };
  stage.setPointerCapture(event.pointerId);
  if (instruments.enabled()) engineSound.prime();
  if (instruments.enabled()) pointer.timer = setTimeout(() => {
    if (pointer?.mode !== 'pending' || launchSequence.busy) return;
    pointer.mode = 'hold';
    launchSequence.hold();
  },330);
});

// Some mobile browsers unlock audio only at the end of a tap.
gestureArea.addEventListener('touchend', () => {
  if (instruments.enabled() && pointer?.mode !== 'swipe') engineSound.prime();
}, {passive:true});
function drawDrag() {
  dragFrame = 0;
  if (pointer?.mode !== 'swipe') return;
  const progress = pointer.origin - pointer.dx / pointer.width;
  const limited = Math.min(selected + 1, Math.max(selected - 1, progress));
  position(clampPage(limited), false);
}

stage.addEventListener('pointermove', event => {
  if (!pointer || event.pointerId !== pointer.id) return;
  const dx = event.clientX - pointer.x;
  if (pointer.mode === 'pending') {
    if (Math.hypot(dx, event.clientY - pointer.y) < 9) return;
    clearTimeout(pointer.timer);
    if (slides.length < 2 || Math.abs(dx) < 7) return;
    pointer.mode = 'swipe';
    showDots(true);
    // Resume from the visible transform when the last snap is still moving.
    const transform = getComputedStyle(track).transform;
    pointer.origin = transform === 'none' ? selected
      : -new DOMMatrixReadOnly(transform).m41 / pointer.width;
  }
  if (pointer.mode !== 'swipe') return;
  pointer.dx = dx;
  if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
});
stage.addEventListener('pointerup',event => finish(event));
stage.addEventListener('pointercancel',event => finish(event,true));
stage.addEventListener('lostpointercapture',event => finish(event,true));
stage.addEventListener('contextmenu',event => event.preventDefault());
window.addEventListener('blur',() => finish(null,true));
stage.addEventListener('keydown',event => {
  if (launchSequence.busy) return;
  if (event.code === "Space" && !event.repeat && !pointer && slides.length && instruments.enabled()) {
    event.preventDefault();
    launchSequence.hold();
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -1 : 1;
    if (!pointer) goTo(selected + delta);
  }
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)finish(null,true);
});
stage.addEventListener('keyup',event => { if(event.code==='Space') launchSequence.release(); });
stage.addEventListener('blur',()=>{ if(!pointer)launchSequence.release(); });
goTo(0,false);
