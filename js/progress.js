// AIを待つあいだの「いま何件め」。止まって見えないよう、件数と細い棒で知らせる（数字は本当に進んだぶんだけ）
let el = null;
export function progressStart(total, label = 'トモリが読んでいます') {
  progressEnd();
  el = document.createElement('div');
  el.className = 'ai-progress'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<span class="ap-dot" aria-hidden="true"></span><span class="ap-t"></span><span class="ap-bar" aria-hidden="true"><i></i></span>`;
  document.body.append(el);
  const step = (i, sub = '') => {
    if (!el) return;
    el.querySelector('.ap-t').textContent = total > 1 ? `${label}（${i}/${total}）${sub}` : `${label}…${sub}`;
    el.querySelector('.ap-bar i').style.width = `${Math.round(((i - 1) / total) * 100)}%`;
  };
  step(1);
  return { step, end: progressEnd };
}
export function progressEnd() { if (el) { el.remove(); el = null; } }
