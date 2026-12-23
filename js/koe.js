// 声の便り（v2.3）：気づいたことを、どの画面からも2手（⋯ → ひとこと残す）で書きとめ、先生がご自分で作り手に渡す。
// ・自動では送らない。便りの中身を見て、コピー・共有・保存を押したときだけ外に出る
// ・名前と番号は、箱に入れるときに伏せて置く（端末の外へ出す控えにも本名が残らない）。渡す直前にも、もう一度伏せる
// ・置き場は前からある 'wishes'。前の版で書いたものと、ヘルプの「気づいたことメモ」（KV helpNotes）も、ここに合わせる
import * as db from './store.js';
import { mask, unmask, guard, suspects } from './anon.js';
import { openSheet, sheetAlert } from './sheet.js';
import { flyIn } from './owl.js';
import { voiceStatus, listen } from './voice.js';
import { VERSION } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const KIND = { fix: '困った・直してほしい', add: 'こうなったらいいな', remove: '無くてもいい', good: 'よかった' };
const FELT = { fast: '速く済んだ', same: '同じくらい', slow: 'かえって時間がかかった' };
const nameBook = () => db.getKV('nameBook', { entries: [] });

// 伏せるための鍵：論文の鍵帳＋全部の授業の名簿。名簿の仮名は授業ごとに同じ番号が重なるので、番号をつけず「［受講生］」にそろえる
async function everyBook() {
  const nb = await nameBook(), roster = await db.getKV('classRoster', {}), have = new Set((nb.entries || []).map(e => e.real)), entries = [];
  for (const r of Object.values(roster)) for (const x of Object.values(r || {})) {
    if (x?.name && !have.has(x.name)) { have.add(x.name); entries.push({ real: x.name, alias: '［受講生］', kind: 'student' }); }
    const no = String(x?.no || ''); if (no.length >= 3 && !have.has(no)) { have.add(no); entries.push({ real: no, alias: '［番号］', kind: 'student' }); }
  }
  return { ...nb, entries: [...(nb.entries || []), ...entries] };
}

// いまいる画面の名前。論文の題名や学生の名前は入れない
async function placeName(h = location.hash || '#desk') {
  if (h.startsWith('#paper/')) return '論文の部屋';
  if (h.startsWith('#compare/')) return '稿くらべ';
  if (h.startsWith('#room/')) { const { ROOMS } = await import('./rooms.js'); return ROOMS.find(r => r.id === h.slice(6).split('/')[0])?.name || '道具'; }
  return { '#desk': '今日の机', '#review': '査読の部屋', '#rooms': '道具の一覧', '#grow': 'アプリを育てる', '#help': 'ヘルプ', '#backup': '控え・修理', '#settings': '設定' }[h] || '今日の机';
}

// 前の版で書いたものを、いまの形にそろえる（伏せて置き直す。ヘルプのメモは、声の便りの1件にする）
export async function tidyVoices() {
  const book = await everyBook();
  for (const w of await db.all('wishes')) { const t = mask(w.text, book); if (t !== w.text) await db.put('wishes', { ...w, text: t }); }
  const note = String(await db.getKV('helpNotes', '') || '').trim();
  if (note) {
    const text = mask(note, book);
    if (!(await db.all('wishes')).some(w => w.text === text)) await db.put('wishes', { id: db.uid(), at: new Date().toISOString(), kind: 'fix', text, place: 'ヘルプのメモ' });
    await db.setKV('helpNotes', ''); // 便りに入れ終えてから空にする
  }
}

