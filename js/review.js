// 査読の部屋（鍵付き）
// このファイルは AI の呼び出し口（ai.js）を読み込まない。ネットにも一切送らない（fetch も使わない）。
// 下書きは、先生がつけた ◯・△・× と一言メモを、決まった言い回しに並べるだけ。原稿は読まない。メモは端末の中だけに置く。
import { getKV, setKV } from './store.js';
import { dateField, wireQuick, jpDate } from './datepick.js';
import { sheetConfirm, sheetAlert } from './sheet.js';
const SHELF_DAYS = 30, SHELF_WARN = 3; // しまった査読は30日で消える。消える3日前から知らせる

const FIELDS = [
  ['summary', '論文の概要（ご自身の言葉で）'],
  ['overall', '総評'],
  ['strengths', 'よい点'],
  ['major', '主な指摘（大きな修正が必要な点）'],
  ['minor', '細かな指摘（表現・図表・文献など）'],
  ['questions', '著者への質問'],
  ['verdict', '判定（採択／小修正／大修正／不採択 など）'],
];

// 研究デザインごとの観点。[画面に出す文, 日本語の主題（〜が／〜について）, 英語の主題（the …）]
// 指針の名前は目印で、項目は要点をやさしく言い直したもの（指針の本文そのものではない）。判定は必ず指針の原文と論文誌の案内で。
const CHECKS = {
  qual: { name: '質的研究', en: 'qualitative study', guide: 'COREQ', url: 'https://www.equator-network.org/reporting-guidelines/coreq/', items: [
    ['研究者の立場・対象者との関係が書かれている', '研究者の立場と対象者との関係', "the researchers' positionality and their relationship with participants"],
    ['対象者の選び方とその理由', '対象者の選定方法とその理由', 'the sampling strategy and its rationale'],
    ['データ収集の場・方法・時間', 'データ収集の場・方法・所要時間', 'the setting, methods, and duration of data collection'],
    ['データが飽和したかの判断', 'データの飽和に関する判断', 'how data saturation was judged'],
    ['分析の手順が追える', '分析の手順', 'the analytic procedure'],
    ['結果の主張を支える語りの引用がある', '結果を支える語りの引用', 'participant quotations supporting the findings'],
    ['信用性を高める工夫（メンバーチェック等）', '信用性を高めるための手続き', 'the strategies used to enhance trustworthiness'],
  ] },
  scale: { name: '尺度開発', en: 'instrument development study', guide: 'COSMIN', url: 'https://www.cosmin.nl/', items: [
    ['測りたい概念の定義がはっきりしている', '測定する概念の定義', 'the definition of the construct to be measured'],
    ['項目の作り方（文献・聞き取り・専門家）', '項目の作成過程', 'the item generation process'],
    ['内容妥当性の確かめ方', '内容妥当性の検討方法', 'the assessment of content validity'],
    ['対象者と人数が分析に足りている', '対象者数とその根拠', 'the sample size and its justification'],
    ['因子構造の確かめ方', '因子構造の検討方法', 'the examination of the factor structure'],
    ['信頼性（内的整合性・再テスト）', '信頼性の検討', 'the evaluation of reliability'],
    ['妥当性（基準・構成概念）', '妥当性の検討', 'the evaluation of validity'],
    ['使える場面と限界', '尺度の適用範囲と限界', 'the intended use and limitations of the instrument'],
  ] },
  rct: { name: '介入研究', en: 'intervention study', guide: 'CONSORT', url: 'https://www.equator-network.org/reporting-guidelines/consort/', items: [
    ['対象の選び方と除外の基準', '選定基準と除外基準', 'the eligibility criteria'],
    ['割り付けの方法と隠し方', '割り付けの方法とその隠蔽', 'the randomization and allocation concealment procedures'],
    ['介入の中身が再現できるほど具体的', '介入内容の具体的な記述', 'the details of the intervention'],
    ['主な評価項目が事前に決まっている', '主要評価項目の事前の設定', 'the prespecification of the primary outcome'],
    ['脱落とその扱い', '脱落者とその扱い', 'participant attrition and how it was handled'],
    ['効果の大きさと幅（信頼区間）', '効果量と信頼区間', 'effect sizes and confidence intervals'],
    ['害・不利益の報告', '有害事象・不利益の報告', 'the reporting of harms'],
  ] },
  obs: { name: '観察研究・調査', en: 'observational study', guide: 'STROBE', url: 'https://www.equator-network.org/reporting-guidelines/strobe/', items: [
    ['研究の型（横断・縦断など）がはっきり', '研究デザイン', 'the study design'],
    ['対象と募集の方法', '対象者と募集方法', 'the participants and recruitment methods'],
    ['変数の定義と測り方', '変数の定義と測定方法', 'the definition and measurement of variables'],
    ['偏りへの手当て', 'バイアスへの対処', 'the efforts to address potential bias'],
    ['人数の決め方', '対象者数の設定根拠', 'how the sample size was determined'],
    ['交絡の調整', '交絡因子の調整', 'the adjustment for confounding factors'],
    ['結果の一般化の範囲', '結果の一般化可能性', 'the generalizability of the findings'],
  ] },
  review: { name: '文献レビュー', en: 'literature review', guide: 'PRISMA', url: 'https://www.equator-network.org/reporting-guidelines/prisma/', items: [
    ['問いがはっきり', 'レビューの問い', 'the review question'],
    ['検索したデータベースと検索式', '検索したデータベースと検索式', 'the databases searched and the search strategy'],
    ['選んだ・除いた基準と流れ', '採択・除外の基準と選定の流れ', 'the eligibility criteria and the study selection process'],
    ['質の評価の方法', '文献の質の評価方法', 'the quality appraisal methods'],
    ['まとめ方の方法', '統合の方法', 'the methods of synthesis'],
    ['限界と偏り', 'レビューの限界とバイアス', 'the limitations and potential biases of the review'],
  ] },
};
const MARKS = [['o', '◯', 'よい'], ['d', '△', '補足がほしい'], ['x', '×', '大きな修正が要る']];

