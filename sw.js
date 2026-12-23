// 通信が切れても画面だけは開けるようにする（アプリの本体だけを端末に置く）
// 版の番号は js/config.js の VERSION 一か所。app.js が sw.js?v=版 で登録するので、ここは自動で変わる
const CACHE = 'tomori-v' + (new URL(location.href).searchParams.get('v') || '0');
const FILES = ['./', './index.html', './css/style.css', './css/tsuzuki.css', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './manifest.json', './rescue.html', './js/rescue.js', './js/guard.js', './js/growchart.js', './js/checkbook.js', './js/sheet.js', './js/progress.js', './js/icons.js', './js/print.js', './js/dogs.js', './js/opening-lines.js', './js/feel.js', './js/docx.js', './img/ritsu-face.png',
  './js/app.js', './js/tour.js', './js/akari.js', './js/config.js', './js/owl.js', './js/store.js', './js/anon.js', './js/ai.js',
  './js/check.js', './js/lock.js', './js/fileread.js', './js/review.js', './js/voice.js', './js/rooms.js', './js/factcheck.js', './js/datepick.js', './js/practice.js', './js/practice2.js', './js/help.js', './js/letter.js', './js/idle.js', './js/practice-shelf.js', './js/ics.js', './js/memo.js', './js/classroom.js', './js/navi.js', './js/senpai.js', './js/kobo.js', './js/koe.js', './js/yoyaku.js', './js/todoki.js', './js/matome.js', './js/tsuzuki.js', './js/jibun.js', './js/riron.js', './img/owl-night.png', './js/chizu.js', './js/kiku.js', './js/kiku-data.js', './js/ocr.js', './img/dogs/ren-walk.webp', './img/dogs/ren-look.webp', './img/dogs/ren-belly.webp', './img/dogs/ren-face.webp', './img/dogs/ritsu-walk.webp', './img/dogs/ritsu-look.webp', './img/dogs/ritsu-belly.webp', './img/dogs/ritsu-face.webp', './js/compare.js', './media/tomori_sumi.webm', './media/tomori_sumi.mp4',
  ...['owl', 'logo', 'logo-text', 'dogs', 'dogs-only', 'dogs-text', 'face-smile', 'face-worry', 'face-sleepy', 'face-idea', 'face-fly', 'face-tilt'].map(n => `./img/${n}.png`)];

// なくても本体が動くもの（季節の気配 v2.4）。外したときも、端末の控えづくりが止まらないよう、別に入れる
const EXTRA = ['./js/season.js', './css/season.css'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => Promise.all(EXTRA.map(f => c.add(f).catch(() => {}))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // AIへの通信などには関わらない
  // 直したらすぐ届くよう、ブラウザの一時保存を通さず取りに行く（つながらないときだけ控えを使う）
  // 置き場所が404・500を返したときも、端末の控えで開く（公開場所に何かあっても、アプリとデータは使える）
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => r.ok ? r : caches.match(e.request).then(c => c || r)).catch(() => caches.match(e.request)));
});
