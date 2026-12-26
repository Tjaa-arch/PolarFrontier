// WKWebView injects this into the bundled main page before network.js.
(() => {
  'use strict';
  const channel = window.webkit.messageHandlers.polar;
  const failure = JSON.stringify([{type:'error', message:'Не удалось связаться с сетью. Проверьте разрешение «Локальная сеть».'}]);
  let epoch = 0, reading = false, pending = '[]';
  function request(command, args = {}) {
    const generation = epoch;
    return channel.postMessage({command, ...args}).catch(() => {
      if (epoch === generation) pending = failure;
    });
  }
  function reset(command, args) {
    ++epoch;
    pending = '[]';
    reading = false;
    request(command, args);
  }
  // Preserve the shared synchronous API without blocking the UI on a socket.
  // Only one read can be in flight. Discard replies from a previous room.
  Object.defineProperty(window, 'PolarLAN', {value: Object.freeze({
    host() { reset('host'); },
    join(ip) { reset('join', {ip}); },
    close() { reset('close'); },
    lock() { request('lock'); },
    send(to, data) { request('send', {to, data}); },
    poll() {
      const result = pending;
      pending = '[]';
      if (!reading) {
        reading = true;
        const generation = epoch;
        request('poll').then(events => {
          if (epoch !== generation) return;
          if (typeof events === 'string' && events !== '[]' && pending === '[]') pending = events;
          reading = false;
        });
      }
      return result;
    }
  })});
})();
