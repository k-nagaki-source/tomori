// ビデオレターと、「済」にしたときの動画の演出。
// ・ビデオレターの動画は、アプリの中にも公開の場所にも置かない。使う人が自分のGoogleドライブに置き、設定にリンクを入れる。
// ・リンクが入っていないあいだは何も流さない。例外は、作り手のPCの中（localhost）でのテストだけ：media-local/ の動画を流す
//   （media-local/ は .gitignore で保存・公開の対象から外してある）。
// ・どちらの動画も、外へ何かを送ることはない（ドライブの動画は、ドライブのプレビューをそのまま表示するだけ）。
import { sheetAlert, sheetConfirm } from './sheet.js';
import * as db from './store.js';
import { flyIn, fx } from './owl.js';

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
  const url = await db.getKV('letterUrl', '');
  let local = false;
  if (!driveId(url) && isLocal()) { try { local = (await fetch(LOCAL_TEST, { method: 'HEAD' })).ok; } catch { local = false; } }
  return { url, id: driveId(url), title: await db.getKV('letterTitle', ''), local, seen: await db.getKV('letterSeen', false) };
}

export async function openLetter() {
  const i = await letterInfo();
  if (!i.id && !i.local) {
    const go = await sheetConfirm('手紙（ビデオレター）のリンクが、この端末にはまだ入っていません。動画はアプリの中には置かず、Googleドライブから読み込みます。「設定 → 💌 ビデオレター」に、ドライブの動画のリンクを貼ると、ここから見られます。', { title: '💌 手紙', ok: '設定を開く', cancel: 'あとで' });
    if (go) { location.hash = '#settings'; setTimeout(() => document.getElementById('s-letter-url')?.scrollIntoView({ block: 'center' }), 400); }
    return false;
  }
  document.querySelectorAll('dialog.letter').forEach(x => x.remove());
  const d = document.createElement('dialog');
  d.className = 'letter';
  d.innerHTML = `<h3>💌 ${esc(i.title || '手紙')}</h3>
    <div class="letter-body">${i.id
      ? `<iframe src="https://drive.google.com/file/d/${i.id}/preview" allow="autoplay; fullscreen" allowfullscreen title="ビデオレター"></iframe>`
      : `<video src="${LOCAL_TEST}" poster="${LOCAL_POSTER}" playsinline controls></video>`}</div>
    <p class="note">${i.id ? `動画が出ないときは、<a href="https://drive.google.com/file/d/${i.id}/view" target="_blank" rel="noopener">こちらからGoogleドライブで開けます</a>（共有されたGoogleアカウントでログインしてください）。` : 'このPCの中のテスト用の動画です（公開したアプリには入りません）。'}　音が出ます。</p>
    <div class="row end"><button type="button" class="primary" data-a="close">閉じる</button></div>`;
  document.body.appendChild(d); d.showModal();
  const close = async () => { d.querySelector('.letter-body').innerHTML = ''; d.close(); d.remove(); await db.setKV('letterSeen', true); };
  d.querySelector('[data-a=close]').onclick = close;
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  return true;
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
