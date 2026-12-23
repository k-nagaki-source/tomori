// ほかの部屋（全部入りの試作）
// まだ中身が育っていない部屋は「見本」と書いて、画面と動きだけ先に入れてある。
// 見本の文献・数字は本物ではない。本物の結果を出すときは、出典リンクのないものを必ず「未確認」と書く。
import { sheetConfirm, sheetAlert } from './sheet.js';
import * as db from './store.js';
import { owlSVG, carry } from './owl.js';
import { unmask } from './anon.js';
import { wireQuick, datePill } from './datepick.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SAMPLE = '<span class="sample">見本</span>';
const proto = text => `<p class="proto">🛠 試作：${text}</p>`;

// was＝前の名前（v3.0で、名前だけで中身が分かる言葉に直した）。「聞く」は前の名前でもさがせる
export const ROOMS = [
  { id: 'kenkyu', icon: '🕯', name: '自分の研究', stage: '', line: 'ご自分の研究を書いて、まとめていく場所。メモや文献も押すだけで入る' },
  { id: 'class', icon: '🎓', name: '授業の部屋', stage: '', line: '出欠とレポートを、名前を伏せたまま楽に。点は先生がつける' },
  { id: 'kobo', icon: '🧰', name: 'Claudeへの頼み文', stage: '', was: 'プロンプト工房', line: 'ご自分のClaudeに貼る依頼文を。名前は伏せて、答えは本名に戻す' },
  { id: 'senpai', icon: '🔭', name: '厳しい質問をもらう', stage: '', was: '厳しい先輩の目', line: '論文や構想に、4つの観点で問いを返す。答えは書かない' },
  { id: 'hint', icon: '💡', name: '研究のヒント', stage: '', was: '先回りのヒント', line: '世界中のウェブから、いろいろな見方の気づきを出典つきで' },
  { id: 'lookup', icon: '🔎', name: '文献・数字の確認', stage: '', was: '調べ物の窓', line: '文献が本当にあるか、数字の出どころを確かめる' },
  { id: 'checkbook', icon: '📒', name: '文献の記録', stage: '', was: '確かめ帳', line: '確かめた文献と数字の出典を1冊に。同じものは二度調べない' },
  { id: 'chizu', icon: '🗺', name: '文献の地図', stage: '', line: '確かめた文献の同じ所・食いちがう所・まだ無い所を並べ、問いで返す' },
  { id: 'yomu', icon: '📚', name: '著名な文献と最新の研究', stage: '', was: '新着論文のお知らせ', line: 'フロイトなどの著名な文献と、その後の最新の研究を、日本語の要約で読む。新しい論文は自動で増える' },
  { id: 'matome', icon: '🏛', name: '研究のまとめ方', stage: '', line: '「自分の研究」のもとになった、海外の大学の研究者の考えと出典を読む' },
  { id: 'terms', icon: '📖', name: '専門用語辞書', stage: '', line: '論文の中の言葉を長押しで、意味・英語・使い方' },
  { id: 'memo', icon: '🗒', name: 'メモ帳', stage: '', was: 'ひらめき帳', line: '思いつき・会議・手書きメモを、声と写真と文字ですぐ残す' },
  { id: 'growth', icon: '🌱', name: '学生の成長ノート', stage: '', line: '学生ごとに、指摘と変化を並べて見る' },
  { id: 'eiyaku', icon: '🌐', name: '英訳の部屋', stage: '準備中', line: '学術英語の下訳と、投稿先のAIルールの確認' },
  { id: 'kaken', icon: '📝', name: '申請書の部屋', stage: '', was: '科研費の部屋', line: '研究費（科研費）に応募する書類を、自分の言葉で組み立てる' },
  { id: 'scale', icon: '📏', name: '尺度づくりの部屋', stage: '', line: '尺度開発の手順を、一歩ずつ記録する' },
  { id: 'ethics', icon: '🤝', name: '倫理審査と同意', stage: '', line: '提出書類の点検（参考の案内文つき）' },
];

const card = r => `<a class="room-card" href="#room/${r.id}"><span class="room-ic">${r.icon}</span><b>${r.name}</b><small>${r.line}</small>${r.stage ? `<em class="stage">${r.stage}</em>` : ''}</a>`;
export async function renderRooms(view) {
  window.__TOMORI_ROOM = 'rooms'; from = '';
  const TZ = await import('./tsuzuki.js').catch(() => null), band = await TZ?.deskBand().catch(() => '') || '';
  view.innerHTML = `<section class="rooms-hub">
    <div class="hub-head">${owlSVG({ size: 64, mood: 'tilt' })}<div><h2>道具</h2>
      <p class="note">やりたいことの名前を押してください。迷ったら「聞く」へ。</p></div></div>
    ${band}
    <div class="room-grid">${ROOMS.filter(r => r.id !== 'kenkyu' && r.stage !== '準備中').map(card).join('')}</div>
    <details class="rooms-soon"><summary>まだ使えないもの（準備中）</summary><div class="room-grid">${ROOMS.filter(r => r.stage === '準備中').map(card).join('')}</div></details>
  </section>`;
}

let from = ''; // 「自分の研究」から入った部屋は、戻る先も「自分の研究」
export async function renderRoom(view, id) {
  if (id === 'kenkyu') from = id;
  window.__TOMORI_ROOM = 'room-' + id;
  const r = ROOMS.find(x => x.id === id);
  if (!r) { location.hash = '#rooms'; return; }
  view.innerHTML = `<section class="narrow room room-${esc(id)}">${id === 'growth' ? '' : from && id !== from ? '<a href="#room/kenkyu" class="back">← 自分の研究</a>' : '<a href="#rooms" class="back">← 道具の一覧</a>'}<h2>${r.icon} ${r.name} ${r.stage ? `<em class="stage">${r.stage}</em>` : ''}</h2><div id="room-body"></div></section>`;
  const body = $('#room-body', view);
  await ({ hint, lookup, checkbook, terms, growth, eiyaku, kaken, scale, ethics, memo: async el => (await import('./memo.js')).renderMemo(el), class: async el => (await import('./classroom.js')).renderClass(el), senpai: async el => (await import('./senpai.js')).renderSenpai(el), yomu: async el => (await import('./yoyaku.js')).renderYomu(el), matome: async el => (await import('./matome.js')).renderMatome(el), chizu: async el => (await import('./chizu.js')).renderChizu(el), kobo: async el => (await import('./kobo.js')).renderKobo(el), kenkyu: async el => { await (await import('./tsuzuki.js')).checkWrote(); await (await import('./jibun.js')).renderJibun(el); } }[id])(body);
}