// ◯・△・× と一言メモから、決まった言い回しで下書きを組み立てる（端末の中だけ。原稿は読まない）
export function buildDraft(type, marks, lang) {
  const c = CHECKS[type];
  const rows = c.items.map(([, ja, en], i) => ({ ja, en, m: marks[`${type}-${i}`]?.m || '', note: (marks[`${type}-${i}`]?.note || '').trim(), loc: (marks[`${type}-${i}`]?.loc || '').trim() })).filter(r => r.m);
  // △と×は、理由（一言メモ）がないと著者が直せない。メモのないものは定型文で埋めず、「未記入」と出す。
  const missing = rows.filter(r => r.m !== 'o' && !r.note).length;
  const counts = `つけた印：◯ ${rows.filter(r => r.m === 'o').length}・△ ${rows.filter(r => r.m === 'd').length}・× ${rows.filter(r => r.m === 'x').length}`;
  const by = k => rows.filter(r => r.m === k);
  const o = by('o'), d = by('d'), x = by('x');
  if (!rows.length) return null;
  if (lang === 'en') {
    const note = r => r.note ? ` [Reviewer's note: ${r.note}]` : '';
    const loc = r => r.loc ? `(${r.loc}) ` : '';
    return {
      missing, counts,
      overall: `This manuscript reports ${/^[aeiou]/i.test(c.en) ? 'an' : 'a'} ${c.en}. [Overall assessment: to be written in the reviewer's own words]`,
      strengths: o.map(r => `${loc(r)}The manuscript clearly describes ${r.en}.${note(r)}`),
      major: x.map(r => r.note ? `${loc(r)}The manuscript does not adequately describe ${r.en}.${note(r)} Please address this point in the revision.` : `${loc(r)}Regarding ${r.en}: [where and why — not yet written]`),
      minor: d.map(r => r.note ? `${loc(r)}The description of ${r.en} would benefit from further detail.${note(r)}` : `${loc(r)}Regarding ${r.en}: [where and why — not yet written]`),
    };
  }
  const note = r => r.note ? `${r.note.replace(/[。．.]$/, '')}。` : '';
  const loc = r => r.loc ? `（${r.loc}）` : '';
  return {
    missing, counts,
    overall: `本論文は${c.name}として報告されている。（全体の見立てを、先生の言葉でここに書きます）`,
    strengths: o.map(r => `${loc(r)}${r.ja}が、適切に記述されている。${note(r)}`),
    major: x.map(r => r.note ? `${loc(r)}${r.ja}について、記述が不十分である。${note(r)}追記または修正をお願いしたい。` : `${loc(r)}${r.ja}について：（どこが・なぜ：未記入）`),
    minor: d.map(r => r.note ? `${loc(r)}${r.ja}について、もう少し説明を加えると、読者に伝わりやすくなる。${note(r)}` : `${loc(r)}${r.ja}について：（どこが・なぜ：未記入）`),
  };
}

// どの型にも、研究に協力した人を守る観点を1つ足す（番号は最後に足すので、前につけた印はずれない）
for (const c of Object.values(CHECKS)) c.items.push(['研究に協力した人への配慮（倫理審査・同意・匿名性）が書かれている', '倫理審査、同意の手続き、匿名性への配慮', "ethical approval, the consent procedure, and the protection of participants' anonymity"]);

