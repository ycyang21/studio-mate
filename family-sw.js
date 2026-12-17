// 分享連結網頁（family.html）專用的背景程式（Service Worker）
// 在對方手機裡存一份網頁本身，沒網路也打得開；行程資料由網頁自己另外存（最後一次連上時的那份）。
// 有網路時一律先拿網路上最新的版本（拿到就順便更新手機裡那一份）；連不上或 5 秒都沒回應，才用手機裡那份。
// 範圍只限 family.html 這一頁，不會影響 Studio Mate 本身的背景程式（sw.js）。
var CACHE = 'studio-mate-family-v1';
var FILES = ['family.html', 'manifest-family.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
var NETWORK_TIMEOUT_MS = 5000;

// 同一個檔案不管後面帶什麼參數（?k=…、?v=…）都存成同一份
function fileKey(url) { return url.origin + url.pathname; }

self.addEventListener('install', function(event) {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(function(cache) {
    return Promise.all(FILES.map(function(f) {
      var url = new URL(f, self.registration.scope);
      return fetch(new Request(url.href, { cache: 'reload' })).then(function(res) { if (res.ok) return cache.put(fileKey(url), res); }).catch(function() {});
    }));
  }));
});

self.addEventListener('activate', function(event) {
  event.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) { return k.indexOf('studio-mate-family-') === 0 && k !== CACHE; }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});

function networkFirst(request, url) {
  return new Promise(function(resolve) {
    var settled = false;
    function finish(res) { if (!settled && res) { settled = true; resolve(res); } }
    function fromCache() { return caches.match(fileKey(url)); }
    var timer = setTimeout(function() { fromCache().then(finish); }, NETWORK_TIMEOUT_MS); // 網路很慢：先用手機裡那份
    fetch(request).then(function(res) {
      clearTimeout(timer);
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function(cache) { cache.put(fileKey(url), copy); });
      }
      finish(res);
    }).catch(function() {
      clearTimeout(timer);
      fromCache().then(function(r) { finish(r || Response.error()); });
    });
  });
}

self.addEventListener('fetch', function(event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 雲端資料庫等外部連線：不攔截
  event.respondWith(networkFirst(request, url));
});
