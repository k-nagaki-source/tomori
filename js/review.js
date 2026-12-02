// 査読の部屋（鍵付き）
// このファイルは AI の呼び出し口（ai.js）を読み込まない。ネットにも一切送らない。
// 先生が書いたメモを、報告書の形に整えて出すだけ。メモは端末の中だけに置く。
import { getKV, setKV } from './store.js';

const FIELDS = [
  ['summary', '論文の概要（ご自身の言葉で）'],
  ['strengths', 'よい点'],
  ['major', '主な指摘（大きな修正が必要な点）'],
  ['minor', '細かな指摘（表現・図表・文献など）'],
  ['questions', '著者への質問'],
  ['verdict', '判定（採択／小修正／大修正／不採択 など）'],
];

export async function renderReview(root) {
  window.__TOMORI_ROOM = 'review';
  const memo = await getKV('reviewMemo', {});
  root.innerHTML = `
    <div class="review-room">
      <div class="lock-banner">🔒 査読の部屋：ここで書いたものはAIに一切渡しません。インターネットにも送りません。</div>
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
  root.querySelectorAll('input,textarea').forEach(el => el.addEventListener('input', save));
  root.querySelector('#rv-make').onclick = async () => {
    const m = await save();
    const text = makeReport(m);
    const out = root.querySelector('#rv-out');
    out.textContent = text; out.hidden = false;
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
