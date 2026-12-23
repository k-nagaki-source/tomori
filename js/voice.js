// 声の入力と読み上げ。声の入力は「端末の中だけで動くとき」だけ使う（ただ1つの例外：「トモリに聞く」の listenOnce。作り手の決定 2026-12-23）。読み上げの決まりは下の「読み上げ」に。
// Chrome の標準の音声入力は、そのままだと音声が外のサーバーへ送られる（MDN公式）。
// そのため processLocally（端末の中で聞き取る）が使える端末でだけ、マイクのボタンを出す。

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export async function voiceStatus() {
  if (!SR) return { ok: false, why: 'この端末・ブラウザには音声入力の仕組みがありません' };
  if (!('processLocally' in SR.prototype)) return { ok: false, why: 'この端末では「音声を外に送らずに聞き取る」機能が使えないため、音声入力はお休みしています' };
  if (typeof SR.available === 'function') {
    try {
      const st = await SR.available({ langs: ['ja-JP'], processLocally: true });
      if (st === 'available') return { ok: true };
      if (st === 'downloadable' || st === 'downloading') return { ok: false, canInstall: true, why: '日本語の聞き取りデータ（約60MB）を端末に入れると使えます' };
      return { ok: false, why: '日本語を端末の中で聞き取る準備ができていません' };
    } catch { /* 下へ */ }
  }
  return { ok: true, unsure: true };
}

export async function installVoice() {
  if (typeof SR?.install === 'function') return SR.install({ langs: ['ja-JP'], processLocally: true });
  return false;
}

// 声で入力して、textarea に足していく
export function listen(textarea, onState) {
  const r = new SR();
  r.lang = 'ja-JP';
  r.processLocally = true;      // 端末の中で聞き取る（外に送らない）
  r.interimResults = false;
  r.continuous = true;
  r.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) textarea.value += e.results[i][0].transcript + '\n';
    textarea.dispatchEvent(new Event('input'));
  };
  r.onerror = e => onState?.('error', e.error);
  r.onend = () => onState?.('end');
  r.start(); onState?.('start');
  return () => r.stop();
}

// ひとことだけ聞き取る（トモリに聞く v2.5）。話しているあいだも文字を返し、話し終わったら done=true。
// 端末の中で聞き取れないときだけ、online で呼ぶと、ブラウザの会社の聞き取りを使う（声が外へ送られる）。使い方の質問をする欄だけで、
// 先生が注意を読んで「わかりました」を押したあとに使う。論文・カルテ・メモの声の入力（listen）と、査読の部屋では使わない
export const canHearOnline = () => !!SR;
export function listenOnce(onText, onState, { online = false } = {}) {
  if (online && window.__TOMORI_ROOM === 'review') throw new Error('査読の部屋では、声を外へ送りません');
  const r = new SR();
  r.lang = 'ja-JP';
  if (!online) r.processLocally = true; // 端末の中で聞き取る（外に送らない）
  r.interimResults = true;
  r.continuous = false;
  r.onresult = e => { const xs = [...e.results]; onText(xs.map(x => x[0].transcript).join('').trim(), xs.every(x => x.isFinal)); };
  r.onerror = e => onState?.('error', e.error);
  r.onend = () => onState?.('end');
  r.start(); onState?.('start');
  return () => r.stop();
}

// ---------- 読み上げ ----------
// ・その端末でいちばん自然な日本語の声を自動で選ぶ（設定で選び直せる・試し聴きできる）。
// ・「オンラインの声」（Edge の Nanami など）は、読む文がブラウザの会社のサーバーへ送られる。
//   そのときは必ず、名前の鍵で伏せた文（学生A など）だけを読ませる。伏せきれていないときは端末の中の声に切りかえる。
// ・「端末の中の声」（iPhone の Kyoko など）は、どこにも送らないので本名のまま読む。
// ・設定で「端末の中の声だけ使う」を選べる。査読の部屋には読み上げのボタンを置かない。
import { getKV } from './store.js';

const pref = { name: '', rate: 1, localOnly: false, okOnline: false };
export async function initVoice() {
  pref.name = await getKV('voiceName', ''); pref.rate = Number(await getKV('voiceRate', 1)) || 1;
  pref.localOnly = await getKV('voiceLocalOnly', false); pref.okOnline = await getKV('voiceOnlineOk', false);
  speechSynthesis.getVoices(); // 声の一覧は、あとから届くことがある
}
export const voicePref = () => ({ ...pref });

