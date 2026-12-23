// メモ帳（v1.65）：思いついたこと・会議のことを、声・写真・文字で、すぐ残す。
// ・録音と写真は、この端末の中の別の置き場（IndexedDB 'tomori-media'）にだけ置く。どこにも送らない。控えのファイルにも入らない（重いので）。
// ・文字（メモの本文・学生のひもづけ）は KV 'memos' に置く。こちらはいつもの控えに入る。
// ・声を文字にするのは、端末の中で聞き取れるときだけ（voice.js の決まりと同じ）。iPhoneのSafariは録音だけ。
// ・会議では、ほかの方の声が入る。録る前に「録音します」と伝えることを、毎回画面に出す。
import * as db from './store.js';
import { unmask } from './anon.js';
import { sheetConfirm, sheetAlert } from './sheet.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KINDS = { idea: '💡 ひらめき', meet: '🗣 会議', note: '✍ 手書き' };

// ---- 録音・写真の置き場 ----
let mdb = null;
const media = () => mdb || (mdb = new Promise((res, rej) => { const r = indexedDB.open('tomori-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('m', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const mtx = async (mode, fn) => { const d = await media(); return new Promise((res, rej) => { const t = d.transaction('m', mode), q = fn(t.objectStore('m')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
export const putMedia = (id, blob) => mtx('readwrite', s => s.put({ id, blob }));
export const getMedia = async id => (await mtx('readonly', s => s.get(id)))?.blob || null;
export const delMedia = id => mtx('readwrite', s => s.delete(id));

export async function memos() { return db.getKV('memos', []); }
async function saveMemos(list) { await db.setKV('memos', list); }
export async function addMemo(m) { const list = await memos(); const x = { id: db.uid(), at: new Date().toISOString(), text: '', kind: 'idea', alias: '', ...m }; list.unshift(x); await saveMemos(list); return x; }
export async function removeMemosOf(alias) { const list = await memos(), gone = list.filter(m => m.alias === alias); for (const m of gone) if (m.media) await delMedia(m.media).catch(() => {}); await saveMemos(list.filter(m => m.alias !== alias)); return gone.length; }

// 写真を軽くする（長い辺1600px・JPEG）
async function shrink(file) {
  const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  const s = Math.min(1, 1600 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
  cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(img.src);
  return new Promise(res => cv.toBlob(b => res(b || file), 'image/jpeg', .85));
}

export async function renderMemo(el) {
  const book = await db.getKV('nameBook', { entries: [] });
  const show = t => unmask(t || '', book);
  const aliases = [...new Set((await db.all('papers')).map(p => p.alias).filter(a => a && !/未登録/.test(a)))];
  const { voiceStatus, listen } = await import('./voice.js');
  const vs = await voiceStatus();
  const st = { kind: 'idea', alias: '', q: '', f: '' };
  let rec = null, stopListen = null, urls = [];

  el.innerHTML = `
    <p class="note">思いついたことを、その場で残す帳面です。録音と写真はこの端末の中にだけ置き、どこにも送りません。</p>
    <div class="card memo-cap">
      <div class="memo-kinds" role="radiogroup" aria-label="メモの種類">${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="chip ${k === 'idea' ? 'on' : ''}" data-mk="${k}" role="radio" aria-checked="${k === 'idea'}">${v}</button>`).join('')}</div>
      <label class="small">学生にひもづける <select id="mm-alias"><option value="">（なし）</option>${aliases.map(a => `<option value="${esc(a)}">${esc(show(a))}</option>`).join('')}</select></label>
      <p class="memo-consent" id="mm-consent" hidden>🗣 ほかの方の声を録るときは、はじめに「メモのために録音します」と伝えてください。録音は、この端末の中にだけ残ります。</p>
      <textarea id="mm-text" rows="3" placeholder="ひとこと（声や写真だけでもかまいません）"></textarea>
      <div class="memo-btns">
        <button type="button" class="primary" id="mm-rec">🎙 録音する</button>
        <label class="ghost memo-photo"><input type="file" id="mm-photo" accept="image/*" capture="environment" hidden>📷 写真で残す</label>
        <button type="button" class="ghost" id="mm-save">✏ 文字で残す</button>
      </div>
      ${vs.ok ? '<label class="row small"><input type="checkbox" id="mm-live" checked> 録音しながら文字にする（端末の中だけで聞き取ります）</label>' : `<p class="note small">この端末では、声を文字にする機能はお休みです（${esc(vs.why)}）。録音はそのまま残せます。</p>`}
      <p class="note" id="mm-st" role="status"></p>
    </div>
    <div class="memo-tools"><input type="search" id="mm-q" placeholder="メモを探す（言葉・学生の名前）" aria-label="メモを探す">
      <select id="mm-f" aria-label="学生でしぼる"><option value="">ぜんぶ</option>${aliases.map(a => `<option value="${esc(a)}">${esc(show(a))}</option>`).join('')}</select></div>
    <ul class="memo-list" id="mm-list"></ul>
    <p class="note">文字のメモは、いつもの控えに入ります。録音と写真は重いので、この端末の中だけに置きます（端末を替えるときは、残したいものを文字にしておくと安心です）。</p>`;

  const stEl = $('#mm-st', el);
  const kindBtns = el.querySelectorAll('[data-mk]');
  kindBtns.forEach(b => b.onclick = () => { st.kind = b.dataset.mk; kindBtns.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); $('#mm-consent', el).hidden = st.kind !== 'meet'; });
  $('#mm-alias', el).onchange = e => st.alias = e.target.value;
  const take = () => { const t = $('#mm-text', el).value.trim(); $('#mm-text', el).value = ''; return t; };

  $('#mm-save', el).onclick = async () => { const t = take(); if (!t) { stEl.textContent = 'ひとことを書いてから押してください'; return; } await addMemo({ text: t, kind: st.kind, alias: st.alias }); stEl.textContent = '残しました'; draw(); };

  $('#mm-photo', el).onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const id = db.uid(); await putMedia(id, await shrink(f));
    await addMemo({ text: take(), kind: st.kind === 'idea' ? 'note' : st.kind, alias: st.alias, media: id, mtype: 'photo' });
    stEl.textContent = '写真を残しました。「文字にしてみる」で、読めた分だけ文字にできます'; draw();
  };

  $('#mm-rec', el).onclick = async () => {
    const btn = $('#mm-rec', el);
    if (rec) { rec.stop(); return; }
    if (st.kind === 'meet' && !await sheetConfirm('ほかの方の声が入ります。はじめに「メモのために録音します」と伝えましたか。\n録音は、この端末の中にだけ残ります。', { title: '🗣 会議を録音する', ok: '伝えた・録音する', cancel: 'まだ' })) return;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (er) { sheetAlert('マイクが使えませんでした。ブラウザの設定で、このアプリにマイクを許可してください。（' + (er.name || er.message) + '）'); return; }
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
    const chunks = [], t0 = Date.now(), ta = $('#mm-text', el);
    rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); stEl.textContent = `● 録音中 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}（もう一度押すと止まります）`; }, 500);
    if ($('#mm-live', el)?.checked) { try { stopListen = listen(ta, () => {}); } catch { stopListen = null; } }
    rec.onstop = async () => {
      clearInterval(tick); stream.getTracks().forEach(t => t.stop()); stopListen?.(); stopListen = null;
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }); rec = null;
      btn.textContent = '🎙 録音する'; btn.classList.remove('rec-on');
      const id = db.uid(); await putMedia(id, blob);
      await addMemo({ text: take(), kind: st.kind, alias: st.alias, media: id, mtype: 'audio', sec: Math.round((Date.now() - t0) / 1000) });
      stEl.textContent = '録音を残しました'; draw();
    };
    rec.start(1000); btn.textContent = '■ 止めて残す'; btn.classList.add('rec-on');
  };

  $('#mm-q', el).oninput = e => { st.q = e.target.value.trim(); draw(); };
  $('#mm-f', el).onchange = e => { st.f = e.target.value; draw(); };

  async function draw() {
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    const list = (await memos()).filter(m => (!st.f || m.alias === st.f) && (!st.q || (show(m.text) + ' ' + show(m.alias)).includes(st.q)));
    const ul = $('#mm-list', el);
    ul.innerHTML = list.length ? list.map(m => `<li class="card memo-item" data-id="${m.id}">
      <div class="memo-meta"><span class="memo-kind">${KINDS[m.kind] || ''}</span>${m.alias ? `<span class="memo-who">${esc(show(m.alias))}</span>` : ''}<time>${new Date(m.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></div>
      ${m.mtype === 'audio' ? `<audio controls preload="none" data-m="${m.media}"></audio>${m.sec ? `<small class="note">${Math.floor(m.sec / 60)}分${m.sec % 60}秒</small>` : ''}` : ''}
      ${m.mtype === 'photo' ? `<img class="memo-img" alt="写真のメモ" data-m="${m.media}">` : ''}
      <textarea class="memo-text" rows="${Math.min(8, Math.max(2, (m.text || '').split('\n').length))}" aria-label="メモの文字">${esc(show(m.text))}</textarea>
      <div class="row memo-acts">${m.mtype === 'photo' ? '<button type="button" class="ghost small" data-ocr>文字にしてみる</button>' : ''}<button type="button" class="ghost small" data-del>消す</button></div></li>`).join('')
      : `<li class="note">${st.q || st.f ? '見つかりませんでした' : 'まだメモはありません。上のボタンで、思いついたことを残してみてください。'}</li>`;
    for (const x of ul.querySelectorAll('[data-m]')) { const b = await getMedia(x.dataset.m).catch(() => null); if (b) { const u = URL.createObjectURL(b); urls.push(u); x.src = u; } else if (x.tagName === 'IMG') x.alt = '写真が見つかりません（別の端末で書いたメモかもしれません）'; }
    ul.querySelectorAll('.memo-item').forEach(li => {
      const id = li.dataset.id;
      li.querySelector('.memo-text').onchange = async e => { const all = await memos(), m = all.find(x => x.id === id); if (!m) return; m.text = e.target.value; m.up = new Date().toISOString(); await saveMemos(all); stEl.textContent = '直しました'; };
      li.querySelector('[data-del]').onclick = async () => { if (!await sheetConfirm('このメモを消します。録音・写真も消えて、元に戻せません。', { title: 'メモを消す', ok: '消す', cancel: 'やめる' })) return; const all = await memos(), m = all.find(x => x.id === id); if (m?.media) await delMedia(m.media).catch(() => {}); await saveMemos(all.filter(x => x.id !== id)); draw(); };
      const oc = li.querySelector('[data-ocr]');
      if (oc) oc.onclick = async () => {
        if (oc.disabled) return; oc.disabled = true; oc.textContent = '読んでいます…';
        try { const all = await memos(), m = all.find(x => x.id === id), b = await getMedia(m.media); const O = await import('./ocr.js'); const [r] = await O.readPages([new File([b], 'memo.jpg', { type: b.type })]);
          m.text = (m.text ? m.text + '\n' : '') + r.text; await saveMemos(all); draw();
          stEl.textContent = r.conf < 70 ? '読めた分だけ文字にしました。手書きは読み違いが多いので、写真と見くらべて直してください' : '文字にしました';
        } catch (e) { sheetAlert('文字にできませんでした：' + (e.message || e)); oc.disabled = false; oc.textContent = '文字にしてみる'; }
      };
    });
  }
  draw();
}
