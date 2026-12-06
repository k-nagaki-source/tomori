// レンとリツ（v1.61）：原画（Canva）を手本に作った絵（img/dogs/*.webp）を動かす。手描きの線（SVG）はやめた。
// 絵は 3 つ：歩く（横向き）・振り向く（こちらを見上げる）・へそ天。顔だけは「振り向く」の頭を切り出したもの。
// 歩くときは、からだを少しはずませる。なでると、むぎゅっとして♥。5回ごとに♥が3つ、10回ごとにころんとお腹を見せる。
import { feel } from './feel.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (window.__TOMORI_FX || 'full') === 'off';
const fx = () => window.__TOMORI_FX || 'full';
const SRC = k => `img/dogs/${k}.webp`;

function make(kind, label) {
  const d = document.createElement('div');
  d.className = 'dw dg ' + kind;
  d.setAttribute('aria-label', label);
  d.innerHTML = ['walk', 'look', 'belly'].map(p => `<img class="p-${p}" src="${SRC(kind + '-' + p)}" alt="" draggable="false">`).join('') + '<i class="dw-heart" aria-hidden="true">♥</i>';
  return d;
}

let pets = 0;
function hearts(d) {
  for (let i = 0; i < 3; i++) { const h = document.createElement('i'); h.className = 'dw-heart3'; h.setAttribute('aria-hidden', 'true'); h.textContent = '♥'; h.style.setProperty('--dx', `${(i - 1) * 16}px`); h.style.animationDelay = `${i * 0.16}s`; d.append(h); setTimeout(() => h.remove(), 1900); }
}
function pettable(d, anims) {
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (d.classList.contains('pet')) return;
    anims.forEach(a => a.pause());
    const was = d.className;
    d.classList.add('wait', 'look', 'pet'); feel('pet');
    pets++;
    const big = pets % 10 === 0, mid = !big && pets % 5 === 0;
    if (big) {
      d.classList.remove('look'); d.classList.add('flop', 'joy'); hearts(d);
      setTimeout(() => { d.classList.remove('flop', 'joy'); d.classList.add('unflop'); }, 2600);
      setTimeout(() => { d.className = was; anims.forEach(a => a.play()); }, 3050);
      return;
    }
    if (mid) { d.classList.add('wagwag'); hearts(d); }
    setTimeout(() => { d.className = was; anims.forEach(a => a.play()); }, mid ? 2000 : 1300);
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
  d.className = 'dog-pop dg-pop' + (calm() ? ' still' : '');
  d.setAttribute('role', 'status');
  d.innerHTML = `${message ? `<p class="dog-say"></p>` : ''}<div class="dgf ritsu"><img src="${SRC('ritsu-face')}" alt=""><i class="dw-heart" aria-hidden="true">♥</i></div><div class="dgf ren pop2"><img src="${SRC('ren-face')}" alt=""><i class="dw-heart" aria-hidden="true">♥</i></div>`;
  if (message) d.querySelector('.dog-say').textContent = message;
  document.body.appendChild(d);
  requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => d.querySelector('.dgf.ritsu')?.classList.add('pet'), 700);
  setTimeout(() => d.querySelector('.dgf.ren')?.classList.add('pet'), 1050);
  setTimeout(() => d.classList.remove('show'), message ? 3600 : 2200);
  setTimeout(() => d.remove(), message ? 4400 : 3000);
}

