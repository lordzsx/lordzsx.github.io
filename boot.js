// Loaded by the ready-made pages under /news/ and /discover/ (scripts/content-pages.mjs).
// Signed-out visitors and search engines read the page as it is. A signed-in
// reader gets the app at the same address: the current build is taken from the
// home page, so these files never need rebuilding when the app changes.
(function () {
  var signedIn = false;
  [window.sessionStorage, window.localStorage].forEach(function (store) {
    try {
      for (var i = 0; i < store.length; i += 1) {
        if (/^sb-.*-auth-token$/.test(store.key(i) || '')) signedIn = true;
      }
    } catch (e) { /* storage blocked: stay on the plain page */ }
  });
  if (!signedIn) return;
  var root = document.documentElement;
  root.classList.add('app-loading');
  try { if ((localStorage.getItem('zord_boot_bg') || 'amoled') === 'amoled') root.classList.add('amoled'); } catch (e) { /* default look */ }
  fetch('/').then(function (res) {
    if (!res.ok) throw new Error('home ' + res.status);
    return res.text();
  }).then(function (html) {
    var home = new DOMParser().parseFromString(html, 'text/html');
    var entry = home.querySelector('script[type="module"][src^="/assets/"]');
    if (!entry) throw new Error('no app');
    var start = function () {
      var own = document.querySelector('link[href^="/content.css"]');
      if (own) own.remove();
      document.body.removeAttribute('class');
      document.getElementById('root').textContent = '';
      home.querySelectorAll('head > link[rel="stylesheet"], head > link[rel="preconnect"]').forEach(function (link) {
        document.head.appendChild(document.importNode(link, true));
      });
      var app = document.createElement('script');
      app.type = 'module';
      app.crossOrigin = '';
      app.src = entry.getAttribute('src');
      app.onload = function () { root.classList.remove('app-loading'); };
      document.head.appendChild(app);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }).catch(function () { root.classList.remove('app-loading'); });
})();
