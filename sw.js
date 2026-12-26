/* 函数实验室 · Service Worker（离线可用 + 可安装）
   HTML 采用「网络优先」，保证改动后刷新即生效；静态资源「缓存优先」。 */
const CACHE = 'flab-whale-ocean-v36-quiz-changelog';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png', './whale-mark.svg',
  './whale-avatar.jpg', './whale-card.jpg', './whale-banner.jpg', './whale-banner-dark.jpg', './whale-lie.jpg', './support.png',
  "./whale-chibi-1.png", "./whale-chibi-2.png", "./whale-chibi-3.png", "./whale-chibi-4.png",
  "./whale-sticker-01.png", "./whale-sticker-02.png", "./whale-sticker-03.png", "./whale-sticker-04.png",
  "./whale-sticker-05.png", "./whale-sticker-06.png", "./whale-sticker-07.png", "./whale-sticker-08.png"
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;

  // 题库周包 / manifest：网络优先（每周更新的静态 JSON 才能自动生效），离线时回退缓存
  if (url.pathname.indexOf('/bank/') !== -1) {
    e.respondWith(
      fetch(req)
        .then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const cp = res.clone();
      caches.open(CACHE).then(c => c.put(req, cp));
      return res;
    }))
  );
});