// 言い回し帳（分野別）。よく使われる査読の言い回しを、やさしい形にしたもの。特定の本や論文誌からの引用ではない。
const PHRASES = {
  '総評・よい点': [
    ['臨床・地域の実践に役立つ、意義のある問いだと考えます。', 'This study addresses an important question relevant to clinical and community practice.'],
    ['論文は全体としてよく整理されており、読みやすいと感じました。', 'The manuscript is generally well organized and clearly written.'],
    ['本研究の着眼点には独自性があります。', 'The study offers an original perspective on the topic.'],
    ['以下の点を修正することで、論文はさらによくなると考えます。', 'I believe the manuscript would be strengthened by addressing the following points.'],
  ],
  '序論・目的': [
    ['研究の背景から目的までの流れを、もう少し明確に示してください。', 'Please clarify the logical flow from the background to the study aims.'],
    ['先行研究で何が分かっていて、何が分かっていないのかを整理してください。', 'Please clarify what is already known and what gap this study addresses.'],
    ['この用語の定義を本文の早い段階で示すと、読者に伝わりやすくなります。', 'Defining this term early in the manuscript would help readers.'],
    ['研究目的と研究の問いを、一文で明確に述べてください。', 'Please state the study aim and research question clearly in a single sentence.'],
  ],
  '方法': [
    ['対象者の選定基準と人数の根拠を追記してください。', 'Please describe the inclusion criteria and the rationale for the sample size.'],
    ['データ収集の手順を、再現できる程度に詳しく記述してください。', 'Please describe the data collection procedure in sufficient detail to allow replication.'],
    ['分析方法の選択理由を説明してください。', 'Please explain the rationale for the choice of analytic method.'],
    ['使用した尺度の信頼性と妥当性について、情報を追記してください。', 'Please provide information on the reliability and validity of the instruments used.'],
    ['欠損値の扱いについて記述してください。', 'Please describe how missing data were handled.'],
  ],
  '倫理': [
    ['倫理審査の承認と、同意を得た方法を明記してください。', 'Please state the ethics approval and how informed consent was obtained.'],
    ['対象者の匿名性を守るための配慮を追記してください。', 'Please describe the measures taken to protect participant anonymity.'],
    ['利益相反の有無を記載してください。', 'Please declare any conflicts of interest.'],
  ],
  '結果': [
    ['この主張を支える根拠（文献またはデータ）を示してください。', 'Please provide evidence (references or data) to support this claim.'],
    ['表と本文の数値が一致しているか、確認してください。', 'Please check that the values in the tables are consistent with those in the text.'],
    ['結果と解釈を分けて記述してください。', 'Please separate the results from their interpretation.'],
    ['効果量と信頼区間もあわせて示してください。', 'Please report effect sizes and confidence intervals in addition to p-values.'],
  ],
  '考察・結論': [
    ['研究の限界と、結果を一般化できる範囲について考察を加えてください。', 'Please discuss the limitations and the generalizability of the findings.'],
    ['結論が、得られた結果の範囲を超えていないか、確認してください。', 'Please ensure that the conclusions do not go beyond what the data support.'],
    ['先行研究との共通点と相違点を、もう少し具体的に論じてください。', 'Please discuss in more detail how the findings agree or differ from previous studies.'],
    ['実践や今後の研究への示唆を、具体的に述べてください。', 'Please state the implications for practice and future research more specifically.'],
    ['目的・方法・結果・考察のつながりを、もう一度整えてください。', 'Please ensure consistency among the aims, methods, results, and discussion.'],
  ],
  '文献・表現': [
    ['本文の引用と文献リストが対応しているか、確認してください。', 'Please check that all in-text citations correspond to the reference list.'],
    ['より新しい文献を加えることをご検討ください。', 'Please consider adding more recent references.'],
    ['用語の使い方を、論文全体で統一してください。', 'Please use terminology consistently throughout the manuscript.'],
    ['図表のタイトルと注を、図表だけで内容が分かるように整えてください。', 'Please revise the table and figure titles and notes so that each can be understood on its own.'],
    ['英文の校正を受けることをお勧めします。', 'I recommend that the manuscript be edited for English language.'],
  ],
};

