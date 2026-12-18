// 授業の部屋（v2.1）：大人数の授業の「出欠」と「レポートを読む手間」を軽くする。
// 考え方（KOJIと決めたこと 2026-12-17）
// ・点数は先生がつける。トモリは点数をつけない。観点ごとに「見るべき箇所」に印をつけるだけ（足元を照らす）。
// ・評価のしかたは自由：ルーブリック／チェックリスト（○×）／総合（A〜D）／合否／減点／コメントだけ。観点は先生が書く。
// ・名前と学籍番号は、AIに渡す前に端末の中で自動で「受講生001」などに置きかえる（先生の追加の手間なし）。
//   レポートの本文は、取りこんだときに伏せた形で置く。本名の名簿（classRoster）は端末の中だけ。外へ出す控えには、合言葉で鍵をかけたときだけ入る。
// ・サーバーもデータベースも使わない。出欠は、いまある記録（Googleフォームの回答・大学の出席の書き出し・Excel）を読みこむ。二度打ちしない。
// ・学生には見せない。学生へ送るものも作らない（お知らせの下書きは、先生が自分で送るための文例だけ）。
import * as db from './store.js';
import { mask, unmask, canon } from './anon.js';
import { sheetConfirm, sheetAlert, openSheet } from './sheet.js';
import { flyIn } from './owl.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const md = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${+m[2]}/${+m[3]}` : s; };
const ALIAS = n => '受講生' + String(n).padStart(3, '0');
const ATT = { p: ['出', '出席'], l: ['遅', '遅刻'], a: ['欠', '欠席'], e: ['公', '公欠'] };
const ATT_NEXT = { '': 'p', p: 'l', l: 'a', a: 'e', e: '' };
const COLORS = 6; // 観点の色（css の .cm0〜.cm5）

// ---------- 評価のしかた（ひな形） ----------
// 中身はどれも同じ形：items（観点＝トモリが印をつける場所）、levels（観点ごとの段階と点）、overall（全体の判定）、base（はじめの点：減点方式）
const L = (...a) => a.map(([pt, l]) => ({ pt, l }));
export const EV_PRESETS = {
  rubric: { name: 'ルーブリック', line: '観点ごとに段階を選ぶ。点は自動で足し算', ev: { base: 0,
    items: [{ name: '問いがはっきりしているか', hint: '何を明らかにしたいかを書いた文' }, { name: '根拠や文献を示しているか', hint: '引用・文献・データを使っている所' }, { name: '自分の考えが書けているか', hint: '「私は〜と考える」など本人の意見の所' }],
    levels: L([3, 'よくできている'], [2, 'ふつう'], [1, 'もう一歩']), overall: [] } },
  // 多角的な観点（KOJIの案 12-17：論理的整合性・独創性・方法の妥当性・意義を、ひとつの基準に寄らずに見る）。学部生向けに、やさしい言葉にした
  multi: { name: '多角的な観点', line: '筋道・自分らしさ・根拠の確かさ・ひろがりの4つから見る（ルーブリック）', ev: { base: 0,
    items: [
      { name: '筋道が通っているか', hint: '問い→根拠→結論がつながっている所／飛んでいる所' },
      { name: '自分らしい見方があるか', hint: '授業の内容に、自分の体験や新しい視点を足している所' },
      { name: '根拠の確かさ', hint: '文献・データ・事例を示している所と、その使い方' },
      { name: '人や社会へのひろがり', hint: '当事者・地域・実践にどうつながるかを書いた所' },
    ],
    levels: L([3, 'よくできている'], [2, 'ふつう'], [1, 'もう一歩']), overall: [] } },
  check: { name: 'チェックリスト', line: 'できているかを ○× で', ev: { base: 0,
    items: [{ name: '問いが書かれている', hint: '' }, { name: '文献を1本以上引いている', hint: '' }, { name: '自分の考えが書かれている', hint: '' }, { name: '字数を守っている', hint: '' }],
    levels: L([1, '○'], [0, '×']), overall: [] } },
  grade: { name: '総合評価（A〜D）', line: '読んだ印象で段階をつける。観点は「見るところ」', ev: { base: 0,
    items: [{ name: '授業の内容を自分の言葉でまとめているか', hint: '' }, { name: '自分の考え・体験とつないでいるか', hint: '' }],
    levels: [], overall: L([4, 'A'], [3, 'B'], [2, 'C'], [1, 'D']) } },
  pass: { name: '合否・提出確認', line: '条件を満たしたかだけを見る', ev: { base: 0,
    items: [{ name: '求めた条件を満たしているか', hint: '' }], levels: [], overall: L([1, '合'], [0, '否']) } },
  deduct: { name: '減点方式', line: '満点から、気になる所を引いていく', ev: { base: 10,
    items: [{ name: '字数が足りない', hint: '', w: 2 }, { name: '引用の書き方の不備', hint: '', w: 1 }, { name: '問いに答えていない', hint: '', w: 3 }],
    levels: L([0, 'なし'], [-1, 'あり']), overall: [] } },
  comment: { name: 'コメントだけ', line: '点はつけず、ひとことを書く', ev: { base: 0,
    items: [{ name: 'よく書けている所', hint: '' }, { name: '伝えたい所', hint: '' }], levels: [], overall: [] } },
};
const cloneEv = (kind) => { const e = JSON.parse(JSON.stringify(EV_PRESETS[kind].ev)); e.kind = kind; e.items = e.items.map(i => ({ id: db.uid(), w: 1, ...i })); return e; };

// ---------- 置き場 ----------
export const loadClasses = () => db.getKV('classes', []);
const saveClasses = list => db.setKV('classes', list);
export const loadRoster = async id => (await db.getKV('classRoster', {}))[id] || {};
async function saveRoster(id, r) { const all = await db.getKV('classRoster', {}); all[id] = r; await db.setKV('classRoster', all); }
const subKey = rid => 'classSub-' + rid;
export const loadSubs = rid => db.getKV(subKey(rid), {});
const saveSubs = (rid, s) => db.setKV(subKey(rid), s);

// 名簿から「伏せる鍵」をつくる（本名と学籍番号 → 受講生001）。論文用の鍵帳の名前も、いっしょに伏せる。
export async function keyOf(cls) {
  const r = await loadRoster(cls.id), nb = await db.getKV('nameBook', { entries: [] });
  const entries = [];
  for (const s of cls.students) { const x = r[s.sid]; if (!x) continue; if (x.name) entries.push({ real: x.name, alias: s.alias, kind: 'student' }); if (x.no && String(x.no).length >= 3) entries.push({ real: String(x.no), alias: s.alias + 'の番号', kind: 'student' }); }
  return { entries: [...entries, ...(nb.entries || [])] };
}

// ---------- 表（CSV・Excelからの貼り付け）を読む ----------
export function parseTable(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/).find(l => l.trim()) || '';
  const sep = (first.match(/\t/g) || []).length >= (first.match(/,/g) || []).length && first.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
