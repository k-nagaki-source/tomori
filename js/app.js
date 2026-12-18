// Tomori 本体：画面の切り替えと、今日の机・論文の部屋・設定・控え・育てる
import { MODELS, DESK_SIZE_TOKENS, DEFAULT_MONTHLY_CAP_YEN, DEFAULT_YEN_PER_USD, VERSION, CHANGES, HIGHLIGHTS } from './config.js';
import * as db from './store.js';
import { owlSVG, setMood, flyIn, peekDogs, reward, playOpening, carry, cheer, glow } from './owl.js';
import { walkBy, happyPop, maybeWander } from './dogs.js';
import { feel, setFeel, watchTaps } from './feel.js';
import { mask, unmask, guard, addEntry, detectCandidates, mergeBooks, remapAliases, protectAliases, DEFAULT_LABELS, KIND_NAMES } from './anon.js';
import { lockBook, unlockBook, askPass } from './lock.js';
import { ask, collectBatch, monthUsage, settings as aiSettings } from './ai.js';
import { fixGuide, diffMark, splitChapters, mechanicalCheck, commentSystem, commentUser, secondSystem, secondUser, paperContext, overallSystem, overallUser, STAGES, isRefHead, VIEW_PRESETS, STRENGTHS, panelSystem, panelUser } from './check.js';
import { readPaperFile } from './fileread.js';
import { voiceStatus, installVoice, listen, speak, stopSpeak, initVoice, jaVoices, pickVoice, voicePref, voiceScore } from './voice.js';
import { renderRooms, renderRoom, markTerms, photoTool, maybeAutoHint } from './rooms.js';
import { renderFactPane } from './factcheck.js';
import { ymd, datePill, jpDate } from './datepick.js'; // 日付の欄はどこでもカレンダーで選ぶ
import { openSheet, sheetConfirm, sheetAlert } from './sheet.js';
import { watchIcons } from './icons.js';
import { maybeAkariDay, openInstallSheet, openPromises, promisesDone, isApp } from './akari.js'; // 灯がともる日（v2.0）

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const view = $('#view');
const STATUS = { reading: '下書き待ち', drafted: '下書きあり', finishing: '仕上げ待ち', done: '済' };
const LANES = ['reading', 'drafted', 'finishing', 'done'];
// 論文ごとの提出の締め切り（v1.55）：同じ学生の稿どうしで共有する。過ぎた締め切りは、知らせない（済んだものとみなす）
const DUE_KINDS = [['mid', '中間発表'], ['final', '本提出'], ['exam', '審査']];
const dayDiff = ds => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(ds + 'T00:00') - t) / 864e5); };
const duesOf = (p, all = []) => { if (p.dues && Object.values(p.dues).some(Boolean)) return p.dues; const g = p.alias && !/未登録/.test(p.alias) ? all.filter(x => x.alias === p.alias && x.dues && Object.values(x.dues).some(Boolean)) : []; return g[0]?.dues || {}; };
const nextDue = (p, all) => { const d = duesOf(p, all); return DUE_KINDS.filter(([k]) => d[k]).map(([k, l]) => ({ k, l, date: d[k], d: dayDiff(d[k]) })).filter(x => x.d >= 0).sort((a, b) => a.d - b.d)[0] || null; };
const dueText = x => x.d === 0 ? `${x.l}は今日` : x.d === 1 ? `${x.l}は明日` : `${x.l}まで${x.d}日`;
const AUTO_JA_CAP = 10; // 英語の題名の自動の訳：1回あたり、多くてこの円まで（こえるときは訳さない）
// 状態を色の線ではなく、芽・葉・つぼみ・花の一筆の絵で（色だけに頼らない）
const ST_ICON = {
  reading: '<path d="M12 21v-8"/><path d="M12 13c-.5-3-3-4.5-6-4.5.2 3 2.6 4.8 6 4.5z"/><path d="M12 15c.4-2.6 2.6-4 5.2-3.8-.3 2.6-2.4 4-5.2 3.8z"/>',
  drafted: '<path d="M5 19C5 10 11 5 19 5c0 8-5 14-14 14z"/><path d="M5 19l8-8"/>',
  finishing: '<path d="M12 21v-6"/><path d="M12 15c-3 0-4.5-2.5-4.5-5.5C7.5 6.5 12 3.5 12 3.5s4.5 3 4.5 6c0 3-1.5 5.5-4.5 5.5z"/><path d="M12 15c-1-2-1-5 0-8"/>',
  done: '<circle cx="12" cy="10" r="2.2"/><path d="M12 7.8c-1-3 2-4.5 3-2.3M14.2 10c3-.6 3.8 2.6 1.4 3.2M13.3 12c1.3 2.8-1.5 4.2-2.6 2M9.8 10.5c-3 .5-3.5-2.7-1-3.1M10.6 8.2c-1.8-2.3.6-4.3 2.2-2.6"/><path d="M12 12.3V21"/>'
};
const stIcon = (st, size = 26) => `<svg class="st-ic st-ic-${st}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ST_ICON[st] || ''}</svg>`;

// トモリのひとこと：いちばん先にやることを1つだけ。急かさず、足元を照らす。
function deskGreeting(papers) {
  const n = st => papers.filter(p => p.status === st).length;
  const h = new Date().getHours();
  const hello = h < 4 ? 'おつかれさまです。' : h < 10 ? 'おはようございます。' : h < 18 ? 'こんにちは。' : 'おつかれさまです。'; // 深夜に「おはよう」と言わない
  if (!papers.length) return { mood: 'smile', text: `${hello}論文を入れてもらえたら、となりで一緒に読みますね。` };
  if (n('finishing')) return { mood: 'idea', text: `${hello}仕上げ待ちが${n('finishing')}本あります。先生のひとことで、学生さんの次の一歩が決まります。` };
  if (n('drafted')) return { mood: 'idea', text: `${hello}コメントの下書きが${n('drafted')}本ぶん届いています。まずご自分の目で読んでから、使うところだけカルテに写してくださいね。` };
  if (n('reading')) return { mood: 'fly', text: `${hello}いま${n('reading')}本を読んでいるところです。終わったらお知らせします。` };
  return { mood: 'sleepy', text: `${hello}机の上はすっきりしています。ひと息どうぞ。` };
}

// ---------- 共通 ----------
async function book() { return db.getKV('nameBook', { entries: [] }); }
// 先生の呼び名（端末の設定。はじめは「先生」）。カルテの書き手は 'teacher'（AIは 'トモリ'）で持つ。
async function teacherName() { return (await db.getKV('teacherName', '')) || '先生'; }
const AI_WHO = 'トモリ'; // カルテに書くAIの名前（前の版の記録には 'クロちゃん' が残っている）
const isTeacher = k => !['クロちゃん', 'トモリ'].includes(k.who);
async function labels() { const l = await db.getKV('labels', DEFAULT_LABELS); return l.person === '当事者' ? { ...l, person: DEFAULT_LABELS.person } : l; } // 前の版のはじめの呼び方「当事者」は「協力者」に読みかえる
const show = (b, text) => unmask(text, b); // 画面に出すときだけ本名に戻す

async function refreshUsage() {
  const s = await aiSettings();
  const m = await monthUsage();
  const chip = $('#usage-chip');
  if (!s.apiKey) { chip.textContent = (await db.getKV('aiRoute', 'claude')) === 'claude' ? 'Claudeで聞く（0円）' : '練習モード（0円）'; chip.title = 'AIのキーを入れていないので、APIの料金はかかりません'; chip.className = 'usage-chip'; return; }
  const ratio = m.yen / s.cap;
  chip.textContent = `今月 約${Math.round(m.yen).toLocaleString()}円 ／ 上限 ${s.cap.toLocaleString()}円`;
  chip.className = 'usage-chip' + (ratio >= 0.9 ? ' red' : ratio >= 0.7 ? ' yellow' : '');
}
document.addEventListener('tomori:usage', refreshUsage);

function pileMeter(tokens) {
  const r = Math.min(1, tokens / DESK_SIZE_TOKENS);
  const level = r >= 0.9 ? 'red' : r >= 0.7 ? 'yellow' : 'ok';
  const sheets = Math.max(1, Math.round(r * 12));
  return `<div class="pile ${level}" title="書類の山：机の広さの${Math.round(r * 100)}%">
    <div class="sheets">${'<i></i>'.repeat(sheets)}</div>
    <span>書類の山 ${Math.round(r * 100)}%${level === 'red' ? '（そろそろ新しい机へ）' : level === 'yellow' ? '（高くなってきました）' : ''}</span></div>`;
}

// 鍵帳に名前を足したら、すでに入れてある論文とカルテも、その名前で伏せ直す（あとから足した名前が、古い文に残らないように）。
// 置きかえは端末の中だけ。変わった件数を返す。
async function remaskAll(b) {
  const m = t => typeof t === 'string' && t ? mask(t, b) : t;
  let n = 0;
  for (const p of await db.all('papers')) {
    const before = JSON.stringify([p.text, p.title, p.chapters, p.comments, p.second, p.mech]);
    p.text = m(p.text); p.title = m(p.title);
    p.chapters = (p.chapters || []).map(c => ({ ...c, title: m(c.title), text: m(c.text) }));
    for (const k of Object.keys(p.comments || {})) p.comments[k] = m(p.comments[k]);
    for (const k of Object.keys(p.second || {})) p.second[k] = m(p.second[k]);
    p.mech = (p.mech || []).map(x => ({ ...x, snippet: m(x.snippet) }));
    if (JSON.stringify([p.text, p.title, p.chapters, p.comments, p.second, p.mech]) !== before) { await db.put('papers', p); n++; }
  }
  for (const k of await db.all('karte')) {
    const before = JSON.stringify([k.what, k.next, k.good, k.ask, k.grew]);
    for (const f of ['what', 'next', 'good', 'ask', 'grew']) k[f] = m(k[f]);
    if (JSON.stringify([k.what, k.next, k.good, k.ask, k.grew]) !== before) { await db.put('karte', k); n++; }
  }
  return n;
}

// コメント下書きを頼む文（章ごと＋全体を通した1回）。章ごとの文には、要旨と研究目的を添える。
function commentJobs(p, only = null) {
  const ctx = paperContext(p.chapters), stage = p.stage || 'first';
  const want = p.chapters.filter(c => !isRefHead(c.title) && !/謝辞/.test(c.title) && c.text.length > 30 && !(c.title === '冒頭' && c.text.length < 400));
  const long = want.filter(c => c.text.length >= 120); // 2〜3行しかない章は、頼まない（水増しの指摘になるため）
  const jobs = (long.length ? long : want).filter(c => !only || only.includes(String(c.no)))
    .map(c => ({ customId: `${p.id}-${c.no}`, system: commentSystem(p.mode, stage), user: commentUser(c, p.alias, ctx) }));
  if (jobs.length >= 2 && !only) jobs.push({ customId: `${p.id}-all`, system: overallSystem(p.mode, stage), user: overallUser(p.chapters, p.alias) });
  return jobs;
}

async function karte(paperId, who, what, extra = {}) {
  await db.put('karte', { id: db.uid(), paperId, at: new Date().toISOString(), who, what, ...extra });
}

