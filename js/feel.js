// 小さな音と振動（v1.52e）。設定でオン・オフ（はじめは両方オフ）。音は端末の中で作る小さな電子音で、ファイルも通信も使わない。
// 振動は Android ではふつうに、iPhone・iPad では下の「コツン」で（効くかは iOS の版しだい）。
let st = { sound: false, buzz: false }, ac = null;
export const feelState = () => ({ ...st });
export function setFeel(next) { st = { ...st, ...next }; }

function tone(seq) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    let t = ac.currentTime + 0.005;
    for (const [f1, f2, dur, vol = 0.035] of seq) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.85;
    }
  } catch {}
}
const SOUNDS = {
  tap: [[1250, 1650, 0.045, 0.028]],                                   // ピコッ
  done: [[880, 900, 0.09], [1175, 1200, 0.09], [1568, 1600, 0.16]],    // ポロン（できた）
  pet: [[700, 950, 0.07, 0.03], [950, 760, 0.09, 0.025]],              // ぷにっ（なでた）
  undo: [[1400, 1000, 0.07, 0.025]],                                   // ひゅっ（戻した）
};
const BUZZ = { tap: 6, done: [10, 50, 14], pet: [8, 30, 8], undo: 10 };

// iPhone・iPad（v1.53）：Safari には振動の仕組みがない。かわりに、Safari の「スイッチ」の部品が切りかわるときの小さな「コツン」を借りる。
// iOS 17.4〜26.4 で効いたと報告がある方法。iOS 26.5 で止められたという報告もあり、マユさんの iPhone で効くかは未確認（実機で試すまで分からない）。
// 効かない端末では、何も起きないだけ（こわれない）。押した指の動きの中でしか鳴らない。
let tick = null;
function iosTick(times = 1) {
  try {
    if (!tick) {
      tick = document.createElement('label');
      tick.setAttribute('aria-hidden', 'true');
      tick.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      tick.appendChild(i); document.body.appendChild(tick);
    }
    tick.click();
    for (let n = 1; n < times; n++) setTimeout(() => tick.click(), n * 70);
  } catch {}
}
const IOS_TIMES = { tap: 1, done: 2, pet: 2, undo: 1 };

export function feel(kind = 'tap') {
  if ((window.__TOMORI_FX || 'full') === 'off') return;
  if (st.sound && SOUNDS[kind]) tone(SOUNDS[kind]);
  if (!st.buzz) return;
  if (navigator.vibrate) { try { navigator.vibrate(BUZZ[kind] || 6); } catch {} }
  else iosTick(IOS_TIMES[kind] || 1);
}

// ボタン・タブを押したら、ピコッ（文字を打つ欄や、長い作業のボタンでは鳴らさない）
export function watchTaps(root = document) {
  root.addEventListener('click', e => {
    if (!st.sound && !st.buzz) return;
    const b = e.target.closest?.('button, .tab, .nav a, [role=tab], summary, .filebtn');
    if (!b || b.disabled || b.closest('.opening')) return;
    feel('tap');
  }, true);
}
