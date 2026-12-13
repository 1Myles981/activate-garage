(() => {
  'use strict';
  const key = 'garage-settings-v1';
  const form = document.getElementById('settings-form');
  const appName = document.getElementById('linked-app-name');
  const status = document.getElementById('settings-status');
  let settings = {theme:'dark', appName:'车辆APP'};
  function apply() {
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#ffffff' : '#000000';
    form.elements.theme.value = settings.theme;
    appName.value = settings.appName;
    document.querySelectorAll('[data-app-name]').forEach(node => { node.textContent = settings.appName; });
  }
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      settings = {
        theme:saved?.theme === 'light' ? 'light' : 'dark',
        appName:typeof saved?.appName === 'string' ? saved.appName.trim().slice(0,40) || '车辆APP' : '车辆APP'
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
    if (event.target.name !== 'theme') return;
    settings.theme = form.elements.theme.value;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]').content = settings.theme === 'light' ? '#ffffff' : '#000000';
    save();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    settings.appName = appName.value.trim() || '车辆APP';
    apply();
    save();
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) read(); });
  read();
})();