// ひとこと残す窓
export async function openKoe({ onDone, text = '' } = {}) {
  const place = await placeName(), vs = await voiceStatus();
  let kind = 'fix', stop = null;
  const s = openSheet({ title: '💬 ひとこと残す', onClose: () => { stop?.(); }, html: `
    <div class="koe-kinds" role="group" aria-label="どんなこと">${Object.entries(KIND).map(([k, v]) => `<button type="button" class="ghost" data-k="${k}" aria-pressed="${k === kind}">${v}</button>`).join('')}</div>
    <textarea id="koe-text" rows="4" aria-label="気づいたこと" placeholder="例：戻るボタンが見つからなかった"></textarea>
    <p class="note">「${esc(place)}」で書いたことも、いっしょに残します。名前は伏せて、この端末の中だけに置きます。査読の原稿の中身は書かないでください。</p>
    <div class="row end">${vs.ok ? '<button type="button" class="ghost" id="koe-mic">🎙 声で</button>' : ''}<button type="button" class="primary" id="koe-put">残す</button></div>` });
  const ta = $('#koe-text', s.body);
  ta.value = text; ta.focus();
  s.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; s.body.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#koe-mic', s.body)?.addEventListener('click', () => { if (stop) { stop(); stop = null; } else stop = listen(ta, st => { if (st !== 'start') stop = null; }); });
  $('#koe-put', s.body).onclick = async () => {
    const t = ta.value.trim(); if (!t) { ta.focus(); return; }
    try { await db.put('wishes', { id: db.uid(), at: new Date().toISOString(), kind, text: mask(t, await everyBook()), place, ver: VERSION }); }
    catch (e) { sheetAlert('残せませんでした：' + e.message); return; } // 書いた文は窓に残っている
    s.close(); flyIn('残しました。「⋯ → アプリを育てる」から便りにできます'); onDone?.();
  };
}

// 便りの文（伏せた形）
async function letterText(list, book) {
  const papers = (await db.all('papers')).filter(p => !p.practice0 && !p.practice2); // 練習セットは数えない
  const felt = Object.entries(FELT).map(([k, l]) => [l, papers.filter(p => p.felt === k).length]), n = felt.reduce((a, [, c]) => a + c, 0);
  const saves = (await db.getKV('bookSaves', [])).length;
  const lines = ['# Tomori 声の便り', `${new Date().toLocaleDateString('ja-JP')}　いまの版 v${VERSION}`, ''];
  for (const [k, v] of Object.entries(KIND)) {
    const l = list.filter(w => w.kind === k);
    if (l.length) lines.push(`## ${v}`, ...l.map(w => `- ${w.text.replace(/\n+/g, '\n  ')}${w.place || w.ver ? `（${[w.place, w.ver && 'v' + w.ver].filter(Boolean).join('・')}）` : ''}`), '');
  }
  if (n || saves) lines.push('## 手ごたえ', ...(n ? [`- 論文1本ごとの答え：${felt.map(([l, c]) => `${l} ${c}`).join('、')}`] : []), ...(saves ? [`- 確かめ帳で、調べなおさずに済んだ文献：${saves}件`] : []), '');
  lines.push('（作り手へ：わからない点は推測で埋めず、質問してください。変更の前に控えをとってください）');
  return mask(lines.join('\n'), book);
}

