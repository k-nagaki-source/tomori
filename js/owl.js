// トモリ（一筆描きのフクロウ）と、隠しキャラ レン・リツ（黒ラブ）
// 絵はCanvaで決めた採用版・表情集・隠しキャラの画像をそのまま使う（2026-12-02 決定）。
// 画像は img/ に、背景を透明にして切り出してある（Canvaの原寸 2048px・1536px から切り出し。原画は ../原画_Canva）。
//   owl.png（ロゴのトモリ）／face-*.png（表情集の6つ）／dogs*.png（レンとリツ）／logo*.png

const FACE = {
  smile: 'face-smile', sleepy: 'face-sleepy', worry: 'face-worry',
  idea: 'face-idea', fly: 'face-fly', tilt: 'face-tilt', logo: 'owl',
};
const ALT = { smile: 'にっこり', sleepy: 'ねむい', worry: 'こまった', idea: 'ひらめき', fly: 'とんでくる', tilt: '首かしげ', logo: 'トモリ' };
const src = mood => `img/${FACE[mood] || FACE.logo}.png`;

// 関数名は前の版（SVG）のまま。中身は画像。
export function owlSVG({ size = 96, mood = 'logo', id = '' } = {}) {
  return `<img ${id ? `id="${id}"` : ''} class="owl mood-${mood}" src="${src(mood)}" width="${size}" height="${size}" alt="トモリ（${ALT[mood] || ''}）" draggable="false">`;
}

// 画面のトモリの表情を変える
export function setMood(el, mood) {
  if (!el) return;
  el.src = src(mood);
  el.className = `owl mood-${mood}`;
  el.alt = `トモリ（${ALT[mood] || ''}）`;
}

// 下読みが終わったら、飛んでくる
export function flyIn(message = '') {
  document.querySelectorAll('.owl-flyer, .dog-peek').forEach(x => x.remove()); // 吹き出しは画面に1つまで
  const off = window.__TOMORI_FX === 'off';
  if (off && !message) return;
  const wrap = document.createElement('div');
  wrap.className = 'owl-flyer' + (off ? ' plain' : '');
  wrap.setAttribute('role', 'status'); // 読み上げソフトにも知らせる
  wrap.innerHTML = (off ? '' : owlSVG({ size: 84, mood: 'fly' })) + (message ? `<div class="owl-say"></div>` : '');
  if (message) wrap.querySelector('.owl-say').textContent = message;
  document.body.appendChild(wrap);
  if (!off) setTimeout(() => setMood(wrap.querySelector('img'), 'idea'), 1300);
  setTimeout(() => wrap.classList.add('leave'), 5200);
  setTimeout(() => wrap.remove(), 6200);
}