// ---------- 今日の机 ----------
async function renderDesk() {
  window.__TOMORI_ROOM = 'desk';
  const papers = (await db.all('papers')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const b = await book();
  const mode = await db.getKV('defaultMode', 'thesis');
  const vs = await voiceStatus();
  const count = st => papers.filter(p => p.status === st).length;
  const s0 = await aiSettings(), mu = await monthUsage();
  const route0 = s0.apiKey ? await db.getKV('aiRoute', 'claude') : 'claude';
  const greet = deskGreeting(papers);
  const letter = await (await import('./letter.js')).letterInfo().then(i => ({ ok: !!(i.id || i.local), seen: i.seen, title: i.title || '手紙' })).catch(() => ({ ok: false })); // 手紙は机から1手で（v2.0）
  // 同じ人の稿は、いちばん新しい1枚だけを並べる（前の稿は、下にまとめておく）
  const namedP = p => p.alias && !/未登録/.test(p.alias);
  const byAlias = new Map(); for (const p of papers) if (namedP(p)) { if (!byAlias.has(p.alias)) byAlias.set(p.alias, []); byAlias.get(p.alias).push(p); }
  const olderIds = new Set([...byAlias.values()].flatMap(l => l.slice(1).map(p => p.id)));
  const front = papers.filter(p => !olderIds.has(p.id)), olderList = papers.filter(p => olderIds.has(p.id));
  const draftNo = p => namedP(p) ? byAlias.get(p.alias).length : 1;
  // カードに、先生が書いた「次にやること」を1行だけ添える（その人の、いちばん新しいもの）
  const allK = await db.all('karte'); const nextOf = new Map();
  for (const k of allK.sort((a, b) => a.at.localeCompare(b.at))) if (isTeacher(k) && k.next?.trim()) { const pp = papers.find(x => x.id === k.paperId); if (pp) nextOf.set(namedP(pp) ? pp.alias : pp.id, k.next.trim().split(/\n/)[0]); }
  const nextLine = p => nextOf.get(namedP(p) ? p.alias : p.id);
  // 締め切りのお知らせ（査読の部屋の一覧から。3日前から・当日・すぎたもの）
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const dues = (await db.getKV('reviewList', [])).filter(r => !r.done && r.due).map(r => ({ ...r, d: Math.round((new Date(r.due + 'T00:00') - today0) / 864e5) })).filter(r => r.d <= 3).sort((a, b) => a.d - b.d);
  // しまった査読が、3日以内に消えるときも知らせる（v1.52）
  const shelfSoon = (await db.getKV('reviewShelf', [])).map(x => ({ t: x.row.title, d: 30 - Math.floor((Date.now() - new Date(x.at)) / 864e5) })).filter(x => x.d > 0 && x.d <= 3);
  // スマホで、練習ではない論文があるのに、外へ控えを出して14日以上（または一度も）たっていれば、そっと知らせる
  let outRemind = '';
  if (matchMedia('(pointer: coarse)').matches && papers.some(p => !p.practice0 && !p.practice2)) {
    const last = await db.getKV('lastOutBackup', ''), days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
    if (days === null || days >= 14) outRemind = `${days === null ? 'まだ一度も、' : `${days}日前から、`}この端末の外に控えがありません。スマホは、なくしたり、しばらく開かなかったりすると、中身が消えることがあります。「Googleドライブへ控えを送る」を1回押しておくと安心です。`;
  }
  // 論文の提出の締め切り（7日前から）。済の論文は出さない
  const pDues = front.filter(p => p.status !== 'done').map(p => ({ p, x: nextDue(p, papers) })).filter(o => o.x && o.x.d <= 7).sort((a, c) => a.x.d - c.x.d);
  // 今日の「次の一手」：いま先生の番になっているものを、1つだけ大きく出す（遅れは強調しない）
  let hero = null;
  { const near = dues.find(r => r.d <= 1), pNear = pDues.find(o => o.x.d <= 1);
    const mine = front.filter(p => p.status === 'drafted').sort((a, c) => (c.updatedAt || c.createdAt).localeCompare(a.updatedAt || a.createdAt))[0];
    const fin = front.find(p => p.status === 'finishing');
    const wait = front.find(p => p.status === 'reading' && !p.batchId);
    const nm = p => esc(show(b, p.alias)) + (/未登録/.test(p.alias) ? '' : 'さん');
    if (pNear && !near) hero = { face: 'face-tilt', key: 'p' + pNear.p.id, t: `${nm(pNear.p)}の${pNear.x.l}が${pNear.x.d === 0 ? '今日です' : '明日です'}`, n: nextLine(pNear.p) ? `前に書きとめた次の一手：${esc(show(b, nextLine(pNear.p)))}` : 'カルテを見直して、伝えることを1つにしぼっておきましょう。', go: `#paper/${pNear.p.id}`, b: '論文をひらく' };
    else if (near) hero = { face: 'face-worry', key: 'r' + (near.id ?? near.title), t: `査読「${esc(near.title)}」の締め切りが${near.d < 0 ? 'すぎています' : near.d === 0 ? '今日です' : '明日です'}`, n: 'メモと印は、査読の部屋にそのまま残っています。', go: '#review', b: '査読の部屋へ' };
    else if (mine) { const nx = nextLine(mine), two = draftNo(mine) > 1;
      hero = { face: 'face-idea', t: `${nm(mine)}の${two ? draftNo(mine) + '稿めに' : '論文に'}、下書きが届いています`, n: nx ? `前に書きとめた次の一手：${esc(show(b, nx))}。${two ? '直っているか、くらべてみましょう。' : 'まずご自分の目で読んでみましょう。'}` : 'まずご自分の目で読んでから、使うところだけカルテに写しましょう。', go: two ? `#compare/${mine.id}` : `#paper/${mine.id}`, b: two ? '前の稿とくらべる' : '論文をひらく', alt: two ? `#paper/${mine.id}` : '' }; }
    else if (fin) hero = { face: 'face-smile', t: `${nm(fin)}の論文は、仕上げ待ちです`, n: 'カルテを見直して、返す言葉を整えましょう。', go: `#paper/${fin.id}`, b: '論文をひらく' };
    else if (wait) hero = { face: 'face-tilt', t: `${nm(wait)}の論文が、下書きを待っています`, n: 'トモリに下書きを頼むか、先にご自分の目で読んでみましょう。', go: `#paper/${wait.id}`, b: '論文をひらく' };
  }
  // ごほうびの場面（1日に1回ずつ）：全部が済になった日・夜おそく机をひらいた日
  { const today = new Date().toLocaleDateString('ja-JP'), seen = await db.getKV('rewardSeen', {}), hr = new Date().getHours();
    const allDone = front.length > 0 && front.every(p => p.status === 'done');
    const kind = allDone && seen.done !== today ? 'done' : (hr >= 22 || hr < 4) && seen.night !== today ? 'night' : '';
    if (kind) { seen[kind] = today; await db.setKV('rewardSeen', seen); setTimeout(() => kind === 'done' ? reward('ぜんぶ済になりました。今日はゆっくり休んでください') : peekDogs('夜おそくまで、おつかれさまです。続きは、また明日でも大丈夫です'), 1200); /* 夜は、横切らずに隣に座るだけ */ } }
  view.innerHTML = `
  <div class="desk-top${hero ? ' has-hero' : ''}">
    <div class="greet">${owlSVG({ size: 64, mood: greet.mood })}<p>${esc(greet.text)}</p></div>
  </div>
  ${letter.ok ? (letter.seen
      ? `<div class="letter-chip"><button type="button" class="ghost small" data-act="letter">💌 ${esc(letter.title)}をもう一度見る</button></div>`
      : `<div class="card letter-card" role="status"><b>💌 ${esc(letter.title)}が届いています</b><p class="note">音が出ます。いつでも、ここからもう一度見られます。</p><div class="row"><button type="button" class="primary" data-act="letter">${esc(letter.title)}を見る</button></div></div>`) : ''}
  ${window.__TOMORI_BACKUP_FAIL ? `<div class="card due-bell" role="alert"><b>今日の自動の控えがとれませんでした</b><p class="note">端末の空きが少ないのかもしれません。データはそのまま使えます。「控え」のページで、いま控えをとれるか確かめてください。</p><a href="#backup" class="small">控えのページへ</a></div>` : ''}
  ${hero ? `<div class="card next-step" role="status"><img src="img/${hero.face}.png" width="64" height="64" alt=""><div><small class="note">次の一手</small><b>${hero.t}</b><p class="note">${hero.n}</p><div class="row"><button type="button" class="primary" data-go="${hero.go}">${hero.b}</button>${hero.alt ? `<button type="button" class="ghost" data-go="${hero.alt}">論文だけ見る</button>` : ''}</div></div></div>` : ''}
  <div class="stats" aria-label="いまの論文の数とAI代">
      ${LANES.filter(st => st !== 'done').map(st => `<span class="stat st-${st}">${stIcon(st, 18)}<span>${STATUS[st]}</span><b>${count(st)}</b></span>`).join('')}
      <span class="stat money"><span>${s0.apiKey ? `今月のAI代（上限 ${s0.cap.toLocaleString()}円）` : '今月のAI代'}</span><b>${s0.apiKey ? `${Math.round(mu.yen).toLocaleString()}<small>円</small>` : '0<small>円</small>'}</b></span>
  </div>
  ${outRemind ? `<div class="card keep-card" role="status"><b>控えを外にも置いておきませんか</b><p class="note">${outRemind}</p><div class="row"><button type="button" class="primary" data-act="share-backup">いま控えを送る</button><button type="button" class="ghost" data-go="#backup">控えのページへ</button></div></div>` : ''}
  ${(() => { // 締め切りのベル：査読と論文をまぜて近い順に。「次の一手」に大きく出したものは、ここには重ねない（v1.55）
    const items = [...dues.filter(r => hero?.key !== 'r' + (r.id ?? r.title)).map(r => ({ d: r.d, h: `<li class="${r.d <= 0 ? 'late' : ''}"><a href="#review">査読「${esc(r.title)}」</a>　<span>${r.d < 0 ? `${-r.d}日すぎています` : r.d === 0 ? '今日まで' : `あと${r.d}日`}</span></li>` })),
      ...pDues.filter(o => hero?.key !== 'p' + o.p.id).map(o => ({ d: o.x.d, h: `<li class="${o.x.d === 0 ? 'late' : ''}"><a href="#paper/${o.p.id}">${esc(show(b, o.p.alias))}</a>　<span>${esc(dueText(o.x))}</span></li>` }))].sort((a, c) => a.d - c.d);
    return items.length ? `<div class="card due-bell" role="status"><b>🔔 近い締め切り</b><ul>${items.map(i => i.h).join('')}</ul><button type="button" class="ghost small" data-act="ics-all">📅 締め切りをカレンダーに入れる</button></div>` : ''; })()}
  ${shelfSoon.length ? `<div class="card due-bell" role="status"><b>🗂 しまった査読が、もうすぐ消えます</b><ul>${shelfSoon.map(x => `<li>${esc(x.t)}　<span>あと${x.d}日</span></li>`).join('')}</ul><p class="note">残したいときは、査読の部屋の「しまった査読」で「戻す」を押してください。</p><a href="#review" class="small">査読の部屋へ</a></div>` : ''}
  ${papers.length ? '' : `<div class="card first-try"><b>🎒 はじめての方へ</b><p>練習用の論文（作りものの修士論文・卒業論文と、査読のメモ）を入れて、すぐに試せます。あとで「？ ヘルプ」から片づけられます。</p><div class="row"><button type="button" class="primary" id="desk-pr2">練習用の論文を入れて試す</button></div></div>`}
  <section class="desk ${papers.length ? 'has-papers' : ''}">
    <${papers.length ? 'details' : 'div'} class="card input-card" id="input-card">
      ${papers.length ? '<summary><b>＋ 論文を入れる</b> <small class="note">（新しい論文・次の稿）</small></summary>' : '<h2>論文を入れる</h2>'}
      <div class="tabs" role="tablist">
        <button class="tab on" data-t="file">ファイル</button>
        <button class="tab" data-t="paste">貼り付け</button>
        <button class="tab" data-t="photo">写真</button>
        <button class="tab" data-t="voice">声</button>
      </div>
      <div class="tabpane" data-p="file"><input type="file" id="in-file" accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"><p class="note">Word(.docx)・テキストに対応。中身は端末の中で文字にします（どこにも送りません）。</p>
        <details class="drive-how"><summary>Googleドライブにある論文を選ぶには</summary>
          <ol><li><b>iPhone・iPad</b>：上の「ファイルを選択」→「ブラウズ」→「Google ドライブ」→ 論文を選ぶ。<small>（Googleドライブのアプリが入っていて、「ファイル」アプリの場所に出しておく必要があります）</small></li>
          <li><b>Android</b>：「ファイルを選択」→ 左上の ≡ →「ドライブ」→ 論文を選ぶ。</li>
          <li><b>パソコン</b>：ドライブで論文を右クリック →「ダウンロード」→ 上の「ファイルを選択」で選ぶ。</li></ol>
          <p class="note">学生から「Googleドキュメント」で届いたときは、ドキュメントを開いて「ファイル → ダウンロード → Microsoft Word（.docx）」にしてから選んでください。スマホの画面の出かたは機種で少しちがいます（実機では、まだ確かめていません）。</p></details></div>
      <div class="tabpane" data-p="paste" hidden><textarea id="in-paste" rows="6" placeholder="論文の本文をここに貼り付け"></textarea></div>
      <div class="tabpane" data-p="photo" hidden id="photo-box"></div>
      <div class="tabpane" data-p="voice" hidden>
        ${vs.ok ? `<textarea id="in-voice" rows="4" placeholder="ひとことメモ（論文の感想など）"></textarea><button type="button" id="mic">🎙 声で入れる</button>`
                : `<p class="note">${esc(vs.why)}</p>${vs.canInstall ? '<button type="button" id="voice-install">聞き取りデータを入れる</button>' : ''}`}
      </div>
      <div class="grid2">
        <label>書いた人（本名でOK）<input id="in-author" placeholder="例：山田 花子"></label>
        <label>呼び名（任意）<input id="in-title" placeholder="例：卒論・服薬支援"></label>
      </div>
      <p class="note">本名は端末の中だけに置き、AIには「学生A」などに置き換えて送ります。</p>
      <div class="mode">
        <label><input type="radio" name="mode" value="thesis" ${mode === 'thesis' ? 'checked' : ''}> 卒論（基本ができているか）</label>
        <label><input type="radio" name="mode" value="grad" ${mode === 'grad' ? 'checked' : ''}> 院生（新しさと厳密さ）</label>
      </div>
      <label class="row">稿の段階 <select id="in-stage" style="width:auto">${Object.entries(STAGES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <div class="row end">
        ${s0.apiKey ? `<button class="${route0 === 'api' ? 'primary' : 'ghost'}" id="go-later" type="button">やっといて <small>（裏で進む・半額）</small></button>` : ''}
        <button class="primary big" id="go-now" type="button">今すぐ見る${route0 === 'claude' ? ' <small>（Claudeで聞く・0円）</small>' : ''}</button>
      </div>
      <p class="note">${route0 === 'claude' ? '押すと、まず名前を伏せ、ご自分のClaudeに貼る文を用意します。外へ出るのは、名前を伏せたその文だけです（送る前に中身をのぞけます）。' : '押すと先に「いくらかかるか」をお見せします。もう一度押すまで送りません。'}${s0.apiKey ? '「やっといて」はAPIで裏で読みます（先に金額をお見せします）。' : ''}</p>
      <p class="note">同じ人の次の稿は、「書いた人」に同じ名前を入れると、前の稿とつながります（稿をくらべられ、前に確かめた文献も引き継ぎます）。</p>
    </${papers.length ? 'details' : 'div'}>

    <div class="cards">
      <div class="cards-head"><h2>論文</h2><span class="row"><button type="button" class="ghost small" id="check-batches">やっといての結果を受け取る</button>${papers.length ? '<button type="button" class="small desk-add" data-add>＋ 論文を入れる</button>' : ''}</span></div>
      ${papers.length ? `<div class="lanes">${LANES.map(st => {
        const list = front.filter(p => p.status === st);
        const cards = list.map(p => `
          <a class="paper-card st-${p.status}" href="#paper/${p.id}">${stIcon(p.status)}<span class="pc-body">
            <b>${esc(show(b, p.alias))}${draftNo(p) > 1 ? ` <small class="draft-no">${draftNo(p)}稿め</small>` : ''}</b><span>${esc(show(b, p.title || ''))}</span>
            ${st !== 'done' && nextDue(p, papers)?.d <= 14 ? `<span class="card-due">📅 ${esc(dueText(nextDue(p, papers)))}</span>` : ''}
            ${nextLine(p) && st !== 'done' ? `<span class="card-next">次：${esc(show(b, nextLine(p))).slice(0, 44)}</span>` : ''}
            <small>${p.mode === 'grad' ? '院生' : '卒論'}・${new Date(p.updatedAt || p.createdAt).toLocaleDateString('ja-JP')}${p.batchId && p.status === 'reading' ? '・裏で進行中' : ''}</small>
          </span></a>`).join('');
        return st === 'done'
          ? `<details class="lane lane-done"><summary>${stIcon('done', 18)}${STATUS[st]}（${list.length}）</summary>${cards}</details>`
          : `<section class="lane"><h3>${STATUS[st]} <small>${list.length}</small></h3>${cards || '<p class="lane-empty">なし</p>'}</section>`;
      }).join('')}</div>
      ${olderList.length ? `<details class="older-drafts"><summary>前の稿（${olderList.length}）</summary>${olderList.map(p => `<a class="small" href="#paper/${p.id}">${esc(show(b, p.alias))}　${esc(show(b, p.title || '論文'))}（${new Date(p.createdAt).toLocaleDateString('ja-JP')}）</a>`).join('')}</details>` : ''}`
      : `<div class="empty">${owlSVG({ size: 70, mood: 'sleepy' })}<p>まだ論文はありません。「論文を入れる」から入れてみてください。</p><a class="small" href="#help">🎒 練習セットで試してみる</a></div>`}
    </div>
  </section>
  ${papers.length ? '<button type="button" class="fab" data-add aria-label="論文を入れる"><span aria-hidden="true">＋</span></button>' : ''}`;

  // ＋：論文を入れる欄をひらいて、そこまで連れていく
  view.querySelectorAll('[data-add]').forEach(btn => btn.onclick = () => { const ic = $('#input-card'); if (ic.tagName === 'DETAILS') ic.open = true; ic.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); glow(ic); });
  view.querySelectorAll('.tab').forEach(t => t.onclick = () => {
    view.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === t));
    view.querySelectorAll('.tabpane').forEach(p => p.hidden = p.dataset.p !== t.dataset.t);
  });
  if ($('#mic')) { let stop = null; $('#mic').onclick = () => { if (stop) { stop(); stop = null; $('#mic').textContent = '🎙 声で入れる'; return; } stop = listen($('#in-voice'), st => { if (st === 'end') { stop = null; $('#mic').textContent = '🎙 声で入れる'; } }); $('#mic').textContent = '■ 止める'; }; }
  if ($('#voice-install')) $('#voice-install').onclick = async () => { await installVoice(); renderDesk(); };
  photoTool($('#photo-box'));
  // 二度押しで二重に入らないよう、処理が終わるまで押せなくする
  const once = (btn, fn) => { if (btn) btn.onclick = async () => { if (btn.disabled) return; btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } }; };
  once($('#go-now'), () => intake(false));
  once($('#go-later'), () => intake(true));
  $('#check-batches').onclick = () => checkBatches(true);
  if ($('#desk-pr2')) once($('#desk-pr2'), async () => { const P = await import('./practice2.js'); if (!(await P.loadPractice2())) { await P.removePractice2(); await P.loadPractice2(); } await renderDesk(); window.scrollTo(0, 0); flyIn('練習用の論文を入れました。カードを押して開いてみてください'); });
}

async function intake(batch) {
  let text = '';
  const f = $('#in-file').files[0];
  try {
    if (!$('[data-p=file]').hidden && f) text = await readPaperFile(f);
    else text = $('#in-paste')?.value || '';
  } catch (e) { sheetAlert(e.message); return; }
  text = text.replace(/\r\n?/g, '\n'); // Windowsの改行をそろえる（文献の場所がずれないように）
  if (!text.trim()) { sheetAlert('論文の中身が空です。ファイルを選ぶか、貼り付けてください。'); return; }
  const mode = view.querySelector('input[name=mode]:checked').value;
  const b = await book(), lb = await labels();

  // 名前の鍵：書いた人＋見つかった名前の候補を確認してもらう
  const author = $('#in-author').value.trim();
  const cand = detectCandidates(text, b);
  const nz = v => v.replace(/[\s　]/g, '');
  // 書いた人と同じ人（姓だけ・空白ちがい）は、別の人として二重に登録しない
  const names = [...(author ? [{ real: author, kind: 'student' }] : []), ...cand.names.filter(c => !author || !nz(author).includes(nz(c.real)))];
  const picked = await pickNames(names, cand.numberCount, cand.notes || []);
  if (picked === null) return;
  await db.snapshot('論文を入れる前の控え');
  let authorEntry = null;
  const had = b.entries.length;
  for (const n of picked) { const e = addEntry(b, n.real, n.kind, lb); if (n.real === author) authorEntry = e; }
  await db.setKV('nameBook', b);
  if (b.entries.length > had) await remaskAll(b); // 新しく足した名前で、前からある論文とカルテも伏せ直す

  const masked = mask(protectAliases(text, lb), b); // もとから「学生A」と書いてある所は、別物として守る
  const chapters = splitChapters(masked);
  const mech = mechanicalCheck(masked);
  const alias = authorEntry ? authorEntry.alias : '（書いた人：未登録）';
  const paper = {
    id: db.uid(), alias, title: mask($('#in-title').value.trim(), b), mode, /* 呼び名に本名を書いても、端末に置くのは仮名 */ status: 'reading',
    text: masked, // 端末に置くのも匿名化ずみの文章だけ（本名は鍵帳から画面でだけ戻す）
    chapters, mech, comments: {}, createdAt: new Date().toISOString(), stage: $('#in-stage')?.value || 'first',
  };
  let carried = 0;
  if (authorEntry) {
    const prevP = (await db.all('papers')).filter(x => x.alias === alias).sort((x, y) => (y.createdAt || '').localeCompare(x.createdAt || ''))[0];
    if (prevP) {
      paper.prevId = prevP.id;
      const { refKey } = await import('./compare.js'); const { extractRefs } = await import('./factcheck.js');
      const old = new Map(Object.entries(prevP.refChk || {}).filter(([, v]) => v && !v.why).map(([k, v]) => [refKey(k), v]));
      for (const r of extractRefs(chapters)) { const v = old.get(refKey(r)); if (v) { (paper.refChk ||= {})[r] = { ...v, carried: true }; carried++; } }
      if (prevP.numSkip?.length) paper.numSkip = [...prevP.numSkip];
    }
  }
  await db.put('papers', paper);
  await karte(paper.id, AI_WHO, `論文を受け取り、${chapters.length}つの章に分けました。機械チェックで${mech.length}件の気づき。${paper.prevId ? `前の稿とつなぎました${carried ? `（前の稿で確かめた文献 ${carried}件は、結果を引き継いでいます）` : ''}。` : ''}`);

  const jobs = commentJobs(paper);
  try {
    const res = await ask(jobs, { title: batch ? 'やっといて（内容へのコメント下書き）' : '内容へのコメント下書き', batch, book: b, forceApi: batch });
    if (!res) { await karte(paper.id, AI_WHO, 'AIへの依頼は見送りました（機械チェックのみ）。'); location.hash = `#paper/${paper.id}`; return; }
    if (res.mode === 'batch') {
      paper.batchId = res.batchId; if (res.practice) paper.practice = res.practice;
      await db.put('papers', paper);
      await karte(paper.id, AI_WHO, '「やっといて」で受け付けました。終わったら、論文カードが緑に変わります。');
      location.hash = '#desk'; renderDesk();
      flyIn('受け付けました。裏で読んでおきますね');
    } else {
      await applyResults(paper, res.results);
      location.hash = `#paper/${paper.id}`;
    }
  } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
}

function pickNames(names, numberCount, notes = []) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'name-dialog';
    d.innerHTML = `<h3>🔑 名前の鍵</h3>
      <p>AIに送る前に、次の名前を端末の中で「学生A」などに置き換えます。違うもののチェックは外してください。</p>
      ${names.length ? names.map((n, i) => `<label class="row"><input type="checkbox" data-i="${i}" checked> ${esc(n.real)}
        <select data-k="${i}">${Object.entries(KIND_NAMES).map(([k, v]) => `<option value="${k}" ${k === n.kind ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')
        : '<p class="note">名前の候補は見つかりませんでした。書いた人の欄が空なら、入れておくと安心です。</p>'}
      <label>ほかにも隠す名前（1行に1人）<textarea rows="2" id="more-names"></textarea></label>
      ${numberCount ? `<p class="note">番号・メール・電話番号らしきもの ${numberCount}件は、自動で［番号］などに置き換えます。</p>` : ''}
      ${notes.length ? `<p class="warn">名前のほかに、個人が分かるかもしれない書き方があります：${notes.map(esc).join('、')}。自動では伏せられないので、気になるときは「やめる」で戻り、本文のその所を書きかえてから入れてください。</p>` : ''}
      <p class="note">「さん」「先生」などがつかない名前（例：「佐藤花子は語った」）は、自動では見つけられません。上の「ほかにも隠す名前」に足してください。</p>
      <div class="row end"><button class="ghost" data-a="no">やめる</button><button class="primary" data-a="yes">この内容で鍵をかける</button></div>`;
    document.body.appendChild(d); d.showModal();
    d.addEventListener('cancel', () => { d.remove(); resolve(null); });
    d.onclick = e => {
      const a = e.target.dataset?.a; if (!a) return;
      if (a === 'no') { d.close(); d.remove(); return resolve(null); }
      const out = names.filter((_, i) => d.querySelector(`[data-i="${i}"]`).checked).map((n, i) => ({ real: n.real, kind: d.querySelector(`[data-k="${names.indexOf(n)}"]`).value }));
      for (const ln of d.querySelector('#more-names').value.split('\n').map(s => s.trim()).filter(Boolean)) out.push({ real: ln, kind: 'other' });
      d.close(); d.remove(); resolve(out);
    };
  });
}

async function applyResults(paper, results) {
  for (const r of results) {
    const no = r.customId.split('-').pop();
    paper.comments[no] = r.text;
  }
  paper.status = 'drafted'; paper.updatedAt = new Date().toISOString(); delete paper.batchId; delete paper.practice;
  await db.put('papers', paper);
  await karte(paper.id, AI_WHO, `内容へのコメント下書きを${results.filter(r => !r.customId.endsWith('-all')).length}章ぶん用意しました。`);
  flyIn('コメント下書きができました');
}

async function checkBatches(manual = false) {
  if (window.__TOMORI_ROOM === 'review') return; // 査読の部屋にいるあいだは、外とのやりとりをしない
  const papers = (await db.all('papers')).filter(p => p.batchId);
  let got = 0;
  for (const p of papers) {
    try {
      if (p.practice) { await applyResults(p, p.practice); got++; continue; }
      const r = await collectBatch(p.batchId);
      if (r?.done) { await applyResults(p, r.results); got++; }
    } catch (e) { if (manual) sheetAlert('受け取りでつまずきました：' + e.message); }
  }
  if (manual && !got) sheetAlert(papers.length ? 'まだ裏で読んでいるところです。もう少しお待ちください。' : '受け取る結果はありません。');
  if (got && location.hash.startsWith('#desk')) renderDesk();
}

// ---------- 論文の部屋（PCは三画面） ----------
// 論文の地図：章ごとに、気づき（機械チェック＋コメント下書きの「気になる点」）がいくつあるかを、棒の高さと色で見せる。点数ではない。
function paperMap(p) {
  const k = s => (s || '').replace(/\s/g, '').slice(0, 24);
  const counts = p.chapters.map(c => {
    const body = c.text.replace(/\s/g, '');
    const mech = (p.mech || []).filter(m => m.snippet && k(m.snippet).length >= 4 && body.includes(k(m.snippet))).length;
    const sec = (p.comments?.[c.no] || '').split(/^##\s*/m).find(x => /^気になる点/.test(x)) || '';
    const cm = (sec.split('\n').slice(1).filter(l => /^\s*(\d+[\.．)]|[-・*])\s*\S/.test(l)).length);
    return { c, mech, cm, n: mech + cm };
  });
  const max = Math.max(1, ...counts.map(x => x.n));
  if (!counts.some(x => x.n)) return '';
  const lvl = n => !n ? 0 : n / max > .75 ? 4 : n / max > .5 ? 3 : n / max > .25 ? 2 : 1;
  const short = t => esc(t.replace(/^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ0-9０-９第章\.．、\s]+/, '').slice(0, 4) || t.slice(0, 4));
  return `<div class="pmap" aria-label="論文の地図：章ごとの気づきの多さ"><div class="pmap-bars">${counts.map(x => `<button type="button" class="pmap-bar lv${lvl(x.n)}" data-mapc="${x.c.no}" style="--h:${Math.max(12, Math.round(x.n / max * 100))}%" title="${esc(x.c.title)}：気づき${x.n}（機械チェック${x.mech}・コメント${x.cm}）" aria-label="${esc(x.c.title)}：気づき${x.n}"><span></span></button>`).join('')}</div>
    <div class="pmap-labels">${counts.map(x => `<span>${short(x.c.title)}</span>`).join('')}</div>
    <p class="note pmap-note">論文の地図：棒が高いほど、機械チェックとコメント下書きの気づきが多い章（点数ではありません）。押すと飛びます。</p></div>`;
}

