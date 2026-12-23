// トモリに聞く（v2.5）：やりたいこと・分からないことを、文字か声で聞くと、いちばん合う答えと「その場所」を返す。
// ・さがすのは端末の中だけ。聞いた言葉は、どこにも送らず、残しもしない。料金もかからない。査読の部屋でも使える。
// ・答えのもと：kiku-data.js の1問1答＋ヘルプのコツ・手引き・画面ごとの使い方＋道具の一覧（足せば、自動でさがせるようになる）。
// ・足りないときだけ、先生が押せば AI にも聞ける。出口は ai.js の ask() ひとつのまま（名前を伏せ、金額を見せ、もう一度押すまで送らない）。
// ・声は、端末の中で聞き取れるならそれを使う。できない端末では、はじめに1回だけ注意を見せてから、ブラウザの聞き取り（声が外へ送られる）を使う。
//   査読の部屋では、外へ送る聞き取りは使わない。聞き取りの仕組みがない端末では、キーボードのマイクを案内する。
import * as db from './store.js';
import { sheetAlert } from './sheet.js';
import { QA, SAME } from './kiku-data.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.fx === 'off';
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- さがす ----------
// ひらがな・カタカナ、全角・半角、大文字・小文字のちがいをならす
const kana = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const norm = s => kana(tidy(s));
const tidy = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s、。，．・,.!?！？「」『』（）()〜~：:／/]+/g, ' ').trim();
// 聞き方のことば（答えの手がかりにならない言い回し）は、さがす前に外す
const FILLER = /(おしえてください|教えてください|教えて|おしえて|してください|ください|どうすれば(いい|よい|良い)?|どうしたら(いい|よい|良い)?|どうやって|どうやるの?|どうやれば|どこですか|どこにありますか|どこにある|どこから|どこで|のやり方|やり方|の方法|方法|の仕方|仕方|するには|したいんですけど|したいのですが|したいんだけど|したいです|したい|みたいです|できますか|できる|できるの|ですか|ますか|でしょうか|んですけど|のですが|んだけど|とは|って(何|なに)|(何|なに)ですか|見たい|みたい|もう一度|えっと|えーと|あの|とりあえず|ちょっと|ともり)/g;
// 2文字ずつに切って手がかりにする。「している」のような、ひらがなだけの切れはしは外す（カタカナの言葉は残す）
const grams = s => { const out = new Set(); for (const w of tidy(s).split(' ')) { if (w.length === 1) { if (/[一-龠]/.test(w)) out.add(w); continue; } for (let i = 0; i < w.length - 1; i++) { const g = w.slice(i, i + 2); if (!/^[ぁ-ん]{2}$/.test(g) || w.length <= 4) out.add(kana(g)); } } return out; };
const same = SAME.map(g => g.map(norm));

