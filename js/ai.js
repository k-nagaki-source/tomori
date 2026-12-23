// AIの呼び出し口。ここ以外からAIへは送らない。
// 聞き方は2つ：「Claudeで聞く」（0円。伏せた依頼文をコピーして、先生が自分のClaudeに貼り、答えを貼り戻す）と
// 「APIで聞く」（少額。アプリの中で完結）。どちらも、先に名前の見張りを通す。査読の部屋ではどちらも使えない。
// 送る前に必ず：①査読の部屋なら止める ②本名・番号が残っていないか見張る ③金額を見せて、もう一度押してもらう
import { sheetAlert } from './sheet.js';
import { progressStart } from './progress.js';
import { MODELS, DEFAULT_MODEL, BATCH_DISCOUNT, DEFAULT_YEN_PER_USD, DEFAULT_MONTHLY_CAP_YEN, API_BASE, API_VERSION } from './config.js';
import { getKV, setKV, put, uid, all as allRows } from './store.js';
import { guard, suspects } from './anon.js';

// 貼り付けの言い方：指で操作する端末（iPhoneなど）は長押し、PCは Ctrl+V（Macは ⌘V）
const PASTE = matchMedia('(pointer: coarse)').matches ? '長押しして「ペースト」' : /Mac/.test(navigator.platform) ? 'クリックして ⌘V ' : 'クリックして Ctrl+V ';

export async function settings() {
  return {
    apiKey: await getKV('apiKey', ''),
    model: await getKV('model', DEFAULT_MODEL),
    yen: (v => v >= 50 && v <= 1000 ? v : DEFAULT_YEN_PER_USD)(Number(await getKV('yenPerUsd', DEFAULT_YEN_PER_USD))), // 空や0では上限が効かなくなるので、ありえない値は150円に戻す
    cap: Number(await getKV('monthlyCapYen', DEFAULT_MONTHLY_CAP_YEN)),
  };
}

// ウェブ検索は1回 0.01ドル（1,000回で10ドル）＋検索結果のぶんの入力トークン。2026-12-03 に公式の料金表で確認。
export const SEARCH_USD = 0.01;
const SEARCH_TOK = 6000; // 検索1回で増える入力の見込み（概算・多め）
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; // 端末の暦の月（世界標準時だと、日本では毎月1日の朝9時まで前の月に数えてしまう）

export async function monthUsage() {
  const u = await getKV('usage', {});
  const m = { ...(u[monthKey()] || { yen: 0, calls: 0, inTok: 0, outTok: 0 }) };
  // 受け付けたまま、まだ受け取っていない「やっといて」は、多めの見込みで数えておく（続けて出して上限をこえないため）
  // 予約は30日で消す。どの論文にもひもづいていない予約（論文を消した・別の端末で受け取った）も消す。
  const all0 = await getKV('batchReserve', {}), live = {};
  let waiting = null;
  for (const [id, v] of Object.entries(all0)) {
    const r = typeof v === 'object' && v ? v : { yen: Number(v) || 0, at: new Date().toISOString() };
    if (Date.now() - new Date(r.at) > 30 * 864e5) continue;
    waiting ??= new Set((await allRows('papers')).map(p => p.batchId).filter(Boolean));
    if (Date.now() - new Date(r.at) > 10 * 60000 && !waiting.has(id)) continue; // 受け付けから10分たっても宛先の論文がない
    live[id] = r;
  }
  if (Object.keys(live).length !== Object.keys(all0).length) await setKV('batchReserve', live);
  const rs = Object.values(live).reduce((a, b) => a + (Number(b.yen) || 0), 0);
  m.reserved = rs; m.yen += rs;
  return m;
}

async function recordUsage(inTok, outTok, batch, note, searches = 0) {
  const s = await settings();
  const yen = yenOf(s.model, inTok, outTok, batch, s.yen) + searches * SEARCH_USD * s.yen;
  const u = await getKV('usage', {});
  const k = monthKey();
  const m = u[k] || { yen: 0, calls: 0, inTok: 0, outTok: 0 };
  m.yen += yen; m.calls += 1; m.inTok += inTok; m.outTok += outTok;
  u[k] = m;
  await setKV('usage', u);
  await put('kv', { id: 'usageLog-' + uid(), value: { at: new Date().toISOString(), inTok, outTok, yen, batch, note } });
  document.dispatchEvent(new CustomEvent('tomori:usage'));
  return yen;
}

export async function estimateHint(nSearch, chars = 1200, maxTokens = 3000) { // 設定画面に見せる「多くても◯円」
  const s = await settings();
  return yenOf(s.model, Math.ceil(chars * 1.3) + nSearch * SEARCH_TOK, maxTokens, false, s.yen) + nSearch * SEARCH_USD * s.yen;
}

export function yenOf(model, inTok, outTok, batch, yenPerUsd) {
  const p = MODELS[model] || MODELS[DEFAULT_MODEL];
  const long = p.longFrom && inTok > p.longFrom;
  const usd = (inTok * (long ? p.longInUsd : p.inUsd) + outTok * (long ? p.longOutUsd : p.outUsd)) / 1e6;
  return usd * (batch ? BATCH_DISCOUNT : 1) * yenPerUsd;
}