const RE_NO = /学籍|学生番号|学生ID|番号|^ID$|^id$|student ?id|number/i, RE_NAME = /氏名|名前|^name$|お名前|学生名/i, RE_KANA = /カナ|かな|フリガナ|ふりがな|ヨミ|kana/i, RE_TIME = /タイムスタンプ|日時|時刻|日付|提出|date|time|stamp/i, RE_MAIL = /mail|メール/i;
const looksNo = v => /^[A-Za-z]{0,3}[0-9][0-9A-Za-z\-]{3,14}$/.test(String(v).normalize('NFKC').trim());
const looksName = v => /[一-鿿々ぁ-んァ-ヶ]/.test(v) && String(v).length <= 24 && !/\d{3}/.test(v);
export function guessCols(rows) {
  const head = rows[0] || [], hasHead = head.some(h => RE_NO.test(h) || RE_NAME.test(h) || RE_TIME.test(h));
  const body = hasHead ? rows.slice(1) : rows, n = Math.max(...rows.map(r => r.length), 0);
  const col = { head: hasHead, no: -1, name: -1, time: -1 };
  if (hasHead) {
    col.no = head.findIndex(h => RE_NO.test(h) && !RE_MAIL.test(h));
    col.name = head.findIndex(h => RE_NAME.test(h) && !RE_KANA.test(h));
    if (col.name < 0) col.name = head.findIndex(h => RE_NAME.test(h));
    col.time = head.findIndex(h => RE_TIME.test(h));
  }
  const rate = (c, f) => body.length ? body.filter(r => r[c] && f(r[c])).length / body.length : 0;
  if (col.no < 0) { let best = 0; for (let c = 0; c < n; c++) { const r = rate(c, looksNo); if (r > .6 && r > best) { best = r; col.no = c; } } }
  if (col.name < 0) { let best = 0; for (let c = 0; c < n; c++) { if (c === col.no || (hasHead && RE_KANA.test(head[c] || ''))) continue; const r = rate(c, looksName); if (r > .6 && r > best) { best = r; col.name = c; } } }
  return { ...col, body };
}
const dateOf = v => { const t = String(v || '').normalize('NFKC'); let m = t.match(/(\d{4})\s*[\/\-年.]\s*(\d{1,2})\s*[\/\-月.]\s*(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''; }; // 2026/12/10 と、英語の表示の 12/10/2026
const keyNo = v => String(v || '').normalize('NFKC').replace(/[\s\-]/g, '').toUpperCase();
const keyName = v => canon(String(v || '')).replace(/[\s　]/g, '');

// 名簿の中から、番号か名前で1人を探す
function findStudent(cls, roster, { no, name }) {
  const kn = keyNo(no), km = keyName(name);
  if (kn) { const s = cls.students.find(s => !s.gone && keyNo(roster[s.sid]?.no) === kn); if (s) return s; }
  if (km) { const hit = cls.students.filter(s => !s.gone && keyName(roster[s.sid]?.name) === km); if (hit.length === 1) return hit[0]; }
  return null;
}
// ファイルの名前と本文の頭から、だれのレポートかを探す（番号 → 名前の順）
function whoseFile(cls, roster, fname, text) {
  const hay = [keyNo(fname), keyNo(String(text || '').slice(0, 600))], hayN = [keyName(fname), keyName(String(text || '').slice(0, 600))];
  for (const h of hay) { const s = cls.students.filter(s => !s.gone && roster[s.sid]?.no && keyNo(roster[s.sid].no).length >= 4 && h.includes(keyNo(roster[s.sid].no))); if (s.length === 1) return s[0]; }
  for (const h of hayN) { const s = cls.students.filter(s => !s.gone && roster[s.sid]?.name && keyName(roster[s.sid].name).length >= 2 && h.includes(keyName(roster[s.sid].name))); if (s.length === 1) return s[0]; }
  return null;
}

// ---------- 点の計算 ----------
export function totalOf(ev, sub) {
  if (!sub) return null;
  const pick = sub.pick || {};
  let any = false, sum = Number(ev.base) || 0;
  if (ev.levels?.length) for (const it of ev.items) { const k = pick[it.id]; if (k == null) continue; any = true; sum += (Number(ev.levels[k]?.pt) || 0) * (Number(it.w) || 1); }
  const ov = pick.overall != null ? ev.overall?.[pick.overall] : null;
  return { score: ev.levels?.length && any ? sum : null, overall: ov ? ov.l : '', overallPt: ov ? ov.pt : null, complete: (!ev.levels?.length || ev.items.every(it => pick[it.id] != null)) && (!ev.overall?.length || pick.overall != null) };
}
const maxOf = ev => ev.levels?.length ? (Number(ev.base) || 0) + ev.items.reduce((a, it) => a + Math.max(...ev.levels.map(l => Number(l.pt) || 0)) * (Number(it.w) || 1), 0) : null;

// ---------- 端末の中だけの目印（0円・どこにも送らない） ----------
const AUTO = [
  { id: 'cite', name: '文献・引用らしき所', re: /[（(][^（）()]{0,40}(?:19|20)\d{2}[a-z]?[^（）()]{0,10}[）)]|によると|によれば|引用|出典|参考文献|『[^』]{1,40}』/ },
  { id: 'mine', name: '自分の考えらしき所', re: /(?:と|のように|ように)?(?:考える|考えた|考えている|思う|思った|思われる|感じた|感じる|べきだ|べきである)|私は|自分は|筆者は/ },
  { id: 'ask', name: '問いらしき所', re: /[？?]|だろうか|ではないか|のか。|問い|目的は|明らかにする/ },
];
const sentences = t => { const out = []; let at = 0; for (const m of String(t).matchAll(/[^。！？!?\n]+[。！？!?]?/g)) { out.push({ from: m.index, to: m.index + m[0].length, s: m[0] }); at = m.index + m[0].length; } return out; };
function autoMarks(text) { const ss = sentences(text), out = {}; for (const a of AUTO) out[a.id] = ss.filter(x => a.re.test(x.s)).map(x => [x.from, x.to]); return out; }

// ---------- トモリに印を頼む（観点ごとに、本文から抜き出すだけ。点数・良し悪しは書かない） ----------
export function markSystem(ev, title) {
  return `あなたは「Tomori」。大学の先生がレポートを読むのを手伝う読み手です。先生が点数をつけやすいように、観点ごとに「先生が見るべき箇所」を本文から探して示します。
大切にすること：点数・評価・良し悪しは一切書かない。本文を書き直さない。判断するのは先生です。
課題：${title || 'レポート'}
観点：
${ev.items.map((it, i) => `${i + 1}. ${it.name}${it.hint ? `（見るところ：${it.hint}）` : ''}`).join('\n')}
厳守：
- 抜き出しは、本文の文字をそのまま1文ずつ写す（言いかえ・要約・省略をしない）。1つの観点に3つまで。
- その観点に当たる所が本文に見当たらないときは「- 見当たりません」とだけ書く。
- 「受講生001」などの仮名や［番号］は、そのまま写す。本名を推しはからない。
- 各観点の最後に「見ておきたい点：」の行を1つ置き、その観点で学生がつまずいていそうなことを、15字以内の短い言葉で1つだけ書く（例：問いがあいまい／引用の書き方／体験だけで終わる）。とくになければ「見ておきたい点：なし」。ほめ言葉・点数・判定は書かない。
出力の形（観点の数だけ、この順で）：
## 観点1
- 「本文からそのまま写した文」
見ておきたい点：問いがあいまい
## 観点2
- 見当たりません
見ておきたい点：なし`;
}
export function parseMarks(answer, ev, text) {
  const marks = {}, miss = {}, tags = {};
  const parts = String(answer || '').split(/^\s*#{1,4}\s*観点\s*([0-9０-９]{1,2})[^\n]*$/m);
  const flat = s => s.replace(/[\s　]/g, '');
  const tFlat = flat(text);
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const it = ev.items[Number(parts[i].normalize('NFKC')) - 1]; if (!it) continue;
    const qs = [...parts[i + 1].matchAll(/「([^\n]{4,}?)」\s*$/gm)].map(m => m[1].trim());
    marks[it.id] = []; miss[it.id] = [];
    const tg = parts[i + 1].match(/見ておきたい点\s*[：:]\s*(.+)/); const tv = tg ? tg[1].replace(/[「」。]/g, '').trim().slice(0, 30) : '';
    if (tv && !/^(なし|特になし|とくになし|ありません)$/.test(tv)) tags[it.id] = tv;
    for (const q of qs) (tFlat.includes(flat(q)) ? marks[it.id] : miss[it.id]).push(q);
  }
  return { marks, miss, tags };
}
// 抜き出した文を、本文の位置（文字の番号）に直す。空白のちがいは気にしない。
function locate(text, q) {
  const i = text.indexOf(q); if (i >= 0) return [i, i + q.length];
  const chars = [...q.replace(/[\s　]/g, '')]; if (!chars.length) return null;
  const re = new RegExp(chars.map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s　]*'));
  const m = re.exec(text); return m ? [m.index, m.index + m[0].length] : null;
}


// ---------- ファイルをドロップして入れる（パソコン向け。スマホはいままでどおり「ファイルから」） ----------
// 受け口は、ファイルを選ぶボタンのある枠（.card）ぜんぶ。落としたファイルを、その枠の「ファイルから」に渡すだけ（読み方は同じ）。
const FINE = () => matchMedia('(pointer: fine)').matches;
function wireDrops(root) {
  root.querySelectorAll('input[type=file]').forEach(inp => {
    const box = inp.closest('.card'); if (!box || box.dataset.drop) return;
    box.dataset.drop = '1'; box.classList.add('drop-box');
    if (FINE()) { const tip = document.createElement('p'); tip.className = 'note drop-tip'; tip.textContent = inp.multiple ? '📥 この枠に、ファイルをまとめてドロップしても入ります' : '📥 この枠に、ファイルをドロップしても入ります'; box.append(tip); }
    let n = 0;
    box.addEventListener('dragenter', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); n++; box.classList.add('drop-on'); });
    box.addEventListener('dragover', e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    box.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; box.classList.remove('drop-on'); } });
    box.addEventListener('drop', e => {
      e.preventDefault(); n = 0; box.classList.remove('drop-on');
      const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return;
      const dt = new DataTransfer(); (inp.multiple ? files : files.slice(0, 1)).forEach(f => dt.items.add(f));
      inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });
}
// 枠の外に落としたときに、ブラウザがファイルを開いてアプリから離れてしまわないように
if (!window.__TOMORI_DROP_GUARD) { window.__TOMORI_DROP_GUARD = true; for (const t of ['dragover', 'drop']) window.addEventListener(t, e => { if ([...(e.dataTransfer?.types || [])].includes('Files') && !e.target.closest?.('.drop-box')) e.preventDefault(); }); }

// 名前はあとからいつでも変えられる（先に名前を決めないと進めない、をなくす）
function askName(title, value) {
  return new Promise(res => {
    let done = false;
    const sh = openSheet({ title, html: `<label>名前<input id="nm-v" value="${esc(value || '')}"></label><div class="row end"><button type="button" class="primary" id="nm-go">これにする</button></div>`, onClose: () => { if (!done) res(null); } });
    const inp = $('#nm-v', sh.body); setTimeout(() => { inp.focus(); inp.select(); }, 50);
    const go = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } done = true; res(v); sh.close(); };
    $('#nm-go', sh.body).onclick = go; inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) go(); };
  });
}
const autoClassName = () => `わたしの授業（${md(today())}）`;
const autoRepTitle = cls => `第${cls.reports.length + 1}回レポート（${md(today())}）`;

// ---------- 画面 ----------
const st = { cid: null, tab: 'roster', rid: null, sid: null, ses: null, undo: [], layers: { cite: false, mine: false, ask: false } };

export async function renderClass(el) {
  await renderClass0(el); wireDrops(el);
}
async function renderClass0(el) {
  const list = await loadClasses();
  if (st.cid && !list.some(c => c.id === st.cid)) st.cid = null;
  if (!st.cid) return renderList(el, list);
  const cls = list.find(c => c.id === st.cid);
  if (st.tab === 'report' && st.rid && st.sid) return renderMarkView(el, cls);
  if (st.tab === 'report' && st.rid) return renderReport(el, cls);
  if (st.tab === 'att' && st.ses) return renderSession(el, cls);
  return renderClassHome(el, cls);
}
const redraw = el => renderClass(el);
// 書きこみは1つずつ順番に（出欠を続けて押したとき、前の書きこみを上書きして消さないように）
let chain = Promise.resolve();
const serial = job => (chain = chain.then(job, job));
function mutate(fn) { return serial(async () => { const list = await loadClasses(); const c = list.find(x => x.id === st.cid); if (!c) return null; await fn(c); await saveClasses(list); return c; }); }

