const menu = document.getElementById('garage-menu');
const menuButton = document.getElementById('open-menu');
const menuCards = Array.from(menu.querySelectorAll('[data-panel]'));
const functionTitle = document.getElementById('function-title');
const garagePanel = document.getElementById('garage-panel');
const intakePanel = document.getElementById('intake-panel');
const departurePanel = document.getElementById('departure-panel');
const departureCount = document.getElementById('departure-count');
const departureList = document.getElementById('departure-list');
const emptyDeparture = document.getElementById('empty-departure');
const departureStatus = document.getElementById('departure-status');
const removeDialog = document.getElementById('remove-dialog');
const removeStatus = document.getElementById('remove-status');
const confirmRemove = document.getElementById('confirm-remove');
const cancelRemove = document.getElementById('cancel-remove');
const intakeForm = document.getElementById('intake-form');
const vehicleImage = document.getElementById('vehicle-image');
const vehicleName = document.getElementById('vehicle-name');
const vehicleGrade = document.getElementById('vehicle-grade');
const vehicleEngine = document.getElementById('vehicle-engine');
const meterField = document.getElementById('vehicle-meter');
// Reuse the four illustrated styles while keeping the form's radios independent.
for (const original of document.querySelectorAll('#settings-form .meter-settings .style-options label')) {
  const label = original.cloneNode(true);
  const radio = label.querySelector('input');
  radio.name = 'vehicleMeter';
  radio.defaultChecked = radio.checked = false;
  meterField.querySelector('.style-options').append(label);
}
const vehicleMeter = intakeForm.elements.namedItem('vehicleMeter');
const engineDemo = document.getElementById('engine-demo');
const engineNote = document.getElementById('engine-note');
const engineDemoText = engineDemo.querySelector('span');
for (const {id,label} of engineSound.options) {
  vehicleEngine.add(new Option(label,id,id==='v8',id==='v8'));
}
function syncDemo(playing) {
  engineDemo.setAttribute('aria-pressed',String(playing));
  engineDemoText.textContent = playing ? '停止' : '试听';
}
function cancelDemo() {
  engineSound.stopPreview();
  engineNote.textContent = '';
}
vehicleEngine.addEventListener('change',cancelDemo);
engineDemo.addEventListener('click',()=>{
  if (engineDemo.getAttribute('aria-pressed')==='true') return cancelDemo();
  const message=engineSound.preview(vehicleEngine.value,blocked=>{
    syncDemo(false);
    if (blocked) engineNote.textContent='未能播放，请再次点击试听。';
  });
  engineNote.textContent=message;
  syncDemo(!message);
});
const customGrade = document.getElementById('vehicle-grade-custom');
vehicleGrade.addEventListener('change', () => {
  const custom = vehicleGrade.value === 'other';
  customGrade.hidden = !custom;
  customGrade.disabled = !custom;
  customGrade.required = custom;
  if (custom) customGrade.focus();
});
const preview = document.getElementById('vehicle-preview');
const pickerEmpty = document.getElementById('picker-empty');
const replaceImage = document.getElementById('replace-image');
const saveVehicle = document.getElementById('save-vehicle');
const intakeStatus = document.getElementById('intake-status');
const garageStatus = document.getElementById('garage-status');
const styleStep = document.getElementById('style-step');
const styleHeading = document.getElementById('style-heading');
const styleResult = document.getElementById('style-result');
const stylePrompt = document.getElementById('style-prompt');
const styleStatus = document.getElementById('style-status');
const styleNext = document.getElementById('next-style');
const styleOptions = Array.from(styleStep.querySelectorAll('input[type="checkbox"]'));
const styleDirections = {
  studio:'用柔和棚拍主光和窄轮廓光分离车身与黑背景，保留自然的接地阴影。',
  realistic:'适度恢复轮毂、灯组和车漆细节，让材质和透视保持照片般真实，避免过度锐化。',
  metal:'用克制的条形反光表现车漆与金属件，保留钣金线条和车漆原色。',
  neon:'用少量青蓝或紫色作边缘补光，限制光晕范围，避免整片车身偏色。',
  race:'用车身外侧极细的方向性光迹和贴地冷光表现速度感，车身和车轮轮廓保持清晰。',
  cinema:'增强明暗层次和光影方向，保留黑色车门、进气口等暗部细节，避免阴影压成死黑。',
  retro:'用克制的暖高光、冷阴影和细胶片颗粒营造复古观感，颗粒限于车身影调。',
  minimal:'省去非必要的光迹、烟雾和装饰，保留简洁留白与明确的车身轮廓。'
};
let preferPreparedImage = false;

