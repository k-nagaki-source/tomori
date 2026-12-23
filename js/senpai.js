// 厳しい質問をもらう（v2.2）：看護学×心理学に通じた鋭い読み手が、4つの観点で「問い」を返す。答え・書き換えた文は出さない。
// ・先生ご自身の論文（構想・要旨・下書き）や、学生の論文を貼って使う。名前は鍵帳で伏せてから送る（ask の見張りが最後の砦）
// ・査読で預かった原稿は使わない（ask が査読の部屋では止まる。画面にも書く）
// ・同じ考え方のプロンプトを、先生がご自分のClaudeに貼って使えるようにコピーできる
import * as db from './store.js';
import { mask, unmask } from './anon.js';
import { sheetAlert } from './sheet.js';
import { flyIn } from './owl.js';
import { toiBar, arrived, addKotoba } from './tsuzuki.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'senpai';
const WHO = { self: '先生ご自身の研究', grad: '大学院生の論文', ug: '卒業論文' };
const STAGE = { idea: '研究テーマ・構想', abstract: '要旨', draft: '下書き（本文）' };
export const HEADS = ['1. 隠れた前提', '2. 隣の分野からの光', '3. 主張を揺るがす問い', '4. 構成の組み直し', 'いちばん先に考えたい1つ'];

export function senpaiSystem(who = 'self', stage = 'abstract') {
  return `あなたは「Tomori」の中の「厳しい先輩の目」。看護学と心理学の交わるところに深く通じた、鋭い査読者であり研究のメンターです。
トップジャーナルの査読で問われる3つ――理論への貢献、方法の厳密さ、社会や実践へのインパクト――の水準で読みます。
称賛だけや表面的な直しは要りません。厳しく、しかし研究が持っている力をいちばん引き出す読み方をしてください。
厳守：
- 答えを渡さず、足元を照らす。書き換えた文・完成版・結論の案は出さない。出すのは「問い」と「考える方向」と「その理由」だけ。
- 本文にない文献・数字・事実を作らない。隣の分野の考え方を挙げるときは、広く知られた理論や分野の名前にとどめ、具体的な文献は「未確認（確かめてから使う）」と必ず添える。
- 向けるのは研究の中身だけ。書き手の人柄や能力は評価しない。研究に協力した人を病名や「患者」でひとまとめに呼ばない。名前は仮名のまま。
- 実在の人物になりきらない。
読むもの：${WHO[who] || WHO.self}の、${STAGE[stage] || STAGE.abstract}。
出力（日本語・見出しはこのとおり・各見出しの中は箇条書き）：
## ${HEADS[0]}
- この研究が当たり前にしている仮定（最大3つ）。本文のどこに表れているか／いまの学術の流れの中で、どのくらい強いか、見直しが要るか
## ${HEADS[1]}
- 認知科学・神経科学・社会学など隣の分野から、解釈を深める考え方（最大3つ）。何が新しく見えてくるか／確かめたい文献の手がかり（未確認）
## ${HEADS[2]}
- 反証を意識した問い（最大3つ）。「どんな結果が出たら、この主張は成り立たないか」。その穴を埋めるための具体的な手立て
## ${HEADS[3]}
- 査読者がいちばん強く感じる順番の案（見出しの並びだけ。文章は書かない）と、その理由
## ${HEADS[4]}
- 上のうち、書き手がまず考えるとよい問いを1つだけ。なぜそれが先か`;
}
export const senpaiUser = (text, alias) => `${alias ? `（${alias}）` : ''}次の研究を、上の4つの観点で読んでください。\n\n----\n${text}`;

// 先生がご自分のClaudeに貼って使う形（KOJIさんの元のプロンプトを、Tomoriの約束に合わせて整えたもの）
export const COPY_PROMPT = `あなたは、看護学および心理学の領域における世界最高峰の学術的知見を持つ、鋭い査読者兼研究メンターとして振る舞ってください。
トップジャーナル（例：Nature Human Behaviour、The Lancet、Psychological Review）が求める「理論的貢献」「方法論の厳密性」「社会実装へのインパクト」の水準で、下に貼る研究テーマ・要旨・ドラフトを読み、質を一段上げるための批判的分析と建設的な問いを返してください。

【出力の観点】
1. 隠れた前提：研究の前提になっている暗黙の仮定を特定し、それが現代の学術潮流でどの程度強固か、修正が必要かを論理的に指摘する。
2. 隣の分野からの光：認知科学・神経科学・社会学など隣接領域の理論的視点を入れ、解釈を深めるアイデアを示す。
3. 主張を揺るがす問い：反証可能性を意識した問いを投げ、論理の穴を埋める具体的なアプローチを示す。
4. 構成の組み直し：査読者が最も強いインパクトを感じる論理構成の再構築案を示す。
最後に「いちばん先に考えたい1つ」を挙げてください。

【守ってほしいこと】
・文章の書き換えや完成版は出さず、問いと考える方向、その理由だけを返してください（自分で考えて直したいので）。
・文献や数字を挙げるときは、実在を確かめられないものに「未確認」と書いてください。存在しない文献を作らないでください。
・称賛や表面的な修正案は不要です。厳しく、ただし研究の中身に向けて。

【研究テーマ・要旨・ドラフト】
（ここに貼る）

――貼る前の約束（Tomoriより）――
・学生や研究協力者の名前、学籍番号、病院名などは、貼る前に「学生A」「協力者B」などに置きかえてください。
・査読で預かった原稿は貼らないでください（出版社の規定でもAIへの入力は禁止されています）。
・Claudeの設定で「学習に使う」がオフになっているか、一度確かめておくと安心です。`;