// 便りを見て、自分で渡す窓
export async function openLetterOut({ onDone } = {}) {
  await tidyVoices();
  const book = await everyBook(), list = (await db.all('wishes')).filter(w => !w.sentAt).sort((a, b) => a.at.localeCompare(b.at));
  if (!list.length) { sheetAlert('まだ渡していないひとことはありません。「ひとこと残す」で書くと、便りにできます。', { face: 'tilt' }); return; }
  const s = openSheet({ title: '✉ 声の便り', html: `
    <p>これが、渡る中身のすべてです。直してから渡せます。</p>
    <textarea id="kl-text" rows="12" aria-label="便りの中身"></textarea>
    <div id="kl-sus"></div>
    <div class="row end"><button type="button" class="ghost" id="kl-save">ファイルで保存</button>${navigator.share ? '<button type="button" class="ghost" id="kl-share">共有する</button>' : ''}<button type="button" class="primary" id="kl-copy">コピー</button></div>
    <p class="note">Tomoriからは、どこにも自動で送りません。コピーして、LINEやメールに貼ってください。</p>
    <div id="kl-done" hidden><p class="note">渡し終えたら、印をつけておけます。次の便りには入りません。</p><div class="row end"><button type="button" class="ghost" id="kl-mark">渡した印をつける</button></div></div>` });
  const ta = $('#kl-text', s.body), sus = $('#kl-sus', s.body);
  ta.value = await letterText(list, book);
  // 鍵帳にない「名前かもしれない言葉」：先生が見て、押したら伏せる
  const paintSus = () => {
    const xs = suspects(ta.value, book);
    sus.innerHTML = xs.length ? `<p class="warn">名前かもしれない言葉があります。押すと伏せます。</p><div class="koe-sus">${xs.map((x, i) => ta.value.includes(x) ? `<button type="button" class="ghost small" data-s="${i}">${esc(x)} を伏せる</button>` : `<span class="note">${esc(x)}</span>`).join('')}</div>` : '';
    sus.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { ta.value = ta.value.split(xs[b.dataset.s]).join('［伏せました］'); paintSus(); });
  };
  paintSus(); ta.addEventListener('change', paintSus);
  // 渡す直前に、直した文ももう一度伏せる。それでも残っていたら渡さない
  const ready = () => { const t = mask(ta.value, book), left = guard(t, book); ta.value = t; paintSus(); if (left.length) { sheetAlert(`まだ名前か番号が残っているので、止めました：${left.join('、')}`); return null; } return t; };
  const gone = () => { $('#kl-done', s.body).hidden = false; };
  $('#kl-copy', s.body).onclick = async () => { const t = ready(); if (t == null) return; try { await navigator.clipboard.writeText(t); flyIn('便りをコピーしました'); gone(); } catch { ta.focus(); ta.select(); sheetAlert('自動でコピーできませんでした。選んである文を、そのままコピーしてください。'); gone(); } };
  $('#kl-share', s.body)?.addEventListener('click', async () => { const t = ready(); if (t == null) return; try { await navigator.share({ text: t }); gone(); } catch (e) { if (e.name !== 'AbortError') sheetAlert('共有できませんでした。「コピー」をお使いください。'); } });
  $('#kl-save', s.body).onclick = () => { const t = ready(); if (t == null) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/markdown' })); a.download = 'Tomori_声の便り.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); gone(); };
  $('#kl-mark', s.body).onclick = async () => { const at = new Date().toISOString(); for (const w of list) { const q = await db.get('wishes', w.id); if (q) await db.put('wishes', { ...q, sentAt: at }); } s.close(); flyIn('ありがとうございます。声が、次の版の灯になります'); onDone?.(); };
}

// 「アプリを育てる」の中の一覧
export async function voicesHtml() {
  const nb = await nameBook(), ws = (await db.all('wishes')).sort((a, b) => b.at.localeCompare(a.at)), left = ws.filter(w => !w.sentAt).length;
  return `<div class="card koe-card"><p>気づいたことを、ひとことずつ。たまったら1通の便りにして、ご自分で作り手に渡せます。</p>
    <div class="row end"><button type="button" id="koe-out" class="ghost" ${left ? '' : 'disabled'}>✉ 便りにする${left ? `（${left}件）` : ''}</button><button type="button" id="koe-new" class="primary">💬 ひとこと残す</button></div></div>
    ${ws.length ? `<ul class="wishes koe-list">${ws.map(w => `<li><small>${esc(KIND[w.kind] || '')}　${new Date(w.at).toLocaleDateString('ja-JP')}${w.place ? `　${esc(w.place)}` : ''}${w.sentAt ? '　✓ 渡しました' : ''}</small><br>${esc(unmask(w.text, nb)).replace(/\n/g, '<br>')} <button type="button" class="ghost small" data-del="${esc(w.id)}">取り消す</button></li>`).join('')}</ul>` : '<p class="note">まだありません。</p>'}`;
}
export function wireVoices(view, redraw) {
  $('#koe-new', view).onclick = () => openKoe({ onDone: redraw });
  $('#koe-out', view).onclick = () => openLetterOut({ onDone: redraw });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await db.del('wishes', b.dataset.del); redraw(); });
}
