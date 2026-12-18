// やりたいことナビ（v2.2、KOJIの案 12-17「プロは難しいことを簡単にする」）
// ・「⋯ → やりたいことナビ」でオン／オフ。オンのあいだは、左下に「🧭 やりたいこと」が出る。
// ・やりたいことを1つ選ぶと、トモリが「次はこれ」と1つずつ照らして案内する。先生が本当に押すと、次へ進む（見本ではなく本物の画面で）。
// ・画面はふさがない（照らすだけ）。いつでも「やめる」「次へ」。動きを減らす設定では、ゆらさない。
// ・案内の中身は、このファイルの GOALS だけ。ボタンの名前や場所を変えたら、ここの el（照らす場所）と文も直す。
import * as db from './store.js';
import { openSheet } from './sheet.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]'); };
const q = sel => { for (const s of [].concat(sel || [])) { for (const el of document.querySelectorAll(s)) if (vis(el)) return el; } return null; };
const has = sel => typeof sel === 'function' ? !!sel() : !!q(sel);

// ---- 授業の部屋の、共通の入り口（どの画面にいても、授業の中の「タブのある画面」まで連れていく） ----
const DEEP = '.cls-tabs, .cls-steps, .mv-wrap, .att-grid';
const toClass = [
  { go: '#room/class', t: '授業の部屋へ', x: '道具の中の「授業の部屋」へ移ります。', until: '.room-class' },
  { skipIf: DEEP + ', [data-open]', el: '.card:has(#cl-name)', t: '授業をつくる', x: 'まだ授業がありません。「つくる」を押すだけで始められます（名前は空でも大丈夫、あとで変えられます）。名簿のファイルがあれば「名簿ファイルから始める」で、名簿まで一度に入ります。', until: '.cls-tabs' },
  { skipIf: DEEP, el: '[data-open]', t: '授業をえらぶ', x: '使う授業を押してください。', until: '.cls-tabs' },
];
const toTabs = [...toClass, { skipIf: '.cls-tabs', el: ['#rp-back', '#se-back', '#mv-back'], t: 'ひとつ戻る', x: '左上の「←」で、授業のはじめの画面に戻ります。', until: '.cls-tabs' }];
const toReport = [...toClass,
  { skipIf: '.cls-steps, .mv-wrap, [data-rep], .rp-quick', el: ['#se-back', '[data-tab=report]'], t: '「レポート」タブへ', x: '光っている所を押してください。', until: '[data-rep], .rp-quick, .cls-steps' },
  { skipIf: '.cls-steps, .mv-wrap, [data-rep]', el: '.rp-quick', t: '提出物を入れる', x: 'Wordをまとめて選ぶ（パソコンなら、この枠にドロップ）だけで始まります。課題の名前は仮につき、評価のしかたはルーブリックで始めます。どちらもあとで変えられます。', until: '.cls-steps, dialog.sheet[open]' },
  { skipIf: () => !document.querySelector('dialog.sheet[open]'), el: 'dialog.sheet[open] .sheet-bd button', t: '取りこんだ結果', x: '何人ぶん入ったかが出ます。読んだら「わかりました」。', until: () => !document.querySelector('dialog.sheet[open]') },
  { skipIf: '.cls-steps, .mv-wrap', el: '[data-rep]', t: 'レポートをえらぶ', x: '見たいレポートを押してください。', until: '.cls-steps' },
  { skipIf: '.cls-steps', el: '#mv-back', t: 'ひとつ戻る', x: '左上の「←」で、レポートの画面に戻ります。', until: '.cls-steps' },
];
const NEXT = '下の「次へ」で進みます。';

