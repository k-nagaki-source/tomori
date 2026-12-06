// レンとリツの「ちょいちょい」（v1.52）
// 点検会の結論：座っているだけでなく、横切る・上目づかいで振り向く・なでると目を細める。
// ただし、仕事のじゃまはしない（窓が開いているとき・書いているときは出ない、1日3回まで、15分あける）。
// 見どころは「結果」ではなく「過程」：先生が「できるようになったこと」を書きとめた瞬間に、いちばん大きく喜ぶ。
// 動きは html[data-fx=off]・reduced-motion で止める。ひかえめ（quiet）は、横切らず、ひょこっと顔を出すだけ。

const FILL = '#333331', LINE = '#A7AEA1', NOSE = '#B9B4A9';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (window.__TOMORI_FX || 'full') === 'off';
const fx = () => window.__TOMORI_FX || 'full';

// 横から見た黒ラブ（右向き）。頭は「横顔」と「こちらを見上げる顔」の2つを持ち、振り向くときに入れ替える。
export function dogSVG(kind) {
  const s = `fill="${FILL}" stroke="${LINE}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
  const leg = (x, cls) => `<g class="leg ${cls}" style="transform-origin:${x}px 96px"><path ${s} d="M${x - 8} 90 Q${x - 7} 116 ${x - 5} 135 Q${x - 6} 142 ${x + 1} 142 L${x + 10} 142 Q${x + 13} 140 ${x + 10} 136 L${x + 5} 134 Q${x + 6} 116 ${x + 8} 90 Z"/></g>`;
  return `<svg class="dw-svg" viewBox="0 0 230 146" aria-hidden="true">
    <g class="tail" style="transform-origin:52px 70px"><path ${s} d="M54 68 Q34 62 24 44 Q22 38 27 39 Q38 54 56 60 Z"/></g>
    ${leg(66, 'b1')}${leg(140, 'f1')}
    <path ${s} d="M138 64 Q144 42 166 40 Q180 52 172 78 Q158 90 140 80 Z"/>
    <path ${s} d="M48 74 Q50 56 84 56 Q120 54 144 56 Q166 62 168 84 Q166 106 142 106 Q104 104 72 104 Q46 100 48 74 Z"/>
    ${leg(80, 'b2')}${leg(154, 'f2')}
    <g transform="translate(0,-18)">
    <g class="head-side" style="transform-origin:150px 66px">
      <path ${s} d="M146 66 Q140 40 160 30 Q178 22 192 34 Q198 40 200 46 L214 52 Q222 58 214 66 Q202 72 188 70 Q176 76 162 74 Q150 74 146 66 Z"/>
      <path d="M197 60 Q204 64 212 62" fill="none" stroke="${LINE}" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="216" cy="55" rx="5" ry="4" fill="${NOSE}"/>
      <path class="eye-open" d="M186 44 Q190 41 194 44" fill="none" stroke="${LINE}" stroke-width="2.8" stroke-linecap="round"/>
      <path ${s} d="M168 32 Q152 32 150 50 Q150 70 160 72 Q170 70 172 54 Q174 40 168 32 Z"/>
    </g>
    <g class="head-front" style="transform-origin:170px 70px">
      <path ${s} d="M146 52 Q146 24 176 22 Q206 24 206 52 Q206 76 176 80 Q146 76 146 52 Z"/>
      <path ${s} d="M150 30 Q136 34 136 56 Q138 70 148 64 Q154 52 156 36 Z"/>
      <path ${s} d="M202 30 Q216 34 216 56 Q214 70 204 64 Q198 52 196 36 Z"/>
      <g class="eyes-up"><ellipse cx="164" cy="46" rx="4.2" ry="5" fill="#E9E3D6"/><ellipse cx="188" cy="46" rx="4.2" ry="5" fill="#E9E3D6"/>
        <circle cx="164" cy="44.2" r="3.9" fill="#1f1d1b"/><circle cx="188" cy="44.2" r="3.9" fill="#1f1d1b"/>
        <circle cx="165.4" cy="42.4" r="1.4" fill="#fff"/><circle cx="189.4" cy="42.4" r="1.4" fill="#fff"/>
        <path d="M158 37 Q162 34 167 35.5 M185 35.5 Q190 34 194 37" fill="none" stroke="${LINE}" stroke-width="2.2" stroke-linecap="round"/></g>
      <g class="eyes-happy" fill="none" stroke="${LINE}" stroke-width="2.8" stroke-linecap="round"><path d="M159 47 Q164 42 169 47"/><path d="M183 47 Q188 42 193 47"/></g>
      <path d="M170 56 L182 56 L176 63 Z" fill="${NOSE}" stroke="${NOSE}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M168 66 Q172 70 176 66 Q180 70 184 66" fill="none" stroke="${LINE}" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    </g>
  </svg>`;
}

function make(cls, label) {
  const d = document.createElement('div');
  d.className = 'dw ' + cls;
  d.setAttribute('aria-label', label);
  d.innerHTML = dogSVG(cls) + '<i class="dw-heart" aria-hidden="true">♥</i>';
  return d;
}

// なでる：歩いている犬を押すと、立ち止まって目を細める。5回目は、しっぽが止まらない。
let pets = 0;
function pettable(d, anims) {
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (d.classList.contains('pet')) return;
    anims.forEach(a => a.pause());
    const was = d.className;
    d.classList.add('look', 'pet');
    pets++;
    if (pets % 5 === 0) d.classList.add('wagwag');
    setTimeout(() => { d.className = was; anims.forEach(a => a.play()); }, pets % 5 === 0 ? 2000 : 1300);
  });
}

function busy() {
  return document.querySelector('dialog[open], .sheet.open, .sheet-wrap, .dog-walk, .dog-peek, .carry')
    || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.visibilityState !== 'visible';
}

// 横切る：レンが先を歩き、リツがあとから。リツが途中で立ち止まって、上目づかいで振り向いてから、また歩いていく。
export function walkBy({ message = '', force = false } = {}) {
  if (fx() === 'off') return false;
  if (calm() || fx() === 'quiet') { if (message) { happyPop(message); return true; } return false; }
  if (!force && busy()) return false;
  document.querySelectorAll('.dog-walk').forEach(x => x.remove());
  const w = document.createElement('div');
  w.className = 'dog-walk';
  w.setAttribute('role', 'status');
  const ren = make('ren', 'レン'), ritsu = make('ritsu', 'リツ');
  w.append(ren, ritsu);
  if (message) { const p = document.createElement('p'); p.className = 'dog-say walk-say'; p.textContent = message; w.append(p); }
  document.body.appendChild(w);
  const W = innerWidth, T = message ? 9000 : 7600;
  const stop = Math.min(W * 0.42, W - 240);
  const a1 = ren.animate([{ transform: 'translateX(-130px)' }, { transform: `translateX(${stop + 120}px)`, offset: 0.36 }, { transform: `translateX(${stop + 120}px)`, offset: 0.58 }, { transform: `translateX(${W + 40}px)` }], { duration: T, easing: 'linear', fill: 'both' });
  const a2 = ritsu.animate([{ transform: 'translateX(-260px)' }, { transform: `translateX(${stop}px)`, offset: 0.36 }, { transform: `translateX(${stop}px)`, offset: 0.62 }, { transform: `translateX(${W + 20}px)` }], { duration: T, easing: 'linear', fill: 'both' });
  const anims = [a1, a2];
  pettable(ren, anims); pettable(ritsu, anims);
  const at = (f, fn) => setTimeout(fn, T * f);
  at(0.36, () => { ren.classList.add('wait'); ritsu.classList.add('wait'); });
  at(0.39, () => { ritsu.classList.add('look'); w.querySelector('.walk-say')?.classList.add('on'); });   // 振り向いて、見上げる
  at(0.47, () => ren.classList.add('look'));                                       // レンもつられて振り向く
  at(0.56, () => { ren.classList.remove('look', 'wait'); });
  at(0.60, () => { ritsu.classList.remove('look', 'wait'); w.querySelector('.walk-say')?.classList.remove('on'); });
  a2.finished.then(() => w.remove()).catch(() => w.remove());
  setTimeout(() => w.remove(), T + 4000);
  return true;
}

// ひょこっ：大事なボタンを押し終えたとき、画面の下から顔だけ出して、しっぽならぬ耳がぴょこ。言葉は短く。
export function happyPop(message = '') {
  if (fx() === 'off') return;
  document.querySelectorAll('.dog-pop').forEach(x => x.remove());
  const d = document.createElement('div');
  d.className = 'dog-pop' + (calm() ? ' still' : '');
  d.setAttribute('role', 'status');
  d.innerHTML = `${message ? `<p class="dog-say"></p>` : ''}<div class="dw ritsu look">${dogSVG('ritsu').replace('viewBox="0 0 230 146"', 'viewBox="128 0 96 84"')}<i class="dw-heart" aria-hidden="true">♥</i></div>`;
  if (message) d.querySelector('.dog-say').textContent = message;
  document.body.appendChild(d);
  requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => d.querySelector('.dw')?.classList.add('pet'), 700);
  setTimeout(() => d.classList.remove('show'), message ? 3600 : 2200);
  setTimeout(() => d.remove(), message ? 4400 : 3000);
}

// ちょいちょい：画面が変わったとき、ときどき横切る。1日3回まで・前から15分あける・久しぶりに開いた日は最初に一度。
export function maybeWander() {
  if (calm() || fx() !== 'full') return;
  const today = new Date().toDateString();
  let st = {}; try { st = JSON.parse(localStorage.getItem('tomoriWalk') || '{}'); } catch {}
  if (st.day !== today) st = { day: today, n: 0, at: 0, last: st.at || 0 };
  const now = Date.now();
  const longAway = st.n === 0 && st.last && now - st.last > 2 * 86400000; // 2日ぶり以上
  if (st.n >= 3 || now - st.at < 15 * 60000) return;
  if (!longAway && Math.random() > 0.22) return;
  setTimeout(() => { if (walkBy()) { st.n++; st.at = Date.now(); localStorage.setItem('tomoriWalk', JSON.stringify(st)); } }, 1400);
}