let shelf = null; // { list, idf }
async function build() {
  if (shelf) return shelf;
  const [H, N, R] = await Promise.all([import('./help.js'), import('./navi.js'), import('./rooms.js')]);
  const list = QA.map(x => { if (!x.sos) return { ...x }; const s = H.SOS.find(([h]) => h.includes(x.sos)); return { ...x, a: s ? s[1] : '' }; });
  const used = new Set(QA.filter(x => x.goal).map(x => x.goal));
  for (const g of N.GOALS) if (!used.has(g.id)) list.push({ q: g.name, k: g.group, a: g.line, goal: g.id });
  const names = QA.map(x => x.sos).filter(Boolean);
  for (const [h, xs] of H.SOS) if (!names.some(n => h.includes(n))) list.push({ q: h.replace(/^\S+\s/, ''), k: '困った', a: xs, w: .9 });
  for (const [, xs] of H.TIPS) for (const [q, a] of xs) list.push({ q, k: '', a, w: .8 });
  const plain = t => t.replace(/<[^>]+>/g, '');
  for (const [h, go, xs] of H.GUIDE) for (const x of xs) { const t = plain(x), i = t.indexOf('：'); list.push({ q: i > 0 && i < 24 ? `${h}：${t.slice(0, i)}` : h + 'の使い方', k: '', a: i > 0 && i < 24 ? t.slice(i + 1) : t, open: go, w: .7 }); }
  for (const r of R.ROOMS) list.push({ q: r.name, k: '道具 部屋 ' + (r.was || ''), a: r.line + (r.stage ? `（${r.stage}）` : ''), open: '#room/' + r.id, w: .8 });
  const df = new Map();
  list.forEach((d, i) => { d.i = i; d.nq = norm(d.q); d.nk = norm(d.k).split(' ').filter(Boolean); d.gq = grams(d.q); d.gk = grams(d.k); d.gb = grams([].concat(d.a).join(' '));
    for (const g of new Set([...d.gq, ...d.gk, ...d.gb])) df.set(g, (df.get(g) || 0) + 1); });
  const kf = new Map(); for (const d of list) for (const w of new Set(d.nk)) kf.set(w, (kf.get(w) || 0) + 1); // 「論文」のように、あちこちに出てくる言葉は軽くみる
  shelf = { list, kf, idf: g => Math.log(1 + list.length / (1 + (df.get(g) || 0))) };
  return shelf;
}
// 返すもの：{ hits: [{ d, s }]（合う順）, sure: いちばん上に自信があるか }
export async function search(text) {
  const { list, idf, kf } = await build();
  const raw = tidy(text), q1 = tidy(raw.replace(FILLER, ' ')) || raw, q0 = kana(q1), len = q0.replace(/ /g, '').length;
  if (!q0) return { hits: [], sure: false };
  // 言いかえを足す（元の言葉より少し軽く）
  const extra = same.filter(g => g.some(w => q0.includes(w))).flatMap(g => g.filter(w => !q0.includes(w)));
  const gq = grams(q1), ge = grams(extra.join(' ')); if (!gq.size && !extra.length) return { hits: [], sure: false };
  const total = [...gq].reduce((a, g) => a + idf(g), 0) || 1;
  const hits = list.map(d => {
    let s = 0, cover = 0, hit = 0; const at = new Set();
    for (const g of gq) { const w = idf(g), v = d.gq.has(g) ? 1 : d.gk.has(g) ? .85 : d.gb.has(g) ? .3 : 0; s += w * v; cover += w * (v >= .8 ? 1 : v); }
    for (const g of ge) if (!gq.has(g)) s += idf(g) * (d.gq.has(g) ? .4 : d.gk.has(g) ? .3 : 0);
    for (const w of d.nk) { const p = w.length > 1 || /[一-龠]/.test(w) ? q0.indexOf(w) : -1; if (p < 0) continue; hit++; s += (2.4 + Math.min(w.length, 6) * .6) / Math.sqrt(kf.get(w)); for (let i = 0; i < w.length; i++) at.add(p + i); } // 登録した言葉がそのまま入っている
    cover = Math.max(cover / total, at.size / len); // 聞かれた言葉のうち、どれだけに答えているか
    return { d, s: s * (.55 + .45 * cover) * (d.w || 1), cover, hit };
  }).filter(h => h.s > 1.6 && (h.hit || h.cover >= .4)).sort((a, b) => b.s - a.s);
  const seen = new Set(), out = [];
  for (const h of hits) { const key = h.d.goal || h.d.q; if (seen.has(key)) continue; seen.add(key); out.push(h); if (out.length >= 5) break; }
  const top = out[0];
  return { hits: out.filter(h => h.s >= top.s * .35), sure: !!top && (top.cover >= .5 && top.s >= 4 || top.s >= 6 && top.s > 1.3 * (out[1]?.s || 0)) };
}

