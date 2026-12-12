// 寶雅 PWA 快取程式
// 原則：網頁本體「有網路就先拿最新的」，沒網路才用手機裡存的；API（Google Apps Script）完全不碰，薪資、運費永遠是即時資料。
var CACHE = 'poya-pwa-v1';
var SHELL = ['./', './index.html', './admin.html', './manifest-driver.webmanifest', './manifest-admin.webmanifest',
  './icons/icon-driver-192.png', './icons/icon-driver-512.png', './icons/icon-admin-192.png', './icons/icon-admin-512.png',
  './icons/apple-touch-driver.png', './icons/apple-touch-admin.png'];
var CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com'];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) {
    return Promise.all(SHELL.map(function(u) { return c.add(u).catch(function() {}); }));
  }).then(function() { return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});
self.addEventListener('message', function(e) { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

function networkFirst(req) {
  return new Promise(function(resolve) {
    var done = false;
    var timer = setTimeout(function() {
      if (done) return;
      caches.match(req, { ignoreSearch: true }).then(function(hit) { if (hit && !done) { done = true; resolve(hit); } });
    }, 6000);
    fetch(req).then(function(res) {
      clearTimeout(timer);
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function(c) { c.put(req, copy); }); }
      if (!done) { done = true; resolve(res); }
    }).catch(function() {
      clearTimeout(timer);
      if (done) return;
      caches.match(req, { ignoreSearch: true }).then(function(hit) {
        if (hit) { done = true; resolve(hit); return; }
        var u = new URL(req.url);
        var fallback = u.pathname.indexOf('admin') !== -1 ? './admin.html' : './index.html';
        caches.match(fallback).then(function(fb) { done = true; resolve(fb || Response.error()); });
      });
    });
  });
}
function staleWhileRevalidate(req) {
  return caches.open(CACHE).then(function(c) {
    return c.match(req).then(function(hit) {
      var net = fetch(req).then(function(res) {
        if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
        return res;
      }).catch(function() { return hit; });
      return hit || net;
    });
  });
}
self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.hostname === 'script.google.com' || url.hostname.indexOf('googleusercontent.com') !== -1) return;
  if (url.origin === self.location.origin) {
    var isPage = req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') !== -1;
    e.respondWith(isPage ? networkFirst(req) : staleWhileRevalidate(req));
    return;
  }
  if (CDN.indexOf(url.hostname) !== -1) e.respondWith(staleWhileRevalidate(req));
});