function showIntakeStep(step, focus = false) {
  cancelDemo();
  const showingStyles = step === 'styles';
  styleStep.hidden = !showingStyles;
  intakeForm.hidden = showingStyles;
  intakePanel.scrollTop = 0;
  if (focus) {
    const target = showingStyles ? styleHeading : document.getElementById('back-to-style');
    target.focus({preventScroll:true});
  }
}

function syncStylePrompt() {
  const styles = styleOptions.filter(option => option.checked);
  styleResult.hidden = !styles.length;
  styleNext.disabled = !styles.length;
  styleStatus.textContent = '';
  if (!styles.length) {
    stylePrompt.value = '';
    return;
  }
  const names = styles.map(option => option.nextElementSibling.textContent).join('、');
  const directions = styles.map(option => '• ' + styleDirections[option.value]).join('\n');
  stylePrompt.value = [
    '请编辑我随附的车辆原图，输出一张可用于数字车库的车辆展示图。请直接输出图片。',
    '保留原车的车型、车漆、比例、视角、轮毂、灯组和改装细节。沿外轮廓细致去除原背景，完整保留车门、车镜、尾翼、轮胎和深色进气口。不要把反光或深色车漆误判为背景，不要补画或替换车辆零件。',
    '风格：' + names + '。将所选风格融合在同一张图里，避免效果叠加过重。\n' + directions,
    '构图：横向 1276×780 像素，黑色（#000000）画布，外围保持纯黑。车辆按终极迈凯轮封面的统一展示规格排版，保持原车长宽比例。车身（不含倒影）外接矩形宽度约占画布 86%（约 1097 像素），高度不超过 76%（约 593 像素）；若高度超限则等比例缩小。水平方向居中，车轮最低点对齐 y=664 像素地面线，四边留黑，淡倒影只出现在车底下方并在画布底部前淡出。禁止拉伸车辆。不添加文字、水印、边框或无关物体。'
  ].join('\n\n');
}

styleOptions.forEach(option => option.addEventListener('change', syncStylePrompt));
window.addEventListener('pageshow', syncStylePrompt);
document.getElementById('copy-style-prompt').addEventListener('click', async () => {
  if (!stylePrompt.value) return;
  try {
    await navigator.clipboard.writeText(stylePrompt.value);
    styleStatus.textContent = '已复制提示词';
  } catch {
    stylePrompt.focus();
    stylePrompt.select();
    stylePrompt.setSelectionRange(0, stylePrompt.value.length);
    try {
      if (document.execCommand('copy')) {
        styleStatus.textContent = '已复制提示词';
        return;
      }
    } catch {
      // The user can still copy the selected text.
    }
    styleStatus.textContent = '已选中提示词，可手动复制。';
  }
});
styleNext.addEventListener('click', () => {
  preferPreparedImage = true;
  showIntakeStep('upload', true);
});
document.getElementById('skip-style').addEventListener('click', () => {
  preferPreparedImage = false;
  showIntakeStep('upload', true);
});
document.getElementById('back-to-style').addEventListener('click', () => showIntakeStep('styles', true));
syncStylePrompt();

