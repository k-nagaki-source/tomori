// ビデオレターと、「済」にしたときの動画の演出。
// ・ビデオレターの動画は、アプリの中にも公開の場所にも置かない。使う人が自分のGoogleドライブに置き、設定にリンクを入れる。
// ・リンクが入っていないあいだは何も流さない。例外は、作り手のPCの中（localhost）でのテストだけ：media-local/ の動画を流す
//   （media-local/ は .gitignore で保存・公開の対象から外してある）。
// ・どちらの動画も、外へ何かを送ることはない（ドライブの動画は、ドライブのプレビューをそのまま表示するだけ）。
import { sheetAlert, sheetConfirm, openSheet } from './sheet.js';
import * as db from './store.js';
import { flyIn, fx } from './owl.js';
import { LETTER } from './config.js';

const LOCAL_TEST = 'media-local/tomori_video_letter_app.mp4';
const LOCAL_POSTER = 'media-local/tomori_video_letter_poster.jpg';
const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function driveId(u) {
  if (!/^https:\/\/(drive|docs)\.google\.com\//.test(u || '')) return null;
  const m = u.match(/\/d\/([\w-]{10,})/) || u.match(/[?&]id=([\w-]{10,})/);
  return m ? m[1] : null;
}

export async function letterInfo() {
  const url = (await db.getKV('letterUrl', '')) || (LETTER?.id ? `https://drive.google.com/file/d/${LETTER.id}/view` : ''); // 端末にリンクがなければ、はじめから入っている手紙（v2.0）
  let local = false;
  if (!driveId(url) && isLocal()) { try { local = (await fetch(LOCAL_TEST, { method: 'HEAD' })).ok; } catch { local = false; } }
  return { url, id: driveId(url), title: (await db.getKV('letterTitle', '')) || LETTER?.title || '', local, seen: await db.getKV('letterSeen', false) };
}

// 手紙のリンクから、ドライブの動画の番号を取り出す（Tomoriのリンクの ?letter=… でも、ドライブのリンクでも）
export function letterIdFrom(text) {
  const t = String(text || '').trim();
  const q = t.match(/[?&]letter=([\w-]{20,80})/); if (q) return q[1];
  return driveId(t.match(/https:\/\/(drive|docs)\.google\.com\/\S+/)?.[0] || '');
}

// リンクがまだ入っていない端末（たとえば、ホーム画面に置いたTomori）：LINEなどで届いたリンクを貼るだけで入る（v1.67）
function askLetterLink() {
  return new Promise(res => {
    const canRead = !!navigator.clipboard?.readText;
    const s = openSheet({ title: '💌 手紙', html: `<p class="sheet-msg">この端末のTomoriには、手紙のリンクがまだ入っていません。届いたTomoriのリンク（または、ドライブの動画のリンク）をコピーして、下に貼ってください。</p>
      <label>リンク<input id="lt-url" inputmode="url" autocomplete="off" placeholder="https://…?letter=… または https://drive.google.com/…"></label>
      <p class="note" id="lt-note">LINEなら、リンクを長押し →「コピー」。動画はアプリの中には置かず、Googleドライブから読み込みます。</p>
      <div class="sheet-btns">${canRead ? '<button type="button" class="ghost" id="lt-paste">コピーしたものを貼る</button>' : ''}<button type="button" class="primary" id="lt-go">手紙を見る</button></div>`, onClose: () => res(false) });
    const inp = s.body.querySelector('#lt-url'), note = s.body.querySelector('#lt-note');
    s.body.querySelector('#lt-paste')?.addEventListener('click', async () => { try { inp.value = await navigator.clipboard.readText(); } catch { note.textContent = '貼りつけられませんでした。欄を長押しして「ペースト」を選んでください。'; } });
    s.body.querySelector('#lt-go').onclick = async () => {
      const id = letterIdFrom(inp.value);
      if (!id) { note.textContent = 'リンクの形が読めませんでした。届いたリンクを、そのまま全部貼ってください。'; return; }
      await db.setKV('letterUrl', `https://drive.google.com/file/d/${id}/view`);
      if (!(await db.getKV('letterTitle', ''))) await db.setKV('letterTitle', '手紙');
      s.close(); setTimeout(() => openLetter(), 350);
    };
    setTimeout(() => inp.focus(), 300);
  });
}

export async function openLetter() {
  const i = await letterInfo();
  if (!i.id && !i.local) return askLetterLink();
  document.querySelectorAll('dialog.letter').forEach(x => x.remove());
  const d = document.createElement('dialog');
  d.className = 'letter';
  d.innerHTML = `<h3>💌 ${esc(i.title || '手紙')}</h3>
    <div class="letter-body">${i.id
      ? `<iframe src="https://drive.google.com/file/d/${i.id}/preview" allow="autoplay; fullscreen" allowfullscreen title="ビデオレター"></iframe>`
      : `<video src="${LOCAL_TEST}" poster="${LOCAL_POSTER}" playsinline controls></video>`}</div>
    <p class="note">${i.id ? '動画のかわりに「ログイン」と出たときは、下の「Googleドライブで見る」を押してください（ブラウザが、アプリの中ではGoogleのログインを使わせないことがあるためです。共有されたGoogleアカウントで見られます）。' : 'このPCの中のテスト用の動画です（公開したアプリには入りません）。'}　音が出ます。</p>
    <div class="row end">${i.id ? `<a class="btn primary letter-drive" href="https://drive.google.com/file/d/${i.id}/view" target="_blank" rel="noopener">▶ Googleドライブで見る</a>` : ''}<button type="button" class="${i.id ? 'ghost' : 'primary'}" data-a="close">閉じる</button></div>`;
  document.body.appendChild(d); d.showModal();
  const close = async () => { d.querySelector('.letter-body').innerHTML = ''; d.close(); d.remove(); await db.setKV('letterSeen', true); };
  d.querySelector('[data-a=close]').onclick = close;
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  return true;
}

// 開いている手紙の窓が閉じるまで待つ（起動時の手紙のあと、灯がともる日へつなぐため）
export function letterClosed() {
  return new Promise(res => { const t = setInterval(() => { if (!document.querySelector('dialog.letter')) { clearInterval(t); res(); } }, 500); });
}

// はじめの設定が済んでいて、手紙が見られる状態で、まだ見ていなければ、1回だけ出す
export async function maybeShowLetterFirstTime() {
  const i = await letterInfo();
  if (i.seen || (!i.id && !i.local)) return false;
  return openLetter();
}

// 論文を「済」にしたとき：トモリの短い動画（3秒・音なし・顔や声は入っていない）
export function playSumiFx(message = '') {
  if (fx() === 'off') return;
  if (message) flyIn(message);
  if (fx() !== 'full' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.sumi-fx').forEach(x => x.remove());
  const v = document.createElement('video');
  v.className = 'sumi-fx'; v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('aria-hidden', 'true');
  v.innerHTML = '<source src="media/tomori_sumi.webm" type="video/webm"><source src="media/tomori_sumi.mp4" type="video/mp4">';
  document.body.appendChild(v);
  const bye = () => { v.classList.remove('show'); setTimeout(() => v.remove(), 700); };
  v.onended = () => setTimeout(bye, 600);
  v.onerror = bye;
  requestAnimationFrame(() => v.classList.add('show'));
  v.play().catch(bye);
  setTimeout(() => v.isConnected && bye(), 9000);
}
