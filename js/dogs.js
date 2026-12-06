// レンとリツの「ちょいちょい」（v1.52）
// 点検会の結論：座っているだけでなく、横切る・上目づかいで振り向く・なでると目を細める。
// ただし、仕事のじゃまはしない（窓が開いているとき・書いているときは出ない、1日3回まで、15分あける）。
// 見どころは「結果」ではなく「過程」：先生が「できるようになったこと」を書きとめた瞬間に、いちばん大きく喜ぶ。
// 動きは html[data-fx=off]・reduced-motion で止める。ひかえめ（quiet）は、横切らず、ひょこっと顔を出すだけ。

const FILL = '#333331', LINE = '#A7AEA1', NOSE = '#B9B4A9';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (window.__TOMORI_FX || 'full') === 'off';
const fx = () => window.__TOMORI_FX || 'full';

// 横を歩く黒ラブ（右向き）。顔は元の絵（Canvaの原画）のリツの顔をそのまま使い、体は同じ筆の線と水彩の塗りで描く。
// look（振り向く）のときは、顔を少しかしげて、閉じた目の上に「上目づかい」の目を重ねる。pet（なでる）のときは元の閉じた目に戻る。
const LINE2 = '#8B9887';
export function dogSVG(kind) {
  const id = 'd' + Math.random().toString(36).slice(2, 7);
  const s = `fill="${FILL}" stroke="${LINE2}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
  const front = (x, cls) => `<g class="leg ${cls}" style="transform-origin:${x}px 98px"><path ${s} d="M${x - 8} 96 C${x - 9} 114 ${x - 7} 130 ${x - 6} 140 C${x - 6} 146 ${x - 2} 148 ${x + 5} 148 C${x + 11} 148 ${x + 13} 145 ${x + 9} 142 C${x + 8} 134 ${x + 8} 116 ${x + 8} 96"/></g>`;
  const hind = (x, cls) => `<g class="leg ${cls}" style="transform-origin:${x}px 94px"><path ${s} d="M${x - 11} 90 C${x - 15} 108 ${x - 3} 116 ${x - 5} 128 C${x - 7} 136 ${x - 7} 142 ${x - 5} 146 C${x - 4} 149 ${x + 3} 149 ${x + 8} 148 C${x + 12} 147 ${x + 11} 144 ${x + 7} 142 C${x + 5} 134 ${x + 8} 124 ${x + 10} 114 C${x + 12} 104 ${x + 12} 96 ${x + 10} 90"/></g>`;
  return `<svg class="dw-svg" viewBox="0 0 240 156" aria-hidden="true">
    <defs><filter id="${id}" x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="${kind === 'ren' ? 5 : 9}" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.24 -0.1" result="w"/>
      <feComposite in="w" in2="SourceAlpha" operator="in" result="wm"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3" result="d"/>
      <feDisplacementMap in="SourceGraphic" in2="d" scale="2.2" result="wob"/>
      <feMerge><feMergeNode in="wob"/><feMergeNode in="wm"/></feMerge></filter>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="${id}m" maskContentUnits="userSpaceOnUse"><rect x="130" y="0" width="110" height="68" fill="url(#${id}g)"/></mask></defs>
    <g filter="url(#${id})">
    <g class="tail" style="transform-origin:54px 80px"><path ${s} d="M56 78 C42 76 30 66 24 54 C21 48 26 46 29 51 C35 61 46 68 58 70"/></g>
    ${hind(68, 'b1')}${front(156, 'f1')}
    <path ${s} d="M146 74 C148 54 168 42 194 44 C210 46 216 54 212 62 C206 72 190 78 184 96 L152 94 Z"/>
    <path ${s} d="M54 84 C48 68 64 60 86 62 C110 64 132 60 150 60 C172 60 186 74 184 94 C182 110 170 116 154 114 C136 112 120 106 102 106 C86 106 72 112 62 106 C52 100 52 92 54 84 Z"/>
    <path d="M156 70 C162 82 164 96 158 110 M88 72 C96 82 94 96 88 106" fill="none" stroke="${LINE2}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>
    ${hind(84, 'b2')}${front(172, 'f2')}
    </g>
    <g class="head" style="transform-origin:180px 70px">
      <image href="img/ritsu-face.png" x="140" y="4" width="94" height="63" mask="url(#${id}m)"/>
      <g class="eyes-up">
        <ellipse cx="170.5" cy="31.6" rx="7.4" ry="4.6" fill="#333332"/><ellipse cx="197.5" cy="31.6" rx="7.4" ry="4.6" fill="#333332"/>
        <ellipse cx="170.5" cy="31.4" rx="3.9" ry="4.4" fill="#1b1a19" stroke="${LINE2}" stroke-width="1.3"/><ellipse cx="197.5" cy="31.4" rx="3.9" ry="4.4" fill="#1b1a19" stroke="${LINE2}" stroke-width="1.3"/>
        <circle cx="171.8" cy="29.4" r="1.35" fill="#FBF7EE"/><circle cx="198.8" cy="29.4" r="1.35" fill="#FBF7EE"/>
        <path d="M 164.5 24.2 C 167 22.4 170 22.2 173 23.2 M 194.8 23.2 C 197.8 22.2 200.8 22.4 203.3 24.2" fill="none" stroke="${LINE2}" stroke-width="1.5" stroke-linecap="round"/>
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
  d.innerHTML = `${message ? `<p class="dog-say"></p>` : ''}<div class="dw ritsu look">${dogSVG('ritsu').replace('viewBox="0 0 240 156"', 'viewBox="136 0 100 74"')}<i class="dw-heart" aria-hidden="true">♥</i></div>`;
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