// ---------- その場所へ連れていく ----------
const seenEl = sel => { for (const el of document.querySelectorAll(sel)) { const r = el.getBoundingClientRect(); if (r.width && r.height) return el; } return null; };
const until = async (f, ms = 4000) => { for (let t = 0; t < ms; t += 80) { const v = f(); if (v) return v; await wait(80); } return null; };
const hasPlace = d => !!(d.goal || d.tour || d.go || d.paper || d.more || d.open);
export async function lead(d) {
  const N = await import('./navi.js');
  N.stop();
  if (d.goal) { const g = N.GOALS.find(x => x.id === d.goal); if (g) N.run(g, 0); return; }
  if (d.tour) { const T = await import('./tour.js'), k = T.tourFor(location.hash); if (k) T.startTour(k); else sheetAlert('この画面の案内は、まだ用意できていません。やりたいことを言葉で聞いてください。', { face: 'tilt' }); return; }
  if (d.open) { location.hash = d.open; return; }
  let to = d.go;
  if (d.paper && !location.hash.startsWith('#paper/')) { // いちばん新しい論文の部屋で見せる
    const ps = (await db.all('papers')).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
    if (!ps.length) { sheetAlert('それは、論文の部屋の中にあります。机で論文を1本入れると使えます。練習用の論文なら「⋯ → 練習セット」から入れられます。', { face: 'tilt' }); return; }
    to = '#paper/' + ps[0].id;
  }
  if (to && (location.hash || '#desk') !== to) { document.querySelector('#view').replaceChildren(); location.hash = to; await until(() => document.querySelector('#view').childElementCount); await wait(200); }
  if (d.more) { document.querySelector('#more-btn').click(); await until(() => seenEl(d.more)); await wait(calm() ? 60 : 340); }
  if (d.tab) (await until(() => document.querySelector(`.p-tabs [data-t=${d.tab}]`)))?.click();
  for (const s of d.press || []) { const el = await until(() => seenEl(s), 900); el?.click(); await wait(calm() ? 60 : 360); }
  const sel = d.more || d.el, el = await until(() => document.querySelector(sel));
  for (let x = el?.parentElement?.closest('details'); x; x = x.parentElement?.closest('details')) x.open = true; // 畳んである所は、ひらいて見せる
  if (!(await until(() => seenEl(sel), 1200))) { sheetAlert('その場所が、いまの画面では見あたりませんでした。\n' + [].concat(d.a).join('\n'), { face: 'worry' }); return; }
  N.run({ id: 'kiku', name: d.q, steps: [{ el: sel, k: 'ここです', t: d.t, x: d.x, until: 'click', end: true }] }, 0);
  addEventListener('hashchange', () => N.stop('kiku'), { once: true }); // 画面を移ったら、照らしは終える
}