function renderList(el, list) {
  el.innerHTML = `
    <p class="note">大人数の授業の、出欠とレポートを読む手間を軽くする部屋です。学生の名前と学籍番号は、AIに渡す前に端末の中で自動で「受講生001」などに置きかわります。点数は、先生がつけます。</p>
    <div class="cls-list">${list.map(c => `<button type="button" class="card cls-card" data-open="${c.id}"><b>${esc(c.name)}</b><small>${esc(c.term || '')}　${c.students.filter(s => !s.gone).length}人・出欠${c.sessions.length}回・レポート${c.reports.length}本</small></button>`).join('') || '<p class="note">まだ授業がありません。</p>'}</div>
    <div class="card"><h3>授業をつくる</h3>
      <div class="grid2"><label>授業の名前 <small class="note">（空でも大丈夫。あとで変えられます）</small><input id="cl-name" placeholder="例：精神看護学概論"></label><label>学期など（任意）<input id="cl-term" placeholder="例：2026年度 後期"></label></div>
      <div class="row end"><label class="filebtn ghost"><input type="file" id="cl-file" accept=".csv,.tsv,.txt" hidden>名簿ファイルから始める</label><button type="button" class="primary" id="cl-add">つくる</button></div></div>`;
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { st.cid = b.dataset.open; st.tab = 'roster'; st.rid = st.sid = st.ses = null; redraw(el); });
  $('#cl-add', el).onclick = async () => {
    await newClass(); flyIn('授業をつくりました。名簿・出欠・レポート、どこから始めても大丈夫です'); redraw(el);
  };
  const newClass = async () => {
    const name = $('#cl-name', el).value.trim() || autoClassName();
    const list2 = await loadClasses(); const c = { id: db.uid(), name, term: $('#cl-term', el).value.trim(), at: new Date().toISOString(), students: [], sessions: [], att: {}, reports: [], warnAbs: 3 };
    list2.push(c); await saveClasses(list2); st.cid = c.id; st.tab = 'roster'; return c;
  };
  // 名簿ファイルを落とす（選ぶ）だけで、授業づくりと名簿入れが一度に終わる
  $('#cl-file', el).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const c = await newClass(); const n = await addRoster(c, await f.text());
    flyIn(n == null ? '授業をつくりました。名簿の列が見つからなかったので、名簿の画面で貼り直してください' : `授業をつくって、${n}人を名簿に入れました`); redraw(el);
  };
}

async function renderClassHome(el, cls) {
  const roster = await loadRoster(cls.id), live = cls.students.filter(s => !s.gone);
  const tabs = [['roster', `名簿 <small>${live.length}</small>`], ['att', `出欠 <small>${cls.sessions.length}</small>`], ['report', `レポート <small>${cls.reports.length}</small>`], ['out', '書き出し']];
  el.innerHTML = `
    <div class="cls-head"><button type="button" class="ghost small" id="cl-back">← 授業の一覧</button><h3>${esc(cls.name)} <small class="note">${esc(cls.term || '')}</small> <button type="button" class="ghost small" id="cl-ren" aria-label="授業の名前を変える">✎ 名前</button></h3></div>
    <div class="tabs cls-tabs" role="tablist">${tabs.map(([k, v]) => `<button type="button" class="tab ${st.tab === k ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${st.tab === k}">${v}</button>`).join('')}</div>
    <div id="cl-body"></div>`;
  $('#cl-back', el).onclick = () => { st.cid = null; redraw(el); };
  $('#cl-ren', el).onclick = async () => { const v = await askName('授業の名前を変える', cls.name); if (!v) return; await mutate(cl => { cl.name = v; }); redraw(el); };
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.tab = b.dataset.tab; st.rid = st.sid = st.ses = null; redraw(el); });
  const body = $('#cl-body', el);
  if (st.tab === 'roster') return tabRoster(el, body, cls, roster);
  if (st.tab === 'att') return tabAtt(el, body, cls, roster);
  if (st.tab === 'report') return tabReports(el, body, cls, roster);
  return tabOut(el, body, cls, roster);
}

// ---- 名簿 ----
// 表（CSV・貼り付け）の行を名簿に足す。列が見つからなければ null
async function addRosterRows(cls, text, parsed, { prov = false } = {}) {
  const c = parsed || guessCols(parseTable(text));
  if (c.no < 0 && c.name < 0) return null;
  let add = 0, same = 0;
  const r = await loadRoster(cls.id);
  await mutate(cl => {
    for (const row of c.body) {
      const no = c.no >= 0 ? row[c.no] || '' : '', name = c.name >= 0 ? row[c.name] || '' : '';
      if (!String(no).trim() && !String(name).trim()) continue;
      const hit = findStudent(cl, r, { no, name });
      if (hit) { if (!prov) delete hit.prov; same++; continue; }
      const sid = db.uid(); cl.students.push({ sid, alias: ALIAS(cl.students.length + 1), ...(prov ? { prov: true } : {}) }); r[sid] = { no: String(no).normalize('NFKC').trim(), name: String(name).trim() }; add++;
    }
  });
  await saveRoster(cls.id, r);
  return { add, same };
}
async function addRoster(cls, text) { const r = await addRosterRows(cls, text); return r ? r.add : null; }
function tabRoster(el, body, cls, roster) {
  const live = cls.students.filter(s => !s.gone);
  const provLeft = live.some(s => !s.prov) ? live.filter(s => s.prov) : [];
  body.innerHTML = `
    <div class="card"><h3>名簿を入れる</h3>
      <p class="note">大学の名簿（Excel・CSV）から、学籍番号と氏名の列をコピーして貼るか、ファイルを選んでください。見出しの行があれば、どの列かを自動で見分けます。名簿は<b>この端末の中だけ</b>に置き、AIには渡しません。</p>
      <textarea id="ro-text" rows="5" placeholder="例：&#10;学籍番号	氏名&#10;26A0001	山田 花子&#10;26A0002	佐藤 太郎"></textarea>
      <div class="row end"><label class="filebtn ghost"><input type="file" id="ro-file" accept=".csv,.tsv,.txt" hidden>ファイルから</label><button type="button" class="primary" id="ro-go">名簿に入れる</button></div>
      <p class="note" id="ro-st" role="status"></p></div>
    ${provLeft.length ? `<p class="warn">出欠の記録から仮に入れた人のうち、大学の名簿に見つからない人が ${provLeft.length}人います（番号の打ちまちがいかもしれません）：${provLeft.map(s => esc((roster[s.sid]?.no || '') + ' ' + (roster[s.sid]?.name || ''))).join('、')}。ちがうときは、下の一覧で「外す」を押してください。</p>` : ''}
    <div class="card"><h3>いまの名簿 <small class="note">${live.length}人</small></h3>
      ${live.length ? `<input type="search" id="ro-q" placeholder="名前・番号でさがす" aria-label="名簿をさがす"><ol class="ro-list">${live.map(s => `<li data-q="${esc(keyName(roster[s.sid]?.name) + keyNo(roster[s.sid]?.no))}"><span>${esc(roster[s.sid]?.no || '')}</span> <b>${esc(roster[s.sid]?.name || '（名前なし）')}</b> <small class="note">${s.alias}${s.prov ? '・出欠から仮に' : ''}</small> <button type="button" class="ghost small" data-gone="${s.sid}" aria-label="名簿から外す">外す</button></li>`).join('')}</ol>` : '<p class="note">まだだれもいません。</p>'}
      <p class="note">「受講生001」などは、AIに渡すときの仮名です。画面では本名に戻して見せます。</p></div>
    <details class="card"><summary>この授業を消す</summary><p class="note">名簿・出欠・レポートと印・点数を、この端末からすべて消します。消す前に、自動で控えをとります。</p><button type="button" class="ghost" id="cl-del">この授業を消す</button></details>`;
  const go = async text => {
    const res = await addRosterRows(cls, text);
    if (!res) { $('#ro-st', body).textContent = '学籍番号か氏名の列が見つかりませんでした。見出しの行（学籍番号・氏名）をつけて貼ってみてください。'; return; }
    flyIn(`${res.add}人を名簿に入れました${res.same ? `（${res.same}人はもう入っていました）` : ''}`); redraw(el);
  };
  $('#ro-go', body).onclick = () => go($('#ro-text', body).value);
  $('#ro-file', body).onchange = async e => { const f = e.target.files[0]; if (f) go(await f.text()); };
  $('#ro-q', body)?.addEventListener('input', e => { const q = keyName(e.target.value) || keyNo(e.target.value); body.querySelectorAll('.ro-list li').forEach(li => li.hidden = q && !li.dataset.q.includes(q) && !li.dataset.q.includes(keyNo(e.target.value))); });
  body.querySelectorAll('[data-gone]').forEach(b => b.onclick = async () => {
    if (!await sheetConfirm('この人を名簿から外しますか？\nこれまでの出欠とレポートの記録は残ります（仮名は、ほかの人に使い回しません）。', { ok: '外す', cancel: 'やめる' })) return;
    await mutate(cl => { const s = cl.students.find(x => x.sid === b.dataset.gone); if (s) s.gone = true; }); redraw(el);
  });
  $('#cl-del', body).onclick = async () => {
    if (!await sheetConfirm(`「${cls.name}」を消しますか？\n名簿・出欠・レポート・点数がこの端末から消えます。消す前に控えをとるので、「控え・修理」から戻せます。`, { ok: '消す', cancel: 'やめる' })) return;
    await db.snapshot('授業を消す前の控え');
    const list = (await loadClasses()).filter(c => c.id !== cls.id); await saveClasses(list);
    const all = await db.getKV('classRoster', {}); delete all[cls.id]; await db.setKV('classRoster', all);
    for (const r of cls.reports) await db.del('kv', subKey(r.id));
    st.cid = null; flyIn('授業を消しました'); redraw(el);
  };
}

