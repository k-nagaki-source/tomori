// 灯がともる日（v2.0）：アプリとして置く案内・はじめる前の3つの約束・お試しの札が外れる日
// どれもサーバーを使わず、端末の中だけで動く。外へ送るものはない。
import * as db from './store.js';
import { openSheet } from './sheet.js';
import { flyIn, cheer } from './owl.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- いまの端末 ----------
export function isApp() { // ホーム画面・アプリとして開いているか
  return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
}
export function device() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'pc';
}

// Chrome・Edge は「入れますか」を1回だけ預けてくれる。押したときに使えるよう、とっておく
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => { deferred = null; flyIn('アプリとして置けました。これからは、アイコンから開いてください'); });

const STEPS = {
  ios: ['Safari で Tomori を開く（ほかのブラウザでは置けません）', '下の「共有」（□に↑）を押す。見えなければ「…」の中', '「ホーム画面に追加」を押し、右上の「追加」', 'これからは、ホーム画面のフクロウのアイコンから開く'],
  android: ['Chrome で Tomori を開く', '右上の「⋮」を押す', '「ホーム画面に追加」または「アプリをインストール」', 'これからは、ホーム画面のアイコンから開く'],
  pc: ['Edge か Chrome で Tomori を開く', 'アドレス欄の右の「アプリを入れる」印（□に↓）を押す。見えなければ「…」→「アプリ」→「このサイトをアプリとしてインストール」', '「インストール」を押す', 'これからは、デスクトップやタスクバーのアイコンから開く'],
};
const DEV_NAME = { ios: 'iPhone・iPad', android: 'Android', pc: 'パソコン' };