export const GOALS = [
  { id: 'class-roster', group: '授業', icon: '🎓', name: '授業の名簿を入れる', line: '大学の名簿を貼るだけ', isNew: '2.1', steps: [...toTabs,
    { skipIf: '#ro-text', el: '[data-tab=roster]', t: '「名簿」タブ', x: '「名簿」を押してください。', until: '#ro-text' },
    { el: '.card:has(#ro-text)', base: () => document.querySelectorAll('.ro-list li').length, until: b => document.querySelectorAll('.ro-list li').length > b, t: '名簿を貼る', x: '大学の名簿（Excel）から、学籍番号と氏名の列をコピーしてここに貼り、「名簿に入れる」。CSVなら「ファイルから」。名簿は端末の中だけに置きます。' },
    { el: '.ro-list', t: '入りました', x: '「受講生001」などは、AIに渡すときの仮名です。画面では本名で見えます。', end: true }] },
  { id: 'class-att', group: '授業', icon: '🗓', name: '出欠をとる（記録を読みこむ）', line: 'フォームの回答やExcelから', isNew: '2.1', steps: [...toTabs,
    { skipIf: '#at-text', el: '[data-tab=att]', t: '「出欠」タブ', x: '「出欠」を押してください。', until: '#at-text' },
    { el: '.card:has(#at-file)', t: '記録を読みこむ', x: 'Googleフォームの回答（CSV）や大学の出席の書き出しを「ファイルから」選びます。Excelからコピーして上の欄に貼り「読みこむ」でもできます。名簿がまだなら、この記録から名簿を仮につくります。', until: 'dialog.sheet[open]' },
    { el: 'dialog.sheet[open] .sheet-bd button', t: '結果を読む', x: '何人を出席にしたか、名簿にない番号がなかったかが出ます。読んだら「わかりました」。', until: () => !document.querySelector('dialog.sheet[open]') },
    { el: '.ses-btn', t: '回をひらく', x: '日付ごとに「回」ができています。押すと、その回の一覧が出ます。', until: '.att-grid' },
    { el: '#se-rest', t: '記録のない人を欠席に', x: '記録のない人をまとめて「欠席」にします。名前を押すと 出→遅→欠→公 と1人ずつ直せます。', until: 'click' },
    { el: '.att-grid', t: 'できました', x: '欠席が続く人は、出欠の画面の上に「気にかけたい人」として出ます。声をかけるかは先生が決めてください。', end: true }] },
  { id: 'class-mark', group: '授業', icon: '🖍', name: 'レポートに印をつけて、点をつける', line: 'トモリが印、点は先生', isNew: '2.1', steps: [...toReport,
    { skipIf: '.mv-wrap', el: '.cls-steps > details > summary', t: '評価のしかた', x: '観点と段階は、授業で示した言葉に直せます。押すとひらきます。そのままでよければ「次へ」。', until: 'click' },
    { skipIf: () => document.querySelector('.sub-btn, .mv-wrap'), el: 'label.filebtn:has(#sb-files)', t: '提出物をまとめて入れる', x: 'Wordをまとめて選べます。ファイル名か本文の頭の学籍番号・氏名で、だれのものかを見分けます。', until: '.sub-btn, dialog.sheet[open]' },
    { skipIf: () => !document.querySelector('dialog.sheet[open]'), el: 'dialog.sheet[open] .sheet-bd button', t: '取りこんだ結果', x: '何人ぶん入ったかが出ます。だれのものか分からないファイルは、あとで画面で選べます。読んだら「わかりました」。', until: () => !document.querySelector('dialog.sheet[open]') },
    { skipIf: () => document.querySelector('.mv-wrap') || document.querySelector('#mk-go')?.disabled, el: '#mk-go', t: 'トモリに印を頼む', x: '観点ごとに「見るべき箇所」を探します。名前は「受講生001」などに伏せて送り、送る前に中身をのぞけます。', until: 'dialog.cost-dialog[open]' },
    { el: 'dialog.cost-dialog[open] .row.end', t: '送る', x: 'Claudeで聞くときは、窓の1→4の順に。練習なら「練習の見本で試す」。', until: () => !document.querySelector('dialog.cost-dialog[open]') },
    { skipIf: '.mv-wrap', el: '.sub-btn', t: '名前を押して読む', x: '印のついた人には 🦉 が出ます。名前を押すと本文が開きます。', until: '.mv-wrap' },
    { el: ['.mv-side .chips', '.mv-side'], t: '段階を押す', x: '本文の色の印が、観点ごとの「見るべき箇所」です。点を決めるのは先生です。押すと合計が出ます。', until: 'click' },
    { el: '#mv-done', t: '読み終わり・次へ', x: '押すと、次の人へ進みます。メモは成績の表に出せます。', until: 'click' },
    { el: '.mv-wrap', t: 'この調子です', x: 'あとは同じことのくり返しです。途中でやめても、つけた点は残ります。', end: true }] },
  { id: 'class-map', group: '授業', icon: '🗺', name: '灯の地図で、授業で話すことを決める', line: '同じつまずきを人数つきで', isNew: '2.1', steps: [...toReport,
    { el: '#amap', t: '灯の地図', x: '同じつまずきを、人数の多い順に並べています（印を頼んだあとにできます）。多いものは授業で全体へ1回、個別のことばは「はみ出した人」にだけ。' + NEXT },
    { skipIf: () => !document.querySelector('[data-talk]'), el: '[data-talk]', t: '授業で話す', x: '話すと決めたものに印をつけます。', until: 'click' },
    { skipIf: () => !document.querySelector('#map-copy'), el: '#map-copy', t: '書き出す', x: '印をつけたものを、授業メモ用にコピーします。', until: 'click' },
    { el: '#amap', t: 'できました', x: 'どれを話すかは先生が決めます。トモリは、まとめただけです。', end: true }] },
  { id: 'class-out', group: '授業', icon: '📊', name: '成績の表を出す', line: '出欠と点を1枚に', isNew: '2.1', steps: [...toTabs,
    { skipIf: '#out-go', el: '[data-tab=out]', t: '「書き出し」タブ', x: '「書き出し」を押してください。', until: '#out-go' },
    { el: '#out-go', t: '表をつくる', x: 'Excelで開けるCSVができます。メモも入れたいときは、上のチェックを。', until: 'click' },
    { el: ['#out-tsv:not([hidden])', '#out-go'], t: 'できました', x: '保存されないときは、出てきた表をコピーしてExcelに貼ってください。本名入りなので、置き場所に気をつけて。', end: true }] },
  { id: 'kobo', group: '論文', icon: '🧰', name: 'ご自分のClaudeに頼む（プロンプト工房）', line: '依頼文をつくって貼るだけ。料金なし', isNew: '2.2', steps: [
    { go: '#room/kobo', t: 'プロンプト工房へ', x: '道具の中の「プロンプト工房」へ移ります。', until: '.kb-recipes' },
    { el: '.kb-recipes', t: 'やりたいことを選ぶ', x: 'レポートの印つけ、全体講評、論文への問いなどから選びます。選んだら下の「次へ」。' },
    { el: '#kb-make', t: '依頼文をつくる', x: '材料を入れて押します。名前と番号は、ここで伏せます。', until: () => !document.querySelector('#kb-out')?.hidden },
    { el: '#kb-copy', t: 'コピーして貼る', x: 'コピーして、ご自分のClaudeに貼ります。「Claudeを開く ↗」から開けます。', until: 'click' },
    { el: '#kb-ans', t: '答えを貼り戻す', x: 'Claudeの答えをここに貼ると、仮名が本名に戻ります。先生の目で確かめてから使ってください。', end: true }] },
  { id: 'senpai', group: '論文', icon: '🔭', name: '厳しい先輩に問いをもらう', line: '4つの観点で、答えではなく問いを', isNew: '2.2', steps: [
    { go: '#room/senpai', t: '厳しい先輩の目へ', x: '道具の中の「厳しい先輩の目」へ移ります。', until: '#sp-text' },
    { el: '.card:has(#sp-text)', t: '研究を貼る', x: '研究テーマ・要旨・下書きを貼り、だれの研究か・いまの段階を選びます。名前は鍵帳で自動に伏せます。査読の原稿は貼らないでください。まず動きを見るなら「練習の見本で試す」。' + '下の「次へ」で進みます。' },
    { el: ['#sp-go', '#sp-try'], t: '読んでもらう', x: '「厳しい先輩に読んでもらう」を押します。送る前に中身をのぞけます。', until: 'dialog.cost-dialog[open], #sp-out:not([hidden])' },
    { skipIf: () => !document.querySelector('dialog.cost-dialog[open]'), el: 'dialog.cost-dialog[open] .row.end', t: '送る', x: 'Claudeで聞くときは、窓の1→4の順に。練習なら「練習の見本で試す」。', until: () => !document.querySelector('dialog.cost-dialog[open]') },
    { el: '#sp-out', t: '問いが届きました', x: '答えではなく問いです。どれを採るかは先生が決めます。ご自分のClaudeで使うときは、下の「プロンプトをコピー」。', end: true }] },
  { id: 'paper', group: '論文', icon: '📄', name: '論文を入れて、コメントの下書きを頼む', line: '卒論・修論を読むとき', steps: [
    { go: '#desk', t: '机へ', x: '机に移ります。', until: '#input-card' },
    { skipIf: () => { const d = document.querySelector('#input-card'); return !d || d.tagName !== 'DETAILS' || d.open; }, el: '#input-card > summary', t: '論文を入れる', x: '「＋ 論文を入れる」を押してひらきます。', until: () => document.querySelector('#input-card')?.open },
    { el: ['#input-card .tabs', '#in-file'], t: '入れ方をえらぶ', x: 'Wordのファイル・貼り付け・写真から入れられます。中身は端末の中で文字にします。', until: () => document.querySelector('#in-file')?.files?.length || document.querySelector('#in-paste')?.value.trim() },
    { el: '.grid2:has(#in-author)', t: '書いた人', x: '本名でかまいません。AIには「学生A」などに置きかえて渡します。', until: () => document.querySelector('#in-author')?.value.trim() },
    { el: '#go-now', t: '今すぐ見る', x: '押すと、名前を伏せた依頼文と、送る中身をお見せします。もう一度押すまで、外へは送りません。', until: 'click', last: 'ここからは、出てくる窓の案内どおりに。下書きは先生の目で確かめてから使ってください' }] },
  { id: 'backup', group: 'いつも', icon: '🗄', name: '控えをとる', line: 'データを守る', steps: [
    { go: '#backup', t: '控え・修理へ', x: '「⋯ → 控え・修理」に移ります。', until: '#b-now' },
    { el: '#b-now', t: 'いま控えをとる', x: '押すと、この端末の中に控えができます。', until: 'click' },
    { el: '#b-share', t: '外にも置く', x: '「Googleドライブへ控えを送る」で、端末をなくしても戻せます。今日はここまででも大丈夫です。', end: true }] },
];