// ---------- 聞く欄（「聞く」の窓と、ヘルプの画面で同じもの） ----------
const EX = [[/^#paper\//, ['文献が本当にあるか確かめたい', '締め切りを入れたい', '面談メモを印刷したい']], [/^#review/, ['査読の報告書をつくりたい', '査読の締め切りを入れたい', '英語の言い回し']],
  [/^#room\/class/, ['出欠をとりたい', 'レポートに点をつけたい', '成績の表を出したい']], [/^#(settings|backup)/, ['前の状態に戻したい', 'スマホでも同じ中身を使いたい', 'お金はかかる？']],
  [/./, ['論文を見てほしい', '控えをとりたい', 'お金はかかる？']]];
const answerHtml = d => Array.isArray(d.a) ? `<ol>${d.a.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p>${esc(d.a)}</p>`;
const goLabel = d => d.goal ? '🧭 1つずつ案内してもらう' : d.tour ? '🦉 この画面を案内してもらう' : d.open ? 'この画面を開く' : '🦉 その場所を照らす';

// host に聞く欄を置く。close＝場所へ行く前に窓を閉じる（ヘルプの画面では要らない）、onAsk(聞いているか)＝下の一覧を隠すため
export async function mountKiku(host, { close = null, onAsk = null } = {}) {
  const V = await import('./voice.js'), h = location.hash || '#desk';
  host.classList.add('kiku');
  host.innerHTML = `<div class="kk-bar"><input type="search" class="kk-q" enterkeyhint="search" autocomplete="off" placeholder="例：控えをとりたい" aria-label="やりたいこと、分からないことを聞く"><button type="button" class="kk-mic" aria-label="声で聞く" aria-pressed="false">🎙</button></div>
    <p class="note kk-st" role="status"></p>
    <div class="kk-ex">${EX.find(([re]) => re.test(h))[1].map(x => `<button type="button" class="ghost small" data-ex>${esc(x)}</button>`).join('')}</div>
    <div class="kk-out" aria-live="polite" hidden></div>`;
  const $ = s => host.querySelector(s), inp = $('.kk-q'), out = $('.kk-out'), st = $('.kk-st'), mic = $('.kk-mic');
  let vs = { ok: false }, okOnline = false, stopMic = null, turn = 0, t = 0;
  V.voiceStatus().then(v => { vs = v; }).catch(() => {});
  db.getKV('kikuOnlineOk', false).then(v => { okOnline = v; }).catch(() => {});
  const localVoice = () => { try { return V.pickVoice({ localOnly: true, name: V.voicePref().name }); } catch { return null; } };
  const leave = f => { stopMic?.(); V.stopSpeak(); if (close) { close(); setTimeout(f, 280); } else f(); };

  const show = async () => {
    const text = inp.value.trim(), my = ++turn;
    $('.kk-ex').hidden = !!text; onAsk?.(!!text);
    if (!text) { out.hidden = true; out.innerHTML = ''; return; }
    const { hits, sure } = await search(text); if (my !== turn) return;
    paint(text, hits, sure);
  };
  const paint = (text, hits, sure) => {
    const [top, ...rest] = hits;
    const review = window.__TOMORI_ROOM === 'review';
    out.hidden = false;
    out.innerHTML = (top ? `<div class="kk-a"><small>${sure ? 'お探しの答え' : 'これでしょうか'}</small><b>${esc(top.d.q)}</b>${answerHtml(top.d)}
        <div class="row">${hasPlace(top.d) ? `<button type="button" class="primary" data-go0>${goLabel(top.d)}</button>` : ''}${localVoice() ? '<button type="button" class="ghost small" data-say>▶ 声で聞く</button>' : ''}</div></div>
        ${rest.length ? `<p class="kk-more-h">${sure ? 'ほかに近いもの' : 'それとも、こちら'}</p><div class="kk-rest">${rest.map((x, i) => `<button type="button" data-alt="${i + 1}">${esc(x.d.q)}</button>`).join('')}</div>` : ''}`
      : `<div class="kk-a"><b>その答えは、まだ用意できていません</b><p>短い言葉にすると見つかることがあります（例：「戻す」「印刷」「名簿」）。ここはTomoriの使い方をお答えする所で、論文の中身のことは、論文の部屋の「トモリに頼む」でどうぞ。</p></div>`)
      + `<div class="kk-foot"><span class="note">ちがいましたか？</span>${review ? '' : '<button type="button" class="ghost small" data-ai>AIにくわしく聞く</button>'}<button type="button" class="ghost small" data-koe>作り手に伝える</button></div><div class="kk-ai" hidden></div>`;
    out.querySelector('[data-go0]')?.addEventListener('click', () => leave(() => lead(top.d)));
    out.querySelector('[data-say]')?.addEventListener('click', e => { const b = e.currentTarget; if (b.dataset.on) { V.stopSpeak(); delete b.dataset.on; b.textContent = '▶ 声で聞く'; return; } b.dataset.on = 1; b.textContent = '■ 止める'; V.speak([].concat(top.d.a).join('\n').replace(/[⋯→🦉🧭🔧📅💬📲🗒🎒🐾💌🔁]/gu, '、'), () => { delete b.dataset.on; b.textContent = '▶ 声で聞く'; }, { voice: localVoice() }); });
    out.querySelectorAll('[data-alt]').forEach(b => b.onclick = () => { V.stopSpeak(); const i = +b.dataset.alt; paint(text, [hits[i], ...hits.filter((_, k) => k !== i)], true); out.querySelector('.kk-a').scrollIntoView({ block: 'nearest' }); });
    out.querySelector('[data-koe]').onclick = () => leave(async () => (await import('./koe.js')).openKoe({ text: `「${text}」の答えが、ヘルプで見つからなかった` }));
    out.querySelector('[data-ai]')?.addEventListener('click', e => askAI(text, out.querySelector('.kk-ai'), e.currentTarget));
  };
  inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(show, 180); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); clearTimeout(t); show(); } });
  host.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { inp.value = b.textContent; show(); });

  // 声で聞く：話し終わると、そのまま答えが出る
  const micOff = () => { stopMic = null; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.setAttribute('aria-label', '声で聞く'); };
  const micOn = (online = false) => {
    V.stopSpeak(); inp.value = ''; show(); st.textContent = '聞いています。やりたいことを話してください。' + (online ? '学生の名前は話さないでください。' : '');
    let failed = '';
    mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); mic.setAttribute('aria-label', '聞くのを止める');
    try {
      stopMic = V.listenOnce((text, done) => { inp.value = text; if (done) { st.textContent = ''; show(); } }, (state, why) => {
        if (state === 'error' && online && /service-not-allowed|language-not-supported|network/.test(why)) { failed = why; st.textContent = (why === 'network' ? '通信がつながらず、聞き取れませんでした。' : 'このブラウザでは、マイクのボタンを使えませんでした。') + keyHint(); }
        else if (state === 'error') st.textContent = why === 'not-allowed' ? 'マイクが許可されていません。ブラウザの設定で許可するか、文字で聞いてください。' : why === 'no-speech' ? '声が聞こえませんでした。もう一度押して話してください。' : '聞き取れませんでした。もう一度押すか、文字で聞いてください。';
        if (state === 'end') { micOff(); if (failed) return; if (/^聞いています/.test(st.textContent)) st.textContent = inp.value ? '' : '声が聞こえませんでした。もう一度押して話してください。'; if (inp.value) show(); }
      }, { online });
    } catch { micOff(); st.textContent = 'マイクを始められませんでした。文字で聞いてください。'; }
  };
  const keyHint = () => {
    const ua = navigator.userAgent, phone = /iPhone|iPad|iPod|Android/.test(ua) || navigator.maxTouchPoints > 1 && /Mac/.test(ua), win = /Windows/.test(ua);
    return (phone ? 'キーボードの 🎤 を押すと、声で入れられます。' : win ? 'Windowsキーを押しながら H で、声で入れられます。' : 'この端末では、文字で聞いてください。') + (phone || win ? '声は端末の会社へ送られることがあるので、学生の名前は話さないでください。' : '');
  };
  const install = async () => { st.textContent = '入れています。しばらくお待ちください…'; let ok = false; try { ok = await V.installVoice(); } catch {} vs = await V.voiceStatus().catch(() => vs); st.textContent = ok && vs.ok ? '入りました。🎙 を押して話してください。' : '入れられませんでした。🎙 をもう一度押すか、文字で聞いてください。'; };
  mic.onclick = () => {
    if (stopMic) { stopMic(); return; }
    if (vs.ok) return micOn();
    if (window.__TOMORI_ROOM === 'review') { inp.focus(); st.textContent = '査読の部屋では、声を外へ送らないよう、マイクをお休みしています。文字で聞いてください。'; return; }
    if (!V.canHearOnline()) { inp.focus(); st.textContent = keyHint(); return; }
    if (okOnline) return micOn(true);
    // はじめの1回だけ：声が外へ送られることを伝えてから
    st.innerHTML = `<span class="kk-warn">話した声は、文字にするために、このブラウザの会社（ChromeならGoogle）へ送られます。使い方の質問だけを話し、学生の名前や論文の中身は話さないでください。この注意は、はじめの1回だけ出ます。</span><span class="row"><button type="button" class="primary small" data-okon>わかりました。話す</button>${vs.canInstall ? '<button type="button" class="ghost small" data-inst>外に送らない聞き取りを入れる（約60MB）</button>' : ''}<button type="button" class="ghost small" data-no>文字で聞く</button></span>`;
    st.querySelector('[data-okon]').onclick = () => { okOnline = true; db.setKV('kikuOnlineOk', true).catch(() => {}); micOn(true); };
    st.querySelector('[data-no]').onclick = () => { st.textContent = ''; inp.focus(); };
    st.querySelector('[data-inst]')?.addEventListener('click', install);
  };
  return { stop: () => { stopMic?.(); V.stopSpeak(); turn++; } };
}