const headers = key => ({
  'content-type': 'application/json',
  'x-api-key': key,
  'anthropic-version': API_VERSION,
  'anthropic-dangerous-direct-browser-access': 'true', // 自分の端末から自分のキーで呼ぶための指定
});

function assertNotReviewRoom() {
  if (window.__TOMORI_ROOM === 'review') throw new Error('査読の部屋ではAIを使いません（鍵がかかっています）');
}

// 入力トークンの見積もり（端末の中だけで計算。2回目のボタンを押すまで、何ひとつ外へ送らない）
// 文字数 × 係数。係数は最初は多めの1.3にしておき、実際に使った量で自動的に合わせていく。
async function estimateTokens(system, user) {
  const perChar = Number(await getKV('tokPerChar', 1.3));
  return Math.ceil(((system || '').length + user.length) * perChar) + 20;
}
async function calibrate(chars, actualIn) {
  if (!chars || !actualIn) return;
  const old = Number(await getKV('tokPerChar', 1.3));
  const now = actualIn / chars;
  await setKV('tokPerChar', Math.max(0.5, Math.min(3, old * 0.6 + now * 0.4 * 1.1))); // 少し多めに見積もる側へ
}

// ---- 金額の確認ダイアログ（1回目のボタン → ここで金額を見せる → 2回目のボタンで初めて送る）----
function confirmDialog({ title, rows, preview, canSend, warn, sendLabel }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'cost-dialog';
    d.innerHTML = `
      <h3>${title}</h3>
      <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>
      ${warn ? `<p class="warn">${warn}</p>` : ''}
      <details><summary>送る文章をのぞく（名前が「学生A」などになっているか確認）</summary><pre class="preview"></pre></details>
      <div class="row end">
        <button type="button" class="ghost" data-a="no">やめる</button>
        <button type="button" class="primary" data-a="yes" ${canSend ? '' : 'disabled'}>${sendLabel}</button>
      </div>`;
    d.querySelector('.preview').textContent = preview;
    document.body.appendChild(d);
    d.showModal();
    d.addEventListener('click', e => {
      const a = e.target.dataset?.a;
      if (!a) return;
      d.close(); d.remove(); resolve(a === 'yes');
    });
    d.addEventListener('cancel', () => { d.remove(); resolve(false); });
  });
}

