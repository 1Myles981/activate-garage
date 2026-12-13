(() => {
  'use strict';
  const key = 'garage-settings-v1';
  const form = document.getElementById('settings-form');
  const appName = document.getElementById('linked-app-name');
  const startupAnimation = document.getElementById('startup-animation');
  const windToggle = document.getElementById('wind-effect');
  const engineToggle = document.getElementById('engine-sound');
  const shortcutName = document.getElementById('shortcut-name');
  const activate = document.getElementById('activate-button');
  const status = document.getElementById('settings-status');
  let settings = {meter:'arch',theme:'dark', appName:'车辆APP', startupAnimation:true, wind:!reduced.matches, engineSound:true, shortcutName:'Activate'};
  function apply() {
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#ffffff' : '#000000';
    form.elements.meter.value = settings.meter;
    setDefaultMeter(settings.meter);
    form.elements.theme.value = settings.theme;
    appName.value = settings.appName;
    shortcutName.value = settings.shortcutName;
    startupAnimation.checked = settings.startupAnimation;
    windToggle.checked = settings.wind;
    windTunnel.enable(settings.wind);
    updateGesture();
    engineToggle.checked = settings.engineSound;
    engineSound.enable(settings.engineSound);
    activate.dataset.animation = String(settings.startupAnimation);
    activate.textContent = settings.shortcutName;
    activate.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(settings.shortcutName);
    document.querySelectorAll('[data-app-name]').forEach(node => { node.textContent = settings.appName; });
  }
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      settings = {
        meter:meterLabels.has(saved?.meter) ? saved.meter : 'arch',
        theme:saved?.theme === 'light' ? 'light' : 'dark',
        appName:typeof saved?.appName === 'string' ? saved.appName.trim().slice(0,40) || '车辆APP' : '车辆APP',
        // Respect reduced motion as the initial preference only. The visible
        // switch and the renderer must always use the same value.
        wind:typeof saved?.wind==='boolean' ? saved.wind : !reduced.matches,
        engineSound:saved?.engineSound !== false,
        startupAnimation:saved?.startupAnimation !== false,
        shortcutName:typeof saved?.shortcutName === 'string' ? saved.shortcutName.trim() || 'Activate' : 'Activate'
      };
    } catch { /* Use the default settings if local storage is unavailable. */ }
    apply();
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(settings));
      status.textContent = '设置已保存';
    } catch {
      status.textContent = '已应用，本次设置无法保存到浏览器。';
    }
  }
  form.addEventListener('change', event => {
    if (event.target.name === "meter") {
      settings.meter = event.target.value;
      setDefaultMeter(settings.meter);
      save();
      return;
    }
    if (event.target === windToggle) {
      settings.wind = windToggle.checked;
      windTunnel.enable(settings.wind);
      updateGesture();
      save();
      return;
    }
    if (event.target === engineToggle) {
      settings.engineSound = engineToggle.checked;
      engineSound.enable(settings.engineSound);
      if (settings.engineSound) engineSound.prime();
      save();
      return;
    }
    if (event.target === startupAnimation) {
      settings.startupAnimation = startupAnimation.checked;
      activate.dataset.animation = String(settings.startupAnimation);
      save();
      return;
    }
    if (event.target.name !== 'theme') return;
    settings.theme = form.elements.theme.value;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#ffffff' : '#000000';
    save();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    settings.wind = windToggle.checked;
    settings.appName = appName.value.trim() || '车辆APP';
    settings.engineSound = engineToggle.checked;
    settings.shortcutName = shortcutName.value.trim() || 'Activate';
    settings.startupAnimation = startupAnimation.checked;
    apply();
    save();
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) read(); });
  read();
})();