// ---------- 研究のヒント（ウェブ検索つき。答えではなく、気づきと問いを渡す） ----------
const VIEWS = [
  ['tonari', '隣の分野', '心理学・社会学・経済学・デザインなど、ほかの分野での似た取り組みや考え方'],
  ['kaigai', '海外の動き', '海外の研究・実践・ガイドラインの新しい動き'],
  ['seido', '制度・政策・統計', '国や自治体の制度、白書、公的な統計'],
  ['koe', '当事者・現場の声', '当事者団体、支援の現場、家族の発信'],
  ['houhou', '方法の工夫', '測り方、調査や介入のやり方、使える道具の工夫'],
  ['hantai', '反対の見方・落とし穴', '批判、うまくいかなかった例、気をつける点'],
];
function hintSystem() {
  return `あなたは「Tomori」。看護学の研究者と学生のそばで、足元を照らす読み手です。ウェブ検索を使い、頼まれた「見方」ごとに、テーマに役立ちそうな気づきを探します。
大切にすること：答えや論文の文章を渡すのではなく、本人が考えを広げるための気づきと問いを渡す。
厳守：
- 検索で実際に見つけたことだけを書く。見つけたページに書かれていないことを足さない。数字は出典のページにあるものだけ。
- 見つからなかった見方は「見つかりませんでした」と正直に書く。
- 個人のブログなどより、公的機関・学会・査読のある論文・当事者団体の公式ページを優先する。
- 論文の本文や申請書の文章は書かない。
- 当事者や家族の語りを引くときは、個人が特定できる形（名前・地名・くわしい経過）では書かない。団体や公的な資料として公開されているものを選ぶ。
出力：見方ごとに「## 見方の名前」の見出しを置き、その下に2つまで、次の形で書く。
- 見つけたこと：（1〜2文。出典つき）
- 役に立ちそうな理由：（テーマとのつながりを1文）
- 先生への問い：（考えを広げる問いを1つ）
最後に「## いちばん意外だったこと」を1つだけ、2文以内で。`;
}
// ヒントを1回探して、記録に入れる（部屋のボタンと、自動のお届けの両方から使う）
export async function runHint({ theme, viewKeys, silent = false, silentCapYen = 0 }) {
  const { ask } = await import('./ai.js');
  const bk = await db.getKV('nameBook', { entries: [] });
  const views = VIEWS.filter(([k]) => viewKeys.includes(k));
  const user = `【テーマ】\n${theme}\n\n【探してほしい見方】\n${views.map(([, n, d]) => `・${n}：${d}`).join('\n')}`;
  const res = await ask([{ customId: 'hint-1', system: hintSystem(), user }], { title: '研究のヒント（ウェブ検索つき）', maxTokens: 3000, book: bk, webSearch: Math.min(8, views.length + 2), silent, silentCapYen });
  if (res?.results?.[0] && !res.results[0].text.trim()) return null;
  if (!res || res.skipped) return res;
  const r = res.results[0];
  const log = await db.getKV('hintLog', []);
  log.unshift({ at: new Date().toISOString(), theme, text: r.text, sources: r.sources || [], found: r.found || [], searches: r.searches || 0, unread: true, auto: silent });
  await db.setKV('hintLog', log.slice(0, 10));
  return { ok: true };
}
export const HINT_AUTO_DEFAULT = { mode: 'off', every: 7, words: '', capYen: 50, last: '' };
// アプリを開いたときに、お届けの時期が来ていたら動く（閉じている間は動かない）
export async function maybeAutoHint() {
  if (window.__TOMORI_ROOM === 'review') return; // 査読の部屋にいるあいだは動かさない
  const run = async () => {
    const a = { ...HINT_AUTO_DEFAULT, ...(await db.getKV('hintAuto', {})) };
    if (a.mode === 'off' || !a.words.trim()) return;
    if (a.last && Date.now() - new Date(a.last) < a.every * 864e5) return;
    const { mask } = await import('./anon.js');
    const bk = await db.getKV('nameBook', { entries: [] });
    const theme = mask(a.words.trim(), bk);
    const viewKeys = await db.getKV('hintViews', VIEWS.map(v => v[0]));
    const stamp = () => db.setKV('hintAuto', { ...a, last: new Date().toISOString() });
    const bring = () => carry({ by: 'auto', message: 'ヒントを見つけてきました。', label: '読む', onOpen: () => { if (location.hash === '#room/hint') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#room/hint'; } });
    const span = a.every >= 30 ? '今月' : '今週';
    if (a.mode === 'ask') {
      carry({ by: 'owl', message: `${span}のヒントを探しに行きましょうか？（金額は次の画面でお見せします）`, label: '行ってきて', noLabel: `${span}はいい`, onNo: stamp,
        onOpen: async () => { await stamp(); try { const r = await runHint({ theme, viewKeys }); if (r?.ok) bring(); } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); } } });
    } else {
      // おまかせ：先に「行った」印をつける。途中で読み込み直しても、つまずいても、次の時期まで二度は行かない（お金が重ならないように）。
      await stamp();
      try {
        const r = await runHint({ theme, viewKeys, silent: true, silentCapYen: Number(a.capYen) || 0 });
        if (r?.ok) bring();
        else if (r?.skipped) carry({ by: 'owl', message: `${span}のヒントは、${r.why}、探しに行きませんでした。`, label: '設定を見る', onOpen: () => { location.hash = '#room/hint'; } });
      } catch (e) { carry({ by: 'owl', message: `${span}のヒントは、うまく探せませんでした（${String(e.message).slice(0, 40)}）。部屋から、もう一度頼めます。`, label: '部屋を開く', onOpen: () => { location.hash = '#room/hint'; } }); }
    }
  };
  // 画面を2つ開いていても、同時に動くのは1つだけ
  if (navigator.locks?.request) return navigator.locks.request('tomori-auto-hint', { ifAvailable: true }, lock => lock ? run() : null);
  return run();
}

async function hint(el) {
  const { ask } = await import('./ai.js');
  const { mask } = await import('./anon.js');
  const bk = await db.getKV('nameBook', { entries: [] });
  const seed = await db.getKV('hintSeed', '');
  const log = await db.getKV('hintLog', []);
  const fresh = log.filter(h => h.unread).length;
  if (fresh) { log.forEach(h => delete h.unread); await db.setKV('hintLog', log); }
  const au = { ...HINT_AUTO_DEFAULT, ...(await db.getKV('hintAuto', {})) };
  const { estimateHint } = await import('./ai.js');
  const est = Math.ceil(await estimateHint(8));
  const on = await db.getKV('hintViews', VIEWS.map(v => v[0]));
  const mdLite = t => esc(t).replace(/^## (.+)$/gm, '<h4>$1</h4>').replace(/\[(\d+(?:,\d+)*)\]/g, '<sup>[$1]</sup>').replace(/^[-・]\s?/gm, '・').replace(/\n/g, '<br>');
  const card = h => `<div class="card hint-card"><small class="note">${new Date(h.at).toLocaleString('ja-JP')}　テーマ：${esc(unmask(h.theme, bk)).slice(0, 60)}${h.searches ? `　検索${h.searches}回` : ''}</small>
    <div class="hint-body">${mdLite(unmask(h.text, bk))}</div>
    ${h.sources.length ? `<p class="hint-src"><b>出典（<span class="fc-st unk">未確認</span> リンク先を読んで確かめてから使ってください）</b></p><ol class="hint-src">${h.sources.map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title).slice(0, 90)}</a></li>`).join('')}</ol>` : '<p class="note">出典のリンクがついていません。この回の内容は、手がかりとしてだけ見てください。</p>'}
    ${h.found?.length ? `<details><summary class="note">ほかに検索で見つかったページ ${h.found.length}件</summary><ul class="hint-src">${h.found.slice(0, 15).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title).slice(0, 90)}</a></li>`).join('')}</ul></details>` : ''}</div>`;
  el.innerHTML = `<p class="note">テーマを書くと、トモリが世界中のウェブを検索して、<b>いろいろな見方からの気づきと問い</b>を出典つきで持ってきます。論文データベースだけでは出会いにくい、制度・海外・当事者の声・ほかの分野の話も探します。答えではなく、考えを広げる手がかりです。</p>
    <div class="card">
      <label>テーマ・いま考えていること<textarea id="hi-theme" rows="3" placeholder="例：地域で暮らす精神障害のある人のセルフマネジメントを、ウェルビーイングの考え方で支えるプログラム">${esc(unmask(seed, bk))}</textarea></label>
      <div class="hint-views">${VIEWS.map(([k, n, d]) => `<label class="row" title="${d}"><input type="checkbox" data-view="${k}" ${on.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="row end"><button class="primary" id="hi-go" type="button">ヒントを探してもらう</button></div>
      <p class="note">送るのはこの欄の文だけです（名前の鍵を通します）。論文の本文は送りません。<b>学生の独自の結果（カテゴリー名・見つけたことなど）は、消してから送ってください。</b>「Claudeで聞く」なら0円、APIで検索するときは、送る前に金額をお見せします。査読の原稿のことは、ここに書かないでください。</p>
    </div>
    <details class="card hint-auto" ${au.mode !== 'off' ? 'open' : ''}><summary><b>📮 自動で届けてもらう</b> <small class="note">いま：${{ off: '切', ask: '聞いてから', omakase: 'おまかせ' }[au.mode]}${au.mode !== 'off' ? `・${au.every >= 30 ? '月1回' : '週1回'}` : ''}</small></summary>
      <p class="note">関心の言葉を入れておくと、時期が来たときにトモリやレン・リツがヒントを運んできます。<b>アプリを開いたときに動きます</b>（閉じている間は動きません）。検索はお金がかかるので、動かし方を選べます。</p>
      <div class="hint-mode">
        <label><input type="radio" name="ha-mode" value="off" ${au.mode === 'off' ? 'checked' : ''}> <b>切</b>　自動では探しません（0円）</label>
        <label><input type="radio" name="ha-mode" value="ask" ${au.mode === 'ask' ? 'checked' : ''}> <b>聞いてから</b>（おすすめ）　トモリが「行きましょうか？」と聞き、金額を見てから送ります</label>
        <label><input type="radio" name="ha-mode" value="omakase" ${au.mode === 'omakase' ? 'checked' : ''}> <b>おまかせ</b>　聞かずに探しに行きます（下の上限額まで）</label>
      </div>
      <div class="row"><label class="row"><input type="radio" name="ha-every" value="7" ${au.every < 30 ? 'checked' : ''}> 週1回</label><label class="row"><input type="radio" name="ha-every" value="30" ${au.every >= 30 ? 'checked' : ''}> 月1回</label>
        <label class="row">1回の上限 <input id="ha-cap" type="number" min="0" step="10" value="${Number(au.capYen)}" style="width:6em"> 円</label></div>
      <label>関心の言葉（テーマ）<textarea id="ha-words" rows="2" placeholder="例：精神障害　地域生活　セルフマネジメント　ウェルビーイング">${esc(au.words)}</textarea></label>
      <p class="note">いまの設定だと、1回 多くても約${est}円の見込みです（概算。検索8回ぶんまで）。週1回なら月に多くて約${est * 5}円、月1回なら約${est}円。上限額より高くなりそうな回は、送りません。今月の上限額（設定）も守ります。</p>
      <div class="row end"><button type="button" id="ha-save" class="primary">この届け方にする</button></div>
    </details>
    ${fresh ? `<p class="hint-new">🕯 新しいヒントが${fresh}件届いています。</p>` : ''}
    <div id="hi-out">${log.map(card).join('') || '<p class="note">まだありません。</p>'}</div>`;
  el.querySelectorAll('[data-view]').forEach(c => c.onchange = () => db.setKV('hintViews', [...el.querySelectorAll('[data-view]:checked')].map(x => x.dataset.view)));
  $('#ha-save', el).onclick = async () => {
    const mode = el.querySelector('[name=ha-mode]:checked').value, words = $('#ha-words', el).value.trim();
    if (mode !== 'off' && !words) { sheetAlert('関心の言葉を書いてください。'); return; }
    if (mode === 'omakase' && !await sheetConfirm(`「おまかせ」にすると、時期が来たら金額の確認なしで探しに行きます（1回の上限 ${$('#ha-cap', el).value}円まで）。\nよろしいですか？`)) return;
    await db.setKV('hintAuto', { ...au, ...(await db.getKV('hintAuto', {})), mode, words, every: Number(el.querySelector('[name=ha-every]:checked').value), capYen: Number($('#ha-cap', el).value) || 0 });
    hint(el);
  };
  { // 一度書いた問いが、ここにも届く（v2.6）。検索に出すのは、先生が言葉を見て下のボタンを押したときだけ
    const { toiBar, arrived } = await import('./tsuzuki.js'), f = $('#hi-theme', el), t = f.value.trim() ? '' : await arrived();
    if (t) f.value = unmask(t, bk);
    toiBar(f, 'hint', { note: t ? '前に書いた問いが届いています。探しに出す前に、言葉を直せます' : '', store: v => db.setKV('hintSeed', mask(v.trim(), bk)) }); }
  $('#hi-go', el).onclick = async () => {
    const theme = mask($('#hi-theme', el).value.trim(), bk);
    const views = VIEWS.filter(([k]) => el.querySelector(`[data-view="${k}"]`).checked);
    if (!theme) { sheetAlert('テーマを書いてください。'); return; }
    if (!views.length) { sheetAlert('見方を1つ以上選んでください。'); return; }
    await db.setKV('hintSeed', theme);
    const btn = $('#hi-go', el); btn.disabled = true; btn.textContent = '探しています…（1〜2分かかることがあります）';
    let got = false;
    try { got = !!(await runHint({ theme, viewKeys: views.map(v => v[0]) }))?.ok; }
    catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
    if (got) carry({ by: 'auto', message: 'ヒントを見つけてきました。', label: '読む', onOpen: () => $('#hi-out', el)?.scrollIntoView({ behavior: 'smooth' }) });
    hint(el);
  };
}

// ---------- 文献の記録（確かめた文献と数字の出典を1冊に） ----------
async function checkbook(el) {
  const { loadBook, dropEntry, refKey, numKey } = await import('./checkbook.js');
  const { extractRefs, numberClaims } = await import('./factcheck.js');
  const book = await loadBook(), bk = await db.getKV('nameBook', { entries: [] });
  const papers = new Map((await db.all('papers')).map(p => [p.id, p]));
  // いま入っている論文のうち、同じ文献・同じ数字の文を使っているもの（端末の中で照らす）
  const uses = new Map(), use = (k, id) => { if (!uses.has(k)) uses.set(k, new Set()); uses.get(k).add(id); };
  for (const p of papers.values()) { for (const r of extractRefs(p.chapters || [])) use('r:' + refKey(r), p.id); for (const n of numberClaims(p.chapters || [])) use('n:' + numKey(n.text), p.id); }
  const u = t => esc(unmask(t || '', bk));
  const safe = h => /^https?:\/\//i.test(h || '') ? esc(h) : '';
  const MARK = { ok: ['ok', '確認できた'], year: ['year', '年がちがう？'], unk: ['unk', '未確認'] };
  const all = [...Object.entries(book.refs).map(([k, e]) => ({ kind: 'refs', k, e, mark: e.how === 'self' ? ['ok', '先生が確かめた'] : MARK[e.status] || MARK.unk })),
    ...Object.entries(book.nums).map(([k, e]) => ({ kind: 'nums', k, e, mark: ['ok', '数字の出典'] }))].sort((a, b) => (b.e.at || '').localeCompare(a.e.at || ''));
  const cnt = f => all.filter(f).length;
  const F = [['all', 'ぜんぶ', () => true], ['ok', '確認できた', x => x.kind === 'refs' && x.e.status === 'ok' && x.e.how !== 'self'], ['self', '先生が確かめた', x => x.e.how === 'self'], ['unk', '未確認', x => x.kind === 'refs' && x.e.status !== 'ok'], ['nums', '数字の出典', x => x.kind === 'nums'], ['warn', '⚠ 撤回などの知らせ', x => x.e.watch?.hits?.length]];
  let pick = 'all', q = '';
  el.innerHTML = `<p class="note">論文の部屋の「調べ物」で確かめた文献と、先生が書きとめた出典が、ここにたまります。同じ文献がほかの学生や次の稿に出てきたら、調べなおさずに結果が出ます。端末の中だけにしまい、控えファイルに入ります（AIには送りません）。</p>
    ${all.length ? `<div class="card cb-head"><p><b>${cnt(x => x.kind === 'refs')}</b> 件の文献（確認できた ${cnt(F[1][2])}・先生が確かめた ${cnt(F[2][2])}・未確認 ${cnt(F[3][2])}）と、<b>${cnt(F[4][2])}</b> 件の数字の出典</p>
      ${(await db.getKV('bookSaves', [])).length ? `<p class="note cb-saves">🕰 文献の記録のおかげで、調べなおさずに済んだ文献：<b>${(await db.getKV('bookSaves', [])).length}件</b>（ほかの論文や次の稿で、同じ文献が出てきた回数）</p>` : ''}
      <input id="cb-q" type="search" placeholder="さがす（著者・題名・言葉）" aria-label="文献の記録をさがす">
      <div class="chips" role="group" aria-label="しぼりこみ">${F.map(([id, name, f]) => `<button type="button" class="chip" data-f="${id}" aria-pressed="${id === pick}">${name} ${cnt(f)}</button>`).join('')}</div></div>
      <div class="cb-watch"><button type="button" class="ghost small" id="cb-watch">🔎 撤回の見張り（DOIのある文献 ${Object.values(book.refs).filter(e => e.doi).length}件）</button><small class="note">${book.watchAt ? `前に見張った日：${new Date(book.watchAt).toLocaleDateString('ja-JP')}` : 'まだ見張っていません'}。Crossref に DOI だけを送り、撤回・取り下げ・懸念表明の知らせがないかを見ます。「知らせなし」は、撤回されていないことの証明ではありません（Crossref に記録があるものだけが分かります）。</small></div>
      <p><a href="#room/chizu">🗺 確かめた文献を読みくらべて、地図と問いにする</a></p>
      <ul class="cb-list"></ul>` : `<div class="empty">${owlSVG({ size: 60, mood: 'sleepy' })}<p>まだ空です。論文をひらいて「調べ物」で文献を確かめるか、「✓ 自分で確かめた」「出典を書きとめる」を押すと、ここにたまります。</p></div>`}`;
  if (!all.length) return;
  const draw = () => {
    const f = F.find(x => x[0] === pick)[2], words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = all.filter(f).filter(x => !words.length || words.every(w => unmask(`${x.e.line || x.e.text} ${x.e.note || ''} ${x.e.title || ''}`, bk).toLowerCase().includes(w)));
    $('.cb-list', el).innerHTML = list.map(x => { const e = x.e, ps = [...new Set([...(e.papers || []), ...(uses.get((x.kind === 'refs' ? 'r:' : 'n:') + x.k) || [])])].map(id => papers.get(id)).filter(Boolean);
      const wh = e.watch?.hits?.length ? `<div class="cb-warn">⚠ ${e.watch.hits.map(h => `${esc(h.kind)}の知らせ${h.notice ? `（<a href="https://doi.org/${esc(h.notice)}" target="_blank" rel="noopener">知らせを見る</a>）` : ''}${h.src === 'retraction-watch' ? '・Retraction Watch' : h.src === 'publisher' ? '・出版社' : ''}`).join('　')}　<small>${new Date(e.watch.at).toLocaleDateString('ja-JP')} 時点。中身は原本で確かめてください。</small></div>` : '';
      return `<li class="card${wh ? ' cb-has-warn' : ''}"><span class="fc-st ${x.mark[0]}">${x.mark[1]}</span> ${u(e.line || e.text)}${wh}
        ${e.how === 'self' || x.kind === 'nums' ? `<div class="fc-doi">${u(e.note) || ''}${safe(e.src) ? `　<a href="${safe(e.src)}" target="_blank" rel="noopener">出どころ</a>` : ''}</div>` : e.doi ? `<div class="fc-doi"><a href="https://doi.org/${esc(e.doi)}" target="_blank" rel="noopener">${esc(e.title).slice(0, 80)}</a> <small>${esc(e.journal)}${e.year ? ' ' + esc(e.year) : ''}</small></div>` : safe(e.url) ? `<div class="fc-doi"><a href="${safe(e.url)}" target="_blank" rel="noopener">${esc(e.title || 'CiNii').slice(0, 80)}</a></div>` : ''}
        <p class="note cb-meta">${new Date(e.at || Date.now()).toLocaleDateString('ja-JP')}${ps.length ? `　使っている論文：${ps.map(p => `<a href="#paper/${p.id}">${u(p.title || '論文')}</a>`).join('・')}` : ''}
          <button type="button" class="ghost small cb-del" data-kind="${x.kind}" data-k="${esc(x.k)}">この記録を消す</button></p></li>`; }).join('') || '<li class="note">当てはまるものはありません。</li>';
    el.querySelectorAll('.cb-del').forEach(b => b.onclick = async () => { if (!await sheetConfirm('文献の記録から、この記録を消します。論文の中の印はそのまま残ります。よろしいですか？')) return; await dropEntry(b.dataset.kind, b.dataset.k); checkbook(el); });
  };
  $('#cb-q', el).oninput = e => { q = e.target.value; draw(); };
  $('#cb-watch', el).onclick = async () => {
    const bt = $('#cb-watch', el); bt.disabled = true;
    const { watchAll } = await import('./checkbook.js');
    try {
      const r = await watchAll((i, n) => { bt.textContent = `見張っています… ${i}/${n}`; });
      await checkbook(el);
      sheetAlert(r.n ? `${r.n}件を見ました。${r.hit ? `撤回などの知らせが ${r.hit}件 ありました。「⚠ 撤回などの知らせ」で見られます。` : '撤回などの知らせは、見つかりませんでした（Crossref の記録の範囲で）。'}${r.err ? `\n${r.err}件は、つながらず見られませんでした（未確認）。` : ''}` : 'DOI のある文献が、まだありません。', { title: '🔎 撤回の見張り' });
    } catch (e) { bt.disabled = false; sheetAlert('見張りの途中でつまずきました：' + e.message); }
  };
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { pick = b.dataset.f; el.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  draw();
}

// ---------- 文献・数字の確認 ----------
async function lookup(el) {
  const { renderFactPane } = await import('./factcheck.js');
  const { citationCheck } = await import('./check.js');
  const { mask, guard } = await import('./anon.js');
  const bk = await db.getKV('nameBook', { entries: [] });
  const lkCinii = await db.getKV('ciniiAppId', '');
  el.innerHTML = `<p class="note">論文を入れなくても、ここに本文や文献リストを貼れば、同じ裏取りの手がかりが出ます。論文の部屋では、開いたときに自動で出ます。<b>査読で預かった原稿は、ここには貼らないでください</b>（確かめるときに、文献の行や探す言葉がデータベースへ送られます）。</p>
    <div class="card"><label>本文（数字や引用のある段落）<textarea id="lk-body" rows="4" placeholder="例：わが国の精神障害者数は約600万人とされる。セルフマネジメント支援が重要である（山田, 2020）。"></textarea></label>
    <label>文献リスト（1行に1つ）<textarea id="lk-refs" rows="4" placeholder="例：山田花子（2020）．地域で暮らす人のセルフマネジメント．○○看護学会誌，12(3)，1-10．"></textarea></label>
    <div class="row end"><button class="primary" id="lk-go" type="button">手がかりを出す</button></div></div>
    <div id="lk-out"></div>
    <p class="note">🔎 これから足したいこと：数字の元になる政府統計の表を直接ひらく、関連論文を3本だけ選んで日本語で一言そえる、図表の出どころを探す。</p>`;
  $('#lk-go', el).onclick = async () => {
    const body = mask($('#lk-body', el).value, bk), refs = mask($('#lk-refs', el).value, bk);
    const p = { chapters: [{ no: 1, title: '本文', text: body }, { no: 2, title: '引用文献', text: refs }], mech: citationCheck(`${body}
引用文献
${refs}`) };
    $('#lk-out', el).innerHTML = '<div class="card" id="lk-fc"></div>';
    renderFactPane($('#lk-fc', el), p, t => unmask(t, bk), { guard: t => guard(t, bk), mask: t => mask(t, bk), book: await (await import('./checkbook.js')).loadBook(), ciniiId: lkCinii });
  };
}

// ---------- 専門用語辞書（長押し） ----------
export const TERMS = {
  'セルフマネジメント': { en: 'self-management', mean: '病気や症状とつきあいながら、本人が自分の暮らしや健康を整えていくこと。', use: '服薬や生活リズムのセルフマネジメントを支える。' },
  'リカバリー': { en: 'recovery', mean: '症状がなくなることだけでなく、本人が望む生き方を取り戻していく過程。', use: 'パーソナル・リカバリーの視点から支援を考える。' },
  'ウェルビーイング': { en: 'well-being', mean: '心身と社会的に、よい状態であること。', use: 'ウェルビーイングを高めるプログラムを開発する。' },
  'セルフケア': { en: 'self-care', mean: '自分の健康を保つために、自分で行う日々の行動。', use: 'セルフケアの概念を分析する。' },
  '概念分析': { en: 'concept analysis', mean: 'ある言葉が、どんな意味・特徴で使われているかを文献から整理する方法。', use: 'セルフケアの概念分析を行った。' },
  '信頼性': { en: 'reliability', mean: '同じものを測ったとき、結果がどれだけ安定しているか。', use: '尺度の信頼性を検討した。' },
  '妥当性': { en: 'validity', mean: '測りたいものを、本当に測れているか。', use: '構成概念妥当性を確かめた。' },
  '内的整合性': { en: 'internal consistency', mean: '尺度の項目どうしが、同じものを測っているまとまり具合。', use: '内的整合性はクロンバックのα係数で示した。' },
  '因子分析': { en: 'factor analysis', mean: 'たくさんの項目の背後にある、共通の要素（因子）を見つける統計の方法。', use: '探索的因子分析で3因子を抽出した。' },
  'アドヒアランス': { en: 'adherence', mean: '本人が治療の方針に納得し、自分から続けていくこと。続かないときは、本人のせいと決めず、方針や暮らしとの合わなさを一緒に見直す考え方。', use: '服薬アドヒアランスを支える。' },
  'ストレングス': { en: 'strengths', mean: '本人や環境がもっている強み・よさ。', use: 'ストレングスに着目した支援。' },
  '地域移行': { en: 'transition to community living', mean: '長く入院していた人が、地域での暮らしへ移ること。', use: '地域移行・地域定着の支援。' },
};

// 論文の本文の中の用語に印をつけ、長押し（PCはクリック）で説明を出す
export function markTerms(root) {
  const words = Object.keys(TERMS).sort((a, b) => b.length - a.length);
  const re = new RegExp(words.join('|'), 'g');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) if (re.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const span = document.createElement('span');
    span.innerHTML = esc(n.nodeValue).replace(re, w => `<span class="term" data-term="${w}">${w}</span>`);
    n.replaceWith(...span.childNodes);
  }
  let timer;
  root.querySelectorAll('.term').forEach(t => {
    t.addEventListener('pointerdown', () => { timer = setTimeout(() => termPop(t), 450); });
    ['pointerup', 'pointerleave'].forEach(ev => t.addEventListener(ev, () => clearTimeout(timer)));
    t.addEventListener('click', () => termPop(t));
    t.addEventListener('contextmenu', e => e.preventDefault());
  });
}
function termPop(t) {
  document.querySelectorAll('.term-pop').forEach(x => x.remove());
  const d = TERMS[t.dataset.term]; if (!d) return;
  const p = document.createElement('div'); p.className = 'term-pop';
  p.innerHTML = `<b>${t.dataset.term}</b> <i>${d.en}</i><p>${d.mean}</p><small>例：${d.use}</small>`;
  const r = t.getBoundingClientRect();
  p.style.left = Math.min(r.left, innerWidth - 300) + 'px'; p.style.top = (r.bottom + scrollY + 6) + 'px';
  document.body.appendChild(p);
  setTimeout(() => document.addEventListener('pointerdown', () => p.remove(), { once: true }), 0);
}

async function terms(el) {
  el.innerHTML = `${proto('辞書は先生ご自身の言葉で育てていく形です。いまは精神看護・尺度開発の言葉が少しだけ入っています。')}
    <p class="note">論文を開いたとき、点線の下線がついた言葉を長押し（PCはクリック）すると、意味が出ます。たとえば → <span id="tm-demo">地域で暮らす人の<b>セルフマネジメント</b>を支えるため、尺度の<b>信頼性</b>を確かめた。</span></p>
    <input id="tm-q" placeholder="言葉をさがす（日本語・英語）">
    <table class="book terms-table" id="tm-list"></table>`;
  markTerms($('#tm-demo', el));
  const list = q => { $('#tm-list', el).innerHTML = Object.entries(TERMS).filter(([k, v]) => !q || k.includes(q) || v.en.includes(q.toLowerCase())).map(([k, v]) => `<tr><td><b>${k}</b><br><small>${v.en}</small></td><td>${v.mean}<br><small class="note">例：${v.use}</small></td></tr>`).join(''); };
  list(''); $('#tm-q', el).oninput = e => list(e.target.value.trim());
}

// ---------- 学生の成長ノート（いまあるカルテから作る・本物） ----------
async function growth(el) {
  const papers = await db.all('papers');
  const karte = await db.all('karte');
  const bookData = await db.getKV('nameBook', { entries: [] });
  const real = alias => (bookData.entries.find(e => e.alias === alias)?.real) || alias;
  const hide = await db.getKV('growHide', false);
  const u = t => esc(hide ? (t || '') : unmask(t || '', bookData)); // 名前を隠すときは、呼び名のまま出す
  const mine = k => !['クロちゃん', 'トモリ'].includes(k.who) && !/^状態を「/.test(k.what || '') && !/^（読んで最初に感じたこと）/.test(k.what || '') && ((k.what || '').trim() || k.good || k.next || k.grew || k.ask); // 稿くらべで書きとめた「できるようになったこと」や、問いだけのカルテも拾う
  const by = {};
  for (const p of papers) (by[/未登録/.test(p.alias || '') ? `${p.alias}｜${p.id}` : p.alias] ||= []).push(p); // 書いた人が未登録の論文は、1本ずつ別に並べる
  const who = alias => hide ? esc(alias) : `${esc(real(alias))} <small class="note">（${esc(alias)}）</small>`;
  el.innerHTML = `<p class="note">学生ごとに、論文と、カルテに書いた指摘の流れを並べます。同じ指摘が何度も出ていないか、前よりできるようになったことは何かを、見わたせます。名前は端末の中でだけ本名に戻しています。</p>
    <label class="row grow-hide"><input type="checkbox" id="g-hide" ${hide ? 'checked' : ''}> 名前を隠す（画面を人と見るとき・写真をとるとき。呼び名だけにします）</label>
    ${(() => { // ゼミの一覧（v1.63）：学生ごとに、いまの状態・稿の数・次の締め切り・次の一手を1枚に。締め切りの近い順
      const ST = { reading: '下書き待ち', drafted: '下書きあり', finishing: '仕上げ待ち', done: '済' }, DK = [['mid', '中間発表'], ['final', '本提出'], ['exam', '審査']];
      const t0 = new Date(); t0.setHours(0, 0, 0, 0);
      const rows = Object.entries(by).map(([alias, ps]) => {
        const last = [...ps].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
        const dz = ps.find(x => x.dues && Object.values(x.dues).some(Boolean))?.dues || {};
        const nd = DK.filter(([k]) => dz[k]).map(([k, l]) => ({ l, d: Math.round((new Date(dz[k] + 'T00:00') - t0) / 864e5) })).filter(x => x.d >= 0).sort((a, b) => a.d - b.d)[0];
        const nk = karte.filter(k => ps.some(p => p.id === k.paperId) && (k.next || '').trim()).sort((a, b) => b.at.localeCompare(a.at))[0];
        const touched = ps.map(p => p.updatedAt || p.createdAt || '').sort().pop();
        return { alias: alias.split('｜')[0], last, n: ps.length, nd, next: nk ? nk.next.split(/\n/)[0] : '', touched };
      }).sort((a, b) => (a.last.status === 'done') - (b.last.status === 'done') || (a.nd ? a.nd.d : 999) - (b.nd ? b.nd.d : 999));
      if (rows.length < 2) return '';
      return `<div class="card sem-card"><h3>📋 ゼミの一覧 <small class="note">${rows.length}人・締め切りの近い順</small></h3><div class="sem-wrap"><table class="sem-table"><thead><tr><th>学生</th><th>いま</th><th>次の締め切り</th><th>次の一手</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.last.status === 'done' ? 'sem-done' : ''}" data-go="#paper/${r.last.id}" tabindex="0"><td><b>${hide ? esc(r.alias) : esc(real(r.alias))}</b><small>${r.last.mode === 'grad' ? '院生' : '卒論'}・${r.n}稿</small></td><td><span class="sem-st st-${esc(r.last.status)}">${ST[r.last.status] || ''}</span><small>${r.touched ? new Date(r.touched).toLocaleDateString('ja-JP') : ''}</small></td><td>${r.nd ? `<span class="${r.nd.d <= 7 ? 'sem-soon' : ''}">${esc(r.nd.l)} ${r.nd.d === 0 ? '今日' : `あと${r.nd.d}日`}</span>` : '<small class="note">—</small>'}</td><td>${r.next ? u(r.next).slice(0, 40) : '<small class="note">—</small>'}</td></tr>`).join('')}</tbody></table></div><p class="note">行を押すと、その学生のいちばん新しい稿がひらきます。締め切りは、論文の状態ボタンから入れられます。</p></div>`; })()}
    ${Object.keys(by).length >= 2 ? `<details class="card snet-card" open><summary><b>🕸 ゼミのつながり図</b> <small class="note">学生と、よく出る気づきを点と線で</small></summary><div class="snet-slot"><p class="note">描いています…</p></div></details>` : ''}
    ${Object.keys(by).length ? Object.entries(by).map(([alias, ps]) => {
      const ids = new Set(ps.map(p => p.id)), ks = karte.filter(k => ids.has(k.paperId) && mine(k));
      const cnt = new Map(); for (const k of ks) for (const line of new Set((k.what || '').split(/\n/).map(x => x.trim()).filter(x => x.length >= 4))) cnt.set(line, (cnt.get(line) || 0) + 1);
      const rep = [...cnt].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const grew = ks.filter(k => (k.grew || '').trim());
      return `<div class="card" id="g-${esc(alias).replace(/[^\w-]/g, c => c.charCodeAt(0).toString(36))}"><h3>${who(alias.split('｜')[0])}</h3>
      ${ps.length >= 2 ? `<div class="gc-slot" data-alias="${esc(alias)}"><p class="note">📈 稿ごとの変化を描いています…</p></div>` : ''}
      ${grew.length ? `<p class="grow-grew"><b>🌱 できるようになったこと</b><br>${grew.map(k => `${new Date(k.at).toLocaleDateString('ja-JP')}　${u(k.grew)}`).join('<br>')}</p>` : ''}
      ${rep.length ? `<p class="grow-rep"><b>くり返し出ている指摘</b>（伝え方を変えてみる合図かもしれません）<br>${rep.map(([t, n]) => `${n}回　${u(t)}`).join('<br>')}</p>` : ''}
      <ol class="timeline">${ps.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')).map(p => {
        const pk = karte.filter(k => k.paperId === p.id && mine(k));
        return `<li><time>${new Date(p.createdAt || Date.now()).toLocaleDateString('ja-JP')}</time> <a href="#paper/${p.id}">${u(p.title || '論文')}</a><ul>${pk.map(k => `<li>${u(k.what)}${k.good ? ` ／ <span class="good">よかった点：${u(k.good)}</span>` : ''}${k.next ? ` → <i>${u(k.next)}</i>` : ''}</li>`).join('') || '<li class="note">まだ指摘はありません</li>'}</ul></li>`;
      }).join('')}</ol></div>`; }).join('') : `<div class="empty">${owlSVG({ size: 60, mood: 'sleepy' })}<p>論文を入れると、ここに学生ごとのノートができます。</p></div>`}`;
  $('#g-hide', el).onchange = async e => { await db.setKV('growHide', e.target.checked); growth(el); };
  // 図は、あとから1人ずつ描く（長い論文でも、ノートはすぐ見えるように）
  const slots = [...el.querySelectorAll('.gc-slot')], net = $('.snet-slot', el);
  if (!slots.length && !net) return;
  const { growthPoints, growthSvg, seminarData, seminarSvg, wireSeminar } = await import('./growchart.js');
  if (net) {
    const cardId = alias => 'g-' + esc(alias).replace(/[^\w-]/g, c => c.charCodeAt(0).toString(36));
    const d = seminarData(Object.entries(by).map(([key, ps]) => ({ key, label: hide ? key.split('｜')[0] : real(key.split('｜')[0]), papers: ps })), karte.filter(mine));
    if (!d.topics.length) net.innerHTML = '<p class="note">まだ、2人以上に共通する気づきはありません。</p>';
    else { net.innerHTML = seminarSvg(d); wireSeminar(net, d, key => document.getElementById(cardId(key))?.scrollIntoView({ behavior: 'smooth' })); }
  }
  for (const s of slots) {
    if (!s.isConnected) return;
    try { s.innerHTML = growthSvg(await growthPoints(by[s.dataset.alias], karte)) || ''; }
    catch (e) { console.error(e); s.innerHTML = '<p class="note">図を描けませんでした（ノートはそのまま使えます）。</p>'; }
  }
}