// ---- Claudeで聞く（0円）：伏せた依頼文をコピー → Claudeを開く → 答えを貼り戻す ----
// 依頼文が短いとき（アドレスに載る長さ）は、開いた Claude の入力欄に依頼文を入れた状態で開く（claude.ai/new?q=…）。
// 2026-12-04 に実物で確かめた：日本語7,000字（アドレスにして約63,000字）までは入り、8,000字（約72,000字）では開けない（414）。余裕をみて58,000字までにする。
// 長いときは、これまでどおりコピーして貼ってもらう。どちらの場合も、行き先は同じ Claude で、中身は名前を伏せた文だけ。
export const CLAUDE_URL_MAX = 58000;
export const claudeUrlFor = text => { const q = encodeURIComponent(text); return q.length <= CLAUDE_URL_MAX ? 'https://claude.ai/new?q=' + q : null; };
// 長い論文は、1回で貼れないことがあるので、章を切らずに束に分ける（字数は目安。Claudeの入力欄に入る長さは、契約や時期で変わる）
export const CLAUDE_PART_CHARS = 30000;
export function claudeBundles(jobs, limit = CLAUDE_PART_CHARS) {
  const out = [[]]; let n = 0;
  jobs.forEach((j, i) => { const len = (j.user || '').length; if (out.at(-1).length && n + len > limit) { out.push([]); n = 0; } out.at(-1).push(i); n += len; });
  return out;
}
export function buildClaudePrompt(jobs, webSearch, idx = null) {
  const web = webSearch ? '\n\n【お願い】ウェブ検索を使って調べてください。使ったページは、題名とURLを必ず書いてください。' : '';
  if (idx) { // 束のひとつ。番号は、全体を通した番号をそのまま使う（答えを、あとでまとめて番号で合わせる）
    return `${jobs[0].system || ''}${web}\n\n【進め方】長い論文なので、何回かに分けてお願いしています。今回は、全部で ${jobs.length} 個ある部分のうち、${idx.map(i => i + 1).join('・')} 番です。部分ごとに、上の形で答えてください。それぞれの答えの前に、必ず1行で「=== ${idx[0] + 1} ===」のように、その部分の番号（下に書いてある番号のまま）を書いてください。\n\n${idx.map(i => `=== ${i + 1} ===\n${jobs[i].system !== jobs[0].system ? `【この部分だけは、次の指示に従ってください】\n${jobs[i].system}\n\n` : ''}${jobs[i].user}`).join('\n\n')}`.trim();
  }
  if (jobs.length === 1) return `${jobs[0].system || ''}${web}\n\n――――――――\n${jobs[0].user}`.trim();
  return `${jobs[0].system || ''}${web}\n\n【進め方】下に ${jobs.length} 個の部分があります。部分ごとに、上の形で答えてください。それぞれの答えの前に、必ず1行で「=== 1 ===」のように、その部分の番号を書いてください。\n\n${jobs.map((j, i) => `=== ${i + 1} ===\n${j.system !== jobs[0].system ? `【この部分だけは、次の指示に従ってください】\n${j.system}\n\n` : ''}${j.user}`).join('\n\n')}`.trim();
}
export function splitClaudeAnswer(text, jobs) {
  const urls = [...new Set((text.match(/https?:\/\/[^\s)）」』<>"]+/g) || []).map(u => u.replace(/[。、．，.,]+$/, '')))].map(url => ({ url, title: url }));
  if (jobs.length === 1) return [{ customId: jobs[0].customId, text: text.trim(), sources: urls, found: [], searches: 0 }];
  const out = [];
  // 「=== 1 ===」のほか、「**=== 1 ===**」「## === 1 ===」「=== 1 === 要旨」「## 1」「【1】」も区切りとして読む
  const parts = text.split(/^[ \t]*(?:#{1,4}[ \t]*)?\**[ \t]*(?:[=＝]{2,}[ \t]*([0-9０-９]{1,2})[ \t]*[=＝]{2,}|【([0-9０-９]{1,2})】)[ \t]*\**[^\n]*$/m);
  for (let i = 1; i + 2 < parts.length + 2; i += 3) { // 区切り1つにつき [番号, 番号（別の形）, 中身]
    const num = parts[i] || parts[i + 1]; const body = parts[i + 2];
    if (num == null || body == null) continue;
    const n = Number(num.normalize('NFKC')) - 1;
    if (jobs[n] && body.trim() && !out.some(o => o.customId === jobs[n].customId)) out.push({ customId: jobs[n].customId, text: body.trim() });
  }
  if (!out.length) out.push({ customId: jobs[0].customId, text: '（番号の区切りが見つからなかったので、答えをまとめてここに入れました）\n\n' + text.trim() });
  return out;
}
function claudeDialog({ title, jobs, webSearch, apiLabel, maybe = [] }) {
  return new Promise(resolve => {
    const bs = jobs.length > 1 ? claudeBundles(jobs) : [[0]];
    const prompts = bs.length > 1 ? bs.map(ix => buildClaudePrompt(jobs, webSearch, ix)) : [buildClaudePrompt(jobs, webSearch)];
    const prompt = prompts.join('\n\n＝＝＝＝＝＝（ここから次の回）＝＝＝＝＝＝\n\n');
    const multi = prompts.length > 1;
    const pre = !multi && !!claudeUrlFor(prompts[0]); // 開いたときに、依頼文が入った状態にできるか
    const big = jobs.map((j, i) => [i, (j.user || '').length]).filter(([, n]) => n > CLAUDE_PART_CHARS);
    const d = document.createElement('dialog');
    d.className = 'cost-dialog claude-dialog';
    d.innerHTML = `
      <h3>${title} — Claudeで聞く（0円）</h3>
      <p class="note">ご自分の Claude に聞きます。APIの料金はかかりません（Claude の契約の範囲で使えます）。名前は「学生A」などに伏せてあります。</p>
      ${maybe.length ? `<p class="warn">名前かもしれない言葉があります：${maybe.map(x => x.replace(/[&<>]/g, '')).join('、')}。伏せたいものは、やめてから名前の鍵帳に足してください。</p>` : ''}
      <ol class="claude-steps">
        ${multi ? `<li><b>長い論文なので、${prompts.length}回に分けて聞きます。</b>1回めを送って答えを下に貼り、2回めへ、と順に進めてください（同じ Claude の画面に続けて貼ってかまいません）。<br>${prompts.map((p, i) => `<button type="button" class="${i ? '' : 'primary'}" data-a="copy" data-b="${i}">${i + 1}回めの依頼文をコピー${i ? '' : 'して、Claudeを開く'} <small>（${p.length.toLocaleString()}字）</small></button>`).join(' ')} <span class="note" data-s="copied"></span>${big.length ? `<br><span class="note">とても長い章があります（${big.length}つ）。1回で貼れないときは、Claudeの画面に知らせが出ます。そのときは「やめる」を押し、論文の部屋から章ごとに頼んでください。</span>` : ''}</li>`
        : `<li><button type="button" class="primary" data-a="copy" data-b="0">${pre ? '依頼文を入れて、Claudeを開く' : '依頼文をコピーして、Claudeを開く'}</button> <span class="note" data-s="copied"></span></li>`}
        <li>${pre ? '開いた Claude の入力欄に、<b>依頼文がもう入っています</b>。上に注意書きが出ますが、Tomoriが用意した文なので、そのまま<b>送信</b>する（入っていないときは、入力欄を' + PASTE + '）' : '依頼文が長いので、自動では入りません。開いた Claude の入力欄を1回クリックして、<b>Ctrl+V で貼り付けて</b>送る（スマホは長押しでペースト）'}</li>
        <li>Claude の答えを<b>コピー</b>する（答えの下のコピーのボタン）</li>
        <li><button type="button" data-a="paste">${multi ? '答えを貼り足す（1回ごとに押す）' : '答えを貼り付ける'}</button> <span class="note" data-s="pasted"></span><textarea rows="6" placeholder="ボタンで入らないときは、ここに貼り付け（Ctrl+V／長押しでペースト）"></textarea></li>
      </ol>
      <details><summary>送る文章をのぞく（${prompt.length.toLocaleString()}字・名前が「学生A」などになっているか確認）</summary><pre class="preview"></pre></details>
      <div class="row end">
        <button type="button" class="ghost" data-a="no">やめる</button>
        <button type="button" class="ghost" data-a="api">${apiLabel}</button>
        <button type="button" class="primary" data-a="take" disabled>答えを受け取る</button>
      </div>`;
    d.querySelector('.preview').textContent = prompt.slice(0, 200000) + (prompt.length > 200000 ? '\n…（つづきは省略して表示）' : '');
    const ta = d.querySelector('textarea'), take = d.querySelector('[data-a=take]');
    const found = d.querySelector('[data-s=pasted]');
    const check = () => { take.disabled = !ta.value.trim(); if (jobs.length > 1 && ta.value.trim()) { const n = splitClaudeAnswer(ta.value, jobs).filter(r => !/^（番号の区切りが見つからなかった/.test(r.text)).length; found.textContent = n ? `${jobs.length}つの部分のうち、${n}つが見つかりました。${n < jobs.length ? '足りないぶんは、あとで「残りの章を頼む」から頼めます。答えが途中で切れていないか、Claudeの画面も見てください。' : ''}` : '番号の区切り（=== 1 === など）が見つかりません。このまま受け取ると、ぜんぶが最初の章に入ります。'; } };
    ta.oninput = check;
    document.body.appendChild(d); d.showModal();
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener('click', async e => {
      const a = e.target.closest?.('[data-a]')?.dataset.a;
      if (a === 'copy') {
        const bi = +(e.target.closest('[data-b]')?.dataset.b || 0), one = prompts[bi];
        if (bi === 0) window.open((pre && claudeUrlFor(one)) || 'https://claude.ai/new', '_blank', 'noopener'); // 先に開く（コピーを待ってからだと、開けないブラウザがある）。2回めからは、同じ画面に続けて貼るので開かない
        let ok = true;
        try { await navigator.clipboard.writeText(one); } catch { ok = false; }
        if (multi) e.target.closest('[data-b]').classList.add('did');
        d.querySelector('[data-s=copied]').textContent = pre ? 'Claude を開きました。入力欄に依頼文が入っているので、そのまま送信してください。' : ok ? 'コピーしました。開いた Claude の入力欄を' + PASTE + 'で貼り付け、送ってください。' : 'コピーできませんでした。下の「送る文章をのぞく」から手でコピーしてください。';
        if (!ok && !pre) { d.querySelector('details').open = true; d.querySelector('.preview').textContent = prompt; }
        d.querySelector('[data-s=copied]').textContent += ' 送ったら、この画面（Tomori）に戻ってきてください。';
      }
      if (a === 'paste') { // コピーしてある答えを、ボタン1つで入れる（読むのは押したときだけ）
        const say = t => d.querySelector('[data-s=pasted]').textContent = t;
        let t = null;
        try { t = await navigator.clipboard.readText(); } catch { /* 下へ */ }
        if (t === null) { say('このブラウザではボタンで貼れませんでした。下の欄に貼り付けてください。'); ta.focus(); }
        else if (!t.trim()) say('コピーされているものがありません。Claude の答えをコピーしてから押してください。');
        else if (prompts.some(p => p.trim() === t.trim())) say('まだ依頼文がコピーされたままです。Claude の答えをコピーしてから、もう一度押してください。');
        else if (multi && ta.value.includes(t.trim())) say('その答えは、もう入っています。次の回の答えをコピーしてから押してください。');
        else { ta.value = multi && ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n\n' + t : t; check(); if (jobs.length <= 1) say(`${t.length.toLocaleString()}字を入れました。よければ「答えを受け取る」を押してください。`); }
      }
      if (a === 'no') done(null);
      if (a === 'api') done('api');
      if (a === 'take') { assertNotReviewRoom(); done({ mode: 'now', via: 'claude', results: splitClaudeAnswer(ta.value, jobs) }); }
    });
    d.addEventListener('cancel', () => { d.remove(); resolve(null); });
  });
}

const fmtYen = y => y === 0 ? '0円' : y < 1 ? '1円未満' : `約${Math.round(y).toLocaleString()}円`;

/**
 * AIに頼む（今すぐ or やっといて）
 * jobs: [{ customId, system, user }]  ※user は匿名化ずみの文章
 * opts: { title, batch, maxTokens, book }
 */
export async function ask(jobs, { title = 'AIに頼む', batch = false, maxTokens = 2500, book, webSearch = 0, silent = false, silentCapYen = 0, forceApi = false }) {
  assertNotReviewRoom();
  const s = await settings();

  const allText = jobs.map(j => j.user).join('\n');
  // 先生が鍵帳で「AIに送らない」にした人の仮名が入っている文は、どの聞き方でも送らない（先生自身が判断して付ける印）
  const refused = (book?.entries || []).filter(e => e.noAI && new RegExp(e.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Z])').test(allText));
  if (refused.length) {
    if (!silent) sheetAlert(`送るのを止めました。\n${refused.map(e => e.real).join('、')} さんは、鍵帳で「AIに送らない」にしてあります。\nこの論文は、機械チェック（端末の中だけ）とご自分の目で読んでください。\n変えるときは「設定 → 名前の鍵帳」で。`);
    return silent ? { skipped: true, why: '「AIに送らない」にした人の文が入っているため' } : null;
  }
  // 見張り：本名・番号が1つでも残っていたら送らない
  const leaks = guard(allText, book || { entries: [] });
  if (leaks.length && silent) return { skipped: true, why: '名前らしい言葉が残っているため' };
  if (leaks.length) {
    sheetAlert('送るのを止めました。\nまだ本名・番号が残っています：\n・' + leaks.join('\n・') + '\n\n名前の鍵帳に登録してから、もう一度お試しください。');
    return null;
  }

  let inTok = 0;
  const approx = true;
  for (const j of jobs) inTok += await estimateTokens(j.system, j.user);
  const sYen = webSearch * jobs.length * SEARCH_USD * s.yen;
  const sTok = webSearch * jobs.length * SEARCH_TOK;
  const outExpect = Math.round(maxTokens * 0.6) * jobs.length;
  const outMax = maxTokens * jobs.length;
  const expect = yenOf(s.model, inTok + sTok / 2, outExpect, batch, s.yen) + sYen / 2;
  const worst = yenOf(s.model, inTok + sTok, outMax, batch, s.yen) + sYen;
  const used = (await monthUsage()).yen;
  const over = s.apiKey && used + worst > s.cap;
  const practice = !s.apiKey;

  if (silent) { // 先生が設定で「おまかせ」を選んだときだけ通る道。上限をこえるなら送らない。
    if (leaks.length) return null;
    if (practice) return practiceAnswer(jobs, batch);
    if (over || worst > silentCapYen) return { skipped: true, why: over ? '今月の上限額をこえるため' : '1回の上限額をこえるため', worst };
    return runNow(s, jobs, maxTokens, webSearch);
  }
  if (!silent && !forceApi && (await getKV('aiRoute', 'claude')) === 'claude') {
    const r = await claudeDialog({ title, jobs, webSearch, practice, maybe: suspects(allText, book || { entries: [] }), apiLabel: practice ? '練習の見本で試す（0円）' : `APIで聞く（多くて${fmtYen(worst)}）` });
    if (r !== 'api') return r;
    if (practice) return practiceAnswer(jobs, false);
  }
  const maybe = suspects(allText, book || { entries: [] });
  const maybeNote = maybe.length ? `名前かもしれない言葉があります：${maybe.join('、')}。伏せたいものは、やめてから名前の鍵帳に足してください。` : '';
  const ok = await confirmDialog({
    title: practice ? `${title}（練習モード：AIには送りません・0円）` : `${title} — 送る前に金額のご確認`,
    rows: [
      ['頼み方', batch ? 'やっといて（まとめて処理・半額・多くは1時間以内、最長24時間）' : '今すぐ'],
      ['AIのモデル', (MODELS[s.model] || {}).label || s.model],
      ['送る量', `${jobs.length}件・${inTok.toLocaleString()}トークン${approx ? '（概算）' : ''}`],
      ...(webSearch ? [['ウェブ検索', practice ? '練習では検索しません' : `多くて${webSearch}回（1回 約${(SEARCH_USD * s.yen).toFixed(1)}円＋読んだ結果のぶん。金額は概算です）`]] : []),
      ['かかる見込み', practice ? '0円（練習）' : `<b>${fmtYen(expect)}</b>`],
      ['多くても', practice ? '0円（練習）' : fmtYen(worst)],
      ['今月の合計', practice ? '—' : `${fmtYen(used)} → 送ると多くても ${fmtYen(used + worst)}（上限 ${s.cap.toLocaleString()}円）`],
    ],
    preview: jobs.map(j => `--- ${j.customId} ---\n${j.user}`).join('\n\n').slice(0, 200000),
    canSend: !over,
    warn: (maybeNote ? maybeNote + '　' : '') + (over ? '今月の上限額を超えてしまうため、送れません。設定で上限額を変えるか、来月までお待ちください。' : (practice ? 'APIキーが未設定のため、練習モードです。見本の答えを返します。' : '')),
    sendLabel: practice ? '練習で試す' : `${fmtYen(worst)}まで使って送る`,
  });
  if (!ok) return null;

  if (practice) return practiceAnswer(jobs, batch);
  return batch ? createBatch(s, jobs, maxTokens, worst) : runNow(s, jobs, maxTokens, webSearch);
}

async function runNow(s, jobs, maxTokens, webSearch = 0) {
  const pg = progressStart(jobs.length, webSearch ? 'トモリが調べています' : 'トモリが読んでいます');
  try { return await runNow0(s, jobs, maxTokens, webSearch, pg); } finally { pg.end(); }
}
async function runNow0(s, jobs, maxTokens, webSearch, pg) {
  const results = [];
  for (const j of jobs) {
    pg.step(results.length + 1);
    assertNotReviewRoom();
    const messages = [{ role: 'user', content: j.user }];
    let content = [], inTok = 0, outTok = 0, searches = 0, first = null, cut = false;
    try {
      // 検索が長引いて一時停止（pause_turn）したら続きを頼む。ただし、検索の回数と答えの長さは「残り」だけを渡し、
      // はじめに見せた「多くても」をこえないようにする。
      for (let turn = 0; turn < 4; turn++) {
        const left = maxTokens - outTok, sLeft = webSearch - searches;
        if (turn > 0 && (left < 200 || (webSearch && sLeft <= 0))) { cut = true; break; }
        const body = { model: s.model, max_tokens: Math.max(200, left), system: j.system, messages: content.length ? [...messages, { role: 'assistant', content }] : messages };
        if (webSearch) body.tools = [{ type: 'web_search_20260209', name: 'web_search', max_uses: Math.max(1, sLeft) }];
        const r = await fetch(`${API_BASE}/v1/messages`, { method: 'POST', headers: headers(s.apiKey), body: JSON.stringify(body) });
        const data = await r.json();
        if (!r.ok) throw new Error(data?.error?.message || `AIの呼び出しに失敗しました（${r.status}）`);
        first ??= data.usage.input_tokens;
        inTok += data.usage.input_tokens; outTok += data.usage.output_tokens;
        searches += data.usage.server_tool_use?.web_search_requests || 0;
        content = [...content, ...data.content];
        if (data.stop_reason === 'refusal') throw new Error('AIがこの内容には答えられないと判断しました。言葉を変えて試してください。');
        if (data.stop_reason === 'max_tokens') cut = true;
        if (data.stop_reason !== 'pause_turn') break;
      }
    } catch (e) {
      if (inTok || outTok) await recordUsage(inTok, outTok, false, j.customId + '（途中で失敗）', searches); // 失敗しても、使ったぶんは必ず記録する
      if (!results.length) throw e;
      sheetAlert(`${results.length}件は受け取れました。残りは途中でつまずきました：${e.message}\n受け取れたぶんだけ入れます。`);
      return { mode: 'now', results, partial: true };
    }
    await recordUsage(inTok, outTok, false, j.customId, searches);
    if (!webSearch) await calibrate((j.system || '').length + j.user.length, first);
    // 出典：AIが実際に引いたページ（citations）と、検索で見つけたページ
    const cited = new Map(), found = new Map();
    for (const c of content) {
      for (const ci of c.citations || []) if (ci.url) cited.set(ci.url, ci.title || ci.url);
      if (c.type === 'web_search_tool_result' && Array.isArray(c.content)) for (const w of c.content) if (w.url) found.set(w.url, w.title || w.url);
    }
    const text0 = content.map(c => c.type === 'text' ? c.text + ((c.citations || []).filter(x => x.url).length ? ` [${[...new Set(c.citations.filter(x => x.url).map(x => [...cited.keys()].indexOf(x.url) + 1))].join(',')}]` : '') : '').join('');
    const text = text0 + (cut ? '\n\n（ここで答えが途切れました。長さの上限に届いたためです。足りないときは、もう一度頼んでください）' : '');
    results.push({ customId: j.customId, text, sources: [...cited].map(([url, title]) => ({ url, title })), found: [...found].filter(([u]) => !cited.has(u)).map(([url, title]) => ({ url, title })), searches });
  }
  return { mode: 'now', results };
}

// ---- やっといて（まとめて処理）----
async function createBatch(s, jobs, maxTokens, worst = 0) {
  const r = await fetch(`${API_BASE}/v1/messages/batches`, {
    method: 'POST', headers: headers(s.apiKey),
    body: JSON.stringify({ requests: jobs.map(j => ({ custom_id: j.customId, params: { model: s.model, max_tokens: maxTokens, system: j.system, messages: [{ role: 'user', content: j.user }] } })) }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || `まとめて処理の受付に失敗しました（${r.status}）`);
  const rs = await getKV('batchReserve', {}); rs[data.id] = { yen: worst, at: new Date().toISOString() }; await setKV('batchReserve', rs);
  return { mode: 'batch', batchId: data.id };
}

// 終わったまとめて処理を受け取り、受け取ったらAnthropic側から消す
export async function collectBatch(batchId) {
  const s = await settings();
  if (!s.apiKey) return null;
  const st = await (await fetch(`${API_BASE}/v1/messages/batches/${batchId}`, { headers: headers(s.apiKey) })).json();
  if (!st.processing_status) { // この端末からは受け取れない（別の端末で受け取った・消えた）。予約を外して、数え続けない
    const rs = await getKV('batchReserve', {}); delete rs[batchId]; await setKV('batchReserve', rs);
    return { done: false, gone: true, status: st?.error?.message || 'not found' };
  }
  if (st.processing_status !== 'ended') return { done: false, status: st.processing_status };
  const raw = await (await fetch(st.results_url, { headers: headers(s.apiKey) })).text();
  const results = [];
  for (const line of raw.split('\n').filter(Boolean)) {
    const row = JSON.parse(line);
    if (row.result?.type === 'succeeded') {
      const m = row.result.message;
      await recordUsage(m.usage.input_tokens, m.usage.output_tokens, true, row.custom_id);
      results.push({ customId: row.custom_id, text: m.content.map(c => c.text || '').join('') });
    } else results.push({ customId: row.custom_id, text: `（この部分は処理できませんでした：${row.result?.type}）` });
  }
  { const rs = await getKV('batchReserve', {}); delete rs[batchId]; await setKV('batchReserve', rs); }
  try { await fetch(`${API_BASE}/v1/messages/batches/${batchId}`, { method: 'DELETE', headers: headers(s.apiKey) }); } catch {}
  return { done: true, results };
}

function practiceAnswer(jobs, batch) {
  if (jobs[0]?.customId?.startsWith('refja')) { // 文献の題名の訳の見本
    const n = (jobs[0].user.match(/^\d+\./gm) || []).length;
    return { mode: 'now', results: [{ customId: jobs[0].customId, text: Array.from({ length: n }, (_, i) => `${i + 1}. （練習の見本）ここに題名の日本語訳が入ります`).join('\n') }] };
  }
  if (jobs[0]?.customId?.startsWith('help')) return { mode: 'now', results: [{ customId: jobs[0].customId, text: '【練習の見本です。本物のAIの答えではありません】\nここに、使い方の手引きをもとにした答えが入ります。' }] }; // トモリに聞くの見本
  if (jobs[0]?.customId?.startsWith('kaken')) {
    const sec = h => `## ${h}\n- 骨組み：いまの課題 → まだ分かっていないこと → この研究で確かめること\n- 書き出しの例：「地域で暮らす人が、自分の力で暮らしを整えていくためには、」\n- 先生への問い：これまでの研究で、いちばん手ごたえがあった結果は何でしたか？\n- 根拠が要るところ：〔数字：未確認〕対象となる人の数／〔文献：未確認〕先行研究の到達点`;
    const heads = (jobs[0].system.match(/^## .+$/gm) || []).map(x => x.slice(3));
    return { mode: 'now', results: [{ customId: jobs[0].customId, text: '【練習の見本です。本物のAIの答えではありません】\n\n' + heads.map(sec).join('\n\n') }] };
  }
  if (jobs[0]?.customId?.startsWith('senpai-')) { // 厳しい先輩の目の見本：見出しは頼んだとおり。中身は練習用の問いの形だけ
    const S = {
      '1. 隠れた前提': ['（例）「ノートを書けば調子の波が見える」ことを、だれにとっても同じ働きだと置いていないか。書くことが負担になる人の場合は？', '（例）尺度の点が上がることを「自分の力で暮らしを整えられた」ことと同じに扱っていないか'],
      '2. 隣の分野からの光': ['（例）認知科学の「メタ認知」の見方から、ノートが何を見えるようにしたのかを言い分けられないか（文献の手がかりは未確認）', '（例）社会学の「関係の中で育つ力」の見方から、看護師との対話そのものの働きを切り分けられないか（未確認）'],
      '3. 主張を揺るがす問い': ['（例）比べる群がないとき、3か月で自然に上がった分と、ノートの分をどう見分けるか。どんな結果なら「効果がない」と言えるか', '（例）面接の5名は、どう選んだか。うまくいった人の語りに偏っていないか'],
      '4. 構成の組み直し': ['（例）問い → 「なぜノートなのか」の理論 → 数の変化 → 語りで見えた仕組み → 言えないこと、の順にすると、査読者が最初に抱く疑問に先回りできるのでは'],
      'いちばん先に考えたい1つ': ['（例）「何と比べて効果があったと言うのか」。ここが決まると、方法と結論の言い方が決まります'],
    };
    const heads = (jobs[0].system.match(/^## .+$/gm) || []).map(x => x.slice(3));
    return { mode: 'now', results: [{ customId: jobs[0].customId, text: '【練習の見本です。本物のAIの答えではありません】\n\n' + heads.map(h => `## ${h}\n` + (S[h] || ['（例）ここに問いが入ります']).map(q => '- ' + q).join('\n')).join('\n\n') }] };
  }
  if (jobs[0]?.customId?.endsWith('-panel')) { // 3人の目の見本：観点の見出しは、頼んだとおりに並べる
    const heads = (jobs[0].system.match(/^## .+$/gm) || []).map(x => x.slice(3));
    const text = '【練習の見本です。本物のAIの答えではありません】\n\n' + heads.map(h => /^そろって/.test(h) ? `## ${h}\n- （例）「考察」で、結果から言える範囲を超えた書き方がある、と2人が別の理由で挙げています。` : /^意見が割れて/.test(h) ? `## ${h}\n- （例）「決めない日を自分に許す」を、査読者の目は「根拠が少ない」、当事者の目は「大切な発見」と見ています。どちらを取るかは先生が決めます。` : `## ${h}\n- 気になる点：（ここに、この観点から見た気になる点が、箇所と理由つきで入ります）\n- 問い：（ここに、学生に返す問いが1つ入ります）`).join('\n\n');
    return { mode: 'now', results: [{ customId: jobs[0].customId, text }] };
  }
  if (jobs[0]?.customId?.startsWith('classmap-')) { // 灯の地図のまとめの見本：同じ観点の言葉を1つにまとめるだけ（v2.1）
    const secs = jobs[0].user.split(/^## /m).filter(Boolean);
    return { mode: 'now', results: [{ customId: jobs[0].customId, text: secs.map((sec, i) => `## 観点${i + 1}\n` + ((sec.match(/^(\d+)\. /gm) || []).length ? `- 練習のまとめ：${sec.match(/^(\d+)\. /gm).map(x => parseInt(x)).join(',')}` : '')).join('\n') }] };
  }
  if (jobs[0]?.customId?.startsWith('class-')) { // 授業の部屋の印の見本：本文の文を、観点の数だけそのまま写す（v2.1）
    const n = (jobs[0].system.match(/^\d+\. /gm) || []).length;
    return { mode: 'now', results: jobs.map(j => { const ss = (j.user.split(/\n\n/).slice(1).join('\n').match(/[^。\n]{8,80}。/g) || []); return { customId: j.customId, text: '【練習の見本です。本物のAIの答えではありません】\n\n' + Array.from({ length: n }, (_, i) => `## 観点${i + 1}\n` + (ss[i * 2] ? `- 「${ss[i * 2]}」` : '- 見当たりません') + `\n見ておきたい点：${['問いがあいまい', '引用の書き方', 'なし', '体験だけで終わる'][(i + j.user.length) % 4]}`).join('\n') }; }) };
  }
  if (jobs[0]?.system?.includes('ふたつめの目')) {
    return { mode: 'now', results: jobs.map(j => ({ customId: j.customId, text: '[確か] 問いと目的が一文にまとまっている ― （練習の見本：ここに本文の言葉が入ります）\n[要確認] 数字に出典がないという指摘 ― 出典を確かめる必要あり（練習の見本）\n[要確認] 「言いすぎ」という指摘 ― 本文のどの文か、先生の目で確かめてください（練習の見本）\n[追加の気づき] 倫理的配慮の記述 ― （練習の見本：見落としていそうな点が1つ入ります）' })) };
  }
  const allSample = '## 今回、まず取り組む点（大事な順・最大3点。少なければ少ないほどよい）\n1. はじめに：数字（約6割・3倍）の出どころが書かれていません。読み手が確かめられる形にしましょう。\n2. 考察：「すべての訪問看護師に当てはまる」は、5名の語りから言える範囲をこえていないでしょうか。\n3. 研究目的と結論：目的で立てた問いに、結論がそのまま答えているか、並べて見てみましょう。\n## 章どうしの対応で気になること\n方法の「分析」と結果のカテゴリーのつながりが、読み手に追えるか確かめてください。\n## この論文のよいところ\n【待つ】の場面が具体的で、看護師の迷いまで伝わります。\n（練習の見本です。本物のAIの答えではありません）';
  if (jobs[0]?.customId?.startsWith('hint')) {
    const views = (jobs[0].user.match(/^・.+$/gm) || []).map(x => x.slice(1).split('：')[0]);
    const text = '【練習の見本です。本物のAIの答えでも、本当の検索結果でもありません】\n\n' + views.map(v => `## ${v}\n- 見つけたこと：（ここに、検索で見つけたことが出典つきで1〜2文入ります）[1]\n- 役に立ちそうな理由：テーマとのつながりを一言で。\n- 先生への問い：この見方を入れると、研究の問いはどう変わりそうですか？`).join('\n\n');
    return { mode: 'now', results: [{ customId: jobs[0].customId, text, sources: [{ url: 'https://example.com/', title: '（見本）出典のページがここに並びます' }], found: [], searches: 0 }] };
  }
  const results = jobs.map(j => j.customId.endsWith('-all') ? { customId: j.customId, text: allSample } : ({
    customId: j.customId,
    text: `【練習の見本です。本物のAIの答えではありません】\n\n## よいところ\n- 問いと目的が、はじめにの最後で一文にまとまっています。\n\n## 気になる点（大事な順）\n1. 方法で使った尺度の信頼性・妥当性の説明が見当たりません。どこで確かめたかを書けそうでしょうか。\n2. 考察の2段落目は、結果で示していない内容に触れているように読めます。\n\n## 学生への問いかけ\n- この研究で「新しく分かったこと」を一文で言うと、何になりますか？\n\n## 確かめが必要なこと\n- 文中の「先行研究では7割」という数字 → 未確認（出典が書かれていません）`,
  }));
  return batch ? { mode: 'batch', batchId: 'practice-' + uid(), practice: results } : { mode: 'now', results };
}
