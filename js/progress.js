import { setMood } from './owl.js';
// AIを待つあいだの「いま何件め」。止まって見えないよう、件数と細い棒で知らせる（数字は本当に進んだぶんだけ）
let el = null, prevMood = null;
export function progressStart(total, label = 'トモリが読んでいます') {
  progressEnd();
  el = document.createElement('div');
  el.className = 'ai-progress'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<span class="ap-dot" aria-hidden="true"></span><span class="ap-t"></span><span class="ap-bar" aria-hidden="true"><i></i></span>`;
  document.body.append(el);
  const o = document.querySelector('#brand-owl .owl'); prevMood = o?.className.match(/mood-(\w+)/)?.[1] || 'logo'; setMood(o, 'tilt'); // 待つあいだは、首をかしげて読んでいる顔
  const step = (i, sub = '') => {
    if (!el) return;
    el.querySelector('.ap-t').textContent = total > 1 ? `${label}（${i}/${total}）${sub}` : `${label}…${sub}`;
    el.querySelector('.ap-bar i').style.width = `${Math.round(((i - 1) / total) * 100)}%`;
  };
  step(1);
  return { step, end: progressEnd };
}
export function progressEnd() { if (el) { el.remove(); el = null; if (prevMood) setMood(document.querySelector('#brand-owl .owl'), prevMood); prevMood = null; } }