// ---- 出欠 ----
function attCount(cls, sid) { const n = { p: 0, l: 0, a: 0, e: 0, none: 0 }; for (const s of cls.sessions) { const v = cls.att[s.id]?.[sid]; if (v) n[v]++; else n.none++; } return n; }
function tabAtt(el, body, cls, roster) {
  const live = cls.students.filter(s => !s.gone), warn = Number(cls.warnAbs) || 3;
  const care = live.map(s => ({ s, n: attCount(cls, s.sid) })).filter(x => x.n.a >= warn).sort((a, b) => b.n.a - a.n.a);
  body.innerHTML = `
    ${!live.length ? '<p class="note">名簿がまだでも大丈夫です。出欠の記録を読みこむと、そこに出てくる人で名簿を仮につくります（あとで大学の名簿を入れると、足りない人が足されます）。</p>' : ''}
    <div class="card"><h3>出欠の記録を読みこむ</h3>
      <p class="note">いま使っている記録をそのまま読みこみます：Googleフォームの回答（スプレッドシートを「CSVでダウンロード」）、大学の出席の書き出し、Excelからのコピーなど。日付の列があれば、日ごとに「回」を自動で分けます。読みこんだ人は「出席」になります。</p>
      <textarea id="at-text" rows="4" placeholder="CSVの中身、またはExcelからコピーした表を貼る"></textarea>
      <div class="row end"><label class="small">日付の列がないとき<input type="date" id="at-date" value="${today()}"></label><label class="filebtn ghost"><input type="file" id="at-file" accept=".csv,.tsv,.txt" hidden>ファイルから</label><button type="button" class="primary" id="at-go">読みこむ</button></div>
      <p class="note" id="at-st" role="status"></p></div>
    ${care.length ? `<div class="card cls-care"><h3>気にかけたい人 <small class="note">欠席${warn}回以上</small></h3><p class="note">声をかけるかどうかは、先生が決めてください。</p><ul>${care.map(x => `<li><b>${esc(roster[x.s.sid]?.name || x.s.alias)}</b> <small>${esc(roster[x.s.sid]?.no || '')}</small>　欠席${x.n.a}回${x.n.l ? `・遅刻${x.n.l}回` : ''}</li>`).join('')}</ul><button type="button" class="ghost small" id="at-copy">学籍番号をコピー</button></div>` : ''}
    <div class="card"><h3>回の一覧</h3>
      ${cls.sessions.length ? `<ul class="ses-list">${[...cls.sessions].sort((a, b) => a.date < b.date ? 1 : -1).map(s => { const a = cls.att[s.id] || {}, v = Object.values(a); return `<li><button type="button" class="ghost ses-btn" data-ses="${s.id}"><b>${md(s.date)}</b> ${esc(s.label || '')}<small>出${v.filter(x => x === 'p').length}・遅${v.filter(x => x === 'l').length}・欠${v.filter(x => x === 'a').length}・公${v.filter(x => x === 'e').length}・未${live.length - live.filter(x => a[x.sid]).length}</small></button></li>`; }).join('')}</ul>` : '<p class="note">まだ回がありません。</p>'}
      <div class="row end"><button type="button" class="ghost" id="at-new" ${live.length ? '' : 'disabled'}>今日の回を手でつける</button></div>
      <label class="row small">欠席が <input type="number" id="at-warn" min="1" max="15" value="${warn}" style="width:4.5em"> 回をこえたら、上に「気にかけたい人」として出す</label></div>`;
  const go = async text => {
    const rows = parseTable(text), c = guessCols(rows), r = await loadRoster(cls.id);
    if (c.no < 0 && c.name < 0) { $('#at-st', body).textContent = '学籍番号か氏名の列が見つかりませんでした。'; return; }
    let made = 0;
    if (!live.length) { const m = await addRosterRows(cls, '', c, { prov: true }); made = m?.add || 0; Object.assign(r, await loadRoster(cls.id)); }
    let hit = 0; const lost = [], days = new Set();
    await mutate(cl => {
      for (const row of c.body) {
        const s = findStudent(cl, r, { no: c.no >= 0 ? row[c.no] : '', name: c.name >= 0 ? row[c.name] : '' });
        if (!s) { lost.push((c.no >= 0 ? row[c.no] : '') || (c.name >= 0 ? row[c.name] : '')); continue; }
        const d = (c.time >= 0 && dateOf(row[c.time])) || $('#at-date', body).value || today(); days.add(d);
        let ses = cl.sessions.find(x => x.date === d); if (!ses) { ses = { id: db.uid(), date: d, label: '' }; cl.sessions.push(ses); }
        (cl.att[ses.id] ||= {})[s.sid] = 'p'; hit++;
      }
    });
    await sheetAlert(`${made ? `名簿がまだなかったので、この記録から ${made}人の名簿を仮につくりました。\n\n` : ''}${hit}件を出席にしました（${[...days].sort().map(md).join('・') || '—'}）。${lost.length ? `\n\n名簿に見つからなかった ${lost.length}件：\n${lost.slice(0, 15).join('、')}${lost.length > 15 ? ' ほか' : ''}\n（番号の打ちまちがいかもしれません。回をひらいて、手で直せます）` : ''}\n\n記録のない人は「未」のままです。回をひらくと、まとめて「欠席」にできます。`, { title: '読みこみました' });
    redraw(el);
  };
  $('#at-go', body).onclick = () => go($('#at-text', body).value);
  $('#at-file', body).onchange = async e => { const f = e.target.files[0]; if (f) go(await f.text()); };
  $('#at-new', body).onclick = async () => { const d = $('#at-date', body).value || today(); let id; await mutate(cl => { let s = cl.sessions.find(x => x.date === d); if (!s) { s = { id: db.uid(), date: d, label: '' }; cl.sessions.push(s); } id = s.id; }); st.ses = id; redraw(el); };
  body.querySelectorAll('[data-ses]').forEach(b => b.onclick = () => { st.ses = b.dataset.ses; redraw(el); });
  $('#at-warn', body).onchange = async e => { await mutate(cl => { cl.warnAbs = Math.max(1, Number(e.target.value) || 3); }); redraw(el); };
  $('#at-copy', body)?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(care.map(x => roster[x.s.sid]?.no || '').filter(Boolean).join('\n')); flyIn('学籍番号をコピーしました'); } catch { sheetAlert('コピーできませんでした'); } });
}

async function renderSession(el, cls) {
  const roster = await loadRoster(cls.id), ses = cls.sessions.find(s => s.id === st.ses);
  if (!ses) { st.ses = null; return redraw(el); }
  const live = cls.students.filter(s => !s.gone), a = cls.att[ses.id] || {};
  el.innerHTML = `
    <div class="cls-head"><button type="button" class="ghost small" id="se-back">← ${esc(cls.name)}の出欠</button><h3>${md(ses.date)}の回</h3></div>
    <div class="row"><input id="se-label" value="${esc(ses.label || '')}" placeholder="メモ（例：第5回 グループワーク）" style="flex:1"><input type="date" id="se-date" value="${ses.date}" style="width:auto"></div>
    <p class="note">名前を押すたびに 出 → 遅 → 欠 → 公 → （空）と変わります。</p>
    <div class="row"><button type="button" class="ghost small" id="se-rest">記録のない人を「欠席」に</button><button type="button" class="ghost small" id="se-all">全員を「出席」に</button><input type="search" id="se-q" placeholder="さがす" style="flex:1;min-width:8em"></div>
    <ol class="att-grid">${live.map(s => `<li><button type="button" class="att-btn att-${a[s.sid] || 'none'}" data-sid="${s.sid}" data-q="${esc(keyName(roster[s.sid]?.name) + keyNo(roster[s.sid]?.no))}"><span class="att-mark">${a[s.sid] ? ATT[a[s.sid]][0] : '・'}</span><b>${esc(roster[s.sid]?.name || s.alias)}</b><small>${esc(roster[s.sid]?.no || '')}</small></button></li>`).join('')}</ol>
    <details class="card"><summary>この回を消す</summary><button type="button" class="ghost" id="se-del">この回の記録を消す</button></details>`;
  $('#se-back', el).onclick = () => { st.ses = null; redraw(el); };
  const save = fn => mutate(fn);
  $('#se-label', el).onchange = e => save(cl => { cl.sessions.find(s => s.id === ses.id).label = e.target.value.trim(); });
  $('#se-date', el).onchange = e => e.target.value && save(cl => { cl.sessions.find(s => s.id === ses.id).date = e.target.value; });
  el.querySelectorAll('.att-btn').forEach(b => b.onclick = async () => {
    let v; await save(cl => { const m = (cl.att[ses.id] ||= {}); v = ATT_NEXT[m[b.dataset.sid] || '']; if (v) m[b.dataset.sid] = v; else delete m[b.dataset.sid]; });
    b.className = `att-btn att-${v || 'none'}`; b.querySelector('.att-mark').textContent = v ? ATT[v][0] : '・';
  });
  $('#se-rest', el).onclick = async () => { await save(cl => { const m = (cl.att[ses.id] ||= {}); for (const s of live) if (!m[s.sid]) m[s.sid] = 'a'; }); redraw(el); };
  $('#se-all', el).onclick = async () => { if (!await sheetConfirm('この回の全員を「出席」にしますか？（遅刻・欠席・公欠にしてある人も出席になります）', { ok: '出席にする', cancel: 'やめる' })) return; await save(cl => { const m = (cl.att[ses.id] = {}); for (const s of live) m[s.sid] = 'p'; }); redraw(el); };
  $('#se-q', el).oninput = e => { const q = keyName(e.target.value), qn = keyNo(e.target.value); el.querySelectorAll('.att-grid li').forEach(li => { const d = li.firstElementChild.dataset.q; li.hidden = !!e.target.value && !d.includes(q) && !d.includes(qn); }); };
  $('#se-del', el).onclick = async () => { if (!await sheetConfirm('この回の出欠を消しますか？', { ok: '消す', cancel: 'やめる' })) return; await save(cl => { cl.sessions = cl.sessions.filter(s => s.id !== ses.id); delete cl.att[ses.id]; }); st.ses = null; redraw(el); };
}