// ---------- 英訳の部屋 ----------
async function eiyaku(el) {
  el.innerHTML = `${proto('下訳はまだ送りません。押すと見本の訳が出ます。本物は、名前の鍵と金額の確認を通ってからAIに頼みます。')}
    <div class="card"><h3>投稿の前に（必ず確認）</h3>
      <label class="row"><input type="checkbox" class="ey-c"> 投稿先の「AIの使い方の決まり」を読んだ</label>
      <label class="row"><input type="checkbox" class="ey-c"> AIで下訳したことを申告する必要があるか確かめた</label>
      <label class="row"><input type="checkbox" class="ey-c"> 下訳のあと、英文校正に出す予定がある</label></div>
    <div class="card"><label>日本語（ご自身の文章）<textarea id="ey-ja" rows="4">本研究の目的は、地域で暮らす人のセルフマネジメントを支えるプログラムを開発することである。</textarea></label>
      <div class="row end"><button class="primary" id="ey-go" type="button" disabled>下訳を見る</button></div>
      <div id="ey-out"></div></div>`;
  const cs = el.querySelectorAll('.ey-c');
  cs.forEach(c => c.onchange = () => $('#ey-go', el).disabled = ![...cs].every(x => x.checked));
  $('#ey-go', el).onclick = () => { $('#ey-out', el).innerHTML = `<p class="report">${SAMPLE} The aim of this study is to develop a program that supports self-management among people living in the community.</p><p class="note">用語は辞書の訳にそろえます（self-management）。</p>`; };
}