let activePanel = 'garage';
const pageBack = document.getElementById('page-back');
const attributesPanel = document.getElementById('attributes-panel');
const management = document.getElementById('vehicle-management');
const managementBack = document.getElementById('management-back');
management.addEventListener('toggle', () => { managementBack.hidden = !management.open; });
managementBack.addEventListener('click', () => { management.open = false; });
document.querySelectorAll('[data-close-dialog]').forEach(button => {
  button.addEventListener('click', () => document.getElementById(button.dataset.closeDialog).close());
});
pageBack.addEventListener('click', () => {
  if (saving) return;
  if (activePanel === 'info' && infoVehicle) return showInfoPicker();
  if (activePanel === 'intake' && !intakeForm.hidden) return showIntakeStep('styles', true);
  if (activePanel === 'attributes' && !attributesForm.hidden) return showAttributePicker();
  const returningFromManagement = activePanel !== 'settings';
  openPanel('garage');
  management.open = returningFromManagement;
  menu.showModal();
});
function openPanel(panel) {
  if (saving) return;
  cancelDemo();
  if (activePanel === 'info' || panel === 'info') resetVehicleForm();
  activePanel = panel;
  infoPicker.hidden = panel !== 'info';
  if (panel === 'info') showInfoPicker();
  document.getElementById('settings-panel').hidden = panel !== 'settings';
  pageBack.hidden = panel === 'garage';
  attributesPanel.hidden = panel !== 'attributes';
  if (panel === 'attributes') showAttributePicker();
  garagePanel.hidden = panel !== 'garage';
  intakePanel.hidden = panel !== 'intake' && panel !== 'info';
  departurePanel.hidden = panel !== 'departure';
  functionTitle.textContent = {garage:'我的车库', info:'车辆信息修改', intake:'车辆入库', departure:'车辆出库', attributes:'车辆属性', settings:'设置'}[panel];
  if (panel === 'intake') showIntakeStep('styles');
  if (panel === 'departure') refreshDeparture();
  if (panel === 'info' || panel === 'intake' || panel === 'departure' || panel === 'attributes') document.getElementById('vehicle-management').open = true;
  menuCards.forEach(card => {
    if (card.dataset.panel === panel) card.setAttribute('aria-current', 'page');
    else card.removeAttribute('aria-current');
  });
  if (menu.open) menu.close();
}

menuButton.addEventListener('click', () => {
  if (menu.open) return;
  finish(null,true);
  launchSequence.reset();
  menu.showModal();
  menuButton.setAttribute('aria-expanded', 'true');
});
document.getElementById('close-menu').addEventListener('click', () => menu.close());
menu.addEventListener('close', () => menuButton.setAttribute('aria-expanded', 'false'));
menu.addEventListener('click', event => {
  if (event.target !== menu) return;
  const box = menu.getBoundingClientRect();
  if (event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom) {
    menu.close();
  }
});
menuCards.forEach(card => card.addEventListener('click', () => openPanel(card.dataset.panel)));
document.querySelectorAll('[data-open-intake]').forEach(button => {
  button.addEventListener('click', () => {
    openPanel('intake');
    menuButton.focus();
  });
});

let databasePromise;
function openGarageDatabase() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open('garage-vehicles', 2);
      request.onupgradeneeded = ({oldVersion}) => {
        const database = request.result;
        if (oldVersion < 1) database.createObjectStore('vehicles', {autoIncrement:true});
        if (oldVersion < 2) database.createObjectStore('removed-built-ins');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };
    }).catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

async function readStoredGarage() {
  const database = await openGarageDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['vehicles', 'removed-built-ins']);
    const cars = [];
    const cursorRequest = transaction.objectStore('vehicles').openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      cars.push({...cursor.value, key:cursor.primaryKey});
      cursor.continue();
    };
    const removedRequest = transaction.objectStore('removed-built-ins').getAllKeys();
    transaction.oncomplete = () => resolve({cars, removed:removedRequest.result});
    transaction.onabort = () => reject(transaction.error);
  });
}

async function saveStoredCar(vehicle) {
  const database = await openGarageDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('vehicles', 'readwrite');
    const request = transaction.objectStore('vehicles').add(vehicle);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function deleteStoredCar(vehicle) {
  const database = await openGarageDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(['vehicles','removed-built-ins'], 'readwrite');
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore('vehicles').delete(vehicle.key);
    if (!vehicle.local) transaction.objectStore('removed-built-ins').put(true, vehicle.key);
  });
}