export function tantrum({ message = '', force = false } = {}) {
  if (fx() === 'off') return false;
  if (calm() || fx() === 'quiet') { if (message) { happyPop(message); return true; } return false; }
  if (!force && busy()) return false;
  document.querySelectorAll('.dog-walk').forEach(x => x.remove());
  const kind = Math.random() < 0.5 ? 'ren' : 'ritsu';
  const w = document.createElement('div');
  w.className = 'dog-walk dog-tantrum';
  w.setAttribute('role', 'status');
  const d = make(kind, kind === 'ren' ? 'レン' : 'リツ');
  d.classList.add('tt');
  // v1.59：もう1匹もついてきて、となりで「またやってる」と見守る（なでられる）
  const pk = kind === 'ren' ? 'ritsu' : 'ren', pal = make(pk, pk === 'ren' ? 'レン' : 'リツ');
  w.append(pal, d);
  if (message) { const p = document.createElement('p'); p.className = 'dog-say walk-say'; p.textContent = message; w.append(p); }
  document.body.appendChild(w);
  const Wd = innerWidth, stop = Math.max(10, Math.min(Wd * 0.5 - 60, Wd - 200));
  const walkIn = 1900, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const mv = d.animate([{ transform: 'translateX(-150px)' }, { transform: `translateX(${stop}px)` }], { duration: walkIn, easing: 'cubic-bezier(.3,.4,.5,1)', fill: 'forwards' });
  const pStop = Math.max(-40, stop - 150);
  const pm = pal.animate([{ transform: 'translateX(-300px)' }, { transform: `translateX(${pStop}px)` }], { duration: walkIn + 500, easing: 'cubic-bezier(.3,.4,.5,1)', fill: 'forwards' });
  pm.finished.then(() => { pal.classList.add('wait'); later(300, () => pal.classList.add('look')); }).catch(() => {});
  pal.addEventListener('pointerdown', e => { e.preventDefault(); if (pal.classList.contains('pet')) return; pets++; pal.classList.add('look', 'pet'); feel('pet'); if (pets % 5 === 0) hearts(pal); later(1300, () => pal.classList.remove('pet')); });
  let phase = 'in';
  const leave = () => {
    phase = 'out';
    d.classList.remove('wait', 'look', 'pet', 'shake');
    pal.classList.remove('wait', 'look', 'pet');
    pal.animate([{ transform: `translateX(${pStop}px)` }, { transform: `translateX(${Wd + 40}px)` }], { duration: Math.max(1700, (Wd - pStop) * 4.4), delay: 250, easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
    const run = d.animate([{ transform: `translateX(${stop}px)` }, { transform: `translateX(${Wd + 40}px)` }], { duration: Math.max(1500, (Wd - stop) * 4.2), easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
    run.finished.then(() => w.remove()).catch(() => w.remove());
  };
  const getUp = () => {
    if (phase !== 'flop') return;
    phase = 'up';
    d.classList.remove('flop', 'wiggle', 'pet');
    d.classList.add('wait', 'unflop');
    later(420, () => { d.classList.remove('unflop'); d.classList.add('shake', 'look'); });
    later(1050, leave);
  };
  mv.finished.then(() => {   // 着いたら、ころん（とちゅうでなでられて止まっても、着いてから）
    if (phase !== 'in') return;
    phase = 'flop'; d.classList.add('wait', 'flop'); w.querySelector('.walk-say')?.classList.add('on');
    later(420, () => { if (phase === 'flop' && !d.classList.contains('pet')) d.classList.add('wiggle'); });
    later(420 + 2800, () => { if (!d.classList.contains('pet')) getUp(); });
  }).catch(() => {});
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (d.classList.contains('pet')) return;
    pets++;
    if (phase === 'flop') {   // おなかをなでる：じたばたが止まって、目を細める
      d.classList.remove('wiggle'); d.classList.add('pet', 'joy'); feel('pet');
      later(1500, () => { d.classList.remove('pet'); getUp(); });
    } else if (phase === 'in' || phase === 'out') {
      const a = d.getAnimations().filter(x => x.effect?.target === d);
      a.forEach(x => x.pause());
      d.classList.add('look', 'pet'); feel('pet');
      later(1300, () => { d.classList.remove('look', 'pet'); a.forEach(x => x.play()); });
    }
  });
  setTimeout(() => { timers.forEach(clearTimeout); w.remove(); }, 14000);
  return true;
}

export function maybeWander() {
  if (calm() || fx() !== 'full') return;
  const today = new Date().toDateString();
  let st = {}; try { st = JSON.parse(localStorage.getItem('tomoriWalk') || '{}'); } catch {}
  if (st.day !== today) st = { day: today, n: 0, at: 0, last: st.at || 0 };
  const now = Date.now();
  const longAway = st.n === 0 && st.last && now - st.last > 2 * 86400000; // 2日ぶり以上
  if (st.n >= 3 || now - st.at < 15 * 60000) return;
  if (!longAway && Math.random() > 0.22) return;
  setTimeout(() => { if (!/^#(desk|rooms|room\/growth)?$/.test(location.hash)) return; /* 1.4秒のあいだに論文・査読へ移ったら出ない */ if ((Math.random() < 0.25 ? tantrum : walkBy)()) { st.n++; st.at = Date.now(); localStorage.setItem('tomoriWalk', JSON.stringify(st)); } }, 1400);
}