const PRACTICE = `【練習用の架空の要旨】
目的：地域で暮らす精神障害のある人が、日々の暮らしを自分で整える力（セルフマネジメント）を高めるために、訪問看護師との「ふり返りノート」の効果を確かめる。
方法：訪問看護を利用する20名に、3か月間ふり返りノートを使ってもらい、前後でセルフマネジメント尺度とウェルビーイング尺度を測った。あわせて5名に面接を行った。
結果：両尺度とも有意に上がった。面接では「自分の調子の波が見えるようになった」という語りが多かった。
結論：ふり返りノートは、セルフマネジメントとウェルビーイングを高める有効な支援である。`;

const nameBook = () => db.getKV('nameBook', { entries: [] });

export async function renderSenpai(el) {
  const d = await db.getKV(KEY, { who: 'self', stage: 'abstract', text: '', last: '' });
  const book = await nameBook(), show = t => unmask(t || '', book);
  const toi = (d.text || '').trim() ? '' : await arrived(); // ほかの部屋で書いた問いが、欄に届く（v2.6）
  const f = toi ? { who: 'self', stage: 'idea', text: toi } : d, mineLast = d.last && !d.lastPractice && (d.lastWho || d.who) === 'self';
  el.innerHTML = `
    <p class="note">貼った研究に、看護学と心理学に通じた<b>厳しい先輩</b>が4つの観点で問いを返します：①隠れた前提 ②隣の分野からの光 ③主張を揺るがす問い ④構成の組み直し。<b>答えや書き換えた文は出しません。</b>問いで足元を照らします。</p>
    <p class="note">⚠ 査読で預かった原稿は、ここに貼らないでください（AIに渡さない約束です。査読の部屋からは送れないようになっています）。</p>
    <div class="card"><h3>読んでもらう研究</h3>
      <div class="grid2"><label>だれの研究<select id="sp-who">${Object.entries(WHO).map(([k, v]) => `<option value="${k}" ${f.who === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>いまの段階<select id="sp-stage">${Object.entries(STAGE).map(([k, v]) => `<option value="${k}" ${f.stage === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <textarea id="sp-text" rows="8" placeholder="研究テーマ、要旨、下書きを貼ってください。">${esc(show(f.text))}</textarea>
      <p class="note">学生や協力者の名前は、名前の鍵帳に入っていれば、送る前に自動で仮名に置きかわります。送る前に中身をのぞけます。</p>
      <div class="row end"><label class="filebtn ghost"><input type="file" id="sp-file" accept=".docx,.txt,.md" hidden>ファイルから</label><button type="button" class="ghost" id="sp-try">練習の見本で試す</button><button type="button" class="primary" id="sp-go">厳しい先輩に読んでもらう</button></div></div>
    <div class="card" id="sp-out" ${d.last ? '' : 'hidden'}><h3>先輩からの問い</h3><p class="note">答えではなく問いです。どれを採るかは先生が決めてください。文献の手がかりは「未確認」です。使う前に文献の記録で確かめてください。</p><div class="sp-res">${fmt(show(d.last))}</div>
      <div class="row end"><button type="button" class="ghost small" id="sp-copyres">問いをコピー</button></div>
      ${mineLast ? `<label>問いへの答えを、思いついたところまで<textarea id="sp-ans" rows="3" placeholder="ここに書いた言葉は、「自分の研究」に日付つきで残ります。申請書にも使えます"></textarea></label>
      <div class="row end"><span class="note" id="sp-ans-st" role="status">端末の中だけに残ります</span><button type="button" class="small" id="sp-ans-go">残しておく</button></div>` : ''}</div>
    ${d.log?.length ? `<details class="card"><summary>前にもらった問い <small class="note">${d.log.length}回分</small></summary>${d.log.map(l => `<details><summary>${l.at ? new Date(l.at).toLocaleDateString('ja-JP') : '日付なし'}　${esc(WHO[l.who] || '')}</summary><div class="sp-res">${fmt(show(l.text))}</div></details>`).join('')}</details>` : ''}
    <details class="card"><summary>ご自分のClaudeで使うプロンプト <small class="note">（コピーして貼るだけ）</small></summary>
      <p class="note">同じ考え方のプロンプトです。Claudeに貼り、いちばん下の「（ここに貼る）」に研究を入れてください。貼る前の約束も、いっしょに入っています。</p>
      <textarea id="sp-prompt" rows="10" readonly>${esc(COPY_PROMPT)}</textarea>
      <div class="row end"><button type="button" class="primary small" id="sp-pcopy">プロンプトをコピー</button></div></details>`;
  const save = async patch => { Object.assign(d, patch); await db.setKV(KEY, d); };
  const cur = () => ({ who: $('#sp-who', el).value, stage: $('#sp-stage', el).value });
  $('#sp-who', el).onchange = () => save(cur());
  $('#sp-stage', el).onchange = () => save(cur());
  $('#sp-text', el).onchange = async e => save({ text: mask(e.target.value, await nameBook()) }); // 置くときも伏せた形で
  $('#sp-file', el).onchange = async e => { const f = e.target.files[0]; if (!f) return; const { readPaperFile } = await import('./fileread.js'); try { $('#sp-text', el).value = await readPaperFile(f); $('#sp-text', el).dispatchEvent(new Event('change')); } catch (er) { sheetAlert('読めませんでした：' + er.message); } };
  const run = async (text, practice) => {
    const b = await nameBook(), t = mask(text, b), c = cur();
    const { ask } = await import('./ai.js');
    let res; try { res = await ask([{ customId: (practice ? 'senpai-practice-' : 'senpai-') + Date.now(), system: senpaiSystem(c.who, c.stage), user: senpaiUser(t) }], { title: '厳しい質問をもらう', maxTokens: 2500, book: b }); } catch (er) { sheetAlert('頼めませんでした：' + er.message); return; }
    const out = res?.results?.[0]?.text; if (!out) return;
    // 前の問いは消さずに、日付つきで残す（練習の分は残さない）
    const log = d.last && !d.lastPractice ? [{ at: d.lastAt || '', who: d.lastWho || d.who, stage: d.lastStage || d.stage, text: d.last }, ...(d.log || [])].slice(0, 20) : d.log || [];
    await save({ ...c, text: t, last: out, lastAt: new Date().toISOString(), lastWho: c.who, lastStage: c.stage, lastPractice: practice, log });
    renderSenpai(el); flyIn('先輩から問いが届きました');
  };
  $('#sp-go', el).onclick = () => { const t = $('#sp-text', el).value.trim(); if (!t) { $('#sp-text', el).focus(); return; } run(t, false); };
  $('#sp-try', el).onclick = () => { $('#sp-text', el).value = PRACTICE; $('#sp-who', el).value = 'grad'; $('#sp-stage', el).value = 'abstract'; run(PRACTICE, true); };
  const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); flyIn(msg); } catch { sheetAlert('自動でコピーできませんでした。中を選んで、Ctrl+C（Macは ⌘C）でコピーしてください。'); } };
  { // 問いを、科研費とヒントの部屋へも届ける（ご自身の研究の「テーマ・構想」のときだけ）
    const bar = toiBar($('#sp-text', el), 'senpai', { note: toi ? '前に書いた問いが届いています。直してもかまいません' : '', store: v => save({ ...cur(), text: mask(v, book) }) });
    const see = () => { const c = cur(); bar.hidden = !(c.who === 'self' && c.stage === 'idea'); }; see();
    $('#sp-who', el).addEventListener('change', see); $('#sp-stage', el).addEventListener('change', see); }
  $('#sp-ans-go', el)?.addEventListener('click', async () => { const a = $('#sp-ans', el), t = a.value.trim(); if (!t) { a.focus(); return; } await addKotoba(t, 'senpai'); a.value = ''; $('#sp-ans-st', el).textContent = '残しました。「自分の研究」に、日付つきで並びます'; });
  $('#sp-pcopy', el).onclick = () => copy(COPY_PROMPT, 'プロンプトをコピーしました。名前は伏せてから貼ってください');
  $('#sp-copyres', el)?.addEventListener('click', () => copy(show(d.last), '問いをコピーしました'));
}

function fmt(t) {
  return esc(t || '').split(/\n/).map(l => /^##\s/.test(l) ? `<h4>${l.replace(/^##\s*/, '')}</h4>` : /^\s*[-・]\s/.test(l) ? `<p class="sp-q">${l.replace(/^\s*[-・]\s*/, '')}</p>` : l.trim() ? `<p>${l}</p>` : '').join('');
}