// たまに画面の端からレンとリツがひょこっと出てくる（隠しキャラ）
// レンとリツは、ごほうびの場面にだけ出てくる（全部済・控えがとれた・夜おそく）。ふだんは出ない。
export function peekDogs(message = '') {
  const fx = window.__TOMORI_FX || 'full';
  if (fx === 'off' && !message) return;
  if (document.querySelector('.owl-flyer')) return; // トモリが話しているあいだは、重ねない
  document.querySelectorAll('.dog-peek').forEach(x => x.remove());
  const wrap = document.createElement('div');
  wrap.className = 'dog-peek' + (fx === 'full' ? '' : ' plain');
  wrap.setAttribute('role', 'status');
  wrap.innerHTML = `${message ? `<p class="dog-say">${message.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p>` : ''}<img src="img/dogs.png" alt="レンとリツ" draggable="false">`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  setTimeout(() => wrap.classList.remove('show'), message ? 5200 : 4200);
  setTimeout(() => wrap.remove(), message ? 6200 : 5200);
}
// ごほうび（v1.52）：ふだんは横切って、リツが振り向いて見上げる。ひかえめ・なしのときは、座った姿をそっと出す。
export const reward = message => import('./dogs.js').then(d => d.walkBy({ message, force: true }) || peekDogs(message));

// オープニング：トモリが飛んできて、レンとリツの頭に止まり、Tomori が灯る
// 場面（v1.52）：毎回同じにしない。核（トモリが来て灯がともる）は守ったまま、時間・季節・その日の流れで少しずつ変わる。
// scene = { key: 'morning'|'night'|'back'|'done'|'', season: 'sakura'|'leaf'|'snow'|'', line: 'ひとこと', face: 'tilt'|'idea'|'sleepy'|'' }
export function playOpening(kind = 'full', scene = {}) {
  return new Promise(resolve => {
    if (kind === 'skip') return resolve();
    const ov = document.createElement('div');
    const ss = scene.season || '';
    ov.className = `opening opening-${kind}${scene.key ? ' sc-' + scene.key : ''}${ss ? ' ss-' + ss : ''}${scene.night ? ' is-night' : ''}`;
    const fallN = { sakura: 16, shinryoku: 10, leaf: 14, snow: 26, rain: 34 }[ss] || 0;
    const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
    ov.innerHTML = `
      <div class="op-bg" aria-hidden="true">${ss === 'summer' ? `<span class="op-sun"></span>
        <svg class="op-waves" viewBox="0 0 1200 160" preserveAspectRatio="none"><path class="w1" d="M0 70 Q75 40 150 70 T300 70 T450 70 T600 70 T750 70 T900 70 T1050 70 T1200 70 T1350 70 T1500 70 V160 H0 Z"/><path class="w2" d="M0 95 Q100 70 200 95 T400 95 T600 95 T800 95 T1000 95 T1200 95 T1400 95 T1600 95 V160 H0 Z"/><path class="w3" d="M0 120 Q60 104 120 120 T240 120 T360 120 T480 120 T600 120 T720 120 T840 120 T960 120 T1080 120 T1200 120 T1320 120 V160 H0 Z"/></svg>
        ${scene.night ? Array.from({ length: 9 }, () => `<i class="op-fly" style="left:${rnd(8, 92)}%;top:${rnd(30, 75)}%;animation-delay:${rnd(0, 3)}s"></i>`).join('') : ''}` : ''}
        ${ss === 'snow' ? '<span class="op-drift"></span>' : ''}${ss === 'leaf' && scene.night ? '<span class="op-moon"></span>' : ''}</div>
      <button class="opening-skip" type="button">とばす</button>
      <div class="stage">
        <img class="dogs" src="img/dogs-only.png" alt="レンとリツ" draggable="false">
        <img class="perch" src="img/${scene.face ? 'face-' + scene.face : 'owl'}.png" alt="" draggable="false">
        <img class="flyer" src="img/face-fly.png" alt="トモリ" draggable="false">
        <img class="title" src="img/dogs-text.png" alt="Tomori" draggable="false">
        <span class="glow"></span>
      </div>
      <small class="tagline">${(scene.line || '足元を照らす、もうひとりの読み手').replace(/[&<>]/g, '')}</small>
      ${fallN ? `<div class="fall" aria-hidden="true">${Array.from({ length: fallN }, (_, i) => `<i style="left:${(i * (100 / fallN) + Math.random() * 4).toFixed(1)}%;animation-delay:${rnd(0, ss === 'rain' ? 1.2 : 2.4)}s;animation-duration:${ss === 'rain' ? rnd(0.7, 1.1) : rnd(3.4, 5.6)}s"></i>`).join('')}</div>` : ''}`;
    document.body.appendChild(ov);
    // 余韻（v1.52d）：絵を見て、字が読めるくらいの時間をとる。言葉の長さに合わせて少しのばす。どこを押しても先へ進める。
    const words = (scene.line || '').length;
    const read = Math.min(3400, 1700 + words * 70);
    const total = kind === 'short' ? 700 + read : 3000 + read;
    const end = () => { if (ov.classList.contains('fade')) return; ov.classList.add('fade'); setTimeout(() => { ov.remove(); resolve(); }, 900); };
    const t = setTimeout(end, total);
    ov.onclick = () => { clearTimeout(t); end(); };
  });
}

// ---------- 演出（設定で たっぷり／ひかえめ／なし を選べる） ----------
export const fx = () => window.__TOMORI_FX || 'full';

// 手紙を運んでくる：トモリは空から、レンとリツは左から走ってくる。押すと開く。×で閉じる。
export function carry({ by = 'auto', message = '', label = '開く', onOpen, onNo, noLabel = '' } = {}) {
  document.querySelectorAll('.carry').forEach(x => x.remove());
  const who = by === 'auto' ? (Math.random() < 0.5 ? 'owl' : 'dogs') : by;
  const w = document.createElement('div');
  w.className = `carry carry-${who} fx-${fx()}`;
  w.setAttribute('role', 'status');
  w.innerHTML = `<div class="carry-who">${who === 'owl' ? owlSVG({ size: 84, mood: 'fly' }) : '<img src="img/dogs.png" alt="レンとリツ" draggable="false">'}<span class="letter" aria-hidden="true"></span></div>
    <div class="carry-say"><p></p><div class="row"><button type="button" class="primary small" data-a="open"></button>${noLabel ? '<button type="button" class="ghost small" data-a="no"></button>' : ''}<button type="button" class="ghost small" data-a="x" aria-label="閉じる">×</button></div></div>`;
  w.querySelector('p').textContent = message;
  w.querySelector('[data-a=open]').textContent = label;
  if (noLabel) w.querySelector('[data-a=no]').textContent = noLabel;
  document.body.appendChild(w);
  if (who === 'owl') setTimeout(() => setMood(w.querySelector('img.owl'), 'idea'), 1300);
  const bye = () => { w.classList.add('leave'); setTimeout(() => w.remove(), 900); };
  w.onclick = e => { const a = e.target.dataset?.a; if (!a) return; bye(); if (a === 'open') onOpen?.(); if (a === 'no') onNo?.(); };
  return w;
}

// よろこぶ：レンとリツが下を走りぬけ、灯がいくつか上がる
export function cheer(message = '') {
  if (fx() === 'off') return;
  if (fx() === 'quiet') { if (message) flyIn(message); return; }
  document.querySelectorAll('.cheer').forEach(x => x.remove());
  const w = document.createElement('div');
  w.className = 'cheer'; w.setAttribute('aria-hidden', 'true');
  w.innerHTML = `<img class="run" src="img/dogs.png" alt="">${Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + i * 10 + Math.random() * 6}%;animation-delay:${(i % 5) * 0.18}s"></i>`).join('')}`;
  document.body.appendChild(w);
  if (message) flyIn(message);
  setTimeout(() => w.remove(), 4200);
}

// 灯る：書いたところ・できたところが、ふわっと橙に光る
export function glow(el) {
  if (!el || fx() === 'off') return;
  el.classList.remove('lit'); void el.offsetWidth; el.classList.add('lit');
  setTimeout(() => el.classList.remove('lit'), 1800);
}
