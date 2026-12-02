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
  document.querySelectorAll('.owl-flyer').forEach(x => x.remove());
  const wrap = document.createElement('div');
  wrap.className = 'owl-flyer';
  wrap.innerHTML = owlSVG({ size: 84, mood: 'fly' }) + (message ? `<div class="owl-say">${message}</div>` : '');
  document.body.appendChild(wrap);
  setTimeout(() => setMood(wrap.querySelector('img'), 'idea'), 1300);
  setTimeout(() => wrap.classList.add('leave'), 5200);
  setTimeout(() => wrap.remove(), 6200);
}

// たまに画面の端からレンとリツがひょこっと出てくる（隠しキャラ）
export function peekDogs() {
  if (document.querySelector('.dog-peek')) return;
  const wrap = document.createElement('div');
  wrap.className = 'dog-peek';
  wrap.innerHTML = `<img src="img/dogs.png" alt="レンとリツ" draggable="false">`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  setTimeout(() => wrap.classList.remove('show'), 4200);
  setTimeout(() => wrap.remove(), 5200);
}

// オープニング：トモリが飛んできて、レンとリツの頭に止まり、Tomori が灯る
export function playOpening(kind = 'full') {
  return new Promise(resolve => {
    if (kind === 'skip') return resolve();
    const ov = document.createElement('div');
    ov.className = `opening opening-${kind}`;
    ov.innerHTML = `
      <button class="opening-skip" type="button">とばす</button>
      <div class="stage">
        <img class="dogs" src="img/dogs-only.png" alt="レンとリツ" draggable="false">
        <img class="perch" src="img/owl.png" alt="" draggable="false">
        <img class="flyer" src="img/face-fly.png" alt="トモリ" draggable="false">
        <img class="title" src="img/dogs-text.png" alt="Tomori" draggable="false">
        <span class="glow"></span>
      </div>
      <small class="tagline">足元を照らす、もうひとりの読み手</small>`;
    document.body.appendChild(ov);
    const total = kind === 'short' ? 1500 : 4600;
    const end = () => { ov.classList.add('fade'); setTimeout(() => { ov.remove(); resolve(); }, 500); };
    const t = setTimeout(end, total);
    ov.querySelector('.opening-skip').onclick = () => { clearTimeout(t); end(); };
  });
}
