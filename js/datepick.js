// 日付はぜんぶカレンダーから選ぶ（手で打たない）
// ・日付の欄をさわると、すぐカレンダーが開く。キーで打つことはできない（Tabで移るのはOK）。
// ・よく使う日は「今日／1週間後／2週間後／1か月後」のボタンで一押し。
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // 端末の日付（世界標準時にしない）
export const jpDate = s => { if (!s) return ''; const d = new Date(s + 'T00:00'); return `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`; };

document.addEventListener('click', e => {
  const el = e.target.closest?.('input[type=date]');
  if (el && el.showPicker) { try { el.showPicker(); } catch {} }
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if (el?.matches?.('input[type=date]') && !['Tab', 'Escape'].includes(e.key)) {
    e.preventDefault();
    if (['Enter', ' ', 'ArrowDown'].includes(e.key) && el.showPicker) try { el.showPicker(); } catch {}
  }
}, true);

// 見た目は「📅 日付を選ぶ」のボタン。中に本物の日付の欄が透明で重なっていて、押すとカレンダーが開く。
export const datePill = (id, value = '', attrs = '') => `<label class="datepill"><span class="jp" data-for="${id}">${value ? '📅 ' + jpDate(value) : '📅 日付を選ぶ'}</span><input type="date" id="${id}" value="${value}" ${attrs} aria-label="日付をカレンダーで選ぶ"></label>`;
// カレンダーの欄＋早押しボタン。返すのはHTML。あとで wireQuick(root) をよぶ。
export function dateField(id, value = '', quick = true) {
  return `<span class="datefield">${datePill(id, value)}
    ${quick ? `<span class="quick">${[['今日', 0], ['1週間後', 7], ['2週間後', 14], ['1か月後', 'm']].map(([l, n]) => `<button type="button" class="ghost small" data-q="${id}" data-n="${n}">${l}</button>`).join('')}</span>` : ''}</span>`;
}
export function wireQuick(root) {
  root.querySelectorAll('input[type=date]').forEach(i => i.addEventListener('change', () => { const j = root.querySelector(`.jp[data-for="${i.id}"]`); if (j) j.textContent = i.value ? '📅 ' + jpDate(i.value) : '📅 日付を選ぶ'; }));
  root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    const d = new Date(); if (b.dataset.n === 'm') d.setMonth(d.getMonth() + 1); else d.setDate(d.getDate() + +b.dataset.n);
    const i = root.querySelector('#' + b.dataset.q); i.value = ymd(d); i.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