// ---------- AIに聞く（押したときだけ） ----------
async function askAI(text, box, btn) {
  const { list } = await build(), { hits } = await search(text);
  const { mask } = await import('./anon.js'), { ask } = await import('./ai.js');
  const book = await db.getKV('nameBook', { entries: [] });
  const pick = [...hits.map(h => h.d), ...list.filter(d => d.i < QA.length)].filter((d, i, a) => a.indexOf(d) === i).slice(0, QA.length);
  const system = `あなたは、大学の先生が使う論文指導アプリ「Tomori」の案内役トモリです。下の【手引き】だけをもとに、使い方の質問に答えてください。
・手引きにないことは「手引きには見あたりません」と書き、推測で機能やボタンを作らないでください。
・はじめに結論を1文。そのあと、押す順番を3手以内の番号つきで。やさしい日本語で、全部で200字以内。
・論文の中身の評価や、書きかえは引き受けず、「論文の部屋のトモリに頼む」へ案内してください。`;
  const user = `【質問】\n${mask(text, book)}\n\n【手引き】\n${pick.map(d => `■ ${d.q}\n${[].concat(d.a).join(' ')}`).join('\n').replace(/先生/g, '使う人')}`; // 手引きの「いま先生の番」などが、名前の見張りにかからないように
  btn.disabled = true;
  try {
    const r = await ask([{ customId: 'help-1', system, user }], { title: '使い方を聞く', maxTokens: 600, book });
    const a = r?.results?.[0]?.text;
    if (a && box.isConnected) { box.hidden = false; box.innerHTML = `<small>AIの答え（手引きをもとにしています。画面とちがうときは、画面のほうが正しいです）</small><p>${esc(a.replace(/\*\*/g, '')).replace(/\n/g, '<br>')}</p>`; box.scrollIntoView({ block: 'nearest' }); }
  } catch (e) { sheetAlert('聞けませんでした：' + e.message); }
  btn.disabled = false;
}