// ---- レポート ----
// 提出物のファイルを取りこむ（だれのものかを番号・名前で見分け、名前と番号を伏せて置く）
async function importSubs(cls, rep, files, { quiet = false } = {}) {
  const roster = await loadRoster(cls.id), book = await keyOf(cls);
  const { readPaperFile } = await import('./fileread.js');
  let ok = 0, unknown = 0; const bad = [];
  const s2 = await loadSubs(rep.id);
  for (const f of files) {
    let text; try { text = await readPaperFile(f); } catch (er) { bad.push(`${f.name}（${er.message}）`); continue; }
    const s = whoseFile(cls, roster, f.name, text);
    if (s) { s2[s.sid] = { ...(s2[s.sid] || {}), text: mask(text, book), file: mask(f.name, book), at: new Date().toISOString(), auto: null, marks: null, miss: null, marked: false }; ok++; }
    else { s2['u-' + db.uid()] = { text: mask(text, book), file: mask(f.name, book), at: new Date().toISOString() }; unknown++; }
  }
  await saveSubs(rep.id, s2);
  const noRoster = !cls.students.filter(s => !s.gone).length;
  await sheetAlert(`${noRoster ? `${unknown}件の提出物を入れました。` : `${ok}人ぶんを入れました。`}${unknown ? (noRoster ? `\n名簿がまだなので、${unknown}件は「だれのものか」をまだ決めていません。名簿を入れると、自動で見分けます。` : `\nだれのものか分からないものが${unknown}件あります。画面で選んでください。`) : ''}${bad.length ? `\n\n読めなかったもの：\n${bad.join('\n')}\n（PDFは、いまは読めません。Wordかテキストで入れてください）` : ''}`, { title: '取りこみました' });
  return { ok, unknown, bad };
}
// 名簿があとから入ったとき、「だれのものか分からない」ファイルを見分け直す
async function rematch(cls, rep) {
  const s2 = await loadSubs(rep.id), unk = Object.keys(s2).filter(k => k.startsWith('u-')); if (!unk.length || !cls.students.length) return 0;
  const roster = await loadRoster(cls.id), book = await keyOf(cls); let n = 0;
  for (const k of unk) {
    const v = s2[k], s = whoseFile(cls, roster, v.file, v.text);
    if (!s || s2[s.sid]) continue;
    s2[s.sid] = { text: mask(v.text, book), file: mask(v.file || '', book), at: v.at, marked: false }; delete s2[k]; n++;
  }
  if (n) await saveSubs(rep.id, s2);
  return n;
}
async function tabReports(el, body, cls) {
  const counts = {}; for (const r of cls.reports) { const s = await loadSubs(r.id); counts[r.id] = { got: Object.keys(s).filter(k => !k.startsWith('u-')).length, done: Object.values(s).filter(x => x.done).length }; }
  const live = cls.students.filter(s => !s.gone).length;
  body.innerHTML = `
    <div class="card rp-quick"><h3>${cls.reports.length ? '新しい課題の提出物を入れる' : '提出物を入れる'}</h3>
      <p class="note">Word（.docx）やテキストを<b>まとめて</b>入れるだけで始められます。課題の名前は「${esc(autoRepTitle(cls))}」と仮につけ、評価のしかたは<b>ルーブリック</b>で始めます。名前もしかたも、あとからいつでも変えられます。</p>
      <div class="row"><label class="filebtn primary"><input type="file" id="rq-files" accept=".docx,.txt,.md" multiple hidden>ファイルを選ぶ</label></div></div>
    <div class="cls-list">${cls.reports.map(r => `<button type="button" class="card cls-card" data-rep="${r.id}"><b>${esc(r.title)}</b><small>${EV_PRESETS[r.ev.kind]?.name || ''}${r.due ? `・締め切り ${md(r.due)}` : ''}　提出 ${counts[r.id].got}/${live}・読み終わり ${counts[r.id].done}</small><small class="cls-go">押すと、提出物を入れる・読む画面へ ›</small></button>`).join('') || '<p class="note">まだレポートがありません。</p>'}</div>
    <details class="card"><summary>名前や評価のしかたを先に決めてから足す <small class="note">（決めなくても大丈夫です）</small></summary>
      <div class="grid2"><label>課題の名前 <small class="note">（空なら「${esc(autoRepTitle(cls))}」）</small><input id="rp-title" placeholder="例：第1回レポート「地域で暮らすこと」"></label><label>締め切り（任意）<input type="date" id="rp-due"></label></div>
      <p class="small">評価のしかた <small class="note">あとから観点も段階も変えられます</small></p>
      <div class="chips ev-kinds" role="radiogroup">${Object.entries(EV_PRESETS).map(([k, p], i) => `<button type="button" class="chip" data-kind="${k}" aria-pressed="${i === 0}" title="${esc(p.line)}">${esc(p.name)}</button>`).join('')}</div>
      <p class="note" id="rp-line">${esc(EV_PRESETS.rubric.line)}</p>
      <div class="row end"><span class="note">押すと、提出物（Word）を入れる画面に進みます →</span><button type="button" class="primary" id="rp-add">足して、提出物を入れる</button></div></details>`;
  let kind = 'rubric';
  body.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; body.querySelectorAll('[data-kind]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#rp-line', body).textContent = EV_PRESETS[kind].line; });
  body.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => { st.rid = b.dataset.rep; redraw(el); });
  $('#rp-add', body).onclick = async () => {
    const title = $('#rp-title', body).value.trim() || autoRepTitle(cls);
    const r = { id: db.uid(), title, due: $('#rp-due', body).value, ev: cloneEv(kind), at: new Date().toISOString() };
    await mutate(cl => { cl.reports.push(r); }); st.rid = r.id; flyIn('レポートを足しました。観点を先生の言葉に直してから、提出物を入れましょう'); redraw(el);
  };
  // いちばん短い道：ファイルを入れる → 仮の名前のレポートができて、そのまま取りこむ
  $('#rq-files', body).onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    const r = { id: db.uid(), title: autoRepTitle(cls), due: '', ev: cloneEv('rubric'), at: new Date().toISOString() };
    await mutate(cl => { cl.reports.push(r); });
    await importSubs(cls, r, files); st.rid = r.id; redraw(el);
  };
}

const evToText = ev => ({ items: ev.items.map(i => [i.name, i.hint || '', ...(ev.levels?.length && (Number(i.w) || 1) !== 1 ? ['×' + i.w] : [])].join('｜').replace(/｜$/, '')).join('\n'), levels: (ev.levels || []).map(l => `${l.pt} ${l.l}`).join('\n'), overall: (ev.overall || []).map(l => `${l.pt} ${l.l}`).join('\n') });
const textToLevels = t => String(t || '').split(/\n/).map(x => x.trim()).filter(Boolean).map(x => { const m = x.normalize('NFKC').match(/^(-?\d+(?:\.\d+)?)\s*[:：、,]?\s*(.+)$/); return m ? { pt: Number(m[1]), l: m[2].trim() } : { pt: 0, l: x }; });
function textToItems(t, old) {
  return String(t || '').split(/\n/).map(x => x.trim()).filter(Boolean).map(x => {
    const [name, hint = '', w = ''] = x.split(/[｜|]/).map(s => s.trim());
    const prev = old.find(o => o.name === name);
    return { id: prev?.id || db.uid(), name, hint: /^[×x*]/.test(hint) ? '' : hint, w: Number(((/^[×x*]/.test(hint) ? hint : w) || '').replace(/^[×x*]/, '')) || 1 };
  });
}

