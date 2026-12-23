// Claudeへの頼み文（v2.2）：先生ご自身のClaudeに貼る依頼文を、Tomoriがつくって渡す。
// ・API料金はかからない（Tomoriからはどこにも送らない。コピーするだけ）
// ・名前と学籍番号は、コピーする前に端末の中で伏せる。残っていたらコピーしない（見張り）
// ・Claudeの答えを貼り戻すと、仮名が本名に戻る（戻すのも端末の中だけ）
// ・査読で預かった原稿は対象にしない
import * as db from './store.js';
import { mask, unmask, guard, suspects } from './anon.js';
import { sheetAlert } from './sheet.js';
import { flyIn } from './owl.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nameBook = () => db.getKV('nameBook', { entries: [] });
const RULES = `【Tomoriとの約束（守ってください）】
- 「受講生001」「学生A」などの仮名は、仮名のまま扱う。本名や個人を推しはからない。
- 本文にない文献・数字・事実を作らない。確かめられないものには「未確認」と書く。
- 答えを渡すのではなく、足元を照らす。書き換えた完成版は出さない。`;

// レシピ：材料の欄（fields）と、依頼文のつくり方（build）。cls を使うものは授業を選ぶ
const RECIPES = [
  { id: 'mark', icon: '🖍', name: 'レポートの「見るべき箇所」に印', line: '授業のレポートを、観点ごとに。点はつけない', cls: true, n: true,
    async build({ cls, rep, n }) {
      const { loadSubs, markSystem } = await import('./classroom.js');
      const subs = await loadSubs(rep.id);
      const pick = cls.students.filter(s => !s.gone && subs[s.sid]).sort((a, b) => !!subs[a.sid].marked - !!subs[b.sid].marked).slice(0, n);
      if (!pick.length) return { err: 'このレポートには、まだ提出物が入っていません（授業の部屋の ② で入れてください）。' };
      return { text: `${markSystem(rep.ev, rep.title)}\n\n複数人ぶんを読みます。1人ずつ「=== 仮名 ===」の見出しをつけて、上の形で答えてください。\n\n${pick.map(s => `=== ${s.alias} ===\n${subs[s.sid].text}`).join('\n\n')}`, note: `${pick.length}人ぶん（印がまだの人から）` };
    } },
  { id: 'kouhyou', icon: '🗣', name: '授業の全体講評の下書き', line: '灯の地図の「多かったつまずき」から、全体へのことばを', cls: true, memo: '先生から伝えたいこと（任意）',
    async build({ cls, rep, memo }) {
      const { loadSubs, mapGroups } = await import('./classroom.js');
      const subs = await loadSubs(rep.id), g = mapGroups(rep.ev, subs, rep), all = Object.keys(subs).filter(k => !k.startsWith('u-')).length;
      const lines = rep.ev.items.map(it => `■ ${it.name}\n${(g[it.id] || []).filter(x => !/^なし$/.test(x.name)).slice(0, 4).map(x => `- ${x.name}（${x.sids.length}人）`).join('\n') || '- （まだまとまっていません）'}`).join('\n');
      return { text: `あなたは大学の授業で、レポートを返すときの「全体講評」の下書きを手伝います。書くのは先生で、あなたは下書きを出すだけです。
${RULES}
- 個人が分かる書き方をしない（だれか1人の例を出さない）。
- 「強い優しさ」で：できていないことを責めず、次の一歩が見える言葉で。問いを1つ添える。
- 400字程度。授業で読み上げても、紙で配っても使える文に。

授業：${cls.name}
課題：${rep.title}（提出 ${all}人）
観点ごとの、多かったつまずき（人数つき）：
${lines}
${memo ? `\n先生から伝えたいこと：\n${memo}` : ''}` };
    } },
  { id: 'senpai', icon: '🔭', name: '論文に厳しい問いをもらう', line: '隠れた前提・隣の分野・反証・構成の4つで', paste: '研究テーマ・要旨・下書き',
    async build({ paste }) { const { senpaiSystem, senpaiUser } = await import('./senpai.js'); return { text: `${senpaiSystem('self', 'abstract')}\n\n${senpaiUser(paste)}` }; } },
  { id: 'comment', icon: '✍', name: '学生の論文へのコメント（問いの形で）', line: '直さずに、考える問いを返す', paste: '学生の論文（章でも全体でも）', memo: '特に見てほしいところ（任意）',
    async build({ paste, memo }) { return { text: `あなたは、看護学の大学教員が学生の論文にコメントを書くのを手伝う読み手です。
${RULES}
- 学生の文を書き直さない。直す方向と理由、学生が自分で考えるための問いだけ。
- 書き手の人柄や能力は評価しない。研究に協力した人を病名や「患者」でひとまとめに呼ばない。
出力：
## よく書けているところ（1〜2つ、どこがなぜ）
## 考えてほしい問い（3つまで、どの箇所か・なぜか）
## 次の稿でまず手をつけるとよいこと（1つ）
${memo ? `\n特に見てほしいところ：${memo}\n` : ''}
----
${paste}` }; } },
  { id: 'free', icon: '🧩', name: '自分で書いた依頼に、材料をそえる', line: '名前を伏せるところだけTomoriが', memo: 'Claudeに頼みたいこと', paste: '材料（本文・メモなど）',
    async build({ paste, memo }) { if (!memo) return { err: '「Claudeに頼みたいこと」を書いてください。' }; return { text: `${memo}\n\n${RULES}\n\n----\n${paste}` }; } },
];