// ---------- 申請書の部屋（トモリ（AI）がたたき台を考え、先生が自分の言葉で仕上げる） ----------
// 見出しは 令和9(2027)年度 基盤研究(C) 研究計画調書（日本学術振興会・様式S-14）で確かめたもの。年度ごとに公募要領で確認する。
const KAKEN_FORM = 'https://www.jsps.go.jp/file/storage/kaken_kiban_2026_g_4978/zentai_kiban_c.pdf';
const KAKEN_DEFAULT_SECTIONS = [
  ['gaiyo', '概要（冒頭に簡潔に）'],
  ['s1', '(1) 学術的背景・着想に至った経緯・核心をなす学術的「問い」'],
  ['s2', '(2) 目的、学術的独自性と創造性'],
  ['s3', '(3) 関連分野の研究動向と本研究の位置づけ'],
  ['s4', '(4) 何をどのように、どこまで明らかにするか'],
  ['s5', '(5) 目的を達成するための準備状況'],
  ['s6', '(6) 国際性'],
  ['noryoku', '2 研究遂行能力（これまでの研究活動）と研究環境'],
  ['jinken', '3 人権の保護及び法令等の遵守への対応'],
];
// 様式（種目・年度・見出し）は先生が更新できる。はじめは確かめ済みの「令和9年度 基盤研究(C)」。
export const KAKEN_DEFAULT = { kind: '基盤研究(C)（一般）', year: '令和9(2027)年度', url: KAKEN_FORM, checked: '2026/12/3', sections: KAKEN_DEFAULT_SECTIONS };
export const KAKEN_SECTIONS = KAKEN_DEFAULT_SECTIONS;
const kakenForm = () => db.getKV('kakenForm', KAKEN_DEFAULT);
// 様式の「記述すること」の文を貼ると、(1)(2)… や「２ 〇〇」の見出しを拾う
export function pickHeadings(text) {
  const t = text.normalize('NFKC').replace(/\r/g, '');
  const out = [];
  t.split(/(?=\([1-9]\))/).filter(x => /^\([1-9]\)/.test(x)).forEach(x => {
    let h = x.split('\n')[0].replace(/\s+/g, ' ').trim();
    h = h.replace(/(について(、)?具体的.*|(を|について)?[、,]?\s*(具体的に)?記述すること.*|について記述.*)$/, '').replace(/[、,。.]+$/, '').slice(0, 60);
    out.push(h.replace(/^\(([1-9])\)\s*/, '($1) '));
  });
  (t.match(/^\s*[2-9]\s+\S[^\n]{1,40}$/gm) || []).forEach(b => { const h = b.trim().replace(/\s+/g, ' '); if (!out.includes(h)) out.push(h); });
  return out;
}
const MAT =[['theme', 'テーマ・キーワード', '例：精神障害のある人、セルフマネジメント、ウェルビーイング、地域生活'],
  ['question', 'いちばん明らかにしたいこと（一言で）', '例：ウェルビーイング理論に基づくプログラムは、地域で暮らす人の自己管理を支えられるか'],
  ['past', 'これまでの研究（ご自身の論文の題名などを貼る）', '例：服薬支援の研究、セルフケアの概念分析、セルフマネジメント評価尺度の開発…'],
  ['method', '使えそうな方法・フィールド・協力先', '例：介入研究、地域の事業所2か所、尺度での前後比較'],
  ['scale', '期間・種目・規模', '例：基盤研究(C)・3年']];

