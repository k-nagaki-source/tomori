// 査読の部屋（鍵付き）
// このファイルは AI の呼び出し口（ai.js）を読み込まない。ネットにも一切送らない。
// 先生が書いたメモを、報告書の形に整えて出すだけ。メモは端末の中だけに置く。
import { getKV, setKV } from './store.js';
import { dateField, wireQuick, jpDate } from './datepick.js';

const FIELDS = [
  ['summary', '論文の概要（ご自身の言葉で）'],
  ['strengths', 'よい点'],
  ['major', '主な指摘（大きな修正が必要な点）'],
  ['minor', '細かな指摘（表現・図表・文献など）'],
  ['questions', '著者への質問'],
  ['verdict', '判定（採択／小修正／大修正／不採択 など）'],
];

// 研究デザインごとの観点（報告の指針の名前は目印。項目は要点をやさしく言い直したもの）
const CHECKS = {
  qual: ['質的研究（COREQ などが目印）', ['研究者の立場・対象者との関係が書かれている', '対象者の選び方とその理由', 'データ収集の場・方法・時間', 'データが飽和したかの判断', '分析の手順が追える', '結果の主張を支える語りの引用がある', '信用性を高める工夫（メンバーチェック等）']],
  scale: ['尺度開発（COSMIN などが目印）', ['測りたい概念の定義がはっきりしている', '項目の作り方（文献・聞き取り・専門家）', '内容妥当性の確かめ方', '対象者と人数が分析に足りている', '因子構造の確かめ方', '信頼性（内的整合性・再テスト）', '妥当性（基準・構成概念）', '使える場面と限界']],
  rct: ['介入研究（CONSORT などが目印）', ['対象の選び方と除外の基準', '割り付けの方法と隠し方', '介入の中身が再現できるほど具体的', '主な評価項目が事前に決まっている', '脱落とその扱い', '効果の大きさと幅（信頼区間）', '害・不利益の報告']],
  obs: ['観察研究・調査（STROBE などが目印）', ['研究の型（横断・縦断など）がはっきり', '対象と募集の方法', '変数の定義と測り方', '偏りへの手当て', '人数の決め方', '交絡の調整', '結果の一般化の範囲']],
  review: ['文献レビュー（PRISMA などが目印）', ['問いがはっきり', '検索したデータベースと検索式', '選んだ・除いた基準と流れ', '質の評価の方法', 'まとめ方の方法', '限界と偏り']],
};
const PHRASES = [
  ['根拠', 'この主張を支える根拠（文献またはデータ）を示してください。', 'Please provide evidence (references or data) to support this claim.'],
  ['明確化', 'この用語の定義を本文の早い段階で示すと、読者に伝わりやすくなります。', 'Defining this term early in the manuscript would help readers.'],
  ['方法', '対象者の選定基準と人数の根拠を追記してください。', 'Please describe the inclusion criteria and the rationale for the sample size.'],
  ['限界', '研究の限界と、結果を一般化できる範囲について考察を加えてください。', 'Please discuss the limitations and the generalizability of the findings.'],
  ['よい点', '臨床・地域の実践に役立つ、意義のある問いだと考えます。', 'This study addresses an important question relevant to clinical and community practice.'],
  ['整合', '目的・方法・結果・考察のつながりを、もう一度整えてください。', 'Please ensure consistency among the aims, methods, results, and discussion.'],
];