export async function renderReview(root) {
  window.__TOMORI_ROOM = 'review';
  const memo = await getKV('reviewMemo', {});
  const mine = await getKV('myPhrases', []);
  // 預かっている査読ごとに、メモと印を分けて置く。いま開いている1本が reviewMemo／reviewMarks、ほかは reviewStash にしまう。
  // （置き場の名前はすべて review で始める。review で始まるものは、外へ出す控えに入れない決まり）
  const list = await getKV('reviewList', []);
  { let ch = false; for (const r of list) if (!r.id) { r.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); ch = true; } if (ch) await setKV('reviewList', list); }
  const curId = await getKV('reviewCur', null);
  const cur = list.find(r => r.id === curId) || null;
  const q = s => root.querySelector(s);
  root.innerHTML = `
    <div class="review-room">
      <div class="lock-banner">🔒 この部屋で書いたものは、<b>AIにも、インターネットにも一切渡しません</b>。端末の中だけで動き、ドライブへ送る控えにも入れません。</div>
      <details class="card why-noai"><summary><b>なぜAIを使わないの？（根拠と、できること・できないこと）</b></summary>
        <p class="why-short">査読で預かる原稿は、著者の秘密だからです。多くの論文誌が、査読者が原稿をAIに入れることを禁じています。採否の判断も、査読者が自分で行い、責任を持つものとされています。だからこの部屋では、先生がつけた印とメモだけを使い、原稿は読みません。</p>
        <p>査読で預かった原稿は、著者の秘密です。論文誌の多くは、査読者が原稿やその一部を生成AIに入れることを禁じています。たとえば大手出版社のElsevierは、原稿をAIに入れると著者の秘密や権利を損なうおそれがあり、個人情報の決まりにもふれうる、としています。査読の判断そのものも、査読者が自分で行い、責任を持つものとされています（<a href="https://www.elsevier.com/about/policies-and-standards/the-use-of-generative-ai-and-ai-assisted-technologies-in-the-review-process" target="_blank" rel="noopener">Elsevierの方針</a>）。決まりは論文誌ごとにちがうので、依頼のたびに、その論文誌の案内も確かめてください。</p>
        <p><b>この部屋でできること（AIを使わず、端末の中だけ）</b>：◯・△・×と一言メモから報告書の下書きを組み立てる／分野別の言い回し帳（日本語・英語）／締め切りの一覧／メモを報告書の形に並べる。</p>
        <p><b>しないこと</b>：原稿や査読メモをAIやインターネットに送ること。原稿をこのアプリに入れることもしません（下書きは、先生がつけた印とメモだけで作ります）。</p>
      </details>
      <details class="card rv-tool" open><summary><b>📅 預かっている査読と締め切り</b></summary><div id="rv-list"></div><div id="rv-shelf"></div>
        <div class="row"><input id="rl-t" placeholder="呼び名（例：○○誌 1回目）">${dateField('rl-d')}<button id="rl-add" type="button" class="small">足す</button></div></details>
      <details class="card rv-tool" open><summary><b>🧩 チェックで組み立てる下書き</b></summary>
        <p class="note">原稿を読みながら、観点ごとに ◯（よい）・△（補足がほしい）・×（大きな修正が要る）を選び、気づいたことを一言メモします。「下書きを組み立てる」を押すと、決まった言い回しで「総評 → よい点 → 主な指摘 → 細かな指摘」が並びます。AIは使いません。</p>
        <div class="row"><select id="rv-type">${Object.entries(CHECKS).map(([k, c]) => `<option value="${k}">${c.name}（${c.guide} などが目印）</option>`).join('')}</select><a id="rv-guide" target="_blank" rel="noopener" class="small"></a></div>
        <ul class="rv-checks rv-marks" id="rv-checks"></ul>
        <div class="row"><button type="button" class="primary" id="rv-build-ja">下書きを組み立てる（日本語）</button><button type="button" id="rv-build-en">英語で組み立てる</button><button type="button" class="ghost small" id="rv-marks-clear">印を全部はずす</button></div>
        <div id="rv-draft" hidden><pre class="report" id="rv-draft-out"></pre>
          <p class="note">これは決まった言い回しを並べただけの下書きです。判断と言葉は、ご自身で直して仕上げてください。<span id="rv-draft-en-note"></span></p>
          <div class="row"><button type="button" class="primary" id="rv-draft-put">この下書きを、下のメモ欄に入れる</button><button type="button" id="rv-draft-copy">コピー</button></div></div>
        <p class="note">観点は、報告の指針やチェックリスト（COREQ・COSMIN・CONSORT・STROBE・PRISMA。研究の型にぴったり合わないものもあります）を目印に、要点をやさしく言い直したものです。指針そのものではありません。正確な項目は、上のリンクの原文と、論文誌の案内で確かめてください。</p>
      </details>
      <details class="card rv-tool"><summary><b>💬 言い回し帳（分野別・日本語と英語）</b></summary>
        <p class="note">押すと、最後にさわった欄の末尾に入ります。よく使われる査読の言い回しを、やさしい形にしたものです（特定の本や論文誌からの引用ではありません）。</p>
        <div class="row ph-tabs">${[...Object.keys(PHRASES), '自分の言い回し'].map((k, i) => `<button type="button" class="tab ${i ? '' : 'on'}" data-pc="${k}">${k}</button>`).join('')}</div>
        <div class="phrases" id="rv-phrases"></div>
        <div class="row" id="ph-add" hidden><input id="ph-new" placeholder="よく使う言い回しを足す（端末の中だけに置きます）"><button type="button" class="small" id="ph-new-add">足す</button></div></details>
      <h3 class="rv-memo-head" id="rv-memo-head">✍ 査読メモ${cur ? `：${esc(cur.title)} <small class="note">締め切り ${jpDate(cur.due)}</small>` : ''}</h3>
      ${list.length > (cur ? 1 : 0) ? `<p class="note">${cur ? 'ほかの査読のメモは、上の一覧の「メモを開く」で切りかえられます（いまのメモは、そのまましまわれます）。' : 'このメモは、まだ上の一覧のどの査読ともつながっていません。一覧の「メモを開く」を押すと、査読ごとにメモを分けて持てます。'}</p>` : ''}
      <label>原稿の呼び名（例：○○誌 2026-12 依頼分）<input id="rv-title" value="${esc(memo.title || '')}"></label>
      ${FIELDS.map(([k, label]) => `<label>${label}<textarea id="rv-${k}" rows="${k === 'verdict' ? 2 : k === 'overall' ? 3 : 4}">${esc(memo[k] || '')}</textarea></label>`).join('')}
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
    const m = { title: q('#rv-title').value };
    for (const [k] of FIELDS) m[k] = q(`#rv-${k}`).value;
    await setKV('reviewMemo', m);
    return m;
  };
  root.querySelectorAll('.review-room > label textarea, #rv-title').forEach(el => el.addEventListener('input', save));
  let last = q('#rv-major');
  root.querySelectorAll('.review-room > label textarea').forEach(t => t.addEventListener('focus', () => last = t));
  const append = async (t, text) => { t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + text; await save(); };

  // ---- 言い回し帳 ----
  let cat = Object.keys(PHRASES)[0];
  const drawPhrases = () => {
    const isMine = cat === '自分の言い回し';
    q('#ph-add').hidden = !isMine;
    q('#rv-phrases').innerHTML = isMine
      ? (mine.length ? mine.map((t, i) => `<div class="phrase mine"><button type="button" class="ghost small" data-my="${i}">${esc(t)}</button><button type="button" class="ghost small" data-my-rm="${i}">外す</button></div>`).join('') : '<p class="note">まだありません。下の欄から足せます。</p>')
      : PHRASES[cat].map(([ja, en], i) => `<div class="phrase two"><button type="button" class="ghost small" data-ph="${i}" data-l="0">${ja}</button><button type="button" class="ghost small en" data-ph="${i}" data-l="1">${en}</button></div>`).join('');
    root.querySelectorAll('[data-ph]').forEach(b => b.onclick = () => append(last, PHRASES[cat][b.dataset.ph][b.dataset.l]));
    root.querySelectorAll('[data-my]').forEach(b => b.onclick = () => append(last, mine[b.dataset.my]));
    root.querySelectorAll('[data-my-rm]').forEach(b => b.onclick = async () => { mine.splice(+b.dataset.myRm, 1); await setKV('myPhrases', mine); drawPhrases(); });
  };
  root.querySelectorAll('[data-pc]').forEach(b => b.onclick = () => { cat = b.dataset.pc; root.querySelectorAll('[data-pc]').forEach(x => x.classList.toggle('on', x === b)); drawPhrases(); });
  q('#ph-new-add').onclick = async () => { const t = q('#ph-new').value.trim(); if (!t) return; mine.push(t); await setKV('myPhrases', mine); q('#ph-new').value = ''; drawPhrases(); };
  drawPhrases();

  // ---- チェックで組み立てる下書き ----
  const marks = await getKV('reviewMarks', {});
  const saveMarks = () => setKV('reviewMarks', marks);
  const drawChecks = () => {
    const k = q('#rv-type').value, c = CHECKS[k];
    const g = q('#rv-guide'); g.href = c.url; g.textContent = `${c.guide} の原文を開く`;
    q('#rv-checks').innerHTML = c.items.map(([label], i) => { const id = `${k}-${i}`, v = marks[id] || {}; return `<li><div class="rv-item"><span>${label}</span><span class="rv-mk" role="radiogroup" aria-label="${label}">${MARKS.map(([m, s, t]) => `<button type="button" class="mk mk-${m} ${v.m === m ? 'on' : ''}" data-id="${id}" data-m="${m}" title="${t}" aria-pressed="${v.m === m}">${s}</button>`).join('')}</span></div><div class="rv-note-row"><input class="rv-loc" data-loc="${id}" value="${esc(v.loc || '')}" placeholder="頁・行" aria-label="原稿のどこか（頁・行）"><input class="rv-note" data-note="${id}" value="${esc(v.note || '')}" placeholder="${v.m === 'd' || v.m === 'x' ? 'どこが・なぜ（著者が直せるように、一言）' : '一言メモ（例：選定基準が書かれていない）'}"></div></li>`; }).join('');
    root.querySelectorAll('[data-loc]').forEach(n => n.oninput = () => { (marks[n.dataset.loc] ||= {}).loc = n.value; saveMarks(); });
    root.querySelectorAll('.mk').forEach(b => b.onclick = () => { const id = b.dataset.id; marks[id] ||= {}; marks[id].m = marks[id].m === b.dataset.m ? '' : b.dataset.m; saveMarks(); drawChecks(); });
    root.querySelectorAll('[data-note]').forEach(n => n.oninput = () => { (marks[n.dataset.note] ||= {}).note = n.value; saveMarks(); });
  };
  q('#rv-type').value = await getKV('reviewType', 'qual');
  q('#rv-type').onchange = () => { setKV('reviewType', q('#rv-type').value); q('#rv-draft').hidden = true; drawChecks(); };
  drawChecks();
  let draft = null;
  const build = lang => {
    draft = buildDraft(q('#rv-type').value, marks, lang);
    if (!draft) { sheetAlert('先に、観点に ◯・△・× をつけてください。'); return; }
    const H = lang === 'en' ? ['Overall assessment', 'Strengths', 'Major comments', 'Minor comments'] : ['総評', 'よい点', '主な指摘', '細かな指摘'];
    const list = xs => xs.length ? xs.map((x, i) => `${i + 1}. ${x}`).join('\n') : (lang === 'en' ? '(none)' : '（なし）');
    q('#rv-draft-out').textContent = `■ ${H[0]}\n${draft.overall}\n\n■ ${H[1]}\n${list(draft.strengths)}\n\n■ ${H[2]}\n${list(draft.major)}\n\n■ ${H[3]}\n${list(draft.minor)}`;
    q('#rv-draft-en-note').textContent = `${draft.counts}。${draft.missing ? `△・×のうち、理由のメモがないものが${draft.missing}つあります（「未記入」と出しています。著者が直せるように、どこが・なぜを一言書いてから組み立て直すと、文になります）。` : ''}` + (lang === 'en' ? ' 一言メモは [Reviewer\'s note: …] の中に書いたままの言葉で入っています。英語に直してください。' : '');
    q('#rv-draft').hidden = false;
    import('./owl.js').then(o => o.glow(q('#rv-draft-out'))); // 絵と動きだけ。AIやネットは使わない
  };
  q('#rv-build-ja').onclick = () => build('ja');
  q('#rv-build-en').onclick = () => build('en');
  q('#rv-draft-copy').onclick = () => navigator.clipboard.writeText(q('#rv-draft-out').textContent).catch(() => {});
  q('#rv-draft-put').onclick = async () => {
    if (!draft) return;
    // 二度押しても同じ文が重ならないよう、もう入っている行は足さない
    for (const k of ['overall', 'strengths', 'major', 'minor']) { const t = q(`#rv-${k}`); const have = new Set(t.value.split(/\n/).map(x => x.trim())); const add = (Array.isArray(draft[k]) ? draft[k] : [draft[k]]).filter(x => x && !have.has(x.trim())).join('\n'); if (add) t.value = (t.value.trim() ? t.value.replace(/\s+$/, '') + '\n' : '') + add; }
    await save();
    q('#rv-draft-put').closest('details').open = false; // 道具を畳んで、入った先（メモの欄）を見せる
    q('#rv-memo-head').scrollIntoView({ behavior: 'smooth', block: 'start' });
    import('./owl.js').then(o => { o.glow(q('#rv-overall')); o.flyIn('下のメモ欄に入れました。ご自分の言葉に直して仕上げてください'); });
  };
  q('#rv-marks-clear').onclick = async () => { if (!await sheetConfirm('この型の ◯・△・× と一言メモを、全部はずしますか？', { ok: 'はずす', cancel: 'やめる' })) return; const k = q('#rv-type').value; for (const id of Object.keys(marks)) if (id.startsWith(k + '-')) delete marks[id]; await saveMarks(); q('#rv-draft').hidden = true; drawChecks(); };

  // ---- 締め切りの一覧 ----
  const hasBody = (m, mk) => Object.entries(m || {}).some(([k, v]) => k !== 'title' && String(v || '').trim()) || Object.values(mk || {}).some(v => v.m || v.note);
  const openMemo = async id => {
    const stash = await getKV('reviewStash', {});
    const memoNow = await save(), type = q('#rv-type').value;
    if (cur) stash[cur.id] = { memo: memoNow, marks, type };
    else if (hasBody(memoNow, marks)) {
      // 開こうとしている査読に、もうしまってあるメモがあるときは、上書きしない（どちらも消さずに止める）
      if (hasBody(stash[id]?.memo, stash[id]?.marks)) { sheetAlert('いま下に書いてあるメモは、まだどの査読ともつながっていません。\n開こうとしている査読には、前に書いたメモがしまってあります。\n\n先に、いまのメモを「報告書の形に整える」で保存するか、「このメモを消す」で片づけてから、もう一度開いてください。（どちらのメモも、消していません）'); return; }
      if (!await sheetConfirm('いま下に書いてあるメモと印は、この査読のものですか？\n\n「つなぐ」… この査読のメモとしてつなぎます。\n「やめる」… 何もしません（先に、いまのメモを報告書にして保存するか、消してから開いてください）。', { ok: 'つなぐ', cancel: 'やめる' })) return;
      stash[id] = { memo: memoNow, marks, type };
    }
    const row = list.find(r => r.id === id); if (!row) return;
    const next = stash[id] || { memo: {}, marks: {}, type };
    if (!next.memo.title) next.memo.title = row.title;
    await setKV('reviewStash', stash); await setKV('reviewMemo', next.memo); await setKV('reviewMarks', next.marks); await setKV('reviewType', next.type || type); await setKV('reviewCur', id);
    await renderReview(root); root.querySelector('#rv-memo-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const drawList = () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    q('#rv-list').innerHTML = list.length ? `<ul class="rv-dl">${list.sort((a, b) => a.due.localeCompare(b.due)).map((r, i) => { const d = Math.round((new Date(r.due + 'T00:00') - today) / 864e5); return `<li class="${r.done ? 'done' : d <= 3 ? 'soon' : ''} ${cur && r.id === cur.id ? 'cur' : ''}"><label class="row"><input type="checkbox" data-done="${r.id}" ${r.done ? 'checked' : ''}> ${esc(r.title)}</label><span>${jpDate(r.due)}　${r.done ? '提出済み' : d < 0 ? `${-d}日すぎています` : d === 0 ? '今日まで' : `あと${d}日`}</span>${cur && r.id === cur.id ? '<span class="rv-cur">✍ いま開いています</span>' : `<button type="button" class="small" data-open-memo="${r.id}">メモを開く</button>`}<button type="button" class="ghost small" data-rm="${r.id}">外す</button></li>`; }).join('')}</ul>` : '<p class="note">まだありません。</p>';
    root.querySelectorAll('[data-done]').forEach(c => c.onchange = async () => { list.find(r => r.id === c.dataset.done).done = c.checked; await setKV('reviewList', list); drawList(); });
    root.querySelectorAll('[data-open-memo]').forEach(b => b.onclick = () => openMemo(b.dataset.openMemo));
    // 外す（v1.52）：消さずに「しまった査読」の棚へ。10秒は「元に戻す」が出る。棚では30日とっておき、消える3日前から知らせる。
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      const id = b.dataset.rm, stash = await getKV('reviewStash', {}), isCur = cur && cur.id === id;
      const row = list.find(r => r.id === id); if (!row) return;
      const keep = isCur ? { memo: await save(), marks, type: q('#rv-type').value } : stash[id] || null;
      const shelf = await getKV('reviewShelf', []);
      shelf.push({ row, stash: keep, at: new Date().toISOString() });
      list.splice(list.indexOf(row), 1); delete stash[id];
      await setKV('reviewShelf', shelf); await setKV('reviewList', list); await setKV('reviewStash', stash);
      if (isCur) { await setKV('reviewCur', null); await setKV('reviewMemo', {}); await setKV('reviewMarks', {}); }
      undoToast(`「${row.title}」をしまいました（メモと印も一緒に、30日とっておきます）`, () => restore(id));
      if (isCur) return renderReview(root);
      drawList();
    });
    drawShelf();
  };
  const restore = async id => {
    const shelf = await getKV('reviewShelf', []), i = shelf.findIndex(x => x.row.id === id); if (i < 0) return;
    const [x] = shelf.splice(i, 1), stash = await getKV('reviewStash', {});
    list.push(x.row); if (x.stash) stash[id] = x.stash;
    await setKV('reviewShelf', shelf); await setKV('reviewList', list); await setKV('reviewStash', stash);
    drawList(); import('./feel.js').then(f => f.feel('undo'));
    import('./owl.js').then(o => { o.flyIn('一覧に戻しました。メモと印も、そのままです'); o.glow(root.querySelector(`[data-rm="${id}"]`)?.closest('li')); });
  };
  const daysLeft = x => SHELF_DAYS - Math.floor((Date.now() - new Date(x.at)) / 864e5);
  const drawShelf = async () => {
    let shelf = await getKV('reviewShelf', []);
    const gone = shelf.filter(x => daysLeft(x) <= 0);
    if (gone.length) { shelf = shelf.filter(x => daysLeft(x) > 0); await setKV('reviewShelf', shelf); }
    const box = q('#rv-shelf'); if (!box) return;
    const soon = shelf.filter(x => daysLeft(x) <= SHELF_WARN);
    box.innerHTML = shelf.length ? `${soon.length ? `<p class="rv-shelf-warn">しまった査読のうち ${soon.length}件が、${Math.min(...soon.map(daysLeft))}日以内に消えます。残したいものは「戻す」を押してください。</p>` : ''}
      <details class="rv-shelf" open><summary>しまった査読（${shelf.length}件・30日とっておきます）・「戻す」で一覧に戻ります</summary><ul>${shelf.map(x => `<li class="${daysLeft(x) <= SHELF_WARN ? 'soon' : ''}"><span>${esc(x.row.title)}<small>${jpDate(x.at.slice(0, 10))}にしまった・あと${daysLeft(x)}日で消えます</small></span><button type="button" class="small" data-back="${x.row.id}">戻す</button><button type="button" class="ghost small" data-del="${x.row.id}">いま消す</button></li>`).join('')}</ul></details>` : '';
    box.querySelectorAll('[data-back]').forEach(b => b.onclick = () => restore(b.dataset.back));
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const sh = await getKV('reviewShelf', []), x = sh.find(y => y.row.id === b.dataset.del); if (!x) return;
      if (!await sheetConfirm(`「${x.row.title}」と、そのメモ・印を消します。棚からも消えるので、ここからは戻せません。\n（端末の中の毎日の控えには、しばらく残ります）`, { title: 'しまった査読を消す', ok: '消す', cancel: 'やめる' })) return;
      await setKV('reviewShelf', sh.filter(y => y !== x)); drawShelf();
    });
  };
  drawList();
  wireQuick(root);
  q('#rl-add').onclick = async () => { const t = q('#rl-t').value.trim(), d = q('#rl-d').value; if (!t || !d) return; list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: t, due: d, done: false }); await setKV('reviewList', list); q('#rl-t').value = ''; drawList(); };

  // ---- 報告書の形に整える ----
  q('#rv-make').onclick = async () => {
    const m = await save();
    const text = makeReport(m);
    const out = q('#rv-out');
    out.textContent = text; out.hidden = false;
    import('./owl.js').then(o => o.glow(out)); // 絵と動きだけ。AIやネットは使わない
    q('#rv-actions').hidden = false;
    q('#rv-copy').onclick = () => navigator.clipboard.writeText(text);
    q('#rv-dl').onclick = () => download(`査読報告_${m.title || '無題'}.txt`, text);
  };
  q('#rv-clear').onclick = async () => {
    if (!await sheetConfirm('この査読メモを消しますか？（◯・△・×の印も消します。毎日の控えには残っています）', { ok: '消す', cancel: 'やめる' })) return;
    await setKV('reviewMemo', {}); await setKV('reviewMarks', {}); renderReview(root);
  };
}