function kakenSystem(form) {
  return `あなたは「Tomori」。大学の研究者が科研費（日本学術振興会）の研究計画調書を書くのを支える、もうひとりの読み手です。
大切にすること：代わりに書き上げるのではなく、本人が自分の言葉で書けるよう、骨組みと問いを渡す。
厳守：
- 文献・統計・数字を作らない。根拠が要るところは「〔文献：未確認〕」「〔数字：未確認〕」と書き、何を探せばよいかだけ示す。
- 本人の研究歴として書かれていないことを、事実のように書かない。
- 書き出しの例文は短く（1〜2文）。完成文は出さない。
出力：次の見出しをそのまま使い、各見出しの下に「骨組み（箇条書き3〜5）」「書き出しの例」「先生への問い（1〜2）」「根拠が要るところ」を書く。
（様式：${form.year} ${form.kind}）
${form.sections.map(([, h]) => '## ' + h).join('\n')}`;
}

function parseKaken(text, sections) {
  const out = {};
  const parts = text.split(/^##\s+/m).slice(1);
  parts.forEach((part, i) => {
    const [head, ...rest] = part.split('\n');
    const sec = sections.find(([k, h]) => !out[k] && (head.trim().startsWith(h.slice(0, 6)) || head.includes(h.replace(/（.*）/, '').slice(0, 10)))) || sections[i];
    if (sec && !out[sec[0]]) out[sec[0]] = rest.join('\n').trim();
  });
  return out;
}

async function kaken(el) {
  const { ask } = await import('./ai.js');
  const KEY = 'kakenDraft';
  const d = await db.getKV(KEY, {});
  d.mat ||= {}; d.ai ||= {}; d.mine ||= {};
  const save = () => db.setKV(KEY, d);
  const form = await kakenForm();
  const { KAKEN_VIEWS: KV_ } = await import('./check.js');
  const SECS = form.sections;
  const mdLite = t => esc(t).replace(/〔[^〕]*未確認[^〕]*〕/g, m => `<mark>${m}</mark>`).replace(/^[-・]\s?/gm, '・').replace(/\n/g, '<br>');
  el.innerHTML = `<p class="note">科研費は、国が研究者に出す研究費です。ここでは、それに応募する申請書を書きます。</p><p class="note">材料を少し書くと、トモリが申請書の<b>たたき台</b>（骨組み・書き出しの例・先生への問い・根拠が要るところ）を見出しごとに考えます。最後は先生の言葉で仕上げる欄に書きます。</p>
    <details class="card kk-form"><summary><b>📄 様式：${esc(form.year)} ${esc(form.kind)}</b> <small class="note">見出し${SECS.length}個・${form.checked ? `${esc(form.checked)}に原本で確認` : '原本での確認はまだ'}</small> <span class="small kk-change">変える</span></summary>
      <p class="note">種目や年度が変わったら、ここで更新します。日本学術振興会の<a href="https://www.jsps.go.jp/j-grantsinaid/" target="_blank" rel="noopener">科研費のページ</a>から、その年の公募要領と研究計画調書（様式）を開いてください。${form.url ? `いまの様式は<a href="${esc(form.url)}" target="_blank" rel="noopener">こちら</a>。` : ''}</p>
      <div class="kf-grid"><label>種目<input id="kf-kind" value="${esc(form.kind)}" placeholder="例：基盤研究(B)（一般）"></label><label>年度<input id="kf-year" value="${esc(form.year)}" placeholder="例：令和10(2028)年度"></label></div>
      <label>様式のアドレス（なくても大丈夫）<input id="kf-url" value="${esc(form.url || '')}"></label>
      <label>様式の「記述すること」の文を貼る<textarea id="kf-paste" rows="4" placeholder="研究計画調書の「(1)〜について記述すること」などの文を、そのまま貼り付けてください"></textarea></label>
      <div class="row"><button type="button" id="kf-pick" class="small">貼った文から見出しを拾う</button></div>
      <label>見出し（1行に1つ。直接なおしてもOK）<textarea id="kf-heads" rows="9">${esc(SECS.map(([, h]) => h).join('\n'))}</textarea></label>
      <label class="row"><input type="checkbox" id="kf-ok"> その年の様式（原本）を開いて、見出しを確かめた</label>
      <div class="row end"><button type="button" id="kf-reset" class="ghost small">はじめの様式に戻す</button><button type="button" id="kf-save" class="primary">この様式にする</button></div>
      <p class="note">見出しを変えても、同じ見出しのところに書いた文は残ります。新しい見出しのたたき台は、もう一度トモリに頼んでください。</p>
    </details>
    <details class="card" ${d.ai.s1 ? '' : 'open'}><summary><b>① 材料（短くて大丈夫）</b></summary>
      <div class="rm-box"><b>これまでの研究を researchmap から写す</b>
        <div class="row"><input id="kk-rm" placeholder="researchmap のページのアドレス（例：https://researchmap.jp/xxxx）" value="${esc(await db.getKV('researchmapId', ''))}"><button type="button" id="kk-rm-open" class="small">業績のページを開く</button></div>
        <small class="note">開いたページの「論文」の一覧を選んでコピーし、下の「これまでの研究」の欄に貼ってから「整える」を押すと、見出しなどの余分な行を除き、重なった行をまとめます（60行まで）。共著の方の名前は、名前の鍵帳にないものは伏せられません。貼ったあと、著者名の行を消しておくと安心です。researchmap の自動取り込み（Web API）は科学技術振興機構（JST）への利用申請と承認が要る決まりなので、使っていません。</small>
        <div class="row"><button type="button" id="kk-rm-tidy" class="small ghost">貼った業績を整える</button></div></div>
      ${MAT.map(([k, l, ph]) => `<label>${l}<textarea data-mat="${k}" rows="${k === 'past' ? 5 : 2}" placeholder="${ph}">${esc(d.mat[k] || '')}</textarea></label>`).join('')}
      <div class="row end"><button class="primary" id="kk-go" type="button">トモリにたたき台を頼む</button></div>
      <p class="note">押すと、聞き方を選ぶ画面が出ます（Claudeで聞く＝0円／APIで聞く＝先に金額をお見せします）。送るのは、名前を伏せた材料だけです。文献や数字は作らず、根拠が要るところには「未確認」と印をつけます。</p></details>
    <div id="kk-secs">${SECS.map(([k, h]) => `<div class="card kk-sec"><h3>${esc(h)}</h3>
      ${d.ai[k] ? `<details class="kk-ai" ${d.mine[k]?.trim() ? '' : 'open'}><summary><small class="note">🦉 トモリのたたき台（例に引っぱられないよう、書きはじめたら畳みます）</small></summary><div>${mdLite(d.ai[k])}</div></details>
      <label class="kk-ans">問いへの答え・思いついたこと（メモ。AIには送りません）<textarea data-ans="${k}" rows="2" placeholder="たたき台の「先生への問い」に、話し言葉で答えてみる">${esc((d.ans || {})[k] || '')}</textarea></label>
      <div class="row end"><button type="button" class="ghost small" data-ans-put="${k}">このメモを、下の欄へ写す</button></div>` : ''}
      <label>先生の言葉で<textarea data-mine="${k}" rows="4">${esc(d.mine[k] || '')}</textarea><small class="note cnt"></small></label></div>`).join('')}</div>
    <div class="row end"><button type="button" id="kk-copy">仕上げた文をまとめてコピー</button></div>
    <div class="card panel-card" id="kk-panel"><h3>🦉 3人の目で読みくらべる（申請書）</h3>
      <p class="note">「先生の言葉で」に書いた文を、観点のちがう読み手（2〜4人）が読みます。最後に「そろって言っていること」と「意見が割れていること」に分けます。書き直した文は出しません。送る前に名前は伏せます。</p>
      <ul class="panel-views">${KV_.map(v => `<li><label class="row"><input type="checkbox" data-kv="${v.id}" ${(d.panelPick || ['k-same', 'k-near', 'k-ethic']).includes(v.id) ? 'checked' : ''}> <b>${esc(v.name)}</b></label><small class="note">${esc(v.look)}</small></li>`).join('')}</ul>
      <div class="row"><button type="button" class="primary" id="kk-panel-go">選んだ目で読む</button><span class="note" id="kk-panel-n"></span></div>
      ${d.panel ? `<article class="comment panel-out"><header><b>前に読んだ結果（${esc(new Date(d.panel.at).toLocaleDateString('ja-JP'))}・${esc(d.panel.views.join('／'))}）</b></header><div>${mdLite(d.panel.text)}</div></article>` : ''}
    </div>`;
  el.querySelectorAll('[data-mat]').forEach(t => t.oninput = () => { d.mat[t.dataset.mat] = t.value; save(); });
  el.querySelectorAll('[data-ans]').forEach(t => t.oninput = () => { (d.ans ||= {})[t.dataset.ans] = t.value; save(); });
  el.querySelectorAll('[data-ans-put]').forEach(b => b.onclick = () => { const k = b.dataset.ansPut, a = el.querySelector(`[data-ans="${k}"]`).value.trim(), m = el.querySelector(`[data-mine="${k}"]`); if (!a) return; m.value = (m.value.trim() ? m.value.replace(/\s+$/, '') + '\n' : '') + a; m.dispatchEvent(new Event('input')); m.focus(); });
  $('#kk-rm-open', el).onclick = async () => {
    const v = $('#kk-rm', el).value.trim();
    const id = v.match(/researchmap\.jp\/([A-Za-z0-9_\-]+)/)?.[1] || v;
    if (!/^[A-Za-z0-9_\-]+$/.test(id)) { sheetAlert('researchmap のページのアドレスを貼ってください。'); return; }
    await db.setKV('researchmapId', id);
    window.open(`https://researchmap.jp/${encodeURIComponent(id)}/published_papers`, '_blank', 'noopener');
  };
  $('#kk-rm-tidy', el).onclick = async () => {
    const t = el.querySelector('[data-mat="past"]');
    const lines = t.value.split(/\n/).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length > 6 && !/^(論文|もっと見る|すべて表示|共著|筆頭著者|責任著者|査読有り|招待有り|担当区分|DOI|ISSN|URL|リンク情報)/.test(x));
    t.value = [...new Set(lines)].slice(0, 60).join('\n'); d.mat.past = t.value; await save();
  };
  el.querySelectorAll('[data-mine]').forEach(t => { const upd = () => t.nextElementSibling.textContent = `${t.value.length}文字`; upd(); t.oninput = () => { upd(); d.mine[t.dataset.mine] = t.value; save(); }; });
  $('#kk-copy', el).onclick = async () => { const text = SECS.map(([k, h]) => `■ ${h}\n${d.mine[k] || ''}`).join('\n\n'); await navigator.clipboard.writeText(text).catch(() => {}); const n = (text.match(/未確認/g) || []).length, empty = SECS.filter(([k]) => !(d.mine[k] || '').trim()).length; (await import('./owl.js')).flyIn(`コピーしました${n ? `。「未確認」が${n}か所残っています` : ''}${empty ? `。まだ書いていない見出しが${empty}つあります` : ''}`); };
  $('#kf-pick', el).onclick = () => {
    const hs = pickHeadings($('#kf-paste', el).value);
    if (!hs.length) { sheetAlert('見出しを拾えませんでした。下の欄に、1行に1つずつ直接書いてください。'); return; }
    $('#kf-heads', el).value = ['概要（冒頭に簡潔に）', ...hs].join('\n');
  };
  $('#kf-reset', el).onclick = async () => { if (!await sheetConfirm('はじめの様式（令和9年度 基盤研究(C)）に戻しますか？')) return; await db.setKV('kakenForm', KAKEN_DEFAULT); kaken(el); };
  $('#kf-save', el).onclick = async () => {
    const heads = [...new Set($('#kf-heads', el).value.split('\n').map(x => x.trim()).filter(Boolean))];
    if (!heads.length) { sheetAlert('見出しが空です。'); return; }
    const old = new Map(SECS.map(([k, h]) => [h, k]));
    const sections = heads.map((h, i) => [old.get(h) || 'h' + Date.now().toString(36) + i, h]);
    await db.setKV('kakenForm', { kind: $('#kf-kind', el).value.trim(), year: $('#kf-year', el).value.trim(), url: $('#kf-url', el).value.trim(), checked: $('#kf-ok', el).checked ? new Date().toLocaleDateString('ja-JP') : '', sections });
    kaken(el);
  };
  { const pk = () => [...el.querySelectorAll('[data-kv]:checked')].map(x => x.dataset.kv);
    const upd = () => { const n = pk().length; $('#kk-panel-n', el).textContent = n < 2 ? '2人以上えらんでください' : n > 4 ? '4人までにしてください' : `${n}人で読みます`; $('#kk-panel-go', el).disabled = n < 2 || n > 4; };
    el.querySelectorAll('[data-kv]').forEach(c => c.onchange = () => { d.panelPick = pk(); save(); upd(); }); upd();
    $('#kk-panel-go', el).onclick = async () => {
      const text = SECS.filter(([k]) => (d.mine[k] || '').trim()).map(([k, h]) => `【${h}】\n${d.mine[k]}`).join('\n\n');
      if (!text.trim()) { sheetAlert('「先生の言葉で」の欄に、読んでほしい文を書いてから押してください。'); return; }
      const views = KV_.filter(v => pk().includes(v.id));
      const book = await db.getKV('nameBook', { entries: [] });
      const { mask } = await import('./anon.js');
      const { kakenPanelSystem } = await import('./check.js');
      try {
        const res = await ask([{ customId: 'kaken-panel', system: kakenPanelSystem(views), user: mask(`科研費の研究計画調書（下書き）です。上の読み手それぞれの観点で読んでください。\n\n----\n${text}`, book) }], { title: `${views.length}人の目で申請書を読みくらべる`, batch: false, maxTokens: 900 * views.length + 600, book });
        if (!res || !res.results?.[0]) return;
        d.panel = { at: new Date().toISOString(), views: views.map(v => v.name), text: unmask(res.results[0].text, book) }; await save();
        kaken(el); setTimeout(() => $('#kk-panel', el)?.scrollIntoView({ block: 'start' }), 100);
      } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
    }; }
  await (await import('./tsuzuki.js')).setupKaken(el, { d, SECS }); // 自分の研究（v2.6）
  $('#kk-go', el).onclick = async () => {
    if (!Object.values(d.mat).join('').trim()) { sheetAlert('材料を1つ以上書いてください。'); return; }
    const book = await db.getKV('nameBook', { entries: [] });
    const { mask } = await import('./anon.js');
    const user = mask(MAT.map(([k, l]) => `【${l}】\n${d.mat[k] || '（未記入）'}`).join('\n\n'), book);
    try {
      const res = await ask([{ customId: 'kaken-1', system: kakenSystem(form), user }], { title: '科研費のたたき台', batch: false, maxTokens: 4000, book });
      if (!res) return;
      d.ai = parseKaken(res.results[0].text, SECS); d.at = new Date().toISOString(); await save();
      kaken(el);
    } catch (e) { sheetAlert('AIの呼び出しでつまずきました：' + e.message); }
  };
}