async function renderReport(el, cls) {
  const rep = cls.reports.find(r => r.id === st.rid); if (!rep) { st.rid = null; return redraw(el); }
  const re = await rematch(cls, rep); if (re) flyIn(`名簿と照らして、${re}人ぶんのファイルがだれのものか分かりました`);
  const roster = await loadRoster(cls.id), subs = await loadSubs(rep.id), ev = rep.ev, live = cls.students.filter(s => !s.gone);
  const not = live.filter(s => !subs[s.sid]), unk = Object.entries(subs).filter(([k]) => k.startsWith('u-'));
  const noMark = live.filter(s => subs[s.sid] && !subs[s.sid].marked);
  const T = evToText(ev), mx = maxOf(ev);
  const nm = s => esc(roster[s.sid]?.name || s.alias);
  el.innerHTML = `
    <div class="cls-head"><button type="button" class="ghost small" id="rp-back">← ${esc(cls.name)}のレポート</button><h3>${esc(rep.title)} <button type="button" class="ghost small" id="rp-ren" aria-label="課題の名前を変える">✎ 名前</button></h3></div>
    <div class="cls-steps">
      <details class="card" ${ev.items.length ? '' : 'open'}><summary><b>① 評価のしかた</b>　${esc(EV_PRESETS[ev.kind]?.name || '')}・観点${ev.items.length}つ${mx != null ? `・満点${mx}点` : ''}</summary>
        <label>観点（1行に1つ。「観点｜見るところ」。${ev.levels?.length ? '重みは「｜×2」' : ''}）<textarea id="ev-items" rows="${Math.max(3, ev.items.length + 1)}">${esc(T.items)}</textarea></label>
        ${ev.kind === 'deduct' ? `<label>満点（はじめの点）<input type="number" id="ev-base" value="${Number(ev.base) || 0}" style="width:6em"></label>` : ''}
        ${ev.levels?.length || ['rubric', 'check', 'deduct'].includes(ev.kind) ? `<label>観点ごとの段階（1行に1つ。「点 ことば」）<textarea id="ev-levels" rows="${Math.max(2, ev.levels.length)}">${esc(T.levels)}</textarea></label>` : ''}
        ${ev.overall?.length || ['grade', 'pass'].includes(ev.kind) ? `<label>全体の判定（1行に1つ。「点 ことば」）<textarea id="ev-overall" rows="${Math.max(2, ev.overall.length)}">${esc(T.overall)}</textarea></label>` : ''}
        <p class="note">観点は、トモリが印をつける場所にもなります。授業で学生に示した言葉に合わせると、印の精度が上がります。</p>
        <div class="row end"><button type="button" class="primary small" id="ev-save">このしかたで決める</button></div></details>
      <div class="card"><b>② 提出物を入れる</b>　<span class="note">${live.length - not.length}/${live.length}人</span>
        <p class="note">Word（.docx）やテキストを<b>まとめて</b>選べます。ファイルの名前か本文の頭にある学籍番号・氏名から、だれのものかを自動で見分けます。取りこむときに名前と番号を伏せた形で置きます。</p>
        <div class="row"><label class="filebtn primary"><input type="file" id="sb-files" accept=".docx,.txt,.md" multiple hidden>ファイルをまとめて入れる</label><button type="button" class="ghost" id="sb-paste">貼り付けて1人ぶん入れる</button></div>
        ${unk.length ? `<p class="warn">だれのものか分からないファイルが ${unk.length}件あります。</p><ul class="unk-list">${unk.map(([k, v]) => `<li>${esc(v.file || '（名前なし）')} → <select data-unk="${k}"><option value="">えらぶ</option>${not.map(s => `<option value="${s.sid}">${nm(s)} ${esc(roster[s.sid]?.no || '')}</option>`).join('')}</select> <button type="button" class="ghost small" data-unkdel="${k}">消す</button></li>`).join('')}</ul>` : ''}
        ${not.length ? `<details><summary>まだ届いていない ${not.length}人</summary><p class="small">${not.map(s => `${nm(s)}（${esc(roster[s.sid]?.no || '')}）`).join('、')}</p><div class="row"><button type="button" class="ghost small" id="sb-copyno">学籍番号をコピー</button><button type="button" class="ghost small" id="sb-draft">お知らせの文例</button></div></details>` : ''}</div>
      <div class="card"><b>③ トモリに印を頼む</b>　<span class="note">印がまだ ${noMark.length}人</span>
        <p class="note">観点ごとに「見るべき箇所」を本文から抜き出して、印をつけます。点数はつけません。送るのは名前を伏せた本文だけで、送る前に中身をのぞけます。</p>
        <div class="row"><select id="mk-n" style="width:auto"><option value="1">1人ぶん</option><option value="5">5人ぶん</option><option value="10" selected>10人ぶん</option><option value="all">まだの人ぜんぶ</option></select><button type="button" class="primary" id="mk-go" ${noMark.length && ev.items.length ? '' : 'disabled'}>印を頼む</button></div></div>
      <div class="card akari-map" id="amap"></div>
      <div class="card"><b>④ 読んで、先生が点をつける</b> <span class="note">名前を押すと、いつでも点を見直せます</span>
        <ol class="sub-list">${live.filter(s => subs[s.sid]).map(s => { const x = subs[s.sid], t = totalOf(ev, x); return `<li><button type="button" class="ghost sub-btn ${x.done ? 'done' : ''}" data-sid="${s.sid}"><b>${nm(s)}</b><small>${esc(roster[s.sid]?.no || '')}</small><span>${x.marked ? '🦉' : ''}${t?.score != null ? ` ${t.score}点` : ''}${t?.overall ? ` ${esc(t.overall)}` : ''}${x.done ? ' ✓' : ''}</span></button></li>`; }).join('') || '<p class="note">提出物が入ると、ここに並びます。</p>'}</ol></div>
    </div>
    <details class="card"><summary>やり直す・消す</summary>
      <p class="note">どれも、消す前に自動で控えをとります（「控え・修理」から戻せます）。</p>
      <div class="row"><button type="button" class="ghost" id="rp-zero">点だけ全部消す（提出物と印は残す）</button><button type="button" class="ghost" id="rp-unmark">印をつけ直す（印と点を消す）</button><button type="button" class="ghost" id="rp-del">このレポートを丸ごと消す</button></div></details>`;
  $('#rp-back', el).onclick = () => { st.rid = null; redraw(el); };
  $('#rp-zero', el).onclick = async () => {
    if (!await sheetConfirm(`「${rep.title}」の全員の点（段階・判定）と「読み終わり」を消しますか？\n提出物・印・メモは残ります。`, { ok: '点を消す', cancel: 'やめる' })) return;
    await db.snapshot('点を消す前の控え'); await serial(async () => { const s2 = await loadSubs(rep.id); for (const v of Object.values(s2)) { v.pick = {}; v.done = false; } await saveSubs(rep.id, s2); }); st.undo = []; flyIn('点を消しました'); redraw(el);
  };
  $('#rp-unmark', el).onclick = async () => {
    if (!await sheetConfirm(`「${rep.title}」の印と点を消して、印を頼む前に戻しますか？\n提出物とメモは残ります。観点を直したあとに使います。`, { ok: '戻す', cancel: 'やめる' })) return;
    await db.snapshot('印をつけ直す前の控え'); await serial(async () => { const s2 = await loadSubs(rep.id); for (const v of Object.values(s2)) { v.pick = {}; v.done = false; v.marks = null; v.miss = null; v.tags = null; v.marked = false; } await saveSubs(rep.id, s2); }); await mutate(cl => { const r = cl.reports.find(x => x.id === rep.id); if (r) delete r.map; }); st.undo = []; flyIn('印をつける前に戻しました'); redraw(el);
  };
  $('#rp-ren', el).onclick = async () => { const v = await askName('課題の名前を変える', rep.title); if (!v) return; await mutate(cl => { cl.reports.find(x => x.id === rep.id).title = v; }); redraw(el); };
  $('#ev-save', el).onclick = async () => {
    await mutate(cl => { const r = cl.reports.find(x => x.id === rep.id); r.ev.items = textToItems($('#ev-items', el).value, r.ev.items); if ($('#ev-levels', el)) r.ev.levels = textToLevels($('#ev-levels', el).value); if ($('#ev-overall', el)) r.ev.overall = textToLevels($('#ev-overall', el).value); if ($('#ev-base', el)) r.ev.base = Number($('#ev-base', el).value) || 0; });
    flyIn('評価のしかたを決めました'); redraw(el);
  };
  const book = await keyOf(cls);
  const put = async (sid, text, file) => { const s2 = await loadSubs(rep.id); s2[sid] = { ...(s2[sid] || {}), text: mask(text, book), file: mask(file || '', book), at: new Date().toISOString(), auto: null, marks: null, miss: null, marked: false }; await saveSubs(rep.id, s2); };
  $('#sb-files', el).onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    await importSubs(cls, rep, files); redraw(el);
  };
  $('#sb-paste', el).onclick = () => {
    const sh = openSheet({ title: '貼り付けて入れる', html: `<label>だれのレポート<select id="ps-who">${live.map(s => `<option value="${s.sid}">${nm(s)} ${esc(roster[s.sid]?.no || '')}${subs[s.sid] ? '（入れ直す）' : ''}</option>`).join('')}</select></label><label>本文<textarea id="ps-text" rows="8"></textarea></label><div class="row end"><button type="button" class="primary" id="ps-go">入れる</button></div>` });
    $('#ps-go', sh.body).onclick = async () => { const t = $('#ps-text', sh.body).value.trim(); if (!t) return; await put($('#ps-who', sh.body).value, t, '貼り付け'); sh.close(); redraw(el); };
  };
  el.querySelectorAll('[data-unk]').forEach(sel => sel.onchange = async () => { if (!sel.value) return; const s2 = await loadSubs(rep.id), v = s2[sel.dataset.unk]; delete s2[sel.dataset.unk]; s2[sel.value] = { ...v, marked: false }; await saveSubs(rep.id, s2); redraw(el); });
  el.querySelectorAll('[data-unkdel]').forEach(b => b.onclick = async () => { const s2 = await loadSubs(rep.id); delete s2[b.dataset.unkdel]; await saveSubs(rep.id, s2); redraw(el); });
  $('#sb-copyno', el)?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(not.map(s => roster[s.sid]?.no || '').filter(Boolean).join('\n')); flyIn('学籍番号をコピーしました'); } catch { sheetAlert('コピーできませんでした'); } });
  $('#sb-draft', el)?.addEventListener('click', () => {
    const t = `${cls.name}「${rep.title}」がまだ届いていません。${rep.due ? `締め切りは${md(rep.due)}でした。` : ''}事情があるときは、早めに知らせてください。いっしょに方法を考えます。`;
    const sh = openSheet({ title: 'お知らせの文例', html: `<p class="note">先生が大学のメールや授業のシステムから、ご自分で送るための文例です。トモリからはどこにも送りません。</p><textarea rows="5" id="dr-t">${esc(t)}</textarea><div class="row end"><button type="button" class="primary" id="dr-c">コピー</button></div>` });
    $('#dr-c', sh.body).onclick = async () => { try { await navigator.clipboard.writeText($('#dr-t', sh.body).value); flyIn('コピーしました'); sh.close(); } catch { sheetAlert('コピーできませんでした'); } };
  });
  $('#mk-go', el).onclick = async () => {
    const n = $('#mk-n', el).value, pick = n === 'all' ? noMark : noMark.slice(0, Number(n));
    const { ask } = await import('./ai.js');
    const sys = markSystem(ev, rep.title);
    const jobs = pick.map(s => ({ customId: `class-${rep.id}-${s.sid}`, system: sys, user: `（${s.alias}のレポート）\n\n${subs[s.sid].text}` }));
    let res; try { res = await ask(jobs, { title: `印を頼む（${jobs.length}人ぶん）`, maxTokens: 900 + 250 * ev.items.length, book }); } catch (er) { sheetAlert('頼めませんでした：' + er.message); return; }
    if (!res?.results?.length) return;
    const s2 = await loadSubs(rep.id); let got = 0, lost = 0;
    for (const r of res.results) { const sid = r.customId.split('-').slice(2).join('-'); if (!s2[sid]) continue; const p = parseMarks(r.text, ev, s2[sid].text); s2[sid].marks = p.marks; s2[sid].miss = p.miss; s2[sid].tags = p.tags; s2[sid].marked = true; got++; lost += Object.values(p.miss).flat().length; }
    await saveSubs(rep.id, s2);
    flyIn(`${got}人ぶんに印をつけました${lost ? `（本文に見つからない抜き出しが${lost}件。印にはしていません）` : ''}`); redraw(el);
  };
  el.querySelectorAll('.sub-btn').forEach(b => b.onclick = () => { st.sid = b.dataset.sid; redraw(el); });
  drawMap($('#amap', el), el, cls, rep, subs, roster, book);
  $('#rp-del', el).onclick = async () => { if (!await sheetConfirm(`「${rep.title}」と、その提出物・印・点数を消しますか？\n消す前に控えをとります。`, { ok: '消す', cancel: 'やめる' })) return; await db.snapshot('レポートを消す前の控え'); await mutate(cl => { cl.reports = cl.reports.filter(r => r.id !== rep.id); }); await db.del('kv', subKey(rep.id)); st.rid = null; redraw(el); };
}