// 書かれたメモを並べ直して、箇条書きの形に整えるだけ（文章は変えない）
export function makeReport(m) {
  const bullets = s => (s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).map((x, i) => /^[-・\d]/.test(x) ? x : `${i + 1}. ${x}`).join('\n');
  return [
    `査読報告書${m.title ? `（${m.title}）` : ''}`,
    `作成日：${new Date().toLocaleDateString('ja-JP')}`,
    '',
    ...FIELDS.flatMap(([k, label]) => m[k]?.trim() ? [`■ ${label.replace(/（.*）/, '')}`, ['summary', 'overall', 'verdict'].includes(k) ? m[k].trim() : bullets(m[k]), ''] : []),
  ].join('\n').trim() + '\n';
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 10秒だけ出る「元に戻す」（押さなければ、そのまま棚にしまったまま）
function undoToast(msg, onUndo) {
  document.querySelectorAll('.undo-toast').forEach(x => x.remove());
  const t = document.createElement('div');
  t.className = 'undo-toast'; t.setAttribute('role', 'status');
  t.innerHTML = '<span></span><button type="button">元に戻す</button><i class="undo-bar" aria-hidden="true"></i>';
  t.querySelector('span').textContent = msg;
  document.body.appendChild(t);
  const end = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); };
  t.querySelector('button').onclick = () => { clearTimeout(timer); end(); onUndo(); };
  requestAnimationFrame(() => t.classList.add('show'));
  const timer = setTimeout(end, 10000);
}
