'use strict';
(() => {
  function notice(message) {
    const label = document.createElement('div');
    label.id = 'offline-status';
    label.setAttribute('role', 'status');
    label.style.cssText = 'pointer-events:none;position:fixed;top:62%;left:50%;transform:translateX(-50%);' +
      'max-width:82vw;width:max-content;text-align:center;font:15px Exo,sans-serif;padding:8px 14px;' +
      'border:1px solid #417f9a;background:#071b30ee;color:#9eefff;border-radius:8px;z-index:20;';
    label.textContent = message;
    document.body.appendChild(label);
    setTimeout(() => label.remove(), 3600);
  }

  async function install() {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    const api = navigator.serviceWorker;
    try {
      const reg = await api.register('./sw.js', {scope: './', updateViaCache: 'none'});
      if (reg.active) return;
      const worker = reg.installing;
      if (worker) {
        worker.addEventListener('statechange', () => {
          if (worker.state === 'redundant') notice('Для игры без сети откройте игру ещё раз при подключении к интернету.');
        });
      }
      await api.ready;
      notice('Все карты готовы для игры без интернета');
    } catch {
      if (!api.controller) notice('Офлайн-режим недоступен. Проверьте подключение к интернету.');
    }
  }
  window.addEventListener('load', install, {once: true});
})();