// ---------- アプリとして置く ----------
export function openInstallSheet() {
  const dev = device(), app = isApp();
  const steps = d => `<ol class="ak-steps">${STEPS[d].map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
  const other = Object.keys(STEPS).filter(d => d !== dev);
  const html = `${app
      ? '<p class="ak-ok">✓ いま、アプリとして開いています。このままで大丈夫です。</p>'
      : `<p class="sheet-msg">Tomori は、もうアプリです。ホーム画面に置いて、そこから開いてください。全画面で開き、通信がなくても開けます。${dev === 'ios' ? '<br><b>iPhone・iPad では、ホーム画面に置くとデータが消されにくくなります</b>（Safari だけで開いていると、しばらく使わない日が続いたときに中身が消されることがあります）。' : ''}</p>
        ${deferred ? '<p><button type="button" class="primary" id="ak-install">アプリとして入れる</button></p>' : ''}
        <p class="ak-dev">${esc(DEV_NAME[dev])}の置き方</p>${steps(dev)}`}
    ${other.map(d => `<details class="ak-other"><summary>${esc(DEV_NAME[d])}の置き方</summary>${steps(d)}</details>`).join('')}
    <p class="note">ホーム画面に置いたTomoriと、ブラウザで開いたTomoriは、端末によっては中身が別々になります。置いたあとは、アイコンから開くほうに決めてください。中身を移すときは「控え」を使います。</p>`;
  const sh = openSheet({ title: '📲 アプリとして置く', html });
  sh.body.querySelector('#ak-install')?.addEventListener('click', async () => {
    if (!deferred) return; const p = deferred; deferred = null;
    p.prompt(); try { await p.userChoice; } catch {} sh.close();
  });
  return sh;
}

// ---------- はじめる前の3つの約束 ----------
// どれも、トモリが代わりにやるのではなく、先生が自分で済ませて、自分で印をつける（強い優しさ）。
// 端末で分かるもの（アプリとして開いている・控えを外に置いた）は、自動で印がつく。
export async function promiseState() {
  const p = await db.getKV('promises', {});
  const out = await db.getKV('lastOutBackup', '');
  return [
    { k: 'learn', done: !!p.learn, t: 'Claude の「学習に使う」設定をオフにする',
      n: '「Claudeで聞く（0円）」は、先生ご自身のClaudeに貼る道です。claude.ai の 設定 → プライバシー →「AIモデルの改善に協力する」をオフに（英語の表示は Help improve our AI models。日本語の表示名は未確認です）。オフにした後の会話は、学習に使われません。',
      self: true },
    { k: 'backup', done: !!out, t: '控えを Google ドライブへ送る',
      n: `データは、この端末の中だけにあります。もしものときのために、控えを外に置きます。名前の鍵帳を入れるときの合言葉は、紙に書いて手元に。${out ? `（いちばん新しい控え：${new Date(out).toLocaleDateString('ja-JP')}）` : ''}`,
      go: '#backup', goLabel: '控えへ' },
    { k: 'app', done: isApp() || !!p.app, t: 'アプリとして置いて、アイコンから開く',
      n: 'ホーム画面（パソコンはデスクトップ）に置いたTomoriから開きます。データが消えにくく、全画面で落ち着いて使えます。',
      act: 'install', goLabel: '置き方' },
  ];
}
export async function promisesDone() { return (await promiseState()).filter(x => x.done).length; }

export async function openPromises({ intro = '' } = {}) {
  const list = await promiseState();
  const n = list.filter(x => x.done).length;
  const html = `${intro ? `<p class="ak-intro">${intro}</p>` : '<p class="sheet-msg">本物の論文を入れる前に、3つだけ。どれも一度済ませれば終わりです。</p>'}
    <ul class="ak-promises">${list.map((x, i) => `<li class="${x.done ? 'done' : ''}" data-k="${x.k}">
      <span class="ak-mark" aria-hidden="true">${x.done ? '✓' : i + 1}</span>
      <div><b>${esc(x.t)}</b><small>${esc(x.n)}</small>
        <span class="row">${x.self ? `<label class="row"><input type="checkbox" data-self="${x.k}" ${x.done ? 'checked' : ''}> 済ませた</label>` : ''}${x.go ? `<a class="ak-go" href="${x.go}">${esc(x.goLabel)}</a>` : ''}${x.act ? `<button type="button" class="ghost small" data-act2="${x.act}">${esc(x.goLabel)}</button>` : ''}</span></div></li>`).join('')}</ul>
    <p class="note ak-count">${n} / 3 済み${n === 3 ? '　灯の準備がととのいました' : ''}</p>`;
  const sh = openSheet({ title: '🕯 はじめる前の3つの約束', html });
  sh.body.querySelectorAll('a[href]').forEach(a => a.addEventListener('click', () => sh.close()));
  sh.body.querySelector('[data-act2=install]')?.addEventListener('click', () => { sh.close(); setTimeout(openInstallSheet, 260); });
  sh.body.querySelectorAll('[data-self]').forEach(c => c.onchange = async () => {
    const p = { ...(await db.getKV('promises', {})), [c.dataset.self]: c.checked };
    await db.setKV('promises', p);
    c.closest('li').classList.toggle('done', c.checked);
    c.closest('li').querySelector('.ak-mark').textContent = c.checked ? '✓' : '1';
    const m = await promisesDone();
    sh.body.querySelector('.ak-count').textContent = `${m} / 3 済み${m === 3 ? '　灯の準備がととのいました' : ''}`;
    if (m === 3) cheer('3つとも済みました。これで、安心して本物の論文を迎えられます');
  });
  return sh;
}

// ---------- 灯がともる日：お試しの札が外れる（その端末で1回だけ） ----------
// 条件：お試し版の印を外した版で、はじめての設定が済んでいて、まだこの日を迎えていない端末。
export async function maybeAkariDay(trial) {
  if (trial) return false;
  if (await db.getKV('akariDay', '')) return false;
  if (!(await db.getKV('setupDone', false))) return false;
  await db.setKV('akariDay', new Date().toISOString());
  await playAkariDay();
  return true;
}
export async function playAkariDay() {
  const off = (window.__TOMORI_FX || 'full') === 'off';
  const badge = document.getElementById('trial-badge');
  if (badge && !off) { // 札をいったん見せてから、ふわっと外す
    badge.hidden = false; badge.classList.add('ak-fall');
    await new Promise(r => setTimeout(r, 1700));
  }
  if (badge) { badge.hidden = true; badge.classList.remove('ak-fall'); }
  if (!off) document.getElementById('brand-owl')?.classList.add('ak-lit');
  flyIn('きょうから、ほんとうの灯です');
  await new Promise(r => setTimeout(r, off ? 600 : 3200));
  const done = await promisesDone();
  if (done < 3) await openPromises({ intro: 'お試しの札が外れました。本物の論文を入れる前に、3つの約束だけ一緒に確かめましょう。' });
  else cheer('3つの約束も済んでいます。どうぞ、本物の論文を');
}