export async function renderReview(root) {
  window.__TOMORI_ROOM = 'review';
  const memo = await getKV('reviewMemo', {});
  root.innerHTML = `
    <div class="review-room">
      <div class="lock-banner">🔒 査読の部屋：ここで書いたものはAIに一切渡しません。インターネットにも送りません。下の道具もすべて端末の中だけで動きます。</div>
      <details class="card why-noai"><summary><b>なぜ査読ではAIを使わないの？（できること・できないこと）</b></summary>
        <p>査読で預かった原稿は、著者の秘密です。論文誌の多くは、査読者が原稿やその一部を生成AIに入れることを禁じています。たとえば大手出版社のElsevierは、原稿をAIに入れると著者の秘密や権利を損なうおそれがあり、個人情報の決まりにもふれうる、としています。査読の判断そのものも、査読者が自分で行い、責任を持つものとされています（<a href="https://www.elsevier.com/about/policies-and-standards/the-use-of-generative-ai-and-ai-assisted-technologies-in-the-review-process" target="_blank" rel="noopener">Elsevierの方針</a>）。決まりは論文誌ごとにちがうので、依頼のたびに、その論文誌の案内も確かめてください。</p>
        <p><b>この部屋でできること（AIを使わず、端末の中だけ）</b>：研究の型ごとの観点チェックリスト／日本語と英語の言い回し集／締め切りの一覧／メモを報告書の形に並べる。</p>
        <p><b>しないこと</b>：原稿や査読メモをAIやインターネットに送ること。端末の中だけで動くAIも、いまは入れていません。</p>
      </details>
      <details class="card rv-tool" open><summary><b>📅 預かっている査読と締め切り</b></summary><div id="rv-list"></div>
        <div class="row"><input id="rl-t" placeholder="呼び名（例：○○誌 1回目）">${dateField('rl-d')}<button id="rl-add" type="button" class="small">足す</button></div></details>
      <details class="card rv-tool"><summary><b>☑ 研究の型ごとの観点チェックリスト</b></summary>
        <select id="rv-type">${Object.entries(CHECKS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select>
        <ul class="rv-checks" id="rv-checks"></ul><p class="note">気になった項目の「メモへ」を押すと、主な指摘の欄に見出しだけ入ります。中身はご自身の言葉で。</p></details>
      <details class="card rv-tool"><summary><b>💬 言い回し集（日本語・英語）</b></summary>
        <p class="note">押すと、最後にさわった欄の末尾に入ります。</p>
        <div class="phrases">${PHRASES.map(([k, ja, en], i) => `<div class="phrase"><em>${k}</em><button type="button" class="ghost small" data-ph="${i}" data-l="ja">${ja}</button><button type="button" class="ghost small en" data-ph="${i}" data-l="en">${en}</button></div>`).join('')}</div></details>
      <label>原稿の呼び名（例：○○誌 2026-12 依頼分）<input id="rv-title" value="${esc(memo.title || '')}"></label>
      ${FIELDS.map(([k, label]) => `<label>${label}<textarea id="rv-${k}" rows="${k === 'verdict' ? 2 : 4}">${esc(memo[k] || '')}</textarea></label>`).join('')}
      <div class="row">
        <button class="primary" id="rv-make" type="button">報告書の形に整える</button>
        <button class="ghost" id="rv-clear" type="button">このメモを消す</button>
      </div>
      <pre id="rv-out" class="report" hidden></pre>
      <div class="row" id="rv-actions" hidden>
        <button id="rv-copy" type="button">コピー</button>
        <button id="rv-dl" type="button">ファイルで保存</button>
      </div>
    </div>`;
  const save = async () => {
    const m = { title: root.querySelector('#rv-title').value };
    for (const [k] of FIELDS) m[k] = root.querySelector(`#rv-${k}`).value;
    await setKV('reviewMemo', m);
    return m;
  };
  root.querySelectorAll('textarea, #rv-title').forEach(el => el.addEventListener('input', save));
  let last = root.querySelector('#rv-major');
  root.querySelectorAll('textarea').forEach(t => t.addEventListener('focus', () => last = t));
  const append = async (t, text) => { t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + text; await save(); };
  root.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => append(last, PHRASES[b.dataset.ph][b.dataset.l === 'en' ? 2 : 1]));
  const ticks = await getKV('reviewTicks', {});
  const drawChecks = () => {
    const k = root.querySelector('#rv-type').value;
    root.querySelector('#rv-checks').innerHTML = CHECKS[k][1].map((c, i) => `<li><label class="row"><input type="checkbox" data-c="${k}-${i}" ${ticks[k + '-' + i] ? 'checked' : ''}> ${c}</label><button type="button" class="ghost small" data-to="${i}">メモへ</button></li>`).join('');
    root.querySelectorAll('[data-c]').forEach(c => c.onchange = () => { ticks[c.dataset.c] = c.checked; setKV('reviewTicks', ticks); });
    root.querySelectorAll('[data-to]').forEach(b => b.onclick = () => append(root.querySelector('#rv-major'), `【${CHECKS[k][1][b.dataset.to]}】`));
  };
  root.querySelector('#rv-type').onchange = drawChecks; drawChecks();
  const list = await getKV('reviewList', []);
  const drawList = () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    root.querySelector('#rv-list').innerHTML = list.length ? `<ul class="rv-dl">${list.sort((a, b) => a.due.localeCompare(b.due)).map((r, i) => { const d = Math.round((new Date(r.due + 'T00:00') - today) / 864e5); return `<li class="${r.done ? 'done' : d <= 3 ? 'soon' : ''}"><label class="row"><input type="checkbox" data-done="${i}" ${r.done ? 'checked' : ''}> ${esc(r.title)}</label><span>${jpDate(r.due)}　${r.done ? '提出済み' : d < 0 ? `${-d}日すぎています` : d === 0 ? '今日まで' : `あと${d}日`}</span><button type="button" class="ghost small" data-rm="${i}">外す</button></li>`; }).join('')}</ul>` : '<p class="note">まだありません。</p>';
    root.querySelectorAll('[data-done]').forEach(c => c.onchange = async () => { list[c.dataset.done].done = c.checked; await setKV('reviewList', list); drawList(); });
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { list.splice(+b.dataset.rm, 1); await setKV('reviewList', list); drawList(); });
  };
  drawList();
  wireQuick(root);
  root.querySelector('#rl-add').onclick = async () => { const t = root.querySelector('#rl-t').value.trim(), d = root.querySelector('#rl-d').value; if (!t || !d) return; list.push({ title: t, due: d, done: false }); await setKV('reviewList', list); root.querySelector('#rl-t').value = ''; drawList(); };
  root.querySelector('#rv-make').onclick = async () => {
    const m = await save();
    const text = makeReport(m);
    const out = root.querySelector('#rv-out');
    out.textContent = text; out.hidden = false;
    import('./owl.js').then(o => o.glow(out)); // 絵と動きだけ。AIやネットは使わない
    root.querySelector('#rv-actions').hidden = false;
    root.querySelector('#rv-copy').onclick = () => navigator.clipboard.writeText(text);
    root.querySelector('#rv-dl').onclick = () => download(`査読報告_${m.title || '無題'}.txt`, text);
  };
  root.querySelector('#rv-clear').onclick = async () => {
    if (!confirm('この査読メモを消しますか？（毎日の控えには残っています）')) return;
    await setKV('reviewMemo', {}); renderReview(root);
  };
}

// 書かれたメモを並べ直して、箇条書きの形に整えるだけ（文章は変えない）
export function makeReport(m) {
  const bullets = s => (s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).map((x, i) => /^[-・\d]/.test(x) ? x : `${i + 1}. ${x}`).join('\n');
  return [
    `査読報告書${m.title ? `（${m.title}）` : ''}`,
    `作成日：${new Date().toLocaleDateString('ja-JP')}`,
    '',
    ...FIELDS.flatMap(([k, label]) => m[k]?.trim() ? [`■ ${label.replace(/（.*）/, '')}`, ['summary', 'verdict'].includes(k) ? m[k].trim() : bullets(m[k]), ''] : []),
  ].join('\n').trim() + '\n';
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