let garageLoad;
function ensureGarageLoaded() {
  if (!garageLoad) {
    garageLoad = readStoredGarage().then(({cars, removed}) => {
      removed.forEach(removeVehicle);
      // Numeric keys are uploads. String keys store local overrides of built-in cars.
      for (const car of cars) {
        if (typeof car.key !== 'string') continue;
        const original = slides.find(item => item.key === car.key);
        if (original) updateSlide(original, car);
      }
      displayStoredCars(cars.filter(car => typeof car.key === 'number'));
      goTo(selected,false);
    }).catch(error => {
      garageLoad = undefined;
      throw error;
    });
  }
  return garageLoad;
}
ensureGarageLoaded().catch(() => {
  garageStatus.textContent = '无法读取本机车辆。';
});

let pendingRemoval = null;
let removing = false;

function renderDeparture() {
  departureCount.textContent = slides.length ? '共 ' + slides.length + ' 辆车' : '';
  emptyDeparture.hidden = slides.length > 0;
  departureList.replaceChildren(...slides.map(vehicle => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    const button = document.createElement('button');
    row.className = 'departure-row';
    name.className = 'departure-name';
    name.textContent = vehicle.name;
    button.className = 'remove-button';
    button.type = 'button';
    button.textContent = '删除';
    button.setAttribute('aria-label', '删除' + vehicle.name);
    button.onclick = () => {
      pendingRemoval = vehicle;
      document.getElementById('remove-description').textContent = '将「' + vehicle.name + '」从本机车库移除。';
      removeStatus.textContent = '';
      removeDialog.showModal();
    };
    row.append(name, button);
    return row;
  }));
}

async function refreshDeparture() {
  departureStatus.removeAttribute('data-error');
  try {
    await ensureGarageLoaded();
    renderDeparture();
    departureStatus.textContent = '';
  } catch {
    departureStatus.textContent = '暂时无法读取本机车库，请重新打开车辆出库。';
    departureStatus.setAttribute('data-error', '');
  }
}

cancelRemove.addEventListener('click', () => removeDialog.close());
removeDialog.addEventListener('cancel', event => {
  if (removing) event.preventDefault();
});
removeDialog.addEventListener('close', () => { pendingRemoval = null; });
document.getElementById('remove-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!pendingRemoval || removing) return;
  const vehicle = pendingRemoval;
  const rowIndex = slides.indexOf(vehicle);
  removing = true;
  confirmRemove.disabled = true;
  cancelRemove.disabled = true;
  try {
    await deleteStoredCar(vehicle);
    removeVehicle(vehicle.key);
    renderDeparture();
    departureStatus.textContent = '已移除「' + vehicle.name + '」。';
    removeDialog.close();
    const nextRow = departureList.children[Math.min(rowIndex, departureList.children.length - 1)];
    (nextRow?.querySelector('button') || emptyDeparture.querySelector('button')).focus();
  } catch {
    removeStatus.textContent = '删除失败，请稍后重试。';
    removeStatus.setAttribute('data-error', '');
  } finally {
    removing = false;
    confirmRemove.disabled = false;
    cancelRemove.disabled = false;
  }
});

const studio = window.GarageStudio;
const studioControls = document.getElementById('studio-controls');
const modeButtons = Array.from(studioControls.querySelectorAll('[data-studio-mode]'));
const flipButton = document.getElementById('studio-flip');
const enhanceButton = document.getElementById('studio-enhance');
const compareButton = document.getElementById('studio-compare');
const strengthSlider = document.getElementById('studio-strength');
const strengthRow = document.getElementById('studio-strength-row');
const strengthLabel = document.getElementById('studio-strength-label');
const strengthValue = document.getElementById('studio-strength-value');
const modeNames = {cutout:'智能抠图', spotlight:'暗黑融边', fit:'原图适配'};
const outlineButton = document.getElementById('studio-outline');
const resetOutlineButton = document.getElementById('studio-outline-reset');
const openOutline = window.createStudioOutline(points => {
  if (!selection || saving) return;
  selection.outline = points;
  selection.mode = 'cutout';
  selection.compare = false;
  syncStudioControls();
  queueStudioRender();
});