// ---- オン／オフ ----
export async function naviOn() { return (await db.getKV('navi', { on: true })).on !== false; }
export async function setNavi(on) { const v = await db.getKV('navi', { on: true }); v.on = !!on; await db.setKV('navi', v); paintFab(on); if (!on) stop(); }

let fab = null;
function paintFab(on) {
  if (!on) { fab?.remove(); fab = null; return; }
  if (fab) return;
  // 左下に3つ：使い方のこつ・この画面の案内・やりたいこと（いつでも聞ける、迷わない）
  fab = document.createElement('div'); fab.className = 'navi-dock'; fab.setAttribute('role', 'group'); fab.setAttribute('aria-label', 'いつでも聞ける');
  fab.innerHTML = `<button type="button" class="navi-fab navi-sub" id="navi-tips" aria-label="使い方のこつ：知っていると少し楽になること"><span aria-hidden="true">💡</span> <span class="nd-lg">使い方の</span>こつ</button>
    <button type="button" class="navi-fab navi-sub" id="navi-tour" aria-label="この画面の案内：トモリが画面のボタンを1つずつ照らして説明します"><span aria-hidden="true">🦉</span> <span class="nd-lg">この画面の</span>案内</button>
    <button type="button" class="navi-fab" id="navi-fab" aria-label="やりたいことナビ：やりたいことを選ぶと、次に押す所を1つずつ案内します"><span aria-hidden="true">🧭</span> やりたいこと</button>`;
  fab.querySelector('#navi-fab').onclick = () => openGoals();
  fab.querySelector('#navi-tour').onclick = async () => {
    stop(); const T = await import('./tour.js'), k = T.tourFor(location.hash);
    if (k) { T.startTour(k); return; }
    // この画面にはまだ案内がない：ほかの画面へ勝手に移らず、聞き方を示す
    const sh = openSheet({ title: '🦉 この画面の案内', html: `<p>この画面の案内は、まだ用意できていません。</p><p class="note">「🧭 やりたいこと」から選ぶと、押す所を1つずつ照らします。</p><div class="row end"><button type="button" class="primary" id="nt-goals">やりたいことを選ぶ</button></div>` });
    sh.body.querySelector('#nt-goals').onclick = () => { sh.close(); openGoals(); };
  };
  fab.querySelector('#navi-tips').onclick = () => openTips();
  document.body.append(fab);
}
async function openTips() {
  const { TIPS, tipToday } = await import('./help.js'); const t = tipToday();
  const sh = openSheet({ title: '💡 使い方のこつ', html: `<div class="tip-today"><small>きょうのひとつ</small><b>${esc(t[0])}</b><p>${esc(t[1])}</p></div>
    ${TIPS.map(([h, xs]) => `<details><summary><b>${h}</b> <small class="note">${xs.length}</small></summary><dl>${xs.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></details>`).join('')}
    <p class="note">ヘルプ（⋯ → ヘルプ）には、画面ごとの使い方と練習の道具もあります。</p>` });
  return sh;
}
export async function initNavi() {
  paintFab(await naviOn());
  const s = sessionStorage.getItem('naviRun'); // 画面を読み込み直しても、続きから
  if (s && await naviOn()) { try { const { id, i } = JSON.parse(s); const g = GOALS.find(x => x.id === id); if (g) run(g, i); } catch {} }
}

// ---- やりたいことを選ぶ窓 ----
export async function openGoals() {
  const seen = await db.getKV('naviSeen', {});
  const groups = [...new Set(GOALS.map(g => g.group))];
  const sh = openSheet({ title: '🧭 なにをしますか', label: 'やりたいことナビ', html: `<p class="note">選ぶと、トモリが「次はこれ」と1つずつ照らします。照らされた所を押すと、次へ進みます。</p>
    ${groups.map(gr => `<p class="navi-group">${esc(gr)}</p><div class="navi-goals">${GOALS.filter(g => g.group === gr).map(g => `<button type="button" class="navi-goal" data-goal="${g.id}"><span class="ng-ic" aria-hidden="true">${g.icon}</span><b>${esc(g.name)}${g.isNew && !seen[g.id] ? ' <span class="new-mark">NEW</span>' : ''}</b><small>${esc(g.line)}</small></button>`).join('')}</div>`).join('')}
    <label class="row small navi-off"><input type="checkbox" id="navi-off"> ナビを使わない（あとで「⋯」からオンにできます）</label>` });
  sh.body.querySelectorAll('[data-goal]').forEach(b => b.onclick = async () => { const g = GOALS.find(x => x.id === b.dataset.goal); seen[g.id] = true; await db.setKV('naviSeen', seen); sh.close(); setTimeout(() => run(g, 0), 240); });
  sh.body.querySelector('#navi-off').onchange = async e => { if (e.target.checked) { await setNavi(false); sh.close(); } };
}

// ---- 案内の本体 ----
let cur = null; // { g, i, ring, pop, timer, base, wentTo, clicked, since, el }
export function stop() { if (!cur) return; clearInterval(cur.timer); cur.ring.remove(); cur.pop.remove(); document.removeEventListener('click', cur.onClick, true); cur = null; sessionStorage.removeItem('naviRun'); document.documentElement.classList.remove('navi-running'); }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.fx === 'off';

export function run(g, i = 0) {
  stop();
  const ring = document.createElement('div'); ring.className = 'navi-ring'; ring.setAttribute('aria-hidden', 'true');
  const pop = document.createElement('div'); pop.className = 'navi-pop'; pop.setAttribute('role', 'status'); pop.setAttribute('aria-live', 'polite');
  for (const x of [ring, pop]) { if ('popover' in x) x.popover = 'manual'; document.body.append(x); try { x.showPopover?.(); } catch {} }
  cur = { g, i: -1, ring, pop, dialog: null };
  cur.onClick = e => { if (cur?.el && cur.step?.until === 'click' && cur.el.contains(e.target)) { const last = cur.step.last; setTimeout(() => { if (!cur || cur.step !== cur.g.steps[cur.i]) return; if (last) { stop(); import('./owl.js').then(m => m.flyIn(last)).catch(() => {}); } else go(cur.i + 1); }, 120); } };
  document.addEventListener('click', cur.onClick, true);
  document.documentElement.classList.add('navi-running');
  pop.addEventListener('click', e => { const a = e.target.closest('[data-n]')?.dataset.n; if (a === 'next') go(cur.i + 1); if (a === 'stop' || a === 'done') stop(); if (a === 'more') { stop(); openGoals(); } });
  go(i);
  cur.timer = setInterval(tick, 300);
}
function go(i) {
  if (!cur) return;
  const steps = cur.g.steps;
  if (i >= steps.length) return stop();
  cur.i = i; cur.step = steps[i]; cur.wentTo = false; cur.since = Date.now(); cur.base = cur.step.base?.(); cur.el = null; cur.scrolled = false; cur.drawn = '';
  sessionStorage.setItem('naviRun', JSON.stringify({ id: cur.g.id, i }));
  tick();
}
function tick() {
  if (!cur) return;
  const s = cur.step;
  if (s.skipIf && has(s.skipIf)) return go(cur.i + 1);
  if (s.go && !cur.wentTo) { cur.wentTo = true; if (location.hash !== s.go) location.hash = s.go; }
  if (s.until && s.until !== 'click' && (typeof s.until === 'function' ? s.until(cur.base) : has(s.until))) return go(cur.i + 1);
  const el = s.el ? q(s.el) : null; cur.el = el;
  if (el && !cur.scrolled) { cur.scrolled = true; const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 90) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' }); }
  // 開いている窓（dialog）の上にも出す（窓は一番上に重なるため、案内を出し直す）
  const dlg = [...document.querySelectorAll('dialog[open]')].pop() || null;
  if (dlg !== cur.dialog) { cur.dialog = dlg; for (const x of [cur.ring, cur.pop]) if (x.showPopover) { try { x.hidePopover(); } catch {} try { x.showPopover(); } catch {} } }
  place(el);
}
function place(el) {
  const { ring, pop, step: s, g, i } = cur;
  const lost = s.el && !el && Date.now() - cur.since > 6000;
  const html = `<div class="np-hd"><span class="np-owl" aria-hidden="true">🦉</span><span class="np-k">${s.end ? 'できました' : `次はこれ　<small>${esc(g.name)}</small>`}</span><button type="button" class="np-x" data-n="stop" aria-label="案内をやめる">×</button></div>
    <b class="np-t">${esc(s.t)}</b><p class="np-x2">${esc(s.x || '')}${lost ? '<br><small>照らす場所が見あたりません。画面が少しちがうかもしれません。「次へ」で先に進めます。</small>' : ''}</p>
    <div class="np-btns">${s.end ? '<button type="button" class="ghost small" data-n="more">ほかのことをする</button><button type="button" class="primary small" data-n="done">閉じる</button>' : `<button type="button" class="ghost small" data-n="stop">やめる</button><button type="button" class="${s.until ? 'ghost' : 'primary'} small" data-n="next">次へ</button>`}</div>`;
  const key = cur.i + '|' + (lost ? 1 : 0);
  if (cur.drawn !== key) { pop.innerHTML = html; cur.drawn = key; }
  if (el && el !== document.body) {
    const r = el.getBoundingClientRect();
    Object.assign(ring.style, { display: 'block', left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    const pw = Math.min(340, innerWidth - 24), ph = pop.offsetHeight || 150;
    let top = r.bottom + 14; if (top + ph > innerHeight - 70) top = Math.max(12, r.top - ph - 14);
    if (el.closest('dialog')) top = 12; // 窓の中を照らすときは、窓の中身を隠さないよう、画面のいちばん上に
    if (top + ph > innerHeight - 8) top = Math.max(12, innerHeight - ph - 80); // 大きな場所のときは、画面の下のほうに
    const left = Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2));
    Object.assign(pop.style, { left: left + 'px', top: top + 'px', width: pw + 'px', bottom: 'auto' });
  } else {
    ring.style.display = 'none';
    const pw = Math.min(340, innerWidth - 24);
    Object.assign(pop.style, { left: Math.max(12, innerWidth / 2 - pw / 2) + 'px', top: 'auto', bottom: '84px', width: pw + 'px' });
  }
}
