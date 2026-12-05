// 下からスーッと出る窓（ボトムシート）。PCでは画面の下の真ん中に浮かぶ。
// 閉じ方：下へなでる・窓の外を押す・×・Escキー。画面を移ると、route0 が開いている窓を片づける。
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function openSheet({ title = '', html = '', label = '', onClose = null } = {}) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.setAttribute('aria-label', label || title || '窓');
  d.innerHTML = `<div class="sheet-grab" aria-hidden="true"></div><div class="sheet-hd"><h3>${esc(title)}</h3><button type="button" class="sheet-x" aria-label="閉じる">×</button></div><div class="sheet-bd">${html}</div>`;
  document.body.append(d);
  d.showModal();
  let done = false;
  const close = () => {
    if (done) return; done = true;
    try { onClose?.(d); } catch {}
    d.classList.add('closing');
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.fx === 'off';
    setTimeout(() => { try { d.close(); } catch {} d.remove(); }, quick ? 0 : 220);
  };
  d.querySelector('.sheet-x').onclick = close;
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.addEventListener('click', e => { if (e.target === d) close(); }); // 窓の外（うす暗いところ）を押したら閉じる
  // 下へなでて閉じる（つまみと見出しのところで）
  let y0 = null;
  const grip = e => e.target.closest('.sheet-grab, .sheet-hd');
  d.addEventListener('pointerdown', e => { if (grip(e)) y0 = e.clientY; });
  d.addEventListener('pointermove', e => { if (y0 != null) { const dy = Math.max(0, e.clientY - y0); d.style.transform = dy ? `translateY(${dy}px)` : ''; } });
  d.addEventListener('pointerup', e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; d.style.transform = ''; if (dy > 70) close(); });
  d.addEventListener('pointercancel', () => { y0 = null; d.style.transform = ''; });
  return { el: d, body: d.querySelector('.sheet-bd'), close };
}