// Claudeの「プロジェクト」に置く指示（授業を選ぶと、その授業のルーブリックも入る）
async function projectText(cls, rep) {
  let ev = rep?.ev;
  if (!ev) { // 授業やレポートがまだでも空にしない：ルーブリックの見本を、ひな形として出す
    const { EV_PRESETS } = await import('./classroom.js');
    ev = EV_PRESETS.rubric.ev; cls = { name: cls?.name || '（授業の名前）' }; rep = { title: '（課題の名前）　※ひな形です。授業の部屋でレポートをつくると、その観点に置きかわります' };
  }
  return {
    inst: `このプロジェクトでは、看護学の大学教員（私）の授業と研究を手伝ってください。
${RULES}
- 点数・成績・合否はつけない。判断するのは私です。あなたは「見るべき箇所」と「問い」を示します。
- 学生への言葉は「強い優しさ」で：責めず、次の一歩が見える言い方で。
- 研究に協力した人を病名や「患者」でひとまとめに呼ばない。
- 分からないことは推測で埋めず、私に質問してください。
- 査読で預かった原稿は、このプロジェクトには入れません。`,
    know: ev ? `授業：${cls.name}${cls.term ? `（${cls.term}）` : ''}\n課題：${rep.title}\n\n評価の観点：\n${ev.items.map((it, i) => `${i + 1}. ${it.name}${it.hint ? `：${it.hint}` : ''}`).join('\n')}${ev.levels?.length ? `\n\n段階：\n${ev.levels.map(l => `${l.pt}点 ${l.l}`).join('\n')}` : ''}${ev.overall?.length ? `\n\n全体の判定：\n${ev.overall.map(l => `${l.l}`).join('\n')}` : ''}` : '',
  };
}

