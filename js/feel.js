// 小さな音と振動（v1.52e）。設定でオン・オフ（はじめは両方オフ）。音は端末の中で作る小さな電子音で、ファイルも通信も使わない。
// 振動は Android など対応している端末だけ（iPhone・iPad の Safari は振動の仕組みがないので、鳴らずに何も起きない）。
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

export function feel(kind = 'tap') {
  if ((window.__TOMORI_FX || 'full') === 'off') return;
  if (st.sound && SOUNDS[kind]) tone(SOUNDS[kind]);
  if (st.buzz && navigator.vibrate) try { navigator.vibrate(BUZZ[kind] || 6); } catch {}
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