// ---- 1人ぶんを読む・点をつける ----
async function renderMarkView(el, cls) {
  const rep = cls.reports.find(r => r.id === st.rid), roster = await loadRoster(cls.id), subs = await loadSubs(rep.id), ev = rep.ev;
  const order = cls.students.filter(s => !s.gone && subs[s.sid]), i = order.findIndex(s => s.sid === st.sid), s = order[i], x = subs[st.sid];
  if (!s || !x) { st.sid = null; return redraw(el); }
  const book = await keyOf(cls), show = t => unmask(t, book);
  x.auto ||= autoMarks(x.text);
  // 印の場所を集める（観点の印 → 端末の目印の順。重なるところは先のものを優先）
  const spans = [];
  ev.items.forEach((it, k) => (x.marks?.[it.id] || []).forEach(q => { const p = locate(x.text, q); if (p) spans.push({ from: p[0], to: p[1], cls: 'cm' + (k % COLORS), tip: it.name }); }));
  for (const a of AUTO) if (st.layers[a.id]) (x.auto[a.id] || []).forEach(([f, t]) => spans.push({ from: f, to: t, cls: 'am am-' + a.id, tip: a.name }));
  spans.sort((a, b) => a.from - b.from);
  let html = '', at = 0;
  for (const sp of spans) { if (sp.from < at) continue; html += esc(show(x.text.slice(at, sp.from))) + `<mark class="${sp.cls}" title="${esc(sp.tip)}">${esc(show(x.text.slice(sp.from, sp.to)))}</mark>`; at = sp.to; }
  html += esc(show(x.text.slice(at)));
  if (st.undo[0]?.sid && st.undo[0].rid !== rep.id) st.undo = [];
  const undoMine = st.undo.filter(u => u.sid === s.sid);
  const t = totalOf(ev, x), pick = x.pick || {}, len = [...x.text.replace(/\s/g, '')].length;
  el.innerHTML = `
    <div class="cls-head"><button type="button" class="ghost small" id="mv-back">← ${esc(rep.title)}</button>
      <h3>${esc(roster[s.sid]?.name || s.alias)} <small class="note">${esc(roster[s.sid]?.no || '')}　${i + 1}/${order.length}人め</small></h3><button type="button" class="ghost small mv-jump" id="mv-jump">↓ 点をつける</button></div>
    <div class="mv-wrap">
      <article class="card mv-text" tabindex="0" aria-label="レポートの本文">${html.replace(/\n/g, '<br>')}</article>
      <aside class="card mv-side">
        <p class="note">字数 約${len.toLocaleString()}字${x.file ? `・${esc(show(x.file))}` : ''}</p>
        ${ev.items.map((it, k) => { const q = x.marks?.[it.id], m = x.miss?.[it.id]; return `<div class="mv-item"><p><span class="cdot cm${k % COLORS}"></span><b>${esc(it.name)}</b>${ev.levels?.length && (Number(it.w) || 1) !== 1 ? ` <small>×${it.w}</small>` : ''}</p>
          <p class="note">${!x.marked ? '印はまだです' : q?.length ? `印 ${q.length}か所 <button type="button" class="ghost small" data-jump="cm${k % COLORS}">見る</button>` : 'トモリには見当たりませんでした（先生の目で確かめてください）'}${m?.length ? `<br>本文に見つからない抜き出し${m.length}件（印にしていません）` : ''}</p>
          ${ev.levels?.length ? `<div class="chips">${ev.levels.map((l, j) => `<button type="button" class="chip" data-it="${it.id}" data-lv="${j}" aria-pressed="${pick[it.id] === j}">${esc(l.l)}<small> ${l.pt * (Number(it.w) || 1)}</small></button>`).join('')}</div>` : ''}</div>`; }).join('')}
        ${ev.overall?.length ? `<div class="mv-item"><p><b>全体の判定</b></p><div class="chips">${ev.overall.map((l, j) => `<button type="button" class="chip" data-it="overall" data-lv="${j}" aria-pressed="${pick.overall === j}">${esc(l.l)}</button>`).join('')}</div></div>` : ''}
        ${ev.levels?.length || ev.overall?.length ? `<p class="note mv-howfix">点を直すとき：ほかの段階を押すと付けかわります。同じ段階をもう一度押すと外れます。</p>` : ''}
        <div class="row mv-fix">${undoMine.length ? `<button type="button" class="ghost small" id="mv-undo">↶ 1つ戻す</button>` : ''}${Object.keys(pick).length || x.done ? `<button type="button" class="ghost small" id="mv-clear">この人の点を消す</button>` : ''}</div>
        ${t?.score != null ? `<p class="mv-total">合計 <b>${t.score}</b>${maxOf(ev) != null ? ` / ${maxOf(ev)}` : ''}点</p>` : ''}
        <label>先生のメモ（成績の表に出せます）<textarea id="mv-note" rows="3">${esc(show(x.note || ''))}</textarea></label>
        <details><summary class="small">端末の目印（0円・どこにも送らない）</summary>${AUTO.map(a => `<label class="row small"><input type="checkbox" data-layer="${a.id}" ${st.layers[a.id] ? 'checked' : ''}><span class="am am-${a.id}">${a.name}</span> ${(x.auto[a.id] || []).length}</label>`).join('')}</details>
        <div class="row end"><button type="button" class="ghost" id="mv-prev" ${i > 0 ? '' : 'disabled'}>‹ 前</button><button type="button" class="primary" id="mv-done">${x.done ? '読み終わり ✓ 次へ' : '読み終わり・次へ'}</button></div>
      </aside></div>`;
  const sid0 = st.sid, save = fn => serial(async () => { const s2 = await loadSubs(rep.id); if (s2[sid0]) fn(s2[sid0]); await saveSubs(rep.id, s2); });
  $('#mv-back', el).onclick = () => { st.sid = null; redraw(el); };
  $('#mv-jump', el).onclick = () => $('.mv-side', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
  const remember = () => { st.undo.push({ rid: rep.id, sid: sid0, pick: { ...(x.pick || {}) }, done: !!x.done }); if (st.undo.length > 30) st.undo.shift(); };
  $('#mv-undo', el)?.addEventListener('click', async () => { let u; for (let k = st.undo.length - 1; k >= 0; k--) if (st.undo[k].sid === sid0) { u = st.undo.splice(k, 1)[0]; break; } if (!u) return; await save(y => { y.pick = u.pick; y.done = u.done; }); flyIn('1つ戻しました'); redraw(el); });
  $('#mv-clear', el)?.addEventListener('click', async () => { if (!await sheetConfirm('この人の点（段階と判定）を消して、「読み終わり」も外しますか？\nメモと印は残ります。消したあとも「↶ 1つ戻す」で戻せます。', { ok: '消す', cancel: 'やめる' })) return; remember(); await save(y => { y.pick = {}; y.done = false; }); redraw(el); });
  el.querySelectorAll('[data-lv]').forEach(b => b.onclick = async () => { remember(); await save(y => { y.pick ||= {}; const k = b.dataset.it, v = Number(b.dataset.lv); y.pick[k] = y.pick[k] === v ? undefined : v; if (y.pick[k] === undefined) delete y.pick[k]; }); redraw(el); });
  el.querySelectorAll('[data-layer]').forEach(c => c.onchange = () => { st.layers[c.dataset.layer] = c.checked; redraw(el); });
  el.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const m = $('.mv-text mark.' + b.dataset.jump, el); m?.scrollIntoView({ behavior: 'smooth', block: 'center' }); m?.classList.add('glow'); setTimeout(() => m?.classList.remove('glow'), 1600); });
  $('#mv-note', el).onchange = e => save(y => { y.note = mask(e.target.value, book); }); // メモも、名前を伏せた形で置く
  $('#mv-prev', el).onclick = () => { st.sid = order[i - 1].sid; redraw(el); };
  $('#mv-done', el).onclick = async () => {
    await save(y => { y.note = mask($('#mv-note', el).value, book); y.done = true; });
    const nx = order.slice(i + 1).find(o => !subs[o.sid].done) || order[i + 1];
    if (nx) { st.sid = nx.sid; } else { st.sid = null; flyIn('ここまで読み終わりました。おつかれさまでした'); }
    redraw(el); window.scrollTo({ top: 0 });
  };
}