const infoPicker = document.getElementById('info-picker');
const infoList = document.getElementById('info-vehicles');
const infoStatus = document.getElementById('info-status');
const undoPhoto = document.getElementById('undo-photo');
const outlineActions = outlineButton.parentElement;
let infoVehicle = null;
let saving = false;
let selectionId = 0;
let selection = null;
let renderTimer;

function updateSlide(vehicle, record) {
  if (record.photo) {
    if (vehicle.source.startsWith('blob:')) URL.revokeObjectURL(vehicle.source);
    vehicle.source = URL.createObjectURL(record.photo);
  }
  vehicle.name = record.name;
  vehicle.grade = record.grade;
  vehicle.engine = engineSound.normalize(record.engine);
  vehicle.meter = normalizeVehicleMeter(record.meter);
  const img = vehicle.frame.querySelector('img');
  img.alt = vehicle.name;
  img.src = vehicle.source;
  dots[slides.indexOf(vehicle)].setAttribute('aria-label','查看' + vehicle.name);
}

// Read and write in one transaction. Editing a name never re-encodes the old photo.
async function saveInfo(vehicle, changes) {
  const db = await openGarageDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['vehicles','removed-built-ins'],'readwrite');
    const store = tx.objectStore('vehicles');
    const read = store.get(vehicle.key);
    const removed = tx.objectStore('removed-built-ins').get(vehicle.key);
    removed.onsuccess = () => {
      if (removed.result || (vehicle.local && !read.result)) return tx.abort();
      store.put({...read.result,...changes},vehicle.key);
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

function resetVehicleForm() {
  cancelDemo();
  infoVehicle = null;
  selectionId++;
  clearPreview();
  intakeForm.reset();
  vehicleImage.required = true;
  vehicleName.required = false;
  vehicleName.placeholder = '留空时使用图片文件名';
  intakeForm.querySelector('.name-label span').hidden = false;
  document.getElementById('back-to-style').hidden = false;
  customGrade.hidden = customGrade.disabled = true;
  customGrade.required = false;
  undoPhoto.hidden = true;
  outlineActions.hidden = false;
  saveVehicle.textContent = '加入车库';
  saveVehicle.disabled = true;
  showStatus('');
}

async function showInfoPicker() {
  resetVehicleForm();
  intakeForm.hidden = styleStep.hidden = true;
  infoPicker.hidden = false;
  infoList.replaceChildren();
  infoStatus.textContent = '';
  intakePanel.scrollTop = 0;
  try {
    await ensureGarageLoaded();
    if (activePanel !== 'info' || infoVehicle) return;
    if (!slides.length) infoStatus.textContent = '车库暂无车辆';
    for (const vehicle of slides) {
      const button = document.createElement('button');
      button.className = 'drawer-card info-card';
      button.type = 'button';
      const thumb = new Image();
      thumb.alt = '';
      thumb.src = vehicle.source;
      const text = document.createElement('span');
      text.textContent = vehicle.name;
      const grade = document.createElement('small');
      grade.textContent = vehicle.grade || (vehicle.local ? '本地车辆' : 'S级赛车');
      const sound = engineSound.options.find(option=>option.id===vehicle.engine);
      if (sound) grade.textContent += ' · ' + sound.label.split(' · ')[0];
      grade.textContent += ' · ' + (vehicle.meter === 'default' ? '跟随默认' : meterLabels.get(vehicle.meter));
      text.append(grade);
      button.append(thumb,text);
      button.onclick = () => editInfo(vehicle);
      infoList.append(button);
    }
  } catch {
    infoStatus.textContent = '无法读取车辆，请稍后重试。';
  }
}

function showCurrentPhoto() {
  selectionId++;
  clearPreview();
  vehicleImage.value = '';
  preview.src = infoVehicle.source;
  preview.alt = '当前车辆图片';
  preview.hidden = replaceImage.hidden = saveVehicle.disabled = false;
  pickerEmpty.hidden = undoPhoto.hidden = outlineActions.hidden = true;
  showStatus('');
}
undoPhoto.onclick = () => { if (!saving && infoVehicle) showCurrentPhoto(); };

function editInfo(vehicle) {
  infoVehicle = vehicle;
  infoPicker.hidden = true;
  intakeForm.hidden = false;
  document.getElementById('back-to-style').hidden = true;
  vehicleImage.required = false;
  vehicleName.value = vehicle.name;
  vehicleEngine.value = vehicle.engine;
  vehicleMeter.value = normalizeVehicleMeter(vehicle.meter);
  vehicleName.required = true;
  vehicleName.placeholder = '请输入车辆名称';
  intakeForm.querySelector('.name-label span').hidden = true;
  const grade = vehicle.grade || (vehicle.local ? '本地车辆' : 'S级赛车');
  const custom = !Array.from(vehicleGrade.options).some(o => o.value === grade && grade !== 'other');
  vehicleGrade.value = custom ? 'other' : grade;
  customGrade.hidden = customGrade.disabled = !custom;
  customGrade.required = custom;
  customGrade.value = custom ? grade : '';
  saveVehicle.textContent = '保存修改';
  showCurrentPhoto();
  intakePanel.scrollTop = 0;
}

function showStatus(message, isError = false) {
  intakeStatus.textContent = message;
  intakeStatus.toggleAttribute('data-error', isError);
}

function clearPreview() {
  clearTimeout(renderTimer);
  if (selection) {
    selection.source.dispose();
    URL.revokeObjectURL(selection.originalUrl);
    if (selection.previewUrl) URL.revokeObjectURL(selection.previewUrl);
  }
  selection = null;
  preview.removeAttribute('src');
  preview.hidden = true;
  pickerEmpty.hidden = false;
  replaceImage.hidden = true;
  studioControls.hidden = true;
  outlineButton.disabled = true;
  outlineButton.textContent = '圈选车身';
  resetOutlineButton.hidden = true;
}

function nameFromFile(file) {
  return file.name.replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim().slice(0, 36) || '新车辆';
}

function syncStudioControls() {
  const {mode, flip, enhance, compare, strength, outline} = selection;
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.studioMode === mode));
  flipButton.setAttribute('aria-pressed', String(flip));
  enhanceButton.setAttribute('aria-pressed', String(enhance));
  compareButton.setAttribute('aria-pressed', String(compare));
  strengthRow.hidden = mode === 'fit' || (mode === 'cutout' && Boolean(outline));
  outlineButton.textContent = outline ? '重新圈选' : '圈选车身';
  outlineButton.disabled = saving;
  resetOutlineButton.hidden = !outline;
  strengthLabel.textContent = mode === 'cutout' ? '抠图范围' : '融黑范围';
  strengthSlider.value = strength;
  strengthValue.value = strength;
}