// 自然さの見込み点（名前から判断。高いほど先に選ぶ）
export function voiceScore(v) {
  const n = v.name;
  let s = 0;
  if (/Natural/i.test(n)) s += 100;                                  // Edge のオンラインの自然な声（Nanami・Keita など）
  if (/プレミアム|Premium/i.test(n)) s += 90;                         // Apple の高品質版
  if (/拡張|Enhanced/i.test(n)) s += 80;                             // Apple の拡張版
  if (/Siri/i.test(n)) s += 70;
  if (/^Google/i.test(n)) s += 50;                                   // Chrome の Google 日本語（オンライン）
  if (/Kyoko|O-?ren|Otoya|Hattori|Nanami|Keita/i.test(n)) s += 20;
  if (/Haruka|Ayumi|Ichiro|Sayaka/i.test(n)) s += 5;                 // Windows の昔からの声（機械的）
  if (/Eloquence|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/i.test(n)) s -= 30; // 読み上げ補助用の機械的な声
  return s;
}
export function jaVoices() {
  return speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ja')).sort((a, b) => voiceScore(b) - voiceScore(a));
}
export const localVoices = () => jaVoices().filter(v => v.localService);
export function pickVoice({ localOnly = pref.localOnly, name = pref.name } = {}) {
  const vs = localOnly ? localVoices() : jaVoices();
  return vs.find(v => v.name === name) || vs[0] || null;
}

let queue = 0;
// text：画面に出している文（本名のまま）。opts.mask：名前の鍵で伏せる関数、opts.guard：伏せ残りを見つける関数。
export function speak(text, onEnd, opts = {}) {
  speechSynthesis.cancel();
  let v = opts.voice || pickVoice();
  if (!v) { alert('この端末には、日本語を読み上げる声が見つかりませんでした。'); return false; }
  let say = text;
  if (!v.localService) {
    const masked = opts.mask ? opts.mask(text) : null;
    const safe = masked !== null && !(opts.guard && opts.guard(masked).length);
    if (safe && !pref.okOnline && !opts.test) {
      if (!confirm(`「${v.name}」はオンラインの声です。読む文が、このブラウザの会社のサーバーへ送られます。\n名前は「学生A」などに伏せた文だけを送ります（本名は送りません）。\n\nこの声で読みますか？\n（「キャンセル」で、端末の中の声で読みます。あとから設定で変えられます）`)) { v = pickVoice({ localOnly: true }); }
      else { pref.okOnline = true; import('./store.js').then(d => d.setKV('voiceOnlineOk', true)); }
    }
    if (v && !v.localService) { if (safe || opts.test) say = opts.test ? text : masked; else v = pickVoice({ localOnly: true }); }
    if (!v) { alert('端末の中で読み上げる日本語の声がありません。設定で声を選んでください。'); return false; }
  }
  // 長い文は、文ごとに区切って順に読む（長いと途中で止まるブラウザがあるため）
  const clean = say.replace(/【[^】]*】/g, m => m.slice(1, -1) + '。').replace(/[#*>_`]/g, '').replace(/^[-・]\s?/gm, '').replace(/\[(\d+(?:,\d+)*)\]/g, '');
  const parts = [];
  for (const s of (clean.match(/[^。！？\n]*[。！？\n]|[^。！？\n]+$/g) || [])) { const t = s.trim(); if (!t) continue; if (parts.length && (parts[parts.length - 1] + t).length <= 160) parts[parts.length - 1] += t; else parts.push(t); }
  const my = ++queue;
  parts.forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(t);
    u.voice = v; u.lang = v.lang; u.rate = opts.rate || pref.rate;
    if (i === parts.length - 1) u.onend = () => { if (my === queue) onEnd?.(); };
    u.onerror = e => { if (my === queue && e.error !== 'interrupted' && e.error !== 'canceled') onEnd?.(); };
    speechSynthesis.speak(u);
  });
  return true;
}
export const stopSpeak = () => { queue++; speechSynthesis.cancel(); };