// ---- 書き出し（成績の表） ----
async function tabOut(el, body, cls, roster) {
  body.innerHTML = `
    <div class="card"><h3>成績の表（CSV）</h3>
      <p class="note">学籍番号・氏名・出欠の数・レポートごとの点を1枚の表にします。Excelで開けます。大学のシステムへ入れるときの下書きにどうぞ。ファイルは、この端末に保存されるだけです。</p>
      <label class="row small"><input type="checkbox" id="out-note"> 先生のメモも入れる</label>
      <label class="row small"><input type="checkbox" id="out-alias"> 本名ではなく仮名（受講生001など）で出す</label>
      <div class="row end"><button type="button" class="primary" id="out-go">表をつくる</button></div>
      <p class="note">本名の入った表は、取り扱いに気をつけてください（共有のフォルダに置かない、など）。</p>
      <div id="out-tsv" hidden><p class="note">ファイルが保存されないときは、下の表をコピーして、Excelの左上のセルに貼ってください。</p><textarea rows="6" readonly></textarea><div class="row end"><button type="button" class="ghost small" id="out-copy">表をコピー</button></div></div></div>`;
  $('#out-copy', body).onclick = async () => { const ta = $('#out-tsv textarea', body); try { await navigator.clipboard.writeText(ta.value); flyIn('表をコピーしました'); } catch { ta.select(); sheetAlert('自動でコピーできませんでした。表の中を選んであるので、Ctrl+C（Macは ⌘C）でコピーしてください。'); } };
  $('#out-go', body).onclick = async () => {
    const withNote = $('#out-note', body).checked, alias = $('#out-alias', body).checked, book = await keyOf(cls);
    const head = ['学籍番号', '氏名', '出席', '遅刻', '欠席', '公欠', '記録なし'];
    const subsAll = {}; for (const r of cls.reports) { subsAll[r.id] = await loadSubs(r.id); head.push(`${r.title}${r.ev.levels?.length ? '（点）' : ''}`); if (r.ev.overall?.length) head.push(`${r.title}（判定）`); if (withNote) head.push(`${r.title}（メモ）`); }
    const rows = [head];
    for (const s of cls.students.filter(s => !s.gone)) {
      const n = attCount(cls, s.sid), row = [alias ? '' : roster[s.sid]?.no || '', alias ? s.alias : roster[s.sid]?.name || s.alias, n.p, n.l, n.a, n.e, n.none];
      for (const r of cls.reports) { const x = subsAll[r.id][s.sid], tt = totalOf(r.ev, x); row.push(!x ? '未提出' : tt?.score ?? ''); if (r.ev.overall?.length) row.push(x ? tt?.overall || '' : ''); if (withNote) row.push(x?.note ? (alias ? x.note : unmask(x.note, book)) : ''); }
      rows.push(row);
    }
    const csv = '\uFEFF' + rows.map(r => r.map(v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `成績の表_${cls.name}_${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    flyIn('成績の表をつくりました');
    // 保存できない画面（アプリの中の窓など）のときのために、Excelへ貼れる形でも見せる
    const tsv = rows.map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
    $('#out-tsv', body).hidden = false; $('#out-tsv textarea', body).value = tsv;
  };
}

// ---------- 灯の地図（KOJIの案 12-17）：同じつまずきを人数つきでまとめる ----------
// 91本に同じことを書くかわりに、多い順に授業で全体へ1回話す。個別のことばが要るのは、地図からはみ出した数人だけ。
// トモリがするのは「まとめる」ことだけ。どれを話すか・だれに声をかけるかは先生が決める。名前は伏せたまま。
// 考え方のもと（書誌は 2026-12-17 に確認。中身は二次資料での確認）：
//   Hattie, J., & Timperley, H. (2007). The power of feedback. Review of Educational Research, 77(1), 81–112.（よいフィードバックは「どこを目指す／いまどこ／次に何を」に答える）
//   Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257–285.
const tagKey = t => String(t || '').normalize('NFKC').replace(/[\s　、。・「」『』（）()]/g, '');
export function mapGroups(ev, subs, rep) {
  const out = {};
  for (const it of ev.items) {
    const ai = rep.map?.[it.id];
    let groups;
    if (ai?.length) groups = ai.map(g => ({ name: g.name, sids: g.sids.filter(id => subs[id]?.tags?.[it.id]) })).filter(g => g.sids.length);
    else { const m = new Map(); for (const [sid, x] of Object.entries(subs)) { const t = x.tags?.[it.id]; if (!t || sid.startsWith('u-')) continue; const k = tagKey(t); if (!m.has(k)) m.set(k, { name: t, sids: [] }); m.get(k).sids.push(sid); } groups = [...m.values()]; }
    out[it.id] = groups.sort((a, b) => b.sids.length - a.sids.length);
  }
  return out;
}
async function drawMap(box, el, cls, rep, subs, roster, book) {
  const ev = rep.ev, groups = mapGroups(ev, subs, rep), talk = rep.talk || {};
  const tagged = Object.entries(subs).filter(([k, x]) => !k.startsWith('u-') && x.tags && Object.keys(x.tags).length);
  const nm = sid => esc(roster[sid]?.name || cls.students.find(s => s.sid === sid)?.alias || '');
  const lone = [];
  for (const it of ev.items) for (const g of groups[it.id]) if (g.sids.length === 1) lone.push({ it, g });
  const most = Math.max(1, ...ev.items.flatMap(it => groups[it.id].map(g => g.sids.length)));
  box.innerHTML = `<b>⑤ 灯の地図</b>　<span class="note">印をつけた ${tagged.length}人ぶんから</span>
    <p class="note">観点ごとに、同じつまずきを人数つきでまとめます。多いものは授業で全体へ1回話し、個別のことばは「地図からはみ出した人」にだけ。どれを話すかは先生が決めてください。</p>
    ${!tagged.length ? '<p class="note">③で印を頼むと、ここに地図ができます。</p>' : `
    ${ev.items.map((it, k) => groups[it.id].filter(g => g.sids.length > 1).length ? `<div class="map-item"><p><span class="cdot cm${k % COLORS}"></span><b>${esc(it.name)}</b></p><ul class="map-list">${groups[it.id].filter(g => g.sids.length > 1).map(g => { const key = it.id + ':' + tagKey(g.name); return `<li><details><summary><span class="map-bar" style="--w:${Math.round(g.sids.length / most * 100)}%"></span><span class="map-name">${esc(unmask(g.name, book))}</span><b class="map-n">${g.sids.length}人</b></summary><p class="small">${g.sids.map(sid => `<a href="javascript:void 0" data-open-sid="${sid}">${nm(sid)}</a>`).join('、')}</p></details><label class="map-talk"><input type="checkbox" data-talk="${esc(key)}" ${talk[key] ? 'checked' : ''}> 授業で話す</label></li>`; }).join('')}</ul></div>` : '').join('')}
    ${lone.length ? `<details class="map-lone"><summary>地図からはみ出した人（ひとりだけのつまずき） ${new Set(lone.map(x => x.g.sids[0])).size}人</summary><ul>${lone.map(({ it, g }) => `<li><a href="javascript:void 0" data-open-sid="${g.sids[0]}">${nm(g.sids[0])}</a>　${esc(it.name)}：${esc(unmask(g.name, book))}</li>`).join('')}</ul></details>` : ''}
    <div class="row"><button type="button" class="ghost small" id="map-ai" ${tagged.length > 1 ? '' : 'disabled'}>似た言いまわしをトモリにまとめてもらう</button>${rep.map ? '<button type="button" class="ghost small" id="map-reset">まとめ直す前に戻す</button>' : ''}<button type="button" class="ghost small" id="map-copy" ${Object.values(talk).some(Boolean) ? '' : 'disabled'}>「授業で話す」を書き出す</button></div>
    <p class="note">まとめてもらうときに送るのは、上の短い言葉と番号だけです（レポートの本文も名前も送りません）。</p>`}`;
  box.querySelectorAll('[data-open-sid]').forEach(a => a.onclick = () => { st.sid = a.dataset.openSid; redraw(el); });
  box.querySelectorAll('[data-talk]').forEach(c => c.onchange = () => mutate(cl => { const r = cl.reports.find(x => x.id === rep.id); (r.talk ||= {})[c.dataset.talk] = c.checked; }).then(() => { rep.talk = { ...(rep.talk || {}), [c.dataset.talk]: c.checked }; const b = $('#map-copy', box); if (b) b.disabled = !Object.values(rep.talk).some(Boolean); }));
  $('#map-reset', box)?.addEventListener('click', async () => { await mutate(cl => { delete cl.reports.find(x => x.id === rep.id).map; }); redraw(el); });
  $('#map-copy', box)?.addEventListener('click', async () => {
    const lines = []; for (const it of ev.items) for (const g of groups[it.id]) if (rep.talk?.[it.id + ':' + tagKey(g.name)]) lines.push(`・${it.name}：${unmask(g.name, book)}（${g.sids.length}人）`);
    const t = `${rep.title}　授業で全体に話すこと\n${lines.join('\n')}`;
    try { await navigator.clipboard.writeText(t); flyIn('「授業で話す」をコピーしました'); } catch { sheetAlert(t, { title: '授業で話すこと' }); }
  });
  $('#map-ai', box)?.addEventListener('click', async () => {
    const list = []; // 番号. 観点 ｜ 言葉（本文も名前も入れない）
    for (const it of ev.items) for (const [sid, x] of tagged) if (x.tags[it.id]) list.push({ it, sid, t: x.tags[it.id] });
    const sys = `あなたは「Tomori」。大学の先生がレポートの講評をまとめるのを手伝います。下に、観点ごとの「学生がつまずいていそうなこと」の短い言葉が番号つきで並んでいます。同じ意味のものを、観点ごとにまとめてください。
厳守：まとめるだけ。新しいつまずきを足さない。良し悪し・点数を書かない。1つの観点で6つまで。どこにも入らないものは、そのまま1つで置く。
出力の形（観点の数だけ）：
## 観点1
- まとめた名前（15字以内）：1,4,7
- まとめた名前：2`;
    const user = ev.items.map((it, k) => `## 観点${k + 1}：${it.name}\n` + list.map((x, n) => x.it === it ? `${n + 1}. ${x.t}` : '').filter(Boolean).join('\n')).join('\n\n');
    const { ask } = await import('./ai.js');
    let res; try { res = await ask([{ customId: 'classmap-' + rep.id, system: sys, user }], { title: '灯の地図をまとめる', maxTokens: 1500, book }); } catch (er) { sheetAlert('頼めませんでした：' + er.message); return; }
    const text = res?.results?.[0]?.text; if (!text) return;
    const map = {}; const parts = text.split(/^\s*#{1,4}\s*観点\s*([0-9０-９]{1,2})[^\n]*$/m);
    for (let i = 1; i + 1 < parts.length; i += 2) {
      const it = ev.items[Number(parts[i].normalize('NFKC')) - 1]; if (!it) continue;
      map[it.id] = [...parts[i + 1].matchAll(/^\s*[-・]\s*(.+?)\s*[：:]\s*([0-9０-９,，、\s]+)$/gm)].map(m => ({ name: m[1].replace(/[「」]/g, '').slice(0, 30), sids: [...new Set(m[2].normalize('NFKC').split(/[,、\s]+/).map(Number).filter(n => list[n - 1]?.it === it).map(n => list[n - 1].sid))] })).filter(g => g.sids.length);
    }
    if (!Object.keys(map).length) { sheetAlert('まとめの形が読めませんでした。もう一度お試しください（地図は、そのままです）。'); return; }
    await mutate(cl => { cl.reports.find(x => x.id === rep.id).map = map; }); flyIn('似た言いまわしをまとめました'); redraw(el);
  });
}