function displayStudioPreview() {
  const {originalUrl, previewUrl, compare} = selection;
  const source = compare || !previewUrl ? originalUrl : previewUrl;
  if (preview.getAttribute('src') !== source) preview.src = source;
  preview.alt = compare || !previewUrl ? '原图预览' : '棚拍成品预览';
  preview.hidden = false;
  pickerEmpty.hidden = true;
  replaceImage.hidden = false;
}

function queueStudioRender(delay = 0) {
  const current = selection;
  if (!current || saving) return;
  clearTimeout(renderTimer);
  const request = ++current.renderId;
  const settings = {
    mode:current.mode, flip:current.flip, enhance:current.enhance, strength:current.strength, outline:current.outline
  };
  current.photo = null;
  saveVehicle.disabled = true;
  showStatus('正在本机处理图片…');
  renderTimer = setTimeout(async () => {
    if (selection !== current || current.renderId !== request) return;
    try {
      const result = await studio.renderStudioPhoto(current.source, settings);
      if (selection !== current || current.renderId !== request) return;
      const previousUrl = current.previewUrl;
      current.previewUrl = URL.createObjectURL(result.blob);
      current.photo = result.blob;
      current.mode = result.mode;
      syncStudioControls();
      displayStudioPreview();
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      saveVehicle.disabled = false;
      const size = studio.OUT_W + '×' + studio.OUT_H;
      if (result.fallback) {
        showStatus('自动抠图可能误删车身，已保留原图内容。可点「圈选车身」修正。');
      } else {
        const label = settings.mode === 'cutout' && settings.outline ? '圈选车身' : modeNames[result.mode];
        showStatus('已按棚拍风格处理（' + label + ' · ' + size + '）');
      }
    } catch {
      if (selection !== current || current.renderId !== request) return;
      showStatus('图片处理失败，请切换到原图适配或换一张图片。', true);
    }
  }, delay);
}

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    if (!selection || saving || selection.mode === button.dataset.studioMode) return;
    selection.mode = button.dataset.studioMode;
    syncStudioControls();
    queueStudioRender();
  });
}
for (const [button, setting] of [[flipButton, 'flip'], [enhanceButton, 'enhance']]) {
  button.addEventListener('click', () => {
    if (!selection || saving) return;
    selection[setting] = !selection[setting];
    syncStudioControls();
    queueStudioRender();
  });
}
compareButton.addEventListener('click', () => {
  if (!selection || saving) return;
  selection.compare = !selection.compare;
  syncStudioControls();
  displayStudioPreview();
});
outlineButton.addEventListener('click', () => {
  if (selection && !saving) openOutline(selection.source, selection.outline);
});
resetOutlineButton.addEventListener('click', () => {
  if (!selection || saving) return;
  selection.outline = null;
  selection.mode = 'cutout';
  syncStudioControls();
  queueStudioRender();
});
strengthSlider.addEventListener('input', () => {
  if (!selection || saving) return;
  selection.strength = Number(strengthSlider.value);
  strengthValue.value = selection.strength;
  queueStudioRender(80);
});