// ---- 3人の目：観点の帳面（はじめから入っているもの＋先生が足したもの）と、前に選んだ組み合わせ ----
async function viewBook() { const mine = await db.getKV('myViews', []); return [...VIEW_PRESETS, ...mine]; }
async function panelPick() { return db.getKV('panelPick', [{ id: 'v-teacher', strength: 'normal' }, { id: 'v-reviewer', strength: 'strict' }, { id: 'v-person', strength: 'normal' }]); }
function panelCard(p, views, pick, b) {
  const on = new Map(pick.map(x => [x.id, x.strength]));
  return `<div class="card panel-card" id="panel-card"><h3>🦉 3人の目で読みくらべる</h3>
    <p class="note">観点を変えた読み手を、3人（2〜4人）立てて、同じ論文を読みます。最後に「そろって言っていること」と「意見が割れていること」を分けて出します。割れている所が、先生が決めるところです。3人は同じAIが役を変えたもので、本物の3人の代わりにはなりません。</p>
    <ul class="panel-views">${views.map(v => `<li><label class="row"><input type="checkbox" data-pv="${esc(v.id)}" ${on.has(v.id) ? 'checked' : ''}> <b>${esc(v.name)}</b></label><select data-ps="${esc(v.id)}" aria-label="${esc(v.name)}の強さ">${Object.entries(STRENGTHS).map(([k, t]) => `<option value="${k}" ${(on.get(v.id) || v.strength) === k ? 'selected' : ''}>${t}</option>`).join('')}</select><small class="note">${esc(v.look)}</small></li>`).join('')}</ul>
    <p class="note">観点は「設定」→「くわしい設定」→「観点の帳面」で足せます。</p>
    <div class="row"><button type="button" class="primary" id="panel-go">選んだ目で読む</button><span class="note" id="panel-n"></span></div>
    ${p.panel ? `<article class="comment panel-out"><header><b>前に読んだ結果（${esc(new Date(p.panel.at).toLocaleDateString('ja-JP'))}・${esc(p.panel.views.join('／'))}）</b></header><div class="md">${md(show(b, p.panel.text))}</div></article>` : ''}
  </div>`;
}

