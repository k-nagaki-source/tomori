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

// 確かめの窓（confirm の代わり）。はい→true、やめる・窓の外・下へなでる→false
export function sheetConfirm(message, { title = '確かめ', ok = 'はい', cancel = 'やめる' } = {}) {
  return new Promise(res => {
    let v = false;
    const html = `<p class="sheet-msg">${esc(message).replace(/\n/g, '<br>')}</p><div class="sheet-btns"><button type="button" class="ghost" data-v="0">${esc(cancel)}</button><button type="button" class="primary" data-v="1">${esc(ok)}</button></div>`;
    const s = openSheet({ title, html, label: title, onClose: () => res(v) });
    s.body.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { v = b.dataset.v === '1'; s.close(); });
    s.body.querySelector('[data-v="1"]').focus();
  });
}
// お知らせの窓（alert の代わり）。閉じたら終わる
export function sheetAlert(message, { title = 'お知らせ', ok = 'わかりました', face = '' } = {}) {
  return new Promise(res => {
    // こまったとき・うまくいったときで、トモリの顔を変える（言葉から見分ける）
    const f = face || (/つまず|できません|止めました|ちがう|失敗|読めません|空です|残っています/.test(message) ? 'worry' : /ました$|ました。|しました/.test(message) ? 'smile' : 'tilt');
    const html = `<img class="sheet-face" src="img/face-${f}.png" width="56" height="56" alt=""><p class="sheet-msg">${esc(message).replace(/\n/g, '<br>')}</p><div class="sheet-btns"><button type="button" class="primary" data-ok>${esc(ok)}</button></div>`;
    const s = openSheet({ title, html, label: title, onClose: () => res() });
    s.body.querySelector('[data-ok]').onclick = s.close;
    s.body.querySelector('[data-ok]').focus();
  });
}