let last = null; // いまの依頼で使った鍵（貼り戻すときに使う）
export async function renderKobo(el) {
  const st = await db.getKV('kobo', { recipe: 'mark' });
  const { loadClasses } = await import('./classroom.js');
  const classes = await loadClasses();
  const R = RECIPES.find(r => r.id === st.recipe) || RECIPES[0];
  const cls = classes.find(c => c.id === st.cid) || classes[0], rep = cls?.reports.find(r => r.id === st.rid) || cls?.reports[0];
  el.innerHTML = `
    <p class="note">先生がふだん使っている<b>ご自分のClaude</b>に貼る依頼文を、Tomoriがつくります。Tomoriからはどこにも送らないので、料金はかかりません。名前と学籍番号は、コピーする前に端末の中で伏せます。Claudeの答えを下に貼り戻すと、仮名が本名に戻ります。</p>
    <p class="note">⚠ 査読で預かった原稿は使わないでください。</p>
    <div class="card"><h3>① やりたいこと</h3>
      <div class="kb-recipes">${RECIPES.map(r => `<button type="button" class="kb-recipe" data-r="${r.id}" aria-pressed="${r.id === R.id}"><span aria-hidden="true">${r.icon}</span><b>${esc(r.name)}</b><small>${esc(r.line)}</small></button>`).join('')}</div></div>
    <div class="card"><h3>② 材料</h3>
      ${R.cls ? (classes.length ? `<div class="grid2"><label>授業<select id="kb-cls">${classes.map(c => `<option value="${c.id}" ${c.id === cls?.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label>レポート<select id="kb-rep">${(cls?.reports || []).map(r => `<option value="${r.id}" ${r.id === rep?.id ? 'selected' : ''}>${esc(r.title)}</option>`).join('') || '<option value="">（まだありません）</option>'}</select></label></div>
        ${R.n ? `<label>何人ぶん<select id="kb-n" style="width:auto"><option value="1">1人</option><option value="3">3人</option><option value="5" selected>5人</option><option value="10">10人</option></select></label><p class="note">一度に多いと、Claudeの答えが途中で切れることがあります。5人くらいずつがおすすめです。</p>` : ''}`
        : '<p class="note">まだ授業がありません。「授業の部屋」で授業とレポートをつくってから使えます。</p>') : ''}
      ${R.memo ? `<label>${esc(R.memo)}<textarea id="kb-memo" rows="2"></textarea></label>` : ''}
      ${R.paste ? `<label>${esc(R.paste)}<textarea id="kb-paste" rows="6"></textarea></label>` : ''}
      <div class="row end"><button type="button" class="primary" id="kb-make">依頼文をつくる</button></div></div>
    <div class="card" id="kb-out" hidden><h3>③ コピーして、ご自分のClaudeに貼る</h3>
      <p class="note" id="kb-st" role="status"></p>
      <textarea id="kb-text" rows="8" readonly></textarea>
      <p class="note">プロジェクトをつくってある方は、Claudeの左の一覧からそのプロジェクトを開いて、上の欄に貼ってください（「Claudeを開く」はプロジェクトの外のチャットが開きます）。</p>
      <div class="row end"><a class="ghost small btnlink" href="https://claude.ai/new" target="_blank" rel="noopener">Claudeを開く ↗</a><button type="button" class="primary" id="kb-copy">コピー</button></div></div>
    <div class="card" id="kb-back" hidden><h3>④ Claudeの答えを貼り戻す</h3>
      <p class="note">貼ると、仮名が本名に戻ります（この端末の中だけ）。答えは、先生の目で確かめてから使ってください。</p>
      <textarea id="kb-ans" rows="6" placeholder="Claudeの答えを、ここに貼る"></textarea>
      <div class="kb-res" id="kb-res" hidden></div>
      <div class="row end"><button type="button" class="ghost small" id="kb-rcopy" hidden>本名に戻した答えをコピー</button></div></div>
    <details class="card" id="kb-proj"><summary>Claudeの「プロジェクト」に、方針を覚えておいてもらう</summary>
      <p class="note">Claudeには「プロジェクト」という部屋があり、指示と資料を置いておくと、毎回説明しなくても前提をふまえて答えてくれます（無料のアカウントでも5つまでつくれます）。</p>
      <ol class="small kb-steps" start="0">
        <li>先に、Tomoriの「授業の部屋」で授業をつくり、レポートを1本入れておく（練習なら名前は仮でかまいません）。まだなら、下の「授業の観点」はひな形が出ます</li>
        <li>ブラウザで claude.ai を開き、左の一覧の「プロジェクト（Projects）」→「新規作成」。名前の例：「授業と研究（Tomori）」→「プロジェクトを作成」</li>
        <li>右側の「指示」の［追加］（古い画面では「Instructions」）→ 下の<b>指示</b>を貼って「指示を保存」</li>
        <li>右側の「コンテキスト」の［追加］→「テキストコンテンツを追加」（古い画面では「ナレッジ／Project knowledge」の＋）→ タイトルに「授業の観点」など（空だと追加できません）、中身に下の<b>授業の観点</b>を貼って「コンテンツを追加」</li>
        <li>はじめに一度だけ：設定 → プライバシー の「Help improve our AI models（AIモデルの改善に協力）」がオフか確かめる</li>
        <li>ふだんは：左の一覧からそのプロジェクトを開き、上の欄に③の依頼文を貼って送る</li>
      </ol>
      <p class="note">画面の言葉は、Claudeの版や言語で少しちがうことがあります。<b>プロジェクトが見当たらないとき</b>は、新しいチャットのはじめに下の「指示」を貼ってから、③の依頼文を貼れば、同じように使えます。</p>
      <label>指示<textarea id="kb-inst" rows="6" readonly></textarea></label><div class="row end"><button type="button" class="ghost small" id="kb-icopy">指示をコピー</button></div>
      <label>授業の観点（ナレッジ用）<textarea id="kb-know" rows="5" readonly placeholder="上で授業とレポートを選ぶと、ここに入ります"></textarea></label><div class="row end"><button type="button" class="ghost small" id="kb-kcopy">授業の観点をコピー</button></div></details>`;
  const save = async p => { Object.assign(st, p); await db.setKV('kobo', st); };
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { await save({ recipe: b.dataset.r }); renderKobo(el); });
  $('#kb-cls', el)?.addEventListener('change', async e => { await save({ cid: e.target.value, rid: null }); renderKobo(el); });
  $('#kb-rep', el)?.addEventListener('change', async e => { await save({ rid: e.target.value }); renderKobo(el); });
  const pt = await projectText(cls, rep); $('#kb-inst', el).value = pt.inst; $('#kb-know', el).value = pt.know;
  const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); flyIn(msg); } catch { sheetAlert('自動でコピーできませんでした。欄の中を選んで、Ctrl+C（Macは ⌘C）でコピーしてください。'); } };
  $('#kb-icopy', el).onclick = () => copy($('#kb-inst', el).value, '指示をコピーしました');
  $('#kb-kcopy', el).onclick = () => { const v = $('#kb-know', el).value; if (!v) return; copy(v, '授業の観点をコピーしました'); };

  $('#kb-make', el).onclick = async () => {
    if (R.cls && (!cls || !rep)) { sheetAlert('授業とレポートを選んでください。'); return; }
    const paste = $('#kb-paste', el)?.value.trim() || '', memo = $('#kb-memo', el)?.value.trim() || '';
    if (R.paste && !paste && R.id !== 'free') { $('#kb-paste', el).focus(); return; }
    // 授業を選ぶレシピはその授業の名簿で、それ以外は全部の授業の名簿＋論文の鍵帳で伏せる（学生の名前を取りこぼさない）
    const { keyOf } = await import('./classroom.js');
    let book;
    if (R.cls) book = await keyOf(cls);
    else { const nb = await nameBook(), seen = new Set(), entries = []; for (const c of classes) for (const e of (await keyOf(c)).entries) if (!seen.has(e.real + '|' + e.alias)) { seen.add(e.real + '|' + e.alias); entries.push(e); } book = { ...nb, entries: [...entries.filter(e => e.kind === 'student' && !(nb.entries || []).some(x => x.real === e.real)), ...(nb.entries || [])] }; }
    const out = await R.build({ cls, rep, n: Number($('#kb-n', el)?.value || 5), paste: mask(paste, book), memo: mask(memo, book) });
    if (out.err) { sheetAlert(out.err); return; }
    const text = mask(out.text, book), leaks = guard(text, book), sus = suspects(text, book);
    last = book;
    $('#kb-out', el).hidden = false; $('#kb-back', el).hidden = false;
    if (leaks.length) { $('#kb-text', el).value = ''; $('#kb-copy', el).disabled = true; $('#kb-st', el).innerHTML = `<span class="warn">まだ本名・番号が残っているので、つくるのを止めました：${esc(leaks.join('、'))}。名前の鍵帳に登録してから、もう一度どうぞ。</span>`; return; }
    $('#kb-copy', el).disabled = false; $('#kb-text', el).value = text;
    $('#kb-st', el).innerHTML = `名前と番号は伏せました${out.note ? `。${esc(out.note)}` : ''}。約${text.length.toLocaleString()}字。${sus.length ? `<br><span class="warn">名前かもしれない言葉：${esc(sus.slice(0, 8).join('、'))}。人の名前なら、貼る前に直すか、鍵帳に登録してください。</span>` : ''}`;
    $('#kb-out', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('#kb-copy', el).onclick = () => copy($('#kb-text', el).value, 'コピーしました。ご自分のClaudeに貼ってください');
  $('#kb-ans', el).oninput = () => {
    const v = $('#kb-ans', el).value; const res = $('#kb-res', el);
    if (!v.trim()) { res.hidden = true; $('#kb-rcopy', el).hidden = true; return; }
    const back = unmask(v, last || { entries: [] });
    res.hidden = false; res.innerHTML = esc(back).split(/\n/).map(l => /^##\s/.test(l) ? `<h4>${l.replace(/^##\s*/, '')}</h4>` : /^===\s/.test(l) ? `<h4>${l.replace(/=/g, '').trim()}</h4>` : l.trim() ? `<p>${l}</p>` : '').join('');
    $('#kb-rcopy', el).hidden = false; $('#kb-rcopy', el).onclick = () => copy(back, '本名に戻した答えをコピーしました（取り扱いに気をつけて）');
  };
}