// ---------- 尺度づくりの部屋 ----------
async function scale(el) {
  const KEY = 'scaleSteps';
  const st = await db.getKV(KEY, {});
  const S = ['測りたいものの定義（概念を決める）', '項目のもとを集める（文献・聞き取り）', '専門家に見てもらう（内容妥当性）', 'わかりやすさの確認（予備調査）', '本調査', '因子分析で構造を確かめる', '信頼性を確かめる（内的整合性・再テスト）', '妥当性を確かめる（ほかの尺度との関係など）'];
  el.innerHTML = `${proto('手順の記録だけです。尺度開発の報告は、COSMIN などの指針にも照らしてください。')}
    <ol class="steps">${S.map((s, i) => `<li><label class="row"><input type="checkbox" data-i="${i}" ${st[i]?.done ? 'checked' : ''}> ${s}</label><div class="row step-meta">${datePill('sc-d' + i, esc(st[i]?.date || ''), `data-dt="${i}"`)}<input data-m="${i}" placeholder="メモ" value="${esc(st[i]?.memo || '')}"></div></li>`).join('')}</ol>
    <div class="progress"><i style="width:${Math.round(S.filter((_, i) => st[i]?.done).length / S.length * 100)}%"></i></div>`;
  const save = async () => { await db.setKV(KEY, st); };
  el.querySelectorAll('[data-i]').forEach(c => c.onchange = async () => { (st[c.dataset.i] ||= {}).done = c.checked; await save(); scale(el); });
  el.querySelectorAll('[data-m]').forEach(m => m.oninput = async () => { (st[m.dataset.m] ||= {}).memo = m.value; await save(); });
  el.querySelectorAll('[data-dt]').forEach(m => m.onchange = async () => { (st[m.dataset.dt] ||= {}).date = m.value; await save(); });
  wireQuick(el);
}