async function renderPaper(id) {
  window.__TOMORI_ROOM = 'paper';
  const p = await db.get('papers', id);
  if (!p) { location.hash = '#desk'; return; }
  const b = await book();
  const tokens = Math.round(p.text.length * 1.1);
  const kl = await db.karteOf(id);
  const firstWords = kl.filter(k => /^（読んで最初に感じたこと）/.test(k.what || '')).map(k => show(b, k.what).replace(/^（読んで最初に感じたこと）/, ''));
  const allP = await db.all('papers');
  const hasPrev = !/未登録/.test(p.alias || '') && allP.some(x => x.id !== p.id && x.alias === p.alias);
  const dz = duesOf(p, allP), nd = nextDue(p, allP);
  const lenRule = await db.getKV('lengthRule', {});
  const missing = commentJobs(p).filter(j => !j.customId.endsWith('-all') && !p.comments[j.customId.split('-').pop()]).map(j => p.chapters.find(c => String(c.no) === j.customId.split('-').pop())).filter(Boolean);
  // よく書く言葉：これまでのカルテ（全部の論文）で、先生が2回以上書いた行。端末の中で数えるだけ。
  const cnt = new Map();
  for (const k of await db.all('karte')) {
    if (!isTeacher(k) || /^状態を「/.test(k.what)) continue;
    for (const line of new Set(show(b, k.what).split(/\n/).map(x => x.trim()).filter(x => x.length >= 4 && x.length <= 80))) cnt.set(line, (cnt.get(line) || 0) + 1);
  }
  const often = [...cnt].filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([t]) => t);
  const T = await teacherName();
  const pViews = await viewBook(), pPick = await panelPick();
  view.innerHTML = `
  <div class="paper-head">
    <a href="#desk" class="ghost small p-back">← 今日の机</a>
    <h2>${esc(show(b, p.alias))} <small>${esc(show(b, p.title || ''))}・${p.mode === 'grad' ? '院生' : '卒論'}</small>${(() => { const st = Date.parse(p.createdAt || ''); if (!st) return ''; const end = p.status === 'done' && p.updatedAt ? Date.parse(p.updatedAt) : Date.now(); const dd = Math.max(0, Math.floor((end - st) / 864e5)); return `<span class="p-age" title="この稿を受け取った日から数えています（効果を見るための目安）">${p.status === 'done' ? `受け取りから${dd}日で済` : `受け取りから${dd}日`}</span>`; })()}${nd && p.status !== 'done' ? `<button type="button" class="p-due${nd.d <= 1 ? ' soon' : ''}" id="p-due" title="${esc(nd.date)}">📅 ${esc(dueText(nd))}</button>` : ''}</h2>
    <button type="button" class="p-state" id="p-state" aria-label="状態と稿の段階を変える"><span class="p-state-dot pd-${esc(p.status)}"></span>${esc(STATUS[p.status] || '')}・${esc((STAGES[p.stage || 'first'] || STAGES.first).split('（')[0])} <span aria-hidden="true">▾</span></button>
    <div class="p-state-box" id="p-state-box">
      <label class="small">状態 <select id="st">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === p.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="small">稿の段階 <select id="stg" title="稿の段階（AIへの頼み方が変わります）">${Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${k === (p.stage || 'first') ? 'selected' : ''}>${v.split('（')[0]}</option>`).join('')}</select></label>
      <p class="note p-state-note">稿の段階を変えると、トモリへの頼み方が変わります。</p>
      <fieldset class="p-dues"><legend>提出の締め切り <small>（${/未登録/.test(p.alias || '') ? 'この論文' : 'この学生の稿ぜんぶ'}に。今日の机で7日前から知らせます）</small></legend>
        ${DUE_KINDS.map(([k, l]) => `<div class="p-due-row"><span>${l}</span>${datePill('due-' + k, dz[k] || '')}<button type="button" class="ghost small" data-due-clear="${k}" ${dz[k] ? '' : 'hidden'}>消す</button></div>`).join('')}
        <button type="button" class="ghost small p-due-cal" id="p-due-cal">📅 この締め切りをカレンダーに入れる</button>
      </fieldset>
      <details class="p-erase"><summary>この論文の記録を消す</summary>
        <p class="note">卒業したときや、預かる期間が過ぎたときに。消す前に、この端末の中に自動で控えをとります（控えは最大10世代、古いものから入れかわります）。</p>
        <div class="row"><button type="button" class="ghost small" id="p-erase-one">この稿だけ消す</button>${!/未登録/.test(p.alias || '') && allP.filter(x => x.alias === p.alias).length > 1 ? `<button type="button" class="ghost small" id="p-erase-all">この学生の稿をぜんぶ消す（${allP.filter(x => x.alias === p.alias).length}本）</button>` : ''}</div>
      </details>
    </div>
    ${hasPrev ? `<a class="small cmp-link" href="#compare/${p.id}">🔁 前の稿とくらべる</a>` : ''}
    ${pileMeter(tokens)}
    <div class="p-act" role="toolbar" aria-label="この論文でよく使う操作">
    <button type="button" class="ghost" id="p-karte">✍ <span>カルテ</span></button>
    <button type="button" class="primary" id="ask-top" title="${Object.keys(p.comments).length ? 'トモリに下書きを頼み直す' : 'トモリに下書きを頼む'}">🦉 <span>${Object.keys(p.comments).length ? '頼み直す' : 'トモリに頼む'}</span></button>
    <button type="button" class="ghost" id="radio3" title="要点ラジオ（約3分）">▶ <span>ラジオ</span></button>
    </div>
  </div>
  <div class="p-tabs" role="tablist" aria-label="論文の部屋の中">
    <button class="tab tab-rd" data-t="rd" role="tab">読む</button><button class="tab" data-t="cm" role="tab">下書き${Object.keys(p.comments).length ? '<i class="tab-dot" aria-label="届いています"></i>' : ''}</button><button class="tab" data-t="fc" role="tab">調べ</button><button class="tab" data-t="kt" role="tab">カルテ${kl.filter(isTeacher).length ? `<small>${kl.filter(isTeacher).length}</small>` : ''}</button><button class="tab" data-t="mc" role="tab">機械${p.mech.length ? `<small>${p.mech.length}</small>` : ''}</button>
  </div>
  <div class="three" data-on="cm">
    <section class="pane left"><h3>論文</h3>
      ${paperMap(p)}
      <nav class="chap-nav">${p.chapters.map(c => `<a href="#c${c.no}" data-c="${c.no}">${esc(c.title)}</a>`).join('')}</nav>
      <div class="paper-text">${p.chapters.map(c => `<h4 id="c${c.no}">${esc(c.title)}</h4><p>${esc(show(b, c.text)).replace(/\n/g, '<br>')}</p>`).join('')}</div>
    </section>
    <section class="pane mid">
      <div class="tabpane" data-p="cm">
        ${Object.keys(p.comments).length ? `<div class="card first-word"><label>先に、ご自分の目で読んで感じたこと（一言でも）<textarea id="first-word" rows="2" placeholder="AIの下書きを読む前に書いておくと、見立てに引っぱられません。カルテに入ります"></textarea></label><div class="row end">${p.seenDraft ? '' : '<button type="button" class="ghost small" id="draft-open">書かずに下書きを見る</button>'}<button type="button" class="small" id="first-word-save">${p.seenDraft ? 'カルテに書く' : 'カルテに書いて、下書きを見る'}</button></div></div>` : ''}
        <div id="drafts" ${Object.keys(p.comments).length && !p.seenDraft ? 'hidden' : ''}>
        ${p.comments.all ? `<article class="comment overall"><header><b>📌 全体を通して：今回、まず取り組むところ</b><button class="ghost small" data-copy-karte="all">✍ カルテに写して直す</button></header><div class="md">${md(show(b, p.comments.all))}</div><p class="note">論文の骨組み（見出しと書き出し・要旨・目的・結論）だけを見た見立てです。使うかどうかは先生が決めてください。</p></article>` : ''}
        ${Object.keys(p.comments).length ? `<details class="chap-drafts" ${p.comments.all && (p.stage || 'first') === 'first' ? '' : 'open'}><summary><b>章ごとの下書き（${p.chapters.filter(c => p.comments[c.no]).length}）</b> <small class="note">${p.comments.all && (p.stage || 'first') === 'first' ? '初稿なので、まず上の「全体」から。章ごとは、必要なときに開いてください' : ''}</small></summary>` + p.chapters.filter(c => p.comments[c.no]).map(c => `
          <article class="comment"><header><b>${esc(c.title)}</b><span class="row"><button class="ghost small" data-copy-karte="${c.no}">✍ カルテに写して直す</button><button class="ghost small" data-speak="${c.no}">▶ 論文ラジオ</button></span></header>
          <div class="md">${md(show(b, p.comments[c.no]))}</div>
          ${p.second?.[c.no] ? `<div class="second"><b>👀 ふたつの目</b>${secondHtml(show(b, p.second[c.no]), show(b, c.text))}</div>` : ''}</article>`).join('') + '</details>'
          + `<div class="card second-bar"><div class="row"><button type="button" id="second-go">👀 ふたつの目で見直す${p.second && Object.keys(p.second).length ? '（もう一度）' : ''}</button>${secondCount(p)}</div>
             <p class="note">別の観点のAIが、上のコメント下書きを本文と照らして、1点ずつ「本文にあり／要確認」の印をつけます。AIが根拠として引いた言葉が本文に見つからないときは、端末の中で照らして「要確認」に直します。印は手がかりで、最後に決めるのは先生です。送るのは名前を伏せた文だけです。</p></div>`
          : `<p class="note">${p.batchId ? '裏で読んでいるところです。今日の机の「やっといての結果を受け取る」で受け取れます。' : 'まだコメント下書きはありません。'}</p>
             <button class="primary" id="redo" type="button">内容へのコメント下書きを頼む</button>`}
        ${Object.keys(p.comments).length && missing.length ? `<div class="card"><p class="note">まだ下書きのない章が${missing.length}つあります（${missing.map(c => esc(c.title)).join('・').slice(0, 60)}）。</p><button type="button" id="redo-rest">残りの章を頼む</button></div>` : ''}
        ${Object.keys(p.comments).length ? `<p class="note">稿の段階を変えたとき・もう一度頼みたいときは、いちばん上の「🦉 トモリに下書きを頼み直す」から。</p>` : ''}
        ${panelCard(p, pViews, pPick, b)}
        </div>
      </div>
      <div class="tabpane" data-p="mc" hidden>
        ${lenCard(p, lenRule)}
        ${p.mech.length ? `<div class="card mech-top"><p class="note">Tomoriは文を直しません。学生が自分で直せるよう、項目ごとに「直し方の見本」を添えています（表記だけは「いま→直すと」の例つき）。</p><div class="row end"><button type="button" class="ghost small" id="mech-print">🖨 表記の直しリスト（印刷・PDF）</button></div></div>
        <ul class="mech">${p.mech.map(m => { const g = fixGuide(m); const now = show(b, g.now), aft = g.after ? show(b, g.after) : ''; const [dn, da] = aft ? diffMark(now, aft, esc) : [esc(now), ''];
          return `<li><span class="tag">${esc(m.kind)}</span>${m.line ? `${m.line}行目：` : ''}${esc(m.hint)}${m.snippet && !g.how ? `<br><small>${esc(show(b, m.snippet))}</small>` : ''}${g.how ? `<details class="fix"><summary>直し方の見本</summary>${now ? `<div class="fix-ex"><span class="fix-l">いま</span><span class="fix-t">${dn}</span></div>` : ''}${aft ? `<div class="fix-ex after"><span class="fix-l">直すと</span><span class="fix-t">${da}</span></div>` : ''}<p class="fix-how">${esc(g.how)}</p></details>` : ''}</li>`; }).join('')}</ul>` : '<p class="note">機械チェックで気になるところはありませんでした。</p>'}
      </div>
      <div class="tabpane" data-p="kt" hidden>
        <ol class="karte">${kl.map(k => `<li class="${isTeacher(k) ? 'by-teacher' : 'by-ai'}"><time>${new Date(k.at).toLocaleString('ja-JP')}</time><b>${esc(isTeacher(k) ? T : AI_WHO)}</b>${esc(show(b, k.what))}${k.good ? `<div class="next good">よかった点：${esc(show(b, k.good))}</div>` : ''}${k.ask ? `<div class="next">学生への問い：${esc(show(b, k.ask))}</div>` : ''}${k.next ? `<div class="next">次にやること：${esc(show(b, k.next))}</div>` : ''}${k.grew ? `<div class="next grew">できるようになったこと：${esc(show(b, k.grew))}</div>` : ''}${k.share ? '<span class="share">面談メモ</span>' : ''}</li>`).join('')}</ol>
        <div class="row end kt-top"><button type="button" class="ghost small" id="p-print">🖨 印刷・PDF</button><button type="button" class="primary small" data-memo>📋 面談メモをつくる（先生用）</button></div>
        <form id="kform" class="card">
          <p class="note">どれか1つだけでも書けます。書きかけは、この端末に自動で控えます。</p>
          ${firstWords.length ? `<div class="first-said"><small class="note">自分の目で読んだ一言：</small>${firstWords.map(t => esc(t)).join(' ／ ')}</div>` : ''}
          <label>見立て（指摘したこと・変わったこと）<textarea name="what" rows="3"></textarea></label>
          ${often.length ? `<div class="often"><small class="note">よく書く言葉（押すと入ります）：</small>${often.map(t => `<button type="button" class="ghost small chip" data-often="${esc(t)}">${esc(t.length > 24 ? t.slice(0, 24) + '…' : t)}</button>`).join('')}</div>` : ''}
          <label>学生への問い（答えではなく、考えるきっかけ）<textarea name="ask" rows="2" placeholder="例：「待つ」と「何もしない」は、どこがちがうと考えますか？"></textarea></label>
          <details class="kt-more"><summary>もう少し書く（よかった点・次にやること・できるようになったこと）</summary>
          <label>よかった点（具体的に。面談で伝えたいこと）<textarea name="good" rows="2" placeholder="例：【待つ】の場面が具体的で、看護師の迷いまで伝わる"></textarea></label>
          <label>学生が次にやること<textarea name="next" rows="2"></textarea></label>
          <label>前よりできるようになったこと（あれば）<textarea name="grew" rows="1" placeholder="例：数字に出典がつくようになった"></textarea></label>
          </details>
          <label class="row"><input type="checkbox" name="share" checked> 面談メモに入れる</label>
          <div class="row end"><button class="primary" type="submit">カルテに書く</button></div>
        </form>
        <button type="button" id="student-ver">📋 面談メモをつくる（先生用）</button>
      </div>
      <div class="tabpane" data-p="fc" hidden>
        <div class="row fc-head"><button type="button" class="small" id="to-hint">💡 この論文で先回りのヒント</button><a class="small" href="#room/terms">📖 用語辞書</a><a class="small" href="#room/growth">🌱 成長ノート</a></div>
        <p class="note">文献や数字の裏取りの手がかりを、端末の中で集めています。確かめられないものは「未確認」と出します。本文の点線の言葉は、長押し（PCはクリック）で意味が出ます。</p>
        <div id="fact"></div>
      </div>
    </section>
  </div>`;

  // 部屋の中のタブ：スマホでは「読む」も1つのタブ。PCは左に本文を出したまま、右だけ切りかえる
  const narrow = () => matchMedia('(max-width: 820px)').matches;
  const tabTo = t => {
    if (t === 'rd' && !narrow()) t = 'cm';
    view.querySelectorAll('.p-tabs .tab').forEach(x => { const on = x.dataset.t === t; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    if (t !== 'rd') view.querySelectorAll('.pane.mid .tabpane').forEach(x => x.hidden = x.dataset.p !== t);
    view.querySelector('.three').dataset.on = t;
  };
  view.querySelectorAll('.p-tabs .tab').forEach(t => t.onclick = () => { tabTo(t.dataset.t); if (narrow()) view.querySelector('.p-tabs').scrollIntoView({ block: 'start' }); });
  tabTo(Object.keys(p.comments).length || !narrow() ? 'cm' : 'rd'); // 下書きが届いていれば下書きから。まだなら本文から
  // 状態・稿の段階：上の小さな札を押すと、下から窓が出る（選ぶ欄はそのまま窓へ移し、閉じたら戻す）
  // 提出の締め切り：選んだらすぐ保存（同じ学生の稿ぜんぶに）
  const saveDue = async (k, v) => {
    const grp = /未登録/.test(p.alias || '') ? [p] : (await db.all('papers')).filter(x => x.alias === p.alias);
    const nd0 = { ...dz, [k]: v }; Object.assign(dz, nd0);
    for (const x of grp) { const y = x.id === p.id ? p : x; y.dues = { ...nd0 }; await db.put('papers', y); }
    document.querySelector(`[data-due-clear="${k}"]`).hidden = !v;
    const j = view.querySelector(`.jp[data-for="due-${k}"]`) || document.querySelector(`.jp[data-for="due-${k}"]`); if (j) j.textContent = v ? '📅 ' + jpDate(v) : '📅 日付を選ぶ';
    const n2 = nextDue(p, []); const chip = $('#p-due');
    if (chip && !n2) chip.remove(); else if (n2) { const h = chip || Object.assign(document.createElement('button'), { type: 'button', id: 'p-due' }); h.className = 'p-due' + (n2.d <= 1 ? ' soon' : ''); h.textContent = '📅 ' + dueText(n2); if (!chip) { view.querySelector('.paper-head h2').append(h); h.onclick = () => $('#p-state').click(); } }
    feel('tap');
  };
  $('#p-due-cal').onclick = async () => (await import('./ics.js')).openCalendarSheet({ alias: /未登録/.test(p.alias || '') ? p.id : p.alias, label: /未登録/.test(p.alias || '') ? 'この論文' : show(b, p.alias) + 'さん' });
  DUE_KINDS.forEach(([k]) => { const i = document.getElementById('due-' + k); i.addEventListener('change', () => saveDue(k, i.value)); });
  document.querySelectorAll('[data-due-clear]').forEach(bt => bt.onclick = () => { const i = document.getElementById('due-' + bt.dataset.dueClear); i.value = ''; saveDue(bt.dataset.dueClear, ''); });
  if ($('#p-due')) $('#p-due').onclick = () => $('#p-state').click();
  // 記録を消す（v1.62）：稿1本、または同じ学生の稿ぜんぶ。カルテ・下書きのメモも。名前の鍵帳の行は、ほかで使っていなければ消す
  const erase = async all => {
    const grp = all ? (await db.all('papers')).filter(x => x.alias === p.alias) : [p];
    const nm = show(b, p.alias);
    if (!await sheetConfirm(all ? `${nm}の稿 ${grp.length}本と、そのカルテ・ひらめき帳のメモをすべて消します。消したあとは、この画面からは戻せません（端末の中の控えには、しばらく残ります）。` : `この稿（${show(b, p.title || '論文')}）と、そのカルテを消します。消したあとは、この画面からは戻せません（端末の中の控えには、しばらく残ります）。`, { title: '記録を消す', ok: '消す', cancel: 'やめる' })) return;
    await db.snapshot(all ? `${p.alias}の記録を消す前の自動控え` : '稿を消す前の自動控え').catch(() => {});
    const ids = grp.map(x => x.id);
    for (const k of await db.all('karte')) if (ids.includes(k.paperId)) await db.del('karte', k.id);
    for (const id of ids) { await db.del('papers', id); await db.del('kv', 'kformDraft-' + id).catch(() => {}); }
    if (!/未登録/.test(p.alias || '') && !(await db.all('papers')).some(x => x.alias === p.alias)) { const nb = await db.getKV('nameBook', { entries: [] }); nb.entries = nb.entries.filter(e => e.alias !== p.alias); nb.retired = [...new Set([...(nb.retired || []), p.alias])]; await db.setKV('nameBook', nb); }
    if (!/未登録/.test(p.alias || '') && !(await db.all('papers')).some(x => x.alias === p.alias)) await (await import('./memo.js')).removeMemosOf(p.alias).catch(() => {}); // ひらめき帳で、この学生にひもづけたメモも（v1.65）
    document.querySelectorAll('dialog.sheet[open]').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true })));
    location.hash = '#desk'; flyIn(all ? '記録を消しました。ここまで、おつかれさまでした' : 'この稿を消しました');
  };
  const renderLenWire = () => view.querySelectorAll('[data-len]').forEach(i => i.onchange = async () => { const r = await db.getKV('lengthRule', {}), k = p.mode === 'grad' ? 'grad' : 'thesis', v = Math.max(0, +i.value || 0); if (i.dataset.len === 'per') r.perPage = v; else r[k] = { ...(r[k] || {}), [i.dataset.len]: v }; await db.setKV('lengthRule', r); const box = view.querySelector('.len-card'); const tmp = document.createElement('div'); tmp.innerHTML = lenCard(p, r); tmp.firstElementChild.open = true; box.replaceWith(tmp.firstElementChild); renderLenWire(); });
  $('#p-erase-one').onclick = () => erase(false);
  renderLenWire();
  if ($('#p-erase-all')) $('#p-erase-all').onclick = () => erase(true);
  $('#p-state').onclick = () => {
    const box = $('#p-state-box'), home = box.parentNode, next = box.nextSibling;
    const s = openSheet({ title: '状態・稿の段階・締め切り', label: '状態・稿の段階・締め切り', onClose: () => { if (home.isConnected) home.insertBefore(box, next); renderPaperHeadState(); } });
    s.body.append(box);
  };
  const renderPaperHeadState = () => { const btn = $('#p-state'); if (btn) btn.innerHTML = `<span class="p-state-dot pd-${esc(p.status)}"></span>${esc(STATUS[p.status] || '')}・${esc((STAGES[p.stage || 'first'] || STAGES.first).split('（')[0])} <span aria-hidden="true">▾</span>`; };
  let kSheet = null; // カルテを書く窓（書き終えたら閉じる）
  // ✍ カルテ：本文を見たまま書けるよう、書く欄を下からの窓に移す（PCはカルテのタブへ）
  $('#p-karte').onclick = () => {
    const fm = $('#kform');
    if (!narrow()) { tabTo('kt'); fm.scrollIntoView({ behavior: 'smooth', block: 'center' }); fm.querySelector('[name=what]').focus(); return; }
    const home = fm.parentNode, next = fm.nextSibling;
    const s = openSheet({ title: 'カルテに書く', label: 'カルテに書く', onClose: () => { if (home.isConnected) home.insertBefore(fm, next); } });
    s.body.append(fm);
    kSheet = s;
  };
  view.querySelectorAll('.chap-nav a').forEach(a => a.onclick = e => { e.preventDefault(); $('#c' + a.dataset.c).scrollIntoView({ behavior: 'smooth' }); });
  $('#st').onchange = async e => { p.status = e.target.value; p.updatedAt = new Date().toISOString(); await db.put('papers', p); await karte(id, 'teacher', `状態を「${STATUS[p.status]}」にしました。`); if (p.status === 'done') { $('#p-due')?.remove(); document.querySelectorAll('dialog.sheet[open]').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true }))); (await import('./letter.js')).playSumiFx('ここまで、おつかれさまでした'); setTimeout(() => reward(''), 2800); /* 言葉はトモリが言うので、レンとリツは顔を出すだけ */ if (!p.felt) setTimeout(() => askFelt(p), 5000); } };
  view.querySelectorAll('[data-speak]').forEach(btn => btn.onclick = () => {
    if (btn.dataset.on) { stopSpeak(); btn.textContent = '▶ 論文ラジオ'; delete btn.dataset.on; return; }
    if (speak(show(b, p.comments[btn.dataset.speak]), () => { btn.textContent = '▶ 論文ラジオ'; delete btn.dataset.on; }, { mask: t => mask(t, b), guard: t => guard(t, b) })) { btn.textContent = '■ 止める'; btn.dataset.on = 1; }
  });
  if ($('#second-go')) $('#second-go').onclick = async () => {
    const jobs = p.chapters.filter(c => p.comments[c.no]).map(c => ({ customId: `${p.id}-${c.no}`, system: secondSystem(), user: secondUser(c, p.comments[c.no], p.alias) }));
    try {
      const res = await ask(jobs, { title: 'ふたつの目（コメント下書きの見直し）', batch: false, maxTokens: 1200, book: b });
      if (!res) return;
      p.second = {}; for (const r of res.results) p.second[r.customId.split('-').pop()] = r.text;
      await db.put('papers', p); await karte(id, AI_WHO, `ふたつの目で、コメント下書きを${res.results.length}章ぶん見直しました。`);
      flyIn('見直しが終わりました'); renderPaper(id);
    } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
  };
  view.querySelectorAll('[data-mapc]').forEach(x => x.onclick = () => { const h = document.getElementById('c' + x.dataset.mapc); if (!h) return; view.querySelectorAll('.pmap-bar.on').forEach(e => e.classList.remove('on')); x.classList.add('on'); h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || window.__TOMORI_FX === 'off' ? 'auto' : 'smooth' }); });
  if ($('#panel-go')) {
    const picked = () => [...view.querySelectorAll('[data-pv]:checked')].map(c => ({ id: c.dataset.pv, strength: view.querySelector(`[data-ps="${CSS.escape(c.dataset.pv)}"]`).value }));
    const upd = () => { const n = picked().length; $('#panel-n').textContent = n < 2 ? '2人以上えらんでください' : n > 4 ? '4人までにしてください' : `${n}人で読みます`; $('#panel-go').disabled = n < 2 || n > 4; };
    view.querySelectorAll('[data-pv],[data-ps]').forEach(e => e.addEventListener('change', upd)); upd();
    $('#panel-go').onclick = async () => {
      const pick = picked(); await db.setKV('panelPick', pick);
      const views = pick.map(x => ({ ...pViews.find(v => v.id === x.id), strength: x.strength })).filter(v => v.name);
      const jobs = [{ customId: `${p.id}-panel`, system: panelSystem(views, p.mode, p.stage || 'first'), user: panelUser(p.chapters, p.alias) }];
      try {
        const res = await ask(jobs, { title: `${views.length}人の目で読みくらべる`, batch: false, maxTokens: 900 * views.length + 600, book: b });
        if (!res || !res.results?.[0]) return;
        p.panel = { at: new Date().toISOString(), views: views.map(v => `${v.name}（${STRENGTHS[v.strength]}）`), text: res.results[0].text };
        await db.put('papers', p); await karte(id, AI_WHO, `${views.length}人の目（${views.map(v => v.name).join('・')}）で読みくらべました。`);
        flyIn('読みくらべが届きました'); await renderPaper(id); $('#panel-card')?.scrollIntoView({ block: 'start' });
      } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
    };
  }
  if ($('#redo')) $('#redo').onclick = async () => {
    const jobs = commentJobs(p);
    try { const res = await ask(jobs, { title: '内容へのコメント下書き', batch: false, book: b }); if (res) { await applyResults(p, res.results); renderPaper(id); } }
    catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
  };
  view.querySelectorAll('[data-often]').forEach(c => c.onclick = () => { const t = $('#kform [name=what]'); t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + c.dataset.often; t.focus(); });
  if ($('#stg')) $('#stg').onchange = async e => { p.stage = e.target.value; await db.put('papers', p); };
  const openDrafts = async () => { if (!p.seenDraft) { p.seenDraft = true; await db.put('papers', p); } const d = $('#drafts'); if (d) d.hidden = false; $('#draft-open')?.remove(); if ($('#first-word-save')) $('#first-word-save').textContent = 'カルテに書く'; };
  if ($('#draft-open')) $('#draft-open').onclick = openDrafts;
  if ($('#first-word-save')) $('#first-word-save').onclick = async () => {
    const t = $('#first-word').value.trim(); if (!t) { $('#first-word').focus(); return; }
    await karte(id, 'teacher', mask('（読んで最初に感じたこと）' + t, await book()), { share: false });
    $('#first-word').value = ''; flyIn('カルテに書きました'); await openDrafts();
  };
  const askAgain = async only => {
    const jobs = commentJobs(p, only);
    try { const res = await ask(jobs, { title: '内容へのコメント下書き', batch: false, book: b }); if (res) { if (!only) { p.comments = {}; p.second = {}; } await applyResults(p, res.results); renderPaper(id); } }
    catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
  };
  if ($('#redo-rest')) $('#redo-rest').onclick = () => askAgain(missing.map(c => String(c.no)));
  // 頼むボタンは、論文を開いてすぐ見える所（題の横）にいつも出す。下書きがあるときは、置きかえてよいかだけ聞く。
  $('#ask-top').onclick = async () => { if (!Object.keys(p.comments).length || await sheetConfirm('いまの下書きを置きかえて、もう一度トモリに頼みますか？（練習セットの見本の下書きも、これで本物の答えに置きかわります）', { ok: '頼み直す', cancel: 'やめる' })) askAgain(null); };
  // 下書きを、見出しごとに分けて、カルテの欄へ写す（そのまま使わず、先生が直してから書く）
  view.querySelectorAll('[data-copy-karte]').forEach(btn => btn.onclick = () => {
    const raw = show(b, p.comments[btn.dataset.copyKarte] || '');
    const sec = re => { const m = raw.split(/\n(?=#{1,3}\s|\*\*[^*\n]+\*\*\s*$)/m).find(x => re.test(x.split('\n')[0])); return m ? m.split('\n').slice(1).join('\n').replace(/^\s*[-・*]\s?/gm, '').replace(/^\s*\d+[.．)]\s?/gm, '').replace(/\*\*/g, '').trim() : ''; };
    const put = (name, text) => { const t = $(`#kform [name=${name}]`); if (text) t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + text; };
    const clean = t => t.split('\n').filter(l => !/練習の見本/.test(l)).join('\n').trim();
    const isAll = btn.dataset.copyKarte === 'all';
    put('what', clean(sec(/気になる|まず直す|まず取り組む/)));
    if (!isAll) { put('ask', clean(sec(/問いかけ/))); put('good', clean(sec(/よいところ/))); } // 全体からは見立てだけ。ほめ言葉と問いは、先生の目で選ぶ
    const fm = $('#kform');
    const copied = JSON.parse(fm.dataset.copied || '{}'); for (const n of ['what', 'good', 'ask']) copied[n] = fm.querySelector(`[name=${n}]`).value; // 欄ごとに、写した文を覚えておく
    fm.dataset.copied = JSON.stringify(copied);
    if (fm.querySelector('[name=good]').value) fm.querySelector('.kt-more').open = true;
    saveDraft();
    view.querySelector('[data-t=kt]').click(); $('#kform').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#kform [name=what]').focus();
    flyIn('カルテの欄に写しました。先生の言葉に直してから書いてください');
  });
  const kf = $('#kform');
  const saveDraft = () => { const o = {}; for (const n of ['what', 'ask', 'good', 'next', 'grew']) o[n] = kf.querySelector(`[name=${n}]`).value; db.setKV('kformDraft-' + id, Object.values(o).some(v => v.trim()) ? { ...o, copied: kf.dataset.copied || '' } : null); };
  { const dr = await db.getKV('kformDraft-' + id, null); if (dr) { for (const n of ['what', 'ask', 'good', 'next', 'grew']) kf.querySelector(`[name=${n}]`).value = dr[n] || ''; if (dr.copied) kf.dataset.copied = dr.copied; if (dr.good || dr.next || dr.grew) kf.querySelector('.kt-more').open = true; } }
  kf.addEventListener('input', saveDraft);
  $('#kform').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const val = k => (f.get(k) || '').trim();
    if (!['what', 'ask', 'good', 'next', 'grew'].some(val)) { flyIn('どれか1つ、書いてからどうぞ'); return; }
    // 写したAIの文のうち、直していない欄は、面談メモに入れない（先生の言葉に直した欄だけ入る）
    const copied = JSON.parse(e.target.dataset.copied || '{}');
    // 「写したまま」は、1〜2文字直しただけのものも含める（ほとんど同じなら、まだ先生の言葉になっていない）
    const nearSame = (a, b) => { const k = s => s.normalize('NFKC').replace(/[\s　、。，．,.]/g, ''); const x = k(a), y = k(b); if (x === y) return true; if (Math.abs(x.length - y.length) > Math.max(4, x.length * 0.1)) return false; const g = s => { const o = new Set(); for (let i = 0; i + 2 <= s.length; i++) o.add(s.slice(i, i + 2)); return o; }; const A = g(x), B = g(y); let n = 0; for (const t of A) if (B.has(t)) n++; return A.size && B.size ? (2 * n) / (A.size + B.size) >= 0.92 : false; };
    const asIs = ['what', 'good', 'ask'].filter(n => copied[n] && copied[n].trim() && val(n) && nearSame(copied[n].trim(), val(n)));
    if (asIs.length && !await sheetConfirm(`トモリ（AI）の下書きを写したままの欄があります（${asIs.map(n => ({ what: '見立て', good: 'よかった点', ask: '問い' }[n])).join('・')}）。\nこのままカルテに書きますか？\n写したままの欄は、面談メモには入りません（カルテには残ります）。`, { ok: 'このまま書く', cancel: '直しに戻る' })) return;
    const btn = e.target.querySelector('button[type=submit]'); if (btn.disabled) return; btn.disabled = true;
    const bb = await book();
    const mk = k => mask(val(k), bb);
    if (p.studentVerMade) { p.lastStudentVer = p.studentVerMade; delete p.studentVerMade; await db.put('papers', p); } // 前にメモを作ったあとの、新しいカルテ
    await karte(id, 'teacher', mk('what'), { next: mk('next'), good: mk('good'), ask: mk('ask'), grew: mk('grew'), share: !!f.get('share'), ...(asIs.length ? { aiAsIs: asIs } : {}) });
    await db.setKV('kformDraft-' + id, null);
    kSheet?.close(); kSheet = null;
    feel('done'); setTimeout(() => val('grew') ? walkBy({ message: 'できるようになったことが、ひとつ増えました', force: true }) : happyPop(), 500); // いちばん喜ぶのは、先生が学生の「できた」を見つけたとき
    if (!val('ask')) setTimeout(() => flyIn('問いを1つ添えておくと、面談で「待つ」ことができます'), 400); // 止めずに、一声だけ
    renderPaper(id).then(() => { view.querySelector('[data-t=kt]').click(); const li = view.querySelector('.karte li:last-child'); li?.scrollIntoView({ block: 'nearest' }); glow(li); });
  };
  // 印刷・PDF：この論文の記録を紙に（名前は仮名が基本。本名は学生本人だけ、先生が選んだときだけ）
  $('#p-print').onclick = async () => {
    const { askAndPrint } = await import('./print.js');
    const me = b.entries.filter(e => e.alias === p.alias);
    askAndPrint({ title: 'この論文の記録を印刷・PDFに', opts: [
      { k: 'karte', label: 'カルテ（先生が書いた記録）', on: true },
      { k: 'ai', label: 'トモリ（AI）の下書き：全体を通して', on: false },
      { k: 'mech', label: '機械チェックの一覧', on: false },
      { k: 'chap', label: '章の見出しの一覧', on: false }],
      make: async ({ picks, realName }) => {
        const nm = t => realName ? unmask(t || '', { entries: me }) : (t || '');
        const ks = (await db.karteOf(id)).filter(k => !/^状態を「/.test(k.what || ''));
        const kBlock = ks.filter(isTeacher).map(k => [new Date(k.at).toLocaleDateString('ja-JP'), [nm(k.what).replace(/^（読んで最初に感じたこと）/, '自分の目で読んだ一言：'), k.good && 'よかった点：' + nm(k.good), k.ask && '学生への問い：' + nm(k.ask), k.next && '次にやること：' + nm(k.next), k.grew && 'できるようになったこと：' + nm(k.grew)].filter(Boolean).join('\n')]);
        return { title: `論文の記録：${nm(p.alias)}`, sub: `${nm(p.title || '論文')}・${p.mode === 'grad' ? '院生' : '卒論'}・${STATUS[p.status] || ''}・${(STAGES[p.stage || 'first'] || '').split('（')[0]}`,
          blocks: [
            picks.has('karte') && { h: `カルテ（${kBlock.length}件）`, rows: kBlock.length ? kBlock : [['', 'まだ先生の記録はありません']] },
            picks.has('ai') && p.comments.all && { h: 'トモリ（AI）の下書き：全体を通して（先生が確かめる前の見立て）', text: nm(p.comments.all).replace(/[#*]/g, '') },
            picks.has('mech') && { h: `機械チェック（${p.mech.length}件・機械が拾ったものなので、まちがいでないものも混ざります）`, items: p.mech.map(m => `${m.kind}${m.line ? `（${m.line}行目）` : ''}：${m.hint}`) },
            picks.has('chap') && { h: '章の見出し', items: p.chapters.map(c => nm(c.title)), ordered: true },
          ] };
      } });
  };
  // 表記の直しリスト：面談で学生と一緒に見るための、先生用の紙（Tomoriは直さない。見本と直し方だけ）
  $('#mech-print') && ($('#mech-print').onclick = async () => {
    const { askAndPrint } = await import('./print.js');
    const me = b.entries.filter(e => e.alias === p.alias);
    askAndPrint({ title: '表記の直しリストを印刷・PDFに', opts: [
      { k: 'note', label: '表記（句読点・数字・括弧など）', on: true },
      { k: 'style', label: '文体・一文の長さ', on: true },
      { k: 'cite', label: '引用と文献リストの照らし合わせ', on: true }],
      make: async ({ picks, realName }) => {
        const nm = t => realName ? unmask(t || '', { entries: me }) : (t || '');
        const grp = m => m.kind === '引用' ? 'cite' : (m.kind === '文体' || m.kind === '読みやすさ') ? 'style' : 'note';
        const rows = g => p.mech.filter(m => grp(m) === g).map(m => { const f = fixGuide(m);
          return [`${m.line ? m.line + '行目' : '全体'}\n${m.kind}`, [m.hint, f.now && 'いま：' + nm(f.now), f.after && '直すと：' + nm(f.after), f.how && '直し方：' + f.how, '□ 直した'].filter(Boolean).join('\n')]; });
        const B = (k, h) => picks.has(k) && { h, rows: rows(k).length ? rows(k) : [['', 'ありません']] };
        return { title: `表記の直しリスト：${nm(p.alias)}`, sub: `${nm(p.title || '論文')}・機械が拾ったものなので、まちがいでないものも混ざります`,
          blocks: [B('note', '表記'), B('style', '文体・一文の長さ'), B('cite', '引用と文献リスト')] };
      } });
  });
  const openMemo = async () => {
    const all = (await db.karteOf(id)).filter(k => k.share && isTeacher(k) && !/^状態を「/.test(k.what));
    const since = p.lastStudentVer || '';
    const d = document.createElement('dialog'); d.className = 'name-dialog';
    d.innerHTML = `<h3>📋 面談メモ（先生用）</h3><p class="note">面談や指導のときに、先生が手元で見るためのメモです。学生に渡すものではありません。カルテで「面談メモに入れる」にした先生の言葉だけを、伝える順に並べます。トモリ（AI）の下書きは入りません。端末の中で整えるだけで、AIには送りません。</p>
      <div class="row"><label class="row"><input type="radio" name="span" value="new" checked> 今回のぶんだけ${since ? `（${new Date(since).toLocaleDateString('ja-JP')}より後）` : ''}</label><label class="row"><input type="radio" name="span" value="all"> これまで全部</label></div>
      <label class="row"><input type="checkbox" name="self"> 機械チェックの一覧を付ける（面談で一緒に確かめるための、場所と種類）</label>
      <pre class="report"></pre>
      <p class="note">印刷したメモが人の目にふれてもよいように、研究に協力した方などの名前は仮名のままにしてあります（学生本人の名前だけ出ます）。本名が入っているので、このメモはAI（Claudeなど）には貼らないでください。</p>
      <div class="row end"><button data-a="print">印刷・PDFにする</button><button data-a="copy">コピー</button><button class="primary" data-a="close">閉じる</button></div>`;
    const me = b.entries.filter(e => e.alias === p.alias);
    const showS = t => unmask(t || '', { entries: me }); // 紙に出るメモでは、学生本人の名前だけ戻す（研究に協力した方・ほかの人は仮名のまま）
    const build = () => {
      const list = d.querySelector('[name=span]:checked').value === 'new' && since ? all.filter(k => k.at > since) : all;
      const num = xs => xs.map((x, i) => `${i + 1}. ${x}`);
      const col = key => list.filter(k => (k[key] || '').trim() && !(k.aiAsIs || []).includes(key)).flatMap(k => showS(k[key]).split(/\n/).map(x => x.trim()).filter(Boolean));
      const first = kl.filter(k => /^（読んで最初に感じたこと）/.test(k.what || '') && (!since || d.querySelector('[name=span]:checked').value !== 'new' || k.at > since)).map(k => showS(k.what).replace(/^（読んで最初に感じたこと）/, ''));
      const good = col('good'), what = col('what'), ask = col('ask'), next = col('next'), grew = col('grew');
      const out = [`面談メモ（先生用）：${showS(p.alias)}　${showS(p.title || '論文')}`, new Date().toLocaleDateString('ja-JP'), ''];
      if (first.length) out.push('■ 自分の目で読んだ一言', ...first.map(x => '・' + x), '');
      if (grew.length) out.push('■ まず伝える：前よりできるようになったこと', ...num(grew), '');
      if (good.length) out.push('■ よかったところ', ...num(good), '');
      if (what.length) out.push('■ 見直してほしいところ', ...num(what), '');
      if (ask.length) out.push('■ 投げかける問い（答えは言わずに待つ）', ...num(ask), '');
      if (next.length) out.push('■ 次にやること（本人と決める）', ...num(next), '');
      if (d.querySelector('[name=self]').checked && p.mech.length) out.push('■ 機械チェックの一覧（機械が拾ったものなので、まちがいでないものも混ざります）', ...p.mech.map(m => `□ ${m.kind}${m.line ? `（${m.line}行目）` : ''}：${m.hint}${m.kind === '引用' && m.snippet ? `［${showS(m.snippet).slice(0, 30)}］` : ''}`), '');
      if (!list.length) out.push('（この期間に、面談メモに入れた言葉はまだありません）', '');
      return out.join('\n').trim();
    };
    let cur = build(); d.querySelector('pre').textContent = cur;
    d.querySelectorAll('input').forEach(r => r.onchange = () => { cur = build(); d.querySelector('pre').textContent = cur; });
    const used = async () => { p.studentVerMade = new Date().toISOString(); await db.put('papers', p); }; // 作った時刻を覚えるだけ。「今回のぶん」の区切りは、次にカルテを書いたときに進める
    document.body.appendChild(d); d.showModal();
    d.addEventListener('cancel', () => d.remove());
    d.onclick = e => { const a = e.target.dataset?.a; if (a === 'copy') { navigator.clipboard.writeText(cur); used(); } if (a === 'print') used();
      if (a === 'print') { // 端末の中で1枚に整えて、印刷の画面を開く（「PDFに保存」を選べばPDFになる）
        const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; document.body.appendChild(f);
        const [head, ...rest] = cur.split('\n');
        f.srcdoc = `<!doctype html><meta charset="utf-8"><title>${esc(head)}</title><style>@page{size:A4;margin:22mm}body{font-family:"Hiragino Mincho ProN","Yu Mincho",serif;color:#2E2B28;line-height:1.9;font-size:11.5pt}h1{font-size:15pt;border-bottom:2px solid #7A8B6F;padding-bottom:6px}pre{white-space:pre-wrap;font:inherit}</style><h1>${esc(head)}</h1><pre>${esc(rest.join('\n').trim())}</pre>`;
        f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
      } if (a === 'close') { d.close(); d.remove(); } };
  };
  $('#to-hint').onclick = async () => {
    const { safeWords } = await import('./factcheck.js');
    // 学生の独自の結果（カテゴリー名など）が外へ出ないよう、要旨・序論・目的のあたりだけから言葉を拾う
    const body = p.chapters.filter(c => /要旨|要約|抄録|はじめに|序|緒言|背景|目的/.test(c.title)).map(c => c.text).join('\n') || p.chapters.filter(c => !isRefHead(c.title) && !/結果|考察|結論|方法|謝辞/.test(c.title)).map(c => c.text).join('\n');
    await db.setKV('hintSeed', `手がかりの言葉：${safeWords(body, 6)}`);
    location.hash = '#room/hint';
  };
  $('#student-ver').onclick = openMemo; view.querySelectorAll('[data-memo]').forEach(x => x.onclick = openMemo);
  markTerms($('.paper-text'));
  renderFactPane($('#fact'), p, t => show(b, t), { guard: t => guard(t, b), mask: t => mask(t, b), book: await (await import('./checkbook.js')).loadBook(), ciniiId: await db.getKV('ciniiAppId', ''), save: x => db.put('papers', x), apiKey: !!(await aiSettings()).apiKey, autoJa: await db.getKV('autoRefJa', false), autoJaCap: AUTO_JA_CAP, setAutoJa: v => db.setKV('autoRefJa', v),
    toAsk: text => { const t = $('#kform [name=ask]'); t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + text; t.dispatchEvent(new Event('input', { bubbles: true })); view.querySelector('[data-t=kt]').click(); t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus(); flyIn('カルテの「学生への問い」に入れました。先生の言葉に直してどうぞ'); } });
  // 先生が「自動で訳す」を選んだときだけ：まだ訳のない英語の題名を、APIで裏で訳す（1回 多くて AUTO_JA_CAP 円・今月の上限の中。こえるときは訳さない）
  if (await db.getKV('autoRefJa', false) && (await aiSettings()).apiKey) { const fc = await import('./factcheck.js'); const en = fc.extractRefs(p.chapters).filter(r => !/[ぁ-んァ-ン一-鿿]/.test(r) && !p.refJa?.[r]); if (en.length) fc.translateRefs(p, en, { silent: true, capYen: AUTO_JA_CAP }).then(async r => { if (r?.n) { await db.put('papers', p); if (location.hash === '#paper/' + id) flyIn(`英語の題名を${r.n}件、日本語にしました（AIの訳・目安）`); } }).catch(() => {}); }
  $('#radio3').onclick = () => {
    const b2 = $('#radio3');
    if (b2.dataset.on) { stopSpeak(); b2.innerHTML = '▶ <span>ラジオ</span>'; delete b2.dataset.on; return; }
    const point = (t, re) => { const m = t.split(/\n(?=#{1,3}\s|\*\*[^*\n]+\*\*\s*$)/m).find(x => re.test(x.split('\n')[0])); return m ? m.split('\n').slice(1).join('\n') : ''; };
    const first = t => ((t || '').replace(/[#*>\-・]/g, '') || ' ').match(/[^。]*。|[^。]+$/g)?.slice(0, 2).join('').trim() || '';
    const parts = [`${show(b, p.alias)}さんの論文、${show(b, p.title || '')}。${p.mode === 'grad' ? '院生' : '卒論'}モードです。全部で${p.chapters.length}章。機械チェックの気づきは${p.mech.length}件でした。`,
      ...(p.comments.all ? ['全体を通して。' + first(point(show(b, p.comments.all), /まず直す|まず取り組む/))] : []),
      ...p.chapters.filter(c => p.comments[c.no]).map(c => `${c.title}。${first(point(show(b, p.comments[c.no]), /気になる/)) || first(show(b, p.comments[c.no]))}`), 'くわしくは、コメント下書きで確かめてください。以上です。'];
    let text = parts.join('\n'); if (text.length > 1000) text = text.slice(0, 1000) + '。続きは画面で。';
    if (speak(text, () => { b2.innerHTML = '▶ <span>ラジオ</span>'; delete b2.dataset.on; }, { mask: t => mask(t, b), guard: t => guard(t, b) })) { b2.innerHTML = '■ <span>止める</span>'; b2.dataset.on = 1; }
  };
  const owl = $('#brand-owl .owl');
  if (tokens / DESK_SIZE_TOKENS >= 0.9) setMood(owl, 'worry');
}

// ふたつの目の結果を、印つきの一覧にする
const SECOND_RE = /^\s*(?:[-・*]\s*)?[\[［【]\s*(確か|要確認|追加の気づき)\s*[\]］】]\s*(.+)$/;
const squash = t => (t || '').normalize('NFKC').replace(/[\s「」『』（）()、。，．,.・…]/g, '');
// 「確か」とされた行の根拠の言葉（― のあと）が、本文に本当にあるか。なければ「要確認」に直す。
function secondRows(text, chapterText) {
  const body = squash(chapterText);
  return text.split(/\n/).map(l => l.match(SECOND_RE)).filter(Boolean).map(([, k, t]) => {
    if (k !== '確か' || !chapterText) return { k, t };
    const tail = (t.split(/―|—|──|--/).pop() || '').replace(/（練習の見本[^）]*）/, '');
    const quoted = [...tail.matchAll(/[「『]([^」』]{4,})[」』]/g)].map(m => m[1]).join('');
    const ev = squash(quoted || tail);
    if (ev.length < 6) return { k: '要確認', t, why: '根拠の言葉が示されていません' };
    // 数字は1つでもちがえば別の話（「平均6.2年」と「平均8.5年」、「5名」と「50名」）
    const nums = s => (s.normalize('NFKC').match(/\d+(?:\.\d+)?/g) || []);
    const bodyNums = new Set(nums(chapterText));
    if (nums(quoted || tail).some(x => !bodyNums.has(x))) return { k: '要確認', t, why: 'AIが引いた数字が、本文の数字と合いません' };
    let hit = 0, n = 0; for (let i = 0; i + 6 <= ev.length; i += 3) { n++; if (body.includes(ev.slice(i, i + 6))) hit++; }
    if (ev.length <= 40 && !body.includes(ev)) return { k: '要確認', t, why: 'AIが引いた言葉が、そのままの形では本文に見つかりませんでした' };
    return hit / Math.max(1, n) >= 0.8 ? { k, t } : { k: '要確認', t, why: 'AIが引いた言葉が、本文に見つかりませんでした' };
  });
}
function secondHtml(text, chapterText = '') {
  const rows = secondRows(text, chapterText);
  if (!rows.length) return `<p class="note">印の形で読み取れなかったので、そのまま出します。</p><div class="md">${md(text)}</div>`;
  const cls = { '確か': 'has', '要確認': 'unk', '追加の気づき': 'add' }, label = { '確か': '本文にあり', '要確認': '要確認', '追加の気づき': '追加の気づき' };
  return `<ul class="second-list">${rows.map(r => `<li><span class="fc-st ${cls[r.k]}">${label[r.k]}</span> ${esc(r.t.replace(/\*\*/g, ''))}${r.why ? `<br><small class="note">（${r.why}）</small>` : ''}</li>`).join('')}</ul><p class="note">「本文にあり」は、AIが引いた言葉が本文に見つかった、という意味です（内容が正しいという保証ではありません）。</p>`;
}
function secondCount(p) {
  if (!p.second) return '';
  const all = Object.entries(p.second).flatMap(([no, t]) => secondRows(t, p.chapters.find(c => String(c.no) === String(no))?.text || '').map(r => r.k)); // 照らし直したあとの印で数える
  const n = k => all.filter(x => x === k).length;
  return all.length ? `<small class="note">AIの見立て：本文にあり ${n('確か')}・要確認 ${n('要確認')}・追加の気づき ${n('追加の気づき')}</small>` : '';
}
function md(s) {
  return esc(s).replace(/^#{2,3} (.*)$/gm, '<h5>$1</h5>').replace(/^[-・] (.*)$/gm, '<li>$1</li>').replace(/^(\d+)\. (.*)$/gm, '<li>$2</li>')
    .replace(/((?:<li>.*<\/li>\n?)+)/g, m => `<ul>${m.replace(/\n/g, '')}</ul>`)
    .replace(/(未確認)/g, '<mark>$1</mark>').replace(/\n*(<\/?(?:h5|ul)>)\n*/g, '$1').replace(/\n/g, '<br>');
}

// ---------- 査読の部屋（鍵付き） ----------
async function renderReviewRoom() {
  const { renderReview } = await import('./review.js');
  await renderReview(view);
}

// ---------- アプリを育てる ----------
// 字数・枚数の規定チェック（v1.63）：本文の字数（文献リストと空白は数えない）を、卒論・院生ごとの規定とくらべる。規定は先生が入れる（大学・年度で違うため、決めつけない）
const bodyLen = p => (p.chapters || []).filter(c => !isRefHead(c.title)).map(c => c.text || '').join('').replace(/\s/g, '').length;
function lenCard(p, rule) {
  const r = rule[p.mode === 'grad' ? 'grad' : 'thesis'] || {}, per = +rule.perPage || 0, n = bodyLen(p);
  const pages = per ? (n / per).toFixed(1) : '';
  let verdict = '', cls = '';
  if (r.min && n < r.min) { verdict = `規定の下限まで あと${(r.min - n).toLocaleString()}字`; cls = 'warn'; }
  else if (r.max && n > r.max) { verdict = `規定の上限を ${(n - r.max).toLocaleString()}字 こえています`; cls = 'warn'; }
  else if (r.min || r.max) { verdict = '規定の範囲に入っています'; cls = 'ok'; }
  return `<details class="card len-card" ${cls === 'warn' ? 'open' : ''}><summary><b>📏 字数</b> 本文 ${n.toLocaleString()}字${pages ? `（約${pages}枚）` : ''}${verdict ? ` <span class="len-${cls}">${verdict}</span>` : ' <small class="note">規定を入れると、足りない・こえているが出ます</small>'}</summary>
    <p class="note">本文の字数です（文献リストと空白・改行は数えません。図表の中の字は、読み込めた分だけ）。規定は、${p.mode === 'grad' ? '院生' : '卒論'}ごとに一度入れれば、ほかの論文にも使います。</p>
    <div class="len-grid"><label>下限（字）<input type="number" inputmode="numeric" min="0" step="100" data-len="min" value="${r.min || ''}"></label><label>上限（字）<input type="number" inputmode="numeric" min="0" step="100" data-len="max" value="${r.max || ''}"></label><label>1枚の字数<input type="number" inputmode="numeric" min="0" step="100" data-len="per" value="${per || ''}" placeholder="例：1200（40字×30行）"></label></div></details>`;
}

// 「済」にしたとき、1問だけ（v1.55）：Tomoriがあって、この論文は速く済んだか。答えは端末の中だけ。「アプリを育てる」で数を見られる
const FELT = [['fast', '速く済んだ'], ['same', '同じくらい'], ['slow', 'かえって時間がかかった']];
async function askFelt(p) {
  if (!document.body.contains(view) || document.querySelector('dialog[open]')) return; // ほかの窓が出ているときは聞かない
  const s = openSheet({ title: 'ひとつだけ', label: 'ひとつだけ', html: `<p>Tomori を使って、この論文は、いつもとくらべてどうでしたか。</p>
    <div class="felt-btns">${FELT.map(([k, l]) => `<button type="button" class="ghost" data-felt="${k}">${l}</button>`).join('')}</div>
    <p class="note">答えは、この端末の中だけに置きます。「⋯ → アプリを育てる」で、これまでの数が見られます。</p>
    <div class="row end"><button type="button" class="ghost small" data-felt-skip>今回はとばす</button></div>` });
  s.body.querySelectorAll('[data-felt]').forEach(bt => bt.onclick = async () => { const q = await db.get('papers', p.id); if (q) { q.felt = bt.dataset.felt; q.feltAt = new Date().toISOString(); await db.put('papers', q); p.felt = q.felt; } feel('done'); s.close(); flyIn('ありがとうございます。アプリを育てる手がかりにします'); });
  s.body.querySelector('[data-felt-skip]').onclick = () => { p.felt = 'skip'; db.get('papers', p.id).then(q => q && db.put('papers', { ...q, felt: 'skip' })); s.close(); };
}
function feltCard(papers, saves = 0) {
  const ans = papers.filter(p => FELT.some(([k]) => k === p.felt));
  const days = papers.filter(p => p.status === 'done' && p.createdAt && p.updatedAt).map(p => Math.max(0, Math.floor((Date.parse(p.updatedAt) - Date.parse(p.createdAt)) / 864e5)));
  const avg = days.length ? Math.round(days.reduce((a, c) => a + c, 0) / days.length) : null;
  const prac = ans.some(p => p.practice0 || p.practice2);
  return `<div class="card felt-card"><h3>📏 使ってみての手ごたえ</h3>
    ${ans.length ? `<div class="felt-bars">${FELT.map(([k, l]) => { const n = ans.filter(p => p.felt === k).length; return `<div class="felt-bar"><span>${l}</span><i style="--w:${Math.round(n / ans.length * 100)}%"></i><b>${n}</b></div>`; }).join('')}</div>`
      : '<p class="note">論文を「済」にしたときに1問だけお聞きします。答えがたまると、ここに出ます。</p>'}
    ${avg !== null ? `<p class="note">受け取りから済まで：平均 ${avg}日（済の論文 ${days.length}本）</p>` : ''}
    ${saves ? `<p class="note">確かめ帳のおかげで、調べなおさずに済んだ文献：${saves}件</p>` : ''}
    ${prac ? '<p class="note">練習用の論文の答えも入っています。</p>' : ''}</div>`;
}

async function renderGrow() {
  window.__TOMORI_ROOM = 'grow';
  const wishes = (await db.all('wishes')).sort((a, b) => b.at.localeCompare(a.at));
  const vs = await voiceStatus();
  const KIND = { add: '追加してほしい', remove: '無くしてほしい', fix: '直してほしい' };
  view.innerHTML = `<section class="narrow">
    <h2>アプリを育てる</h2>
    <p class="note">「こういう機能がほしい」を話したり書いたりしてください。アプリを直すClaude（Claude Code など）に渡せる依頼書の形にして、箱にためておきます。</p>
    ${feltCard(await db.all('papers'), (await db.getKV('bookSaves', [])).length)}
    <div class="card">
      <select id="w-kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <textarea id="w-text" rows="4" placeholder="例：論文カードを学年ごとに分けたい"></textarea>
      <div class="row end">${vs.ok ? '<button type="button" id="w-mic">🎙 声で</button>' : ''}<button class="primary" id="w-add" type="button">箱に入れる</button></div>
    </div>
    ${Object.entries(KIND).map(([k, v]) => `<h3>${v}</h3><ul class="wishes">${wishes.filter(w => w.kind === k).map(w => `<li>${esc(w.text)} <small>${new Date(w.at).toLocaleDateString('ja-JP')}</small> <button class="ghost small" data-del="${w.id}">取り消す</button></li>`).join('') || '<li class="note">まだありません</li>'}</ul>`).join('')}
    <button id="w-export" type="button">作り手への依頼書をつくる</button>
  </section>`;
  if ($('#w-mic')) { let stop; $('#w-mic').onclick = () => { if (stop) { stop(); stop = null; return; } stop = listen($('#w-text')); }; }
  $('#w-add').onclick = async () => { const t = $('#w-text').value.trim(); if (!t) return; await db.put('wishes', { id: db.uid(), at: new Date().toISOString(), kind: $('#w-kind').value, text: t }); renderGrow(); };
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await db.del('wishes', b.dataset.del); renderGrow(); });
  $('#w-export').onclick = () => {
    const text = ['# Tomori 改修の依頼書', `作成：${new Date().toLocaleString('ja-JP')}`, '', 'アプリの作り手へ。同梱の「育て方メモ.md」を先に読み、変更前に必ず控えを取ってから進めてください。わからない点は推測で埋めず、質問してください。', '',
      ...Object.entries(KIND).flatMap(([k, v]) => { const l = wishes.filter(w => w.kind === k); return l.length ? [`## ${v}`, ...l.map(w => `- ${w.text}`), ''] : []; })].join('\n');
    downloadText('Tomori_依頼書.md', text);
  };
}

// ---------- 控え・修理 ----------
async function renderBackup() {
  window.__TOMORI_ROOM = 'backup';
  const list = (await db.all('backups')).sort((a, b) => b.at.localeCompare(a.at));
  const folder = await db.getKV('folderHandle', null);
  view.innerHTML = `<section class="narrow">
    <h2>控えと、元に戻す</h2>
    <p class="note">毎日1回、自動で控えをとります（${list.length}世代を保管中・最大10世代）。論文を入れる前・元に戻す前にも自動でとります。</p>
    <p class="note" id="b-space"></p>
    <div class="row"><button id="b-now" type="button">いま控えをとる</button><button id="b-share" type="button">Googleドライブへ控えを送る</button><label class="filebtn">控えファイルで置き換える<input type="file" id="b-import" accept=".json,application/json" hidden></label></div>
    ${folder ? `<p class="note">保管フォルダ：${esc(folder.name)}（PCで開いたとき、毎日ここへも書き出します）</p>` : '<p class="note">PCでは「設定」でGoogleドライブのフォルダを選ぶと、毎日自動でそこへ控えを書き出します。スマホでは上の「Googleドライブへ控えを送る」を押し、出てきた一覧から「ドライブ」を選んでください。</p>'}
    <p class="note">APIキーは控えに入りません。名前の鍵帳（本名と仮名の対応表）は、「Googleドライブへ控えを送る」のときに合言葉で鍵をかけた場合だけ入ります。PCの毎日の自動控えには入りません。</p>
    <h2>スマホとPCで引き継ぐ</h2>
    <p class="note">もう1台で「Googleドライブへ控えを送る」をしたファイルを、ここで選ぶと論文とカルテを<b>足します</b>（いまのデータは消えません）。合言葉を入れると、名前の鍵帳も足して本名で読めるようにします。スマホで「やっといて」を押した論文も、PCで結果を受け取れるようになります。</p>
    <label class="filebtn">もう1台の控えを足す<input type="file" id="b-merge" accept=".json,application/json" hidden></label>
    <ul class="backups">${list.map(b => `<li><time>${new Date(b.at).toLocaleString('ja-JP')}</time> ${esc(b.note)} <button class="ghost small" data-r="${b.id}">この時点に戻す</button></li>`).join('') || '<li class="note">まだ控えはありません</li>'}</ul>
    <h2>修理ボタン</h2>
    <p class="note">画面がおかしいときに押してください。アプリ本体を入れ直して開き直します。論文・カルテ・辞書などのデータはそのままです。</p>
    <button class="primary" id="repair" type="button">🔧 修理する</button>
    <h2>非常口</h2>
    <p class="note">アプリが開かないときや、この端末の Tomori を全部消したいとき（端末を手放す・まっさらからやり直す）は、非常口のページを使います。アプリ本体とは別に動くので、アプリが壊れていても開けます。</p>
    <p><a href="rescue.html">🚪 非常口を開く</a>（アドレスの最後に <code>rescue.html</code> をつけても開けます）</p>
  </section>`;
  { // この端末の保存の強さと、最後に外へ控えを出した日（スマホは、しばらく開かないとブラウザが中身を消すことがあるため）
    const last = await db.getKV('lastOutBackup', ''), kept = await navigator.storage?.persisted?.().catch(() => false);
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const home = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const el = document.createElement('div'); el.className = 'card keep-card';
    el.innerHTML = `<p><b>この端末の保存</b>：${kept ? '消えにくい設定になっています。' : 'ふつうの保存です（端末の空きが少ないときなどに、ブラウザが中身を片づけることがあります）。'}</p>
      ${ios && !home ? '<p class="note">iPhone・iPadでは、Safariでしばらく開かないと、ブラウザが中身を消すことがあります。Safariの下の「…」→「共有」→「ホーム画面に追加」（古いiPhoneは、下のまん中の □に↑ のボタンから）で置いたTomoriから開くと、消えにくくなります。どちらにしても、ときどき「Googleドライブへ控えを送る」をしておくと安心です。</p>' : ''}
      <p class="note">最後に外（ドライブ・ファイル）へ控えを出した日：${last ? esc(new Date(last).toLocaleDateString('ja-JP')) : 'まだありません'}</p>`;
    $('#b-space').before(el);
  }
  navigator.storage?.estimate?.().then(e => { if (e?.quota && $('#b-space')) $('#b-space').textContent = `この端末でTomoriが使っている大きさ：およそ ${(e.usage / 1048576).toFixed(1)}MB（使える目安 ${Math.round(e.quota / 1048576).toLocaleString()}MB のうち）`; }).catch(() => {});
  $('#b-now').onclick = async () => { try { await db.snapshot('手動の控え'); window.__TOMORI_BACKUP_FAIL = false; reward('控えをとりました。これで安心です'); } catch (e) { sheetAlert('控えがとれませんでした：' + e.message); } renderBackup(); };
  $('#b-share').onclick = () => shareBackup().catch(e => e.name !== 'AbortError' && sheetAlert('送れませんでした：' + e.message));
  $('#b-merge').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch { sheetAlert('Tomoriの控えファイルとして読めませんでした'); return; }
    const local = await book();
    let remap = {}, gotNames = 0;
    let pass0 = '';
    if (data.nameBookLocked) {
      const pass = await askPass({ title: 'もう1台の名前の鍵帳をあける', note: '控えをつくったときの合言葉を入れてください。', okLabel: 'あけて足す', skipLabel: '名前なしで足す' });
      if (pass === null) return;
      if (pass) {
        const other = await unlockBook(data.nameBookLocked, pass);
        if (!other) { sheetAlert('合言葉がちがうため、あけられませんでした。もう一度お試しください。'); return; }
        pass0 = pass;
        const before = local.entries.length;
        remap = mergeBooks(local, other, await labels());
        gotNames = local.entries.length - before;
      }
    } else if (!await sheetConfirm('この控えには名前の鍵帳が入っていません。足した論文は「学生A」などの仮名で表示されます。足しますか？', { ok: '足す', cancel: 'やめる' })) return;
    await db.snapshot('引き継ぎで足す前の自動控え');
    if (gotNames || Object.keys(remap).length) await db.setKV('nameBook', local);
    for (const s of Object.keys(data)) if (s !== 'kv' && s !== 'nameBookLocked') data[s] = remapAliases(data[s], remap);
    const n = await db.mergeDump(data);
    await restoreClassRoster(data, pass0);
    await sheetAlert(`${n}件を足しました。${gotNames ? `名前の鍵帳に${gotNames}人を足しました。` : ''}`); await checkBatches(false); location.hash = '#desk';
  };
  $('#b-import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; e.target.value = '';
    // 先に中身を読んで、何が入っているかを見せてから置き換える（壊れたファイルは、何も変えずに止める）
    let data;
    try { data = JSON.parse(await f.text()); } catch { sheetAlert('このファイルは控えとして読めませんでした（何も変えていません）。Tomoriで書き出した .json の控えを選んでください。'); return; }
    if (!data || typeof data !== 'object' || !Array.isArray(data.papers)) { sheetAlert('このファイルには論文の控えが見つかりませんでした（何も変えていません）。'); return; }
    const when = (data.kv || []).find(r => r.id === 'lastDailyBackup')?.value || '';
    if (!await sheetConfirm(`この控えファイルの内容で、いまの中身を置き換えますか？\n\n入っているもの：論文 ${data.papers.length}本・カルテ ${(data.karte || []).length}件${when ? `（${when}ごろの控え）` : ''}\n\nいまの状態も控えておくので、あとから戻せます。足したいだけなら「もう1台の控えを足す」を使ってください。`, { ok: '置き換える', cancel: 'やめる' })) return;
    let nb = null, pass1 = '';
    if (data.nameBookLocked) {
      const pass = await askPass({ title: '名前の鍵帳をあける', note: '控えをつくったときの合言葉を入れてください。', okLabel: 'あける', skipLabel: '鍵帳は戻さない' });
      if (pass === null) return;
      if (pass) { nb = await unlockBook(data.nameBookLocked, pass); if (!nb) { sheetAlert('合言葉がちがうため、あけられませんでした。'); return; } pass1 = pass; }
    }
    await db.snapshot('読み込み前の自動控え');
    try { await db.loadDump(data); } catch (er) { sheetAlert(er.message || '読み込めませんでした（何も変えていません）'); return; }
    if (nb) await db.setKV('nameBook', nb);
    await restoreClassRoster(data, pass1);
    await sheetAlert('読み込みました'); renderBackup();
  };
  view.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    if (!await sheetConfirm('この時点の状態に戻しますか？（いまの状態も控えておきます）', { ok: '戻す', cancel: 'やめる' })) return;
    await db.restore(b.dataset.r); await sheetAlert('元に戻しました'); location.reload();
  });
  $('#repair').onclick = async () => {
    if (!navigator.onLine) { sheetAlert('いまは通信がつながっていません。修理は、アプリの部品を取り直すので、通信がつながってから押してください（データはそのままです）。'); return; }
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    for (const r of regs) await r.unregister();
    for (const k of await caches.keys()) await caches.delete(k);
    location.reload();
  };
}

// 授業の名簿（本名）を、合言葉の控えから戻す。いまの端末にある授業の名簿は残し、ない授業のぶんだけ足す（v2.1）
async function restoreClassRoster(data, pass) {
  if (!data?.classRosterLocked || !pass) return 0;
  const cr = await unlockBook(data.classRosterLocked, pass); if (!cr) return 0;
  const cur = await db.getKV('classRoster', {}); let n = 0;
  for (const [k, v] of Object.entries(cr)) if (!cur[k]) { cur[k] = v; n++; }
  await db.setKV('classRoster', cur); return n;
}

// 控えをGoogleドライブへ。スマホは「共有」からドライブを選ぶ。共有できない端末はファイルで保存。
async function shareBackup() {
  const name = `Tomori控え_${(d => ymd(d).replace(/-/g, '') + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'))(new Date())}.json`; // 端末の時刻で
  const pass = await askPass({ title: '名前の鍵帳も入れますか', note: '合言葉で鍵をかけて、名前の鍵帳（本名と仮名の対応表）も控えに入れます。もう1台で同じ合言葉を入れると、本名で読めるようになります。合言葉はどこにも保存しません。忘れないものにしてください（6文字以上）。', twice: true, okLabel: '鍵をかけて入れる', skipLabel: '名前は入れない' });
  if (pass === null) return;
  const d = await exportable();
  if (pass) d.nameBookLocked = await lockBook(await book(), pass);
  if (pass) { const cr = await db.getKV('classRoster', null); if (cr && Object.keys(cr).length) d.classRosterLocked = await lockBook(cr, pass); } // 授業の名簿（本名）も、鍵をかけたときだけ入れる（v2.1）
  const text = JSON.stringify(d);
  const file = new File([text], name, { type: 'application/json' });
  // スマホ（指で操作する端末）は「共有」→ドライブ。PCや共有できない端末はファイルで保存（Googleドライブのフォルダへ保存してください）。
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); await db.setKV('lastOutBackup', new Date().toISOString()); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  downloadText(name, text);
  await db.setKV('lastOutBackup', new Date().toISOString());
}

// 外へ書き出す控え（ドライブへ送る・フォルダへ書き出す）には、名前の鍵帳（本名の対応表）と、査読の部屋のもの（メモ・印・締め切り・自分の言い回し）を入れない。
// 査読の部屋の「インターネットにも送りません」を守るため。端末の中の毎日の控えには入っている。
const EXPORT_SKIP = ['nameBook', 'classRoster', 'apiKey', 'folderHandle', 'reviewMemo', 'reviewMarks', 'reviewList', 'reviewStash', 'practiceStash', 'reviewShelf', 'reviewCur', 'reviewTicks', 'reviewType', 'myPhrases', 'teacherName', 'letterTitle', 'letterUrl', 'ciniiAppId', 'researchmapId']; // 「この端末の中だけ」と書いたものも外へ出さない
async function exportable() {
  const d = await db.dumpAll();
  d.kv = d.kv.filter(r => !EXPORT_SKIP.includes(r.id) && !String(r.id).startsWith('review')); // 査読の部屋の置き場（review で始まるもの）は、名前を足し忘れても外へ出ないように、頭の文字で止める
  return d;
}

async function writeToFolder() {
  const h = await db.getKV('folderHandle', null);
  if (!h || !h.queryPermission) return;
  if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') return;
  const fh = await h.getFileHandle(`Tomori控え_${ymd(new Date())}.json`, { create: true });
  const w = await fh.createWritable(); await w.write(JSON.stringify(await exportable())); await w.close();
  await db.setKV('lastOutBackup', new Date().toISOString());
}

// ---------- 設定（はじめての設定もここ） ----------
async function renderSettings() {
  window.__TOMORI_ROOM = 'settings';
  const T = await teacherName();
  const s = await aiSettings();
  const b = await book(), lb = await labels();
  const folder = await db.getKV('folderHandle', null);
  const opening = await db.getKV('opening', 'short');
  const route0 = await db.getKV('aiRoute', 'claude');
  const letter0 = await (await import('./letter.js')).letterInfo();
  const idleMin = await db.getKV('idleMin', 5);
  const mode = await db.getKV('defaultMode', 'thesis');
  const vs = await voiceStatus();
  const myViews = await db.getKV('myViews', []);
  view.innerHTML = `<section class="narrow settings">
    <h2>設定</h2>
    <div class="card"><h3>保管フォルダ</h3>
      <p class="note">控えを置く場所は、<b>${esc(T)}ご自身のGoogleドライブ</b>です。PCでは「パソコン版Googleドライブ」の中の、たとえば「マイドライブ\Tomori控え」フォルダを選んでください。ほかの人のドライブは選ばないでください。書き出す控えには、本名の対応表とAPIキーは入りません。</p>
      ${'showDirectoryPicker' in window ? `<button id="s-folder" type="button">${folder ? '選び直す（いま：' + esc(folder.name) + '）' : 'フォルダを選ぶ'}</button>` : '<p class="note">この端末（スマホなど）ではフォルダを選べません。「控え・修理」の「Googleドライブへ控えを送る」を使ってください。</p>'}
    </div>
    <div class="card"><h3>呼び名</h3>
      <label>このアプリが先生を呼ぶ名前（この端末の中だけ）<input id="s-teacher" value="${esc(T === '先生' ? '' : T)}" placeholder="先生"></label>
      <p class="note">カルテや案内に出る呼び名です。空のままなら「先生」です。</p>
    </div>
    <div class="card"><h3>よく使うモード</h3>
      <label><input type="radio" name="dm" value="thesis" ${mode === 'thesis' ? 'checked' : ''}> 卒論</label>
      <label><input type="radio" name="dm" value="grad" ${mode === 'grad' ? 'checked' : ''}> 院生</label>
    </div>
    <div class="card"><h3>匿名化の呼び方</h3>
      ${Object.entries(KIND_NAMES).map(([k, v]) => `<label>${v} →<input data-label="${k}" value="${esc(lb[k] || DEFAULT_LABELS[k])}"> A, B, C…</label>`).join('')}
    </div>
    <div class="card"><h3>🦉 観点の帳面（3人の目）</h3>
      <p class="note">論文の部屋の「3人の目で読みくらべる」で選べる観点です。はじめから6つ入っています。ここで、ご自分の観点を足せます。実在の人の名前は入れないでください（その人の考えをAIが作り出してしまうため）。</p>
      <ul class="panel-views">${myViews.map((v, i) => `<li><b>${esc(v.name)}</b>（${STRENGTHS[v.strength]}）<small class="note">${esc(v.look)}</small> <button class="ghost small" type="button" data-vdel="${i}">外す</button></li>`).join('') || '<li class="note">まだ足した観点はありません</li>'}</ul>
      <label>観点の名前<input id="s-vname" placeholder="例：地域ケアの目"></label>
      <label>何を見るか<input id="s-vlook" placeholder="例：地域の資源や家族との関係が書かれているか"></label>
      <label>強さ<select id="s-vstr">${Object.entries(STRENGTHS).map(([k, t]) => `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="row"><button type="button" id="s-vadd">観点を足す</button></div>
    </div>
    <div class="card"><h3>🔑 名前の鍵帳（この端末の中だけ）</h3>
      <table class="book">${b.entries.map((e, i) => `<tr><td>${esc(e.real)}</td><td>→ ${esc(e.alias)}</td><td>${KIND_NAMES[e.kind] || ''}</td><td><label class="row noai"><input type="checkbox" data-noai="${i}" ${e.noAI ? 'checked' : ''}> AIに送らない</label></td><td><button class="ghost small" data-del="${i}">外す</button></td></tr>`).join('') || '<tr><td class="note">まだ登録はありません</td></tr>'}</table>
      <div class="row"><input id="s-real" placeholder="本名"><select id="s-kind">${Object.entries(KIND_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button id="s-add" type="button">登録</button></div>
    </div>
    <div class="card"><h3>AI（Claude）</h3>
      <details class="howto"><summary>APIキーの作り方（${esc(T)}ご自身のアカウントで）</summary><ol>
        <li>パソコンで <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">Claude Console（platform.claude.com）</a> を開き、ご自身のメールアドレスでアカウントを作ってログインします。</li>
        <li>支払い方法（ご自身のカード）を登録し、前払いのクレジットを少しだけ入れます。</li>
        <li>「API keys」で「Create key」を押し、名前を「Tomori」にして作ります。</li>
        <li>表示された <code>sk-ant-</code> で始まる文字を、下の欄に貼り付けて保存します（キーは一度しか表示されません）。</li>
        <li>スマホでも使うときは、スマホのTomoriにも同じキーを入れます。</li>
      </ol><p class="note">キーは、ほかの人（このアプリを作った人を含む）には渡さないでください。</p></details>
      <label>APIキー（${esc(T)}ご自身のもの。この端末の中だけに置きます）<input id="s-key" type="password" value="${esc(s.apiKey)}" placeholder="未設定なら練習モード（0円）"></label>
      <label>モデル<select id="s-model">${Object.entries(MODELS).map(([k, v]) => `<option value="${k}" ${k === s.model ? 'selected' : ''}>${v.label}（入力$${v.inUsd}・出力$${v.outUsd}／100万トークン）</option>`).join('')}</select></label>
      <label>月の上限額（円）<input id="s-cap" type="number" min="0" step="100" value="${s.cap ?? DEFAULT_MONTHLY_CAP_YEN}"></label>
      <label>1ドル何円で計算するか<input id="s-yen" type="number" min="50" step="1" value="${s.yen || DEFAULT_YEN_PER_USD}"></label>
      <p class="note">AIに頼むときは毎回、先に「いくらかかるか」をお見せし、もう一度押すまで送りません。上限額を超えるときは送れないようにしています。（例外は1つだけ：「先回りのヒント」の部屋で、ご自身で「おまかせ」を選んだとき。）</p>
    </div>
    <div class="card" id="idle-card"><h3>🙈 席を離れたとき</h3>
      <p class="note">しばらくさわらないと、画面を生成りの幕で隠します。どこかを押せば、すぐ戻ります（学生の論文やカルテを、ほかの人に見られないように）。</p>
      <label class="row">隠すまで <select id="s-idle" style="width:auto">${[[3, '3分'], [5, '5分（おすすめ）'], [10, '10分'], [30, '30分'], [0, '隠さない']].map(([k, v]) => `<option value="${k}" ${k === idleMin ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <button type="button" class="ghost small" id="s-idle-try">いま隠してみる</button>
    </div>
    <div class="card"><h3>オープニング</h3>
      ${[['full', '毎回ぜんぶ見る'], ['short', '2回目からは短く（おすすめ）'], ['skip', 'とばす']].map(([k, v]) => `<label><input type="radio" name="op" value="${k}" ${k === opening ? 'checked' : ''}> ${v}</label>`).join('')}
    </div>
    <div class="card"><h3>💌 ビデオレター</h3>
      <label>手紙の呼び名（この端末の中だけ）<input id="s-letter-title" value="${esc(letter0.title)}" placeholder="例：〇〇からの手紙"></label>
      <label>動画のリンク（ご自分のGoogleドライブに置いた動画の「リンクをコピー」）<input id="s-letter-url" value="${esc(letter0.url)}" placeholder="https://drive.google.com/file/d/…/view"></label>
      <p class="note" id="s-letter-note">${letter0.url ? (letter0.id ? 'リンクが入っています。「？ ヘルプ」からいつでも見られます。' : 'Googleドライブのリンクの形ではないようです。もう一度コピーして貼ってください。') : 'まだ入っていません。動画をご自分のドライブに置いたら、ここに貼ってください。入れたあと、はじめて開いたときに1回だけ流れます。'}</p>
      <p class="note">動画はアプリの中には入っていません。ご自分のGoogleドライブから読み込むので、ドライブにログインしている端末でだけ見られます。共有は「制限付き（自分だけ）」のままで大丈夫です。</p>
    </div>
    <div class="card"><h3>📚 文献の照合（CiNii）</h3>
      <label>CiNii の登録ID（appid・任意）<input id="s-cinii" value="${esc(await db.getKV('ciniiAppId', ''))}" placeholder="なくても使えます"></label>
      <p class="note">文献の確かめは、世界の論文データベース Crossref に無料で照らしています。日本語の文献は Crossref に無いことが多いので、国立情報学研究所の CiNii にも照らしたいときは、<a href="https://support.nii.ac.jp/ja/cinii/api/developer" target="_blank" rel="noopener">CiNii のデベロッパー登録</a>（無料）でIDをもらい、ここに入れてください。IDは端末の中だけに置きます。入れない場合は、CiNii の検索ページを開くリンクが出ます。</p>
    </div>
    <div class="card"><h3>AIの聞き方（はじめに出る方）</h3>
      ${[['claude', '<b>Claudeで聞く</b>（0円・おすすめ）　名前を伏せた依頼文をコピーして、ご自分のClaudeに貼り、答えを貼り戻します'], ['api', '<b>APIで聞く</b>（少額）　アプリの中だけで完結します。「くわしい設定」の中の「AI（Claude）」に、キーと上限額を入れて使います']].map(([k, v]) => `<label><input type="radio" name="route" value="${k}" ${k === route0 ? 'checked' : ''}> ${v}</label>`).join('')}
      <p class="note">どちらを選んでも、頼むたびにもう一方へ切りかえられます。「おまかせ」の自動ヒントと「やっといて」は、APIだけで動きます。査読の原稿は、どちらの方法でも送りません。</p>
    </div>
    <div class="card"><h3>演出（トモリ・レン・リツの動き）</h3>
      ${[['full', 'たっぷり（運んでくる・走ってくる・灯る）'], ['quiet', 'ひかえめ（小さく知らせるだけ）'], ['off', 'なし']].map(([k, v]) => `<label><input type="radio" name="fx" value="${k}" ${k === (window.__TOMORI_FX || 'full') ? 'checked' : ''}> ${v}</label>`).join('')}
      <h3 class="feel-h">音と振動</h3>
      <label class="row"><input type="checkbox" id="s-sound" ${(await db.getKV('feel', {})).sound ? 'checked' : ''}> ボタンを押すと、小さく「ピコッ」と鳴る（できたときは「ポロン」）</label>
      <label class="row"><input type="checkbox" id="s-buzz" ${(await db.getKV('feel', {})).buzz ? 'checked' : ''}> 押したときに、スマホが小さくふるえる（Android。iPhoneは iOS の版によって「コツン」と小さく。効くかは実機で未確認）</label>
      <button type="button" class="ghost small" id="s-feel-try">ためしに鳴らす</button>
      <p class="note">はじめはどちらもオフです。音は端末の中で作る小さな音で、どこにも送りません。演出を「なし」にすると、音も振動も止まります。</p>
    </div>
    <div class="card" id="voice-card"><h3>声（論文ラジオ・要点ラジオ）</h3>
      <label>読み上げる声<select id="s-voice"></select></label>
      <p class="note" id="s-voice-note"></p>
      <label>速さ <input id="s-rate" type="range" min="0.7" max="1.4" step="0.05" value="${voicePref().rate}"> <span id="s-rate-n"></span></label>
      <div class="row"><button type="button" id="s-voice-try">▶ 試し聴き</button><button type="button" class="ghost" id="s-voice-stop">■ 止める</button></div>
      <label class="row"><input type="checkbox" id="s-voice-local" ${voicePref().localOnly ? 'checked' : ''}> 端末の中の声だけ使う（読む文をどこにも送らない）</label>
      <p class="note">「オンライン」と書かれた声は自然ですが、読む文がブラウザの会社のサーバーへ送られます。そのときは、名前を「学生A」などに伏せた文だけを送ります。もっと自然な声を入れる方法は「？ ヘルプ」にあります。</p>
      <p class="note">音声入力：${vs.ok ? '使えます（端末の中で聞き取ります）' : esc(vs.why)}</p></div>
    <div class="row end"><button class="primary" id="s-save" type="button">保存</button></div>
  </section>`;
  { // 声を選ぶ・試し聴き
    // 音と振動は、押したらすぐ効く（保存ボタンを待たない）
    { const apply = async () => { const f = { sound: $('#s-sound').checked, buzz: $('#s-buzz').checked }; setFeel(f); await db.setKV('feel', f); };
      $('#s-sound').onchange = apply; $('#s-buzz').onchange = apply;
      $('#s-idle').onchange = async () => { (await import('./idle.js')).setIdle($('#s-idle').value); feel('tap'); };
      $('#s-idle-try').onclick = async () => (await import('./idle.js')).show();
      $('#s-feel-try').onclick = async () => { await apply(); const f = { sound: $('#s-sound').checked, buzz: $('#s-buzz').checked }; if (!f.sound && !f.buzz) { setFeel({ sound: true }); feel('done'); setFeel(f); } else setTimeout(() => feel('done'), 120); }; }
    const sel = $('#s-voice'), note = $('#s-voice-note'), loc = $('#s-voice-local'), rate = $('#s-rate');
    const fill = () => {
      const vsx = loc.checked ? jaVoices().filter(v => v.localService) : jaVoices(), auto = pickVoice({ localOnly: loc.checked, name: '' });
      const cur = sel.value || voicePref().name;
      sel.innerHTML = `<option value="">おまかせ（いちばん自然な声${auto ? '：' + esc(auto.name) : ''}）</option>` + vsx.map(v => `<option value="${esc(v.name)}" ${v.name === cur ? 'selected' : ''}>${esc(v.name)}${v.localService ? '（端末の中）' : '（オンライン）'}${voiceScore(v) >= 70 ? ' ★自然' : ''}</option>`).join('');
      const v = pickVoice({ localOnly: loc.checked, name: sel.value });
      note.textContent = !vsx.length ? 'この端末には日本語の声が見つかりませんでした。' : v ? `いま使う声：${v.name}（${v.localService ? '端末の中で読みます。どこにも送りません' : 'オンライン。名前を伏せた文だけを送ります'}）。この端末で使える日本語の声は${vsx.length}個です。` : '';
    };
    const showRate = () => $('#s-rate-n').textContent = `${Number(rate.value).toFixed(2)}倍`;
    fill(); showRate(); speechSynthesis.addEventListener('voiceschanged', fill, { once: true });
    sel.onchange = fill; loc.onchange = fill; rate.oninput = showRate;
    $('#s-voice-try').onclick = () => speak('こんにちは、トモリです。服薬セルフマネジメントの論文、はじめにの章です。問いと目的が一文にまとまっていて、読み手が迷いません。', null, { voice: pickVoice({ localOnly: loc.checked, name: sel.value }), rate: Number(rate.value), test: true });
    $('#s-voice-stop').onclick = stopSpeak;
  }
  { // はじめに決めるのは2つだけ（呼び名・AIの聞き方）。ほかは「くわしい設定」に畳む。はじめてのときは閉じておく。
    const sec = view.querySelector('.settings'), cards = [...sec.querySelectorAll(':scope > .card')];
    const by = t => cards.find(c => c.querySelector('h3')?.textContent.includes(t));
    const first = !(await db.getKV('setupDone', false));
    const top = [by('呼び名'), by('AIの聞き方')].filter(Boolean);
    const more = document.createElement('details'); more.className = 'more-settings'; more.open = false; // はじめての設定が済んだあとも、くわしい設定は畳んで始める（長いページにしない）
    more.innerHTML = '<summary>くわしい設定（あとからでも変えられます）</summary>';
    cards.filter(c => !top.includes(c)).forEach(c => more.appendChild(c));
    const saveRow = $('#s-save').closest('.row');
    if (first) { const intro = document.createElement('div'); intro.className = 'card first-intro'; intro.innerHTML = '<b>ようこそ。</b>はじめに決めるのは、下の2つだけです。どちらもそのままで大丈夫なら、「保存してはじめる」を押してください。ほかの設定は、あとからいつでも変えられます。'; sec.insertBefore(intro, sec.querySelector('.card')); $('#s-save').textContent = '保存してはじめる'; }
    top.forEach(c => sec.insertBefore(c, saveRow)); sec.insertBefore(more, saveRow);
    sec.dataset.first = first ? '1' : '';
    // 「APIで聞く」を選んだら、畳んである「くわしい設定」を開いて、キーの欄へ案内する
    view.querySelectorAll('input[name=route]').forEach(r => r.addEventListener('change', () => { if (r.checked && r.value === 'api') { more.open = true; const k = by('AI（Claude）'); k?.scrollIntoView({ behavior: 'smooth', block: 'center' }); glow(k); } }));
  }
  // 鍵帳やフォルダをさわって描き直しても、保存前の入力が消えないようにする
  const redrawKeep = async () => {
    const vals = [...view.querySelectorAll('input[id], select[id], textarea[id]')].filter(e => !['s-real', 'file'].includes(e.id) && e.type !== 'file').map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value, e.type]);
    const radios = [...view.querySelectorAll('input[type=radio]:checked')].map(r => [r.name, r.value]);
    const labels0 = [...view.querySelectorAll('[data-label]')].map(i => [i.dataset.label, i.value]);
    const open = !!view.querySelector('.more-settings')?.open;
    await renderSettings();
    for (const [id, v, t] of vals) { const e = document.getElementById(id); if (!e) continue; if (t === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input')); }
    for (const [n, v] of radios) { const r = view.querySelector(`input[type=radio][name="${n}"][value="${v}"]`); if (r) r.checked = true; }
    for (const [k, v] of labels0) { const i = view.querySelector(`[data-label="${k}"]`); if (i) i.value = v; }
    if (open && view.querySelector('.more-settings')) view.querySelector('.more-settings').open = true;
  };
  if ($('#s-folder')) $('#s-folder').onclick = async () => { try { const h = await showDirectoryPicker({ mode: 'readwrite' }); await db.setKV('folderHandle', h); await writeToFolder(); redrawKeep(); } catch {} };
  $('#s-add').onclick = async () => { const bb = await book(); const had = bb.entries.length; addEntry(bb, $('#s-real').value, $('#s-kind').value, await labels()); await db.setKV('nameBook', bb); if (bb.entries.length > had) { await db.snapshot('名前を足す前の控え'); const n = await remaskAll(bb); flyIn(n ? `入れてある論文・カルテ ${n}件も、この名前で伏せ直しました` : '鍵帳に足しました'); } redrawKeep(); };
  view.querySelectorAll('[data-del]').forEach(x => x.onclick = async () => { if (!await sheetConfirm('この名前を鍵帳から外しますか？\n外すと、その人の仮名が画面で本名に戻らなくなります。', { ok: '外す', cancel: 'やめる' })) return; const bb = await book(); const gone = bb.entries.splice(+x.dataset.del, 1)[0]; if (gone) (bb.retired ||= []).push(gone.alias); await db.setKV('nameBook', bb); redrawKeep(); });
  $('#s-vadd').onclick = async () => {
    const name = $('#s-vname').value.trim().slice(0, 30), look = $('#s-vlook').value.trim().slice(0, 120);
    if (!name || !look) { sheetAlert('観点の名前と、何を見るかを入れてください'); return; }
    const leaks = guard(name + '\n' + look, await book());
    if (leaks.length) { sheetAlert('名前の鍵帳にある名前（または番号）が入っています。観点には人の名前を入れないでください：\n・' + leaks.join('\n・')); return; }
    const list = await db.getKV('myViews', []); list.push({ id: 'my-' + db.uid(), name, look, strength: $('#s-vstr').value }); await db.setKV('myViews', list);
    $('#s-vname').value = ''; $('#s-vlook').value = ''; flyIn('観点を足しました'); redrawKeep();
  };
  view.querySelectorAll('[data-vdel]').forEach(x => x.onclick = async () => { const list = await db.getKV('myViews', []); list.splice(+x.dataset.vdel, 1); await db.setKV('myViews', list); redrawKeep(); });
  view.querySelectorAll('[data-noai]').forEach(c => c.onchange = async () => { const bb = await book(); if (bb.entries[+c.dataset.noai]) { bb.entries[+c.dataset.noai].noAI = c.checked; await db.setKV('nameBook', bb); flyIn(c.checked ? 'この人の論文は、AIに送りません' : 'AIに送れるようにしました'); } });
  $('#s-save').onclick = async () => {
    await db.snapshot('設定を変える前の控え');
    await db.setKV('apiKey', $('#s-key').value.trim());
    await db.setKV('model', $('#s-model').value);
    await db.setKV('monthlyCapYen', $('#s-cap').value === '' ? DEFAULT_MONTHLY_CAP_YEN : Math.max(0, Number($('#s-cap').value) || 0)); // 空欄は「はじめの上限」に（0円にしない）
    { const y = Number($('#s-yen').value); await db.setKV('yenPerUsd', y >= 50 && y <= 1000 ? y : 150); }
    await db.setKV('defaultMode', view.querySelector('input[name=dm]:checked').value);
    await db.setKV('opening', view.querySelector('input[name=op]:checked').value);
    await db.setKV('aiRoute', view.querySelector('input[name=route]:checked').value);
    await db.setKV('ciniiAppId', $('#s-cinii').value.trim());
    await db.setKV('letterTitle', $('#s-letter-title').value.trim()); await db.setKV('letterUrl', $('#s-letter-url').value.trim());
    await db.setKV('voiceName', $('#s-voice').value); await db.setKV('voiceRate', Number($('#s-rate').value)); await db.setKV('voiceLocalOnly', $('#s-voice-local').checked); await initVoice();
    { const f = { sound: $('#s-sound').checked, buzz: $('#s-buzz').checked }; await db.setKV('feel', f); setFeel(f); }
    window.__TOMORI_FX = view.querySelector('input[name=fx]:checked').value; await db.setKV('fx', window.__TOMORI_FX); document.documentElement.dataset.fx = window.__TOMORI_FX;
    await db.setKV('teacherName', $('#s-teacher').value.trim());
    const nl = {}; view.querySelectorAll('[data-label]').forEach(i => nl[i.dataset.label] = i.value.trim() || DEFAULT_LABELS[i.dataset.label]);
    await db.setKV('labels', nl);
    await db.setKV('setupDone', true);
    refreshUsage(); flyIn('保存しました');
    if (view.querySelector('.settings')?.dataset.first) { location.hash = '#desk'; setTimeout(() => import('./letter.js').then(L => L.maybeShowLetterFirstTime()).catch(() => {}), 900); } else renderSettings(); // はじめての設定が済んだら、手紙（届いていれば）を見せる
  };
}

function downloadText(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- 画面の切り替え ----------
// 画面の描き方が重ならないようにする（前の画面を描いている途中で次の画面に移ると、ボタンの結びつけが入れちがうため）。
// 描いている途中に移動があれば、描き終えてから、いちばん新しい画面をもう1回だけ描く。
let routing = null, routeAgain = false;
function route() {
  if (routing) { routeAgain = true; return routing; }
  routing = (async () => { do { routeAgain = false; try { await swap(route0); } catch (e) { console.error('画面を描けませんでした', e); } } while (routeAgain); })().finally(() => { routing = null; import('./tour.js').then(m => m.autoTour(location.hash)).catch(() => {}); }); // はじめての画面なら、案内（v1.70）
  return routing;
}
// 画面の切りかえ：対応している端末では、新しい画面が少し下からふわっと入る（動きを減らす設定・「なし」では使わない）
async function swap(fn) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || window.__TOMORI_FX === 'off' || !document.startViewTransition || document.visibilityState !== 'visible';
  if (calm) return fn();
  const t = document.startViewTransition(() => fn());
  return t.updateCallbackDone;
}
// 場面ごとのトモリの顔（上の帯の小さなトモリ）。夜おそくは、机でねむそうに
// オープニングの場面を選ぶ（v1.52）。順番：済のあと → 久しぶり → 朝・夜。季節の舞うものは、それと重ねる。たまに、トモリの顔だけ変わる。
async function openingScene() {
  const { pickLine, seasonOf } = await import('./opening-lines.js');
  const now = new Date(), hr = now.getHours(), m = now.getMonth() + 1;
  const last = await db.getKV('lastOpenAt', ''), away = last ? (now - new Date(last)) / 864e5 : 0;
  const papers = await db.all('papers').catch(() => []);
  const doneRecent = papers.some(p => p.status === 'done' && p.updatedAt && now - new Date(p.updatedAt) < 2 * 864e5 && (!last || new Date(p.updatedAt) > new Date(last) - 864e5));
  const season = seasonOf(now), night = hr >= 22 || hr < 5;
  const key = doneRecent ? 'done' : away >= 3 ? 'back' : night ? 'night' : hr >= 5 && hr < 10 ? 'morning' : '';
  const recent = await db.getKV('opLineLog', []);
  let line = pickLine({ key, hour: hr, season, month: m, recent });
  if (key === 'back' && Math.random() < 0.5) line = `${Math.floor(away)}日ぶりですね。おかえりなさい`;
  await db.setKV('opLineLog', [line, ...recent.filter(l => l !== line)].slice(0, 12));
  const sc = { key, season, line, night, face: key === 'done' || key === 'back' ? 'smile' : night ? 'sleepy' : '' };
  if (!sc.face && Math.random() < 0.2) sc.face = Math.random() < 0.5 ? 'tilt' : 'idea';
  return sc;
}
function sceneMood(h) {
  const o = $('#brand-owl .owl'); if (!o) return;
  const hr = new Date().getHours(), night = hr >= 22 || hr < 5;
  const m = /^#(desk)?$/.test(h) ? (night ? 'sleepy' : 'logo') : h.startsWith('#paper/') ? 'idea' : /^#(compare\/|room\/growth|grow)/.test(h) ? 'smile' : h === '#help' ? 'tilt' : 'logo';
  setMood(o, m);
}
async function route0() {
  stopSpeak();
  window.scrollTo(0, 0); // 画面を移ったら、いちばん上から見せる
  // 画面を移るとき、開いたままの窓（面談メモなど）を閉じる。閉じるときの後始末が動くよう、まず「やめる」を伝える。
  document.querySelectorAll('dialog[open]').forEach(d => { try { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); } catch {} if (d.isConnected && !d.open && !d.id) d.remove(); });
  const h = location.hash || '#desk';
  $('#back-btn').hidden = h === '#desk';
  sceneMood(h);
  if (/^#(desk|rooms|room\/growth)?$/.test(h)) maybeWander(); // 机・学生・道具で、ときどき横切る（論文を読んでいるとき・査読のときは出ない）
  // 下のタブ（PCでは上）の「いまここ」。論文と稿くらべは机、成長ノートは学生、ほかの部屋は道具
  const tab = h.startsWith('#room/growth') ? '#room/growth' : h.startsWith('#room/') || h === '#rooms' ? '#rooms' : h === '#review' ? '#review' : /^#(desk|paper\/|compare\/)/.test(h) || h === '' ? '#desk' : '';
  document.querySelectorAll('.nav a').forEach(a => { const here = a.getAttribute('href') === tab; a.classList.toggle('on', here); if (here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#more-btn').classList.toggle('on', /^#(backup|settings|grow|help)$/.test(h));
  if (h.startsWith('#paper/')) return renderPaper(h.slice(7));
  if (h.startsWith('#compare/')) return (await import('./compare.js')).renderCompare(view, h.slice(9));
  if (h === '#review') return renderReviewRoom();
  if (h === '#help') return (await import('./help.js')).renderHelp(view);
  if (h === '#rooms') return renderRooms(view);
  if (h.startsWith('#room/')) return renderRoom(view, h.slice(6));
  if (h === '#grow') return renderGrow();
  if (h === '#backup') return renderBackup();
  if (h === '#settings') return renderSettings();
  return renderDesk();
}

// 版の番号を押したとき：「この版で変わったこと」（いまの版は大きく、前の2つは小さく）
function showChanges(updated = false) {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const list = CHANGES.slice(0, 3), now = list.find(c => c.v === VERSION) || list[0];
  const li = c => c.items.map(t => `<li>${esc(t)}</li>`).join('');
  const hl = updated && HIGHLIGHTS?.[VERSION];
  const html = hl ? `<div class="ver-hello">${owlSVG({ size: 56, mood: 'smile' })}<p>新しく、こんなことができるようになりました。</p></div>
      <div class="ver-hl">${hl.map((h, i) => `<button type="button" class="ver-hl-item" data-hl="${i}"><span aria-hidden="true">${h.icon}</span><b>${esc(h.t)}</b><small>${esc(h.x)}</small>${h.go ? '<em>開く ›</em>' : ''}</button>`).join('')}</div>
      <details class="ver-old"><summary>この版で変わったこと（くわしく）</summary><ul class="ver-list">${now ? li(now) : ''}</ul></details>`
    : `<p class="ver-now">この版で変わったこと</p><ul class="ver-list">${now ? li(now) : '<li>記録がありません</li>'}</ul>`
    + list.filter(c => c !== now).map(c => `<details class="ver-old"><summary>v${esc(c.v)}</summary><ul class="ver-list">${li(c)}</ul></details>`).join('');
  const s = openSheet({ title: updated ? `✨ Tomoriが新しくなりました（v${VERSION}）` : `いまの版 v${VERSION}`, html: (updated ? '<p class="sheet-msg">前に開いたときから、新しい版になりました。入っている論文やメモは、そのままです。</p>' : '') + html + (updated ? '<div class="sheet-btns"><button type="button" class="ghost" data-tour>🦉 使い方を見る</button><button type="button" class="primary" data-ok>さっそく使う</button></div>' : ''), label: 'この版で変わったこと' });
  s.body.querySelector('[data-ok]')?.addEventListener('click', s.close);
  s.body.querySelectorAll('[data-hl]').forEach(b => b.addEventListener('click', () => { const h = hl[b.dataset.hl]; s.close(); if (h.go) location.hash = h.go; else document.getElementById('navi-fab')?.focus(); }));
  s.body.querySelector('[data-tour]')?.addEventListener('click', async () => { s.close(); const T = await import('./tour.js'); setTimeout(() => T.startTour(T.tourFor(location.hash) || 'desk'), 260); });
}
// 新しい版になってはじめて開いたとき、変わったことを知らせる（その端末で版ごとに1回）。はじめて使う端末では出さない
async function maybeShowUpdated(skip) {
  const last = await db.getKV('lastSeenVer', '');
  await db.setKV('lastSeenVer', VERSION);
  if (skip || last === VERSION) return false;
  if (!last && !(await db.getKV('openedOnceBefore', false))) return false;
  showChanges(true); return true;
}

// ---------- 起動 ----------
async function boot() {
  window.__TOMORI_HOLD_TOUR = true; // 起動時のお知らせが済むまで、画面の案内は待つ
  $('#brand-owl').innerHTML = owlSVG({ size: 42 });
  const { TRIAL } = await import('./config.js'); if (TRIAL) $('#trial-badge').hidden = false;
  { const v = $('#app-ver'); if (v) { v.textContent = `v${VERSION}`; v.title = `いまの版：v${VERSION}（押すと変わったことが出ます）`; v.onclick = showChanges; } }
  // 手紙のリンクつきで開いたとき（…/?letter=ドライブのファイルの番号）：その端末の設定に手紙の場所を入れ、アドレスからは消す。
  // 公開するプログラムの中には、手紙の場所を書かない。動画そのものはドライブにあり、見られるのは共有された人だけ。
  { const q = new URLSearchParams(location.search), id = q.get('letter');
    if (id && /^[\w-]{20,80}$/.test(id)) { await db.setKV('letterUrl', `https://drive.google.com/file/d/${id}/view`); if (!(await db.getKV('letterTitle', ''))) await db.setKV('letterTitle', (q.get('t') || '').slice(0, 30) || '手紙'); await db.setKV('letterSeen', false); }
    if (q.has('letter')) history.replaceState(null, '', location.pathname + location.hash); }
  window.__TOMORI_FX = await db.getKV('fx', 'full'); document.documentElement.dataset.fx = window.__TOMORI_FX; // 演出「なし」のとき、CSSの動きも止める
  await initVoice();
  setFeel(await db.getKV('feel', {})); watchTaps(document); // 小さな音と振動（設定でオンのときだけ）
  try { watchIcons(document.body); } catch (e) { console.warn('アイコンの置きかえを止めました', e); } // 絵文字→一筆の線（失敗しても、絵文字のまま使える）
  { const l = await db.getKV('labels', null); if (l && l.person === '当事者') await db.setKV('labels', { ...l, person: DEFAULT_LABELS.person }); } // 前の版のはじめの呼び方「当事者」を「協力者」に（すでに付けた仮名はそのまま使える）
  const seen = await db.getKV('openedOnce', false);
  await db.setKV('openedOnceBefore', seen); // 版のお知らせ用：この起動より前に開いたことがあるか
  const op = await db.getKV('opening', 'short');
  await playOpening(!seen ? 'full' : op === 'full' ? 'full' : op === 'skip' ? 'skip' : 'short', seen ? await openingScene() : {}); // はじめての日は、いつもの形のまま（手紙のサプライズとぶつけない）
  await db.setKV('lastOpenAt', new Date().toISOString());
  await db.setKV('openedOnce', true);
  await db.dailySnapshot().then(made => made && writeToFolder().catch(() => {})).catch(e => { console.warn('毎日の控えがとれませんでした', e); window.__TOMORI_BACKUP_FAIL = true; }); // 控えがとれなくても、アプリは開く（机の上で知らせる）
  if (!(await db.getKV('setupDone', false))) location.hash = '#settings';
  window.addEventListener('hashchange', route);
  import('./idle.js').then(m => m.startIdle()).catch(() => {}); // 席を離れたら画面を隠す（v1.55）
  window.addEventListener('hashchange', () => document.querySelectorAll('.owl-flyer, .dog-peek').forEach(x => x.remove())); // 画面を移ったら、吹き出しは持ちこさない
  document.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const g = e.target.closest?.('.gc-pt[data-go]'); if (g) { e.preventDefault(); location.hash = g.dataset.go; } }); // 図の点はキーでも押せる
  document.addEventListener('click', e => { const g = e.target.closest?.('[data-go]'); if (g) location.hash = g.dataset.go;
    if (e.target.closest?.('[data-act=letter]')) import('./letter.js').then(m => m.openLetter()).then(() => import('./letter.js')).then(m => m.letterClosed()).then(() => { if ((location.hash || '#desk') === '#desk') route(); });
    if (e.target.closest?.('[data-act=ics-all]')) import('./ics.js').then(m => m.openCalendarSheet());
    if (e.target.closest?.('[data-act=share-backup]')) shareBackup().then(() => { reward('控えを外に置きました。これで安心です'); route(); }).catch(er => er.name !== 'AbortError' && sheetAlert('送れませんでした：' + er.message)); }); // 画面の中の「〇〇へ」ボタン
  $('#back-btn').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#desk'; };
  // 「⋯」：控え・設定・アプリを育てる・ヘルプは、下から出る窓にまとめる（上の帯とタブを軽くするため）
  $('#more-btn').onclick = async () => {
    const { openSheet } = await import('./sheet.js');
    const chip = $('#usage-chip');
    const sh = openSheet({ title: 'そのほか', html: `<p class="note more-usage">${esc(chip.textContent)}</p><nav class="more-list" aria-label="そのほか">
      ${[['#backup', '控え・修理', 'データの控えをとる・もどす・非常口'], ['#settings', '設定', '名前の鍵・AIのつなぎ方・観点の帳面'], ['#grow', 'アプリを育てる', 'ほしい機能を書きとめる'], ['#help', 'ヘルプ', '使い方と、困ったとき']].map(([h, t, n]) => `<a href="${h}"><b>${t}</b><small>${n}</small></a>`).join('')}</nav>` });
    sh.body.querySelectorAll('a').forEach(a => a.addEventListener('click', () => sh.close()));
    // この画面の案内（v1.70）：いま見ている画面のボタンを、トモリが順に照らして説明する
    { const T = await import('./tour.js'); const k = T.tourFor(location.hash);
      const tb = document.createElement('button'); tb.type = 'button'; tb.className = 'more-tour'; tb.id = 'more-tour';
      tb.innerHTML = `<b>🦉 この画面の案内</b><small>${esc(T.tourName(k))}をもう一度見る</small>`;
      tb.onclick = () => { sh.close(); setTimeout(() => T.startTour(k || 'desk'), 260); };
      sh.body.querySelector('.more-list').prepend(tb); } // 小さい画面でも、下までなでずに見える場所に
    // やりたいことナビ（v2.2）：オン／オフ。オンにすると、すぐに「なにをしますか」を出す
    { const N = await import('./navi.js'); const on = await N.naviOn();
      const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'more-tour more-navi'; nb.id = 'more-navi';
      nb.innerHTML = `<b>🧭 やりたいことナビ <span class="navi-sw ${on ? 'on' : ''}">${on ? 'オン' : 'オフ'}</span></b><small>${on ? '押すとオフ。左下の「やりたいこと」から選べます' : '押すとオン。やりたいことから、次に押す所を1つずつ案内します'}</small>`;
      nb.onclick = async () => { sh.close(); await N.setNavi(!on); if (!on) setTimeout(() => N.openGoals(), 260); };
      sh.body.querySelector('#more-tour').after(nb); }
    // 手紙（ビデオレター）：ここから2手で開ける。リンクが入っていなければ、入れる場所へ案内する
    const lt = document.createElement('button'); lt.type = 'button'; lt.className = 'more-letter'; lt.id = 'more-letter';
    lt.innerHTML = `<b>💌 ${esc((await db.getKV('letterTitle', '')) || '手紙')}</b><small>ビデオレターを見る</small>`;
    sh.body.querySelector('.more-list').prepend(lt);
    lt.onclick = async () => { sh.close(); (await import('./letter.js')).openLetter(); };
    // 締め切りをカレンダーへ（v1.64）：ここから2手
    const ic = document.createElement('button'); ic.type = 'button'; ic.className = 'more-letter more-ics'; ic.id = 'more-ics';
    ic.innerHTML = '<b>📅 締め切りをカレンダーに</b><small>論文と査読の締め切りを、端末のカレンダーへ</small>';
    lt.after(ic); ic.onclick = async () => { sh.close(); (await import('./ics.js')).openCalendarSheet(); };
    // ひらめき帳（v1.65）：思いついたらここから2手
    const mm = document.createElement('a'); mm.href = '#room/memo'; mm.className = 'more-letter more-memo'; mm.id = 'more-memo';
    mm.innerHTML = '<b>🗒 ひらめき帳</b><small>思いつき・会議・手書きメモを、声と写真で</small>';
    ic.after(mm); mm.onclick = () => sh.close();
    // はじめる前の3つの約束・アプリとして置く（v2.0）：ここから2手
    { const n = await promisesDone();
      const pr = document.createElement('button'); pr.type = 'button'; pr.className = 'more-letter more-promise'; pr.id = 'more-promise';
      pr.innerHTML = `<b>🕯 はじめる前の3つの約束 <span class="ak-n">${n} / 3</span></b><small>${n === 3 ? '3つとも済んでいます' : '学習設定・控え・アプリとして置く'}</small>`;
      mm.after(pr); pr.onclick = () => { sh.close(); setTimeout(() => openPromises(), 260); };
      const ins = document.createElement('button'); ins.type = 'button'; ins.className = 'more-letter more-install'; ins.id = 'more-install';
      ins.innerHTML = `<b>📲 アプリとして置く</b><small>${isApp() ? '✓ いまアプリとして開いています' : 'ホーム画面・デスクトップに置く方法'}</small>`;
      pr.after(ins); ins.onclick = () => { sh.close(); setTimeout(() => openInstallSheet(), 260); }; }
    // 音と振動のスイッチ（ここから2手で切りかえられる。設定の「くわしい設定」の中と同じもの）
    const fs = await db.getKV('feel', {}), box = document.createElement('div');
    box.className = 'more-feel';
    box.innerHTML = `<label class="row"><input type="checkbox" data-f="sound" ${fs.sound ? 'checked' : ''}> 押したときの小さな音（ピコッ）</label><label class="row"><input type="checkbox" data-f="buzz" ${fs.buzz ? 'checked' : ''}> 押したときの小さな振動（iPhoneは機種と版しだい）</label>`;
    sh.body.appendChild(box);
    { // 練習セット（v1.60）：しまう（あとで同じ状態で戻せる）・しまった状態のまま戻す・はじめの状態に入れ直す。どれも2手
      const P1 = await import('./practice.js'), P2 = await import('./practice2.js'), PS = await import('./practice-shelf.js');
      const has1 = await P1.practiceLoaded(), has2 = !!(await db.getKV('practiceSet2', null)), st = await PS.stashInfo(), has = has1 || has2;
      const pb = document.createElement('div'); pb.className = 'more-feel more-practice';
      const btn = (k, t, n) => `<button type="button" class="ghost" data-pr="${k}"><b>${t}</b><small>${n}</small></button>`;
      pb.innerHTML = `<span>🎒 練習セット <small class="note">${has ? 'いま入っています' : st ? `しまってあります（${new Date(st.at).toLocaleDateString('ja-JP')}）` : 'いまは入っていません'}</small></span><div class="pr-btns">${has
        ? btn('stash', 'しまう', '書き足したカルテや締め切りごと、しまっておく') + btn('reset', 'はじめの状態に戻す', '書き足したものを消して、入れたばかりの形に')
        : (st ? btn('restore', 'しまった状態で戻す', 'しまったときのまま、続きから') : '') + btn('fresh', 'はじめの状態で入れる', '入れたばかりの、まっさらな練習セット')}</div>
        <p class="note">ご自分で入れた論文には、どれも手をつけません。</p>`;
      sh.body.appendChild(pb);
      pb.querySelectorAll('[data-pr]').forEach(bt => bt.onclick = async () => {
        const k = bt.dataset.pr; sh.close();
        if (k === 'reset' && !await sheetConfirm('練習セットに書き足したカルテや締め切りを消して、入れたばかりの形に戻します。', { title: '🎒 はじめの状態に戻す', ok: '戻す', cancel: 'やめる' })) return;
        if (k === 'fresh' && st && !await sheetConfirm('しまってある練習セット（書き足したもの）は使わずに、まっさらな練習セットを入れます。しまってあるものは消えます。', { title: '🎒 はじめの状態で入れる', ok: '入れる', cancel: 'やめる' })) return;
        let msg = '';
        if (k === 'stash') { await PS.stashPractice(); msg = '練習セットをしまいました。「⋯ → 練習セット」から、同じ状態で戻せます'; }
        else if (k === 'restore') { await PS.restorePractice(); msg = '練習セットを、しまったときのまま戻しました'; }
        else { await db.snapshot('練習セットを入れ直す前の自動控え').catch(() => {}); await P1.removePractice().catch(() => {}); await P2.removePractice2().catch(() => {}); if (k === 'fresh') await db.del('kv', 'practiceStash').catch(() => {}); await P2.loadPractice2(); if (has1) await P1.loadPractice(); msg = '練習セットを、はじめの状態にしました'; }
        location.hash = '#desk'; await route(); flyIn(msg);
      }); }
    { const db2 = document.createElement('div'); db2.className = 'more-feel more-dogs'; // レンとリツを、いつでも呼べる（v1.58）
      db2.innerHTML = '<span>🐾 レンとリツを呼ぶ</span><span class="row"><button type="button" class="ghost small" data-dog="walk">横切る</button><button type="button" class="ghost small" data-dog="tt">だだこね</button><button type="button" class="ghost small" data-dog="pop">顔だけ</button></span>';
      sh.body.appendChild(db2);
      db2.querySelectorAll('[data-dog]').forEach(bt => bt.onclick = () => { sh.close(); const k = bt.dataset.dog; setTimeout(async () => { const D = await import('./dogs.js'); if ((window.__TOMORI_FX || 'full') === 'off') { flyIn('いまは演出が「オフ」なので、レンとリツは休んでいます（設定 → 演出で変えられます）'); return; } if (k === 'walk') D.walkBy({ force: true }); else if (k === 'tt') D.tantrum({ force: true }); else D.happyPop('呼んでくれて、うれしいです'); }, 450); }); }
    { const im = await db.getKV('idleMin', 5), ib = document.createElement('div'); ib.className = 'more-feel more-idle';
      ib.innerHTML = `<label class="row">🙈 席を離れたら画面を隠す <select id="m-idle" style="width:auto">${[[3, '3分'], [5, '5分'], [10, '10分'], [30, '30分'], [0, '隠さない']].map(([k, v]) => `<option value="${k}" ${k === im ? 'selected' : ''}>${v}</option>`).join('')}</select></label><button type="button" class="ghost small" id="m-idle-now">いま隠す</button>`;
      sh.body.appendChild(ib);
      ib.querySelector('#m-idle').onchange = async e => (await import('./idle.js')).setIdle(e.target.value);
      ib.querySelector('#m-idle-now').onclick = async () => { sh.close(); (await import('./idle.js')).show(); }; }
    box.querySelectorAll('[data-f]').forEach(c => c.onchange = async () => { const f = { ...(await db.getKV('feel', {})), [c.dataset.f]: c.checked }; await db.setKV('feel', f); setFeel(f); if (c.checked) feel(c.dataset.f === 'sound' ? 'done' : 'tap'); });
  };
  await route();
  import('./navi.js').then(m => m.initNavi()).catch(() => {}); // やりたいことナビ（v2.2）
  import('./tour.js').then(m => m.watchNew()).catch(() => {}); // NEWの札・道具タブの灯・アイコンの点（v2.2）
  refreshUsage();
  checkBatches(false);
  if (await db.getKV('setupDone', false)) { const shown = await (await import('./letter.js')).maybeShowLetterFirstTime().catch(() => false);
    // 起動時のお知らせは順番に：手紙 → 灯がともる日（3つの約束）→ 新しい版 → 机の案内。起動そのものは待たせない（v2.0）
    (async () => {
      if (shown) { await (await import('./letter.js')).letterClosed(); if ((location.hash || '#desk') === '#desk') await route(); } // 見たあとは、机の手紙を小さなボタンに
      // 灯がともる日：お試しの札を外した版で、その端末に1回だけ
      const lit = await maybeAkariDay(TRIAL).catch(e => { console.warn('灯がともる日を出せませんでした', e); return false; });
      // 新しい版のお知らせ：「灯がともる日」が出た日は重ねない（版の記録だけ進める）
      const upd = await maybeShowUpdated(lit).catch(() => false);
      if (!shown && !lit && !upd) setTimeout(() => maybeAutoHint().catch(() => {}), 1500);
      releaseTour();
    })(); } else releaseTour();
  // お知らせの窓が閉じてから、はじめての画面の案内を出す（重ならないように）
  async function releaseTour() { const T = await import('./tour.js'); const go = () => { window.__TOMORI_HOLD_TOUR = false; T.autoTour(location.hash).catch(() => {}); };
    const wait = (n = 0) => (document.querySelector('dialog[open]') && n < 600) ? setTimeout(() => wait(n + 1), 1000) : go(); wait(); }
  // ときどき、レンとリツがのぞきにくる
  // レンとリツは、いつのまにか出てくるのをやめ、ごほうびの場面だけにした（v1.50）
  // しばらく触らないと、トモリが眠そうにする
  let idle, dozed = false; const wake = () => { clearTimeout(idle); if (dozed) { dozed = false; sceneMood(location.hash || '#desk'); } idle = setTimeout(() => { dozed = true; setMood($('#brand-owl .owl'), 'sleepy'); }, 3 * 60 * 1000); };
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, wake)); wake();
  window.__TOMORI_BOOTED = true; // 起動の見張り（guard.js）に、開けたことを知らせる
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(`sw.js?v=${VERSION}`).catch(() => {});
  // 端末に「この中身は消さないで」と頼む（ホーム画面から開いたときなどに認められやすい）。はじめての設定が済んでから。
  if (await db.getKV('setupDone', false)) navigator.storage?.persisted?.().then(p => p || navigator.storage.persist()).catch(() => {});
}
boot();