vehicleImage.addEventListener('change', async () => {
  const file = vehicleImage.files[0];
  if (!file) {
    if (infoVehicle) showCurrentPhoto();
    return;
  }
  const prepared = infoVehicle || preferPreparedImage;
  undoPhoto.hidden = !infoVehicle;
  outlineActions.hidden = false;
  const request = ++selectionId;
  clearPreview();
  saveVehicle.disabled = true;
  showStatus(file ? '正在读取图片…' : '');
  if (!file) return;
  try {
    const source = await studio.decodeSource(file);
    if (request !== selectionId) {
      source.dispose();
      return;
    }
    selection = {
      source, defaultName:nameFromFile(file), originalUrl:URL.createObjectURL(file),
      mode:prepared ? 'fit' : source.recommendedMode, flip:false, enhance:!prepared, compare:false,
      strength:50, renderId:0, photo:null, previewUrl:null, outline:null
    };
    studioControls.hidden = false;
    syncStudioControls();
    displayStudioPreview();
    queueStudioRender();
  } catch {
    if (request !== selectionId) return;
    if (infoVehicle) showCurrentPhoto();
    else clearPreview();
    vehicleImage.value = '';
    showStatus('这张图片无法读取，请试试 JPG、PNG 或 WebP。', true);
  }
});

intakeForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (saving || saveVehicle.disabled || (!selection?.photo && !infoVehicle)) return;
  const target = infoVehicle;
  const name = vehicleName.value.trim();
  const grade = vehicleGrade.value === 'other' ? customGrade.value.trim() : vehicleGrade.value;
  if (target && !name) return showStatus('请填写车辆名称。',true);
  if (!grade) return showStatus('请填写车辆等级。',true);
  cancelDemo();
  const car = {
    name:name || selection.defaultName, grade,
    engine:engineSound.normalize(vehicleEngine.value),
    meter:normalizeVehicleMeter(vehicleMeter.value)
  };
  if (selection?.photo) car.photo = selection.photo;
  saving = true;
  vehicleImage.disabled = true;
  vehicleName.disabled = true;
  vehicleGrade.disabled = true;
  meterField.disabled = vehicleEngine.disabled = engineDemo.disabled = true;
  customGrade.disabled = true;
  studioControls.disabled = true;
  outlineButton.disabled = true;
  resetOutlineButton.disabled = true;
  saveVehicle.disabled = true;
  showStatus('正在保存到车库…');

  try {
    await ensureGarageLoaded();
    if (target) {
      await saveInfo(target,car);
      updateSlide(target,car);
      goTo(slides.indexOf(target),false);
    } else {
      const key = await saveStoredCar(car);
      displayStoredCars([{...car,key}],true);
    }
    saving = false;
    resetVehicleForm();
    openPanel('garage');
    garageStatus.textContent = car.name + (target ? '已修改' : '已加入车库');
  } catch (error) {
    showStatus(error?.name === 'QuotaExceededError'
      ? '本机存储空间不足，图片暂未入库。'
      : '保存失败，请确认浏览器允许本地存储后重试。', true);
  } finally {
    saving = false;
    vehicleImage.disabled = false;
    vehicleName.disabled = false;
    vehicleGrade.disabled = false;
    meterField.disabled = vehicleEngine.disabled = engineDemo.disabled = false;
    customGrade.disabled = vehicleGrade.value !== 'other';
    studioControls.disabled = false;
    outlineButton.disabled = !selection;
    resetOutlineButton.disabled = false;
    saveVehicle.disabled = !selection?.photo && !infoVehicle;
  }
});


const attributesPicker = document.getElementById('attributes-picker');
const attributesForm = document.getElementById('attributes-form');
const attributesVehicles = document.getElementById('attributes-vehicles');
const attributesStatus = document.getElementById('attributes-status');
let editingVehicle = null;
const attributeInputs = attributeLabels.map((label,i) => {
  const wrapper = document.createElement('label');
  wrapper.className = 'attribute-field';
  const caption = document.createElement('span');
  caption.textContent = label + '（0–' + attributeMaxima[i] + '）';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = String(attributeMaxima[i]);
  input.step = '1';
  input.required = true;
  input.inputMode = 'numeric';
  wrapper.append(caption, input);
  document.getElementById('attribute-fields').append(wrapper);
  return input;
});
async function showAttributePicker() {
  attributesPicker.hidden = false;
  attributesForm.hidden = true;
  editingVehicle = null;
  attributesVehicles.replaceChildren();
  document.getElementById('attributes-empty').hidden = true;
  try {
    await ensureGarageLoaded();
    if (activePanel !== 'attributes') return;
    attributesVehicles.replaceChildren(...slides.map(vehicle => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'drawer-card';
      button.textContent = vehicle.name;
      button.addEventListener('click', () => {
        editingVehicle = vehicle;
        document.getElementById('attributes-name').textContent = vehicle.name;
        const values = readVehicleAttributes(vehicle);
        attributeInputs.forEach((input, i) => { input.value = values ? values[i] : ''; });
        attributesStatus.textContent = '';
        attributesPicker.hidden = true;
        attributesForm.hidden = false;
        attributesPanel.scrollTop = 0;
      });
      return button;
    }));
    document.getElementById('attributes-empty').hidden = slides.length > 0;
  } catch {
    document.getElementById('attributes-empty').hidden = false;
    document.getElementById('attributes-empty').textContent = '车辆读取失败，请稍后重新打开。';
  }
}
attributesForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!editingVehicle || !attributesForm.reportValidity()) return;
  const values = attributeInputs.map(input => Number(input.value));
  try {
    localStorage.setItem(attributeStorageKey(editingVehicle), JSON.stringify(values));
    renderVehicleRadar(slides[selected]);
    attributesStatus.textContent = '属性已保存';
  } catch {
    attributesStatus.textContent = '保存失败，请检查浏览器本地存储空间。';
  }
});

if (document.body.dataset.startPanel === 'intake' ||
    new URLSearchParams(location.search).get('panel') === 'intake') openPanel('intake');