// ---------- 倫理審査と同意 ----------
export const CONSENT_TEXT = `【論文の確認にAIの道具を使うことについてのお知らせ】（文例）

みなさんの論文を読むとき、わたしは「Tomori」という道具を使うことがあります。
Tomoriは、誤字や引用の形を確かめたり、コメントの下書きを作ったりする手伝いをします。最後に読んで判断し、コメントを書くのは、わたしです。

・みなさんの名前や学籍番号は、AIに送る前に、わたしの端末の中で「学生A」などに置き換えます。AIには本名が届きません。
・AIに送るのは、名前を伏せた本文だけです。
・データは、わたし自身のアカウントにだけ保管します。
・みなさんの論文がAIの学習に使われないよう、設定を確かめたうえで使います。（先生へ：配る前に、お使いのAI（Claudeなど）の設定画面で、会話が学習に使われない設定になっているかを確かめ、この行を実際のとおりに直してください。アプリからは確かめられません）
・AIを使ってよいかどうかは、ひとりずつ選べます。下の欄に○をつけて出してください。「使わないでほしい」を選んだ人の論文は、AIを使わずにわたしが読みます。成績には一切関係しません。あとから変えることもできます。
・研究に協力してくださった方の語りが論文に入っている場合、その部分もAIに送られます（名前は伏せます）。協力者への説明文書にAIの利用を書いていないときは、「使わないでほしい」を選んでください。

　AIの道具を（　使ってよい　・　使わないでほしい　）　　名前：

わからないことがあれば、いつでも聞いてください。`;

