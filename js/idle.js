// 席を離れたら、画面を隠す（v1.55）。研究室で学生の論文やカルテが、ほかの人の目にふれないように。
// ・しばらく何もさわらないと、生成りの幕を下ろす。どこかを押せば、すぐ戻る（合言葉はいらない。のぞき見よけ）。
// ・時間は設定で選べる（3・5・10・30分・使わない）。はじめは5分。
// ・動画（手紙）やラジオを流しているあいだは、下ろさない。
import { owlSVG } from './owl.js';
import * as db from './store.js';

let min = 5, timer = 0, veil = null;
const busy = () => !!document.querySelector('dialog.letter[open], .opening, video.sumi-fx') || [...document.querySelectorAll('video')].some(v => !v.paused) || (window.speechSynthesis?.speaking);

function arm() {
  clearTimeout(timer);
  if (!min || veil) return;
  timer = setTimeout(() => { if (busy()) arm(); else show(); }, min * 60000);
}

export function show() {
  if (veil) return;
  veil = document.createElement('dialog');
  veil.className = 'idle-veil';
  veil.setAttribute('aria-label', '画面を隠しています');
  veil.innerHTML = `<div class="iv-in">${owlSVG({ size: 96, mood: 'sleepy' })}<p>画面を隠しています</p><small>どこかを押すと、もとの画面に戻ります</small></div>`;
  document.body.appendChild(veil);
  try { veil.showModal(); } catch { veil.setAttribute('open', ''); }
  const back = e => { e?.preventDefault?.(); hide(); };
  veil.addEventListener('pointerdown', back);
  veil.addEventListener('keydown', back);
  veil.addEventListener('cancel', back);
}

function hide() {
  if (!veil) return;
  const v = veil; veil = null;
  v.classList.add('bye');
  setTimeout(() => { try { v.close(); } catch {} v.remove(); }, 260);
  arm();
}

export async function startIdle() {
  min = await db.getKV('idleMin', 5);
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(t => addEventListener(t, () => { if (!veil) arm(); }, { passive: true, capture: true }));
  // ほかのアプリに切りかえて、決めた時間より長く離れていたら、戻ったときに幕を下ろしておく
  let away = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) away = Date.now(); else if (min && away && Date.now() - away >= min * 60000 && !busy()) show(); else arm(); });
  arm();
}

export async function setIdle(m) { min = +m || 0; await db.setKV('idleMin', min); arm(); }
