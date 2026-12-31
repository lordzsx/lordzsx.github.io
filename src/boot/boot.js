// Runs inside the page before the app's own script (written there by
// vite.config.js). It only paints; src/lib/boot.js decides when it leaves.
(function () {
  var box = document.getElementById('zboot');
  var root = document.documentElement;
  var get = function (store, key) { try { return store.getItem(key); } catch (e) { return null; } };
  // This mark lives as long as the open app: gone means it was closed for good.
  var alive = get(window.sessionStorage, 'zord_alive') === '1';
  var entry = /^\/(index(\.source)?\.html)?$/.test(location.pathname);
  var full = !alive && entry;
  try {
    var look = JSON.parse(get(window.localStorage, 'zord_boot_look') || 'null');
    if (look && look.rgb) {
      root.style.setProperty('--neon-rgb', look.rgb);
      if (look.matrix) {
        document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="zord-logo-tint" color-interpolation-filters="sRGB"><feColorMatrix id="zord-logo-tint-matrix" type="matrix"/></filter></svg>');
        document.getElementById('zord-logo-tint-matrix').setAttribute('values', look.matrix);
        root.classList.add('logo-tinted');
      }
    }
  } catch (e) { /* the brand red stays */ }
  box.className = full ? 'on' : 'on quick';
  var mark = box.querySelector('.zl');
  var text = box.querySelector('.zl-text');
  var api = {
    cold: !alive,
    full: full,
    at: Date.now(),
    set: function (percent, label) {
      mark.style.setProperty('--zl-p', percent);
      if (label && label !== text.textContent) {
        text.textContent = label;
        text.removeAttribute('data-swap');
        void text.offsetWidth;
        text.setAttribute('data-swap', '');
      }
    },
    leave: function () {
      if (!box) return;
      var gone = box;
      box = null;
      gone.classList.add('out');
      setTimeout(function () { gone.remove(); }, 640);
    },
  };
  window.__zboot = api;
  api.set(full ? 8 : 100);
  // Whatever goes wrong in the app, the page underneath is never locked away.
  setTimeout(api.leave, 15000);
})();