async function ethics(el) {
  const KEY = 'ethicsChecks';
  const st = await db.getKV(KEY, {});
  const C = ['研究計画書', '説明文書（参加者向け）', '同意書・同意撤回書', '調査票・インタビューガイド', '個人情報の扱い（匿名化・保管・廃棄）', '利益相反の申告', '共同研究者の一覧'];
  el.innerHTML = `${proto('点検表は見本です。実際に必要な書類は、所属先の倫理審査委員会の案内で確かめてください。')}
    <div class="card"><h3>提出書類の点検 ${SAMPLE}</h3>${C.map((c, i) => `<label class="row"><input type="checkbox" data-i="${i}" ${st[i] ? 'checked' : ''}> ${c}</label>`).join('')}</div>
    <details class="card"><summary><b>【参考】AIの道具を使うことを、学生に知らせるときの文例</b> <small class="note">（使わなくても大丈夫です）</small></summary>
      <p class="note">Tomoriは先生だけの道具です。学生に見せることも、Tomoriで作ったものを学生に渡すこともありません。この文例は、必要になったときのための参考です。学生に知らせるかどうか、どう知らせるかは、大学の決まりと先生のご判断で決めてください。</p>
      <textarea id="et-text" rows="14">${esc(await db.getKV('consentText', CONSENT_TEXT))}</textarea>
      <div class="row end"><button type="button" id="et-reset" class="ghost">最初の文例に戻す</button><button type="button" id="et-copy">コピー</button></div></details>`;
  el.querySelectorAll('[data-i]').forEach(c => c.onchange = async () => { st[c.dataset.i] = c.checked; await db.setKV(KEY, st); });
  $('#et-text', el).oninput = e => db.setKV('consentText', e.target.value);
  $('#et-copy', el).onclick = () => navigator.clipboard.writeText($('#et-text', el).value).catch(() => {});
  $('#et-reset', el).onclick = async () => { await db.setKV('consentText', CONSENT_TEXT); ethics(el); };
}

// ---------- 写真・スクショ（端末の中で黒塗り） ----------
export function photoTool(box) {
  box.innerHTML = `<div class="ocr-box">
      <b>📷 紙の原稿を撮って、文字にする</b>
      <p class="note">ページの順に撮るか、写真から選んでください（何枚でも）。文字にするのは、この端末の中だけです。写真も文字も、どこにも送りません。はじめての1回だけ、読むための部品（約6MB）をアプリから読み込みます。</p>
      <label class="ocr-pick primary-like"><input type="file" id="ocr-file" accept="image/*" multiple hidden>＋ ページを撮る・選ぶ</label>
      <ol class="ocr-pages" id="ocr-pages"></ol>
      <div class="row" id="ocr-act" hidden><button type="button" class="primary" id="ocr-go">文字にする</button><button type="button" class="ghost small" id="ocr-clear">撮り直す</button></div>
      <p class="note" id="ocr-st" role="status"></p>
      <p class="note">印刷・ワープロの横書きの原稿向けです。手書きや縦書きは、読み違いが多くなります。文字にしたあと「貼り付け」の欄で直せます。</p>
    </div>
    <details class="ph-black"><summary>写真の名前を黒く塗る（見せる・残す用）</summary>
    <input type="file" id="ph-file" accept="image/*">
    <p class="note">写真は端末の外へは出しません。名前のところを指（マウス）でなぞると黒く塗れます。</p>
    <div class="ph-wrap" hidden><canvas id="ph-cv"></canvas>
      <p class="note" id="ph-info"></p>
      <div class="row"><button type="button" id="ph-undo" class="ghost small">ひとつ戻す</button><button type="button" id="ph-ok" class="small">ここを塗りました（確認）</button></div></div></details>`;
  { // 紙の原稿を撮って文字にする（v1.65）
    let pages = [];
    const list = $('#ocr-pages', box), st = $('#ocr-st', box);
    const draw = () => { list.innerHTML = pages.map((f, i) => `<li><img alt="${i + 1}ページめ" src="${URL.createObjectURL(f)}"><span>${i + 1}</span><button type="button" class="ghost small" data-ocr-rm="${i}" aria-label="${i + 1}ページめを外す">×</button></li>`).join(''); $('#ocr-act', box).hidden = !pages.length; list.querySelectorAll('[data-ocr-rm]').forEach(b => b.onclick = () => { pages.splice(+b.dataset.ocrRm, 1); draw(); }); };
    $('#ocr-file', box).onchange = e => { pages.push(...e.target.files); e.target.value = ''; st.textContent = `${pages.length}ページ。続けて撮るときは、もう一度「＋」を押してください。`; draw(); };
    $('#ocr-clear', box).onclick = () => { pages = []; st.textContent = ''; draw(); };
    $('#ocr-go', box).onclick = async () => {
      const go = $('#ocr-go', box); if (go.disabled) return; go.disabled = true;
      try {
        const O = await import('./ocr.js');
        const res = await O.readPages(pages, { onStep: m => { st.textContent = m.status === 'prep' ? `${m.page}／${m.of}ページめを整えています…` : /recogniz/.test(m.status || '') ? `${m.page}／${m.of}ページめを読んでいます… ${Math.round((m.progress || 0) * 100)}%` : 'はじめての準備をしています（読むための部品を読み込み中）…'; } });
        const text = res.map(r => r.text).join('\n\n');
        const weak = res.map((r, i) => r.conf < 70 ? i + 1 : 0).filter(Boolean);
        const ta = document.getElementById('in-paste');
        if (ta) { ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + text; ta.dispatchEvent(new Event('input')); }
        document.querySelector('.input-card .tab[data-t=paste]')?.click();
        await sheetAlert(`${pages.length}ページを文字にして、「貼り付け」の欄に入れました（約${text.replace(/\s/g, '').length.toLocaleString()}字）。${weak.length ? `\n${weak.join('・')}ページめは、読み違いが多いかもしれません。写真と見くらべてください。` : ''}\nこのあとは、いつもどおり「書いた人」を入れて受け取ってください。AIに送る前に、名前は伏せます。`, { title: '📷 文字にしました', face: weak.length ? 'tilt' : 'smile' });
        pages = []; draw(); st.textContent = '';
      } catch (e) { st.textContent = ''; sheetAlert('文字にできませんでした：' + (e.message || e) + '\n通信が切れていると、はじめての準備ができないことがあります。'); }
      finally { go.disabled = false; }
    };
  }
  const cv = $('#ph-cv', box), ctx = cv.getContext('2d');
  let img = null, rects = [], drag = null;
  const draw = () => { ctx.drawImage(img, 0, 0, cv.width, cv.height); ctx.fillStyle = '#111'; rects.forEach(r => ctx.fillRect(r.x, r.y, r.w, r.h)); if (drag) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(drag.x, drag.y, drag.w, drag.h); } $('#ph-info', box).textContent = `塗ったところ：${rects.length}か所`; };
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  $('#ph-file', box).onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const im = new Image(); im.onload = () => { img = im; const w = Math.min(900, im.width); cv.width = w; cv.height = im.height * w / im.width; rects = []; box.querySelector('.ph-wrap').hidden = false; draw(); };
    im.src = URL.createObjectURL(f);
  };
  cv.onpointerdown = e => { const p = pos(e); drag = { sx: p.x, sy: p.y, x: p.x, y: p.y, w: 0, h: 0 }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; const p = pos(e); drag.x = Math.min(p.x, drag.sx); drag.y = Math.min(p.y, drag.sy); drag.w = Math.abs(p.x - drag.sx); drag.h = Math.abs(p.y - drag.sy); draw(); };
  cv.onpointerup = () => { if (drag && drag.w > 4 && drag.h > 4) rects.push({ x: drag.x, y: drag.y, w: drag.w, h: drag.h }); drag = null; draw(); };
  $('#ph-undo', box).onclick = () => { rects.pop(); if (img) draw(); };
  $('#ph-ok', box).onclick = () => { $('#ph-info', box).textContent = `${rects.length}か所を黒く塗りました。この画像は端末の中にだけあります。`; };
}
