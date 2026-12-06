// 紙に出す・PDFにする（端末の中で1枚に整えて、印刷の画面を開く。「PDFに保存」を選べばPDFになる）
// 決まりごと：どのページの下にも「先生用・取り扱い注意」。名前は仮名が基本（本名は先生が選んだときだけ・学生本人の名前だけ）。
import { openSheet } from './sheet.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// blocks: [{ h: '見出し', items: ['…'], ordered: true } | { h, text: '…' } | { h, rows: [['左','右'], …] }]
export function printPages({ title, sub = '', blocks = [] }) {
  const body = blocks.filter(b => b && (b.items?.length || b.text || b.rows?.length)).map(b => `<section><h2>${esc(b.h)}</h2>${
    b.items ? `<${b.ordered ? 'ol' : 'ul'}>${b.items.map(x => `<li>${esc(x).replace(/\n/g, '<br>')}</li>`).join('')}</${b.ordered ? 'ol' : 'ul'}>`
    : b.rows ? `<table>${b.rows.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1]).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`
    : `<p>${esc(b.text).replace(/\n/g, '<br>')}</p>`}</section>`).join('');
  const today = new Date(); const d = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`;
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>
@page { size: A4; margin: 20mm 18mm 22mm;
  @bottom-left { content: "先生用・取り扱い注意（Tomori）"; font: 8.5pt sans-serif; color: #665f56; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 8.5pt sans-serif; color: #665f56; } }
body { font-family: "Hiragino Mincho ProN", "Yu Mincho", "YuMincho", serif; color: #2E2B28; line-height: 1.85; font-size: 11pt; margin: 0; }
header { border-bottom: 1.5px solid #7A8B6F; padding-bottom: 4mm; margin-bottom: 6mm; }
h1 { font-size: 15pt; margin: 0 0 1mm; } .sub { color: #665f56; font-size: 9.5pt; margin: 0; }
.keep { float: right; font: 8.5pt sans-serif; color: #9c5718; border: 1px solid #E08A3C; border-radius: 3px; padding: .5mm 2mm; }
h2 { font-size: 11.5pt; margin: 6mm 0 2mm; padding-left: 2.5mm; border-left: 3px solid #7A8B6F; break-after: avoid; }
ol, ul { margin: 0; padding-left: 6mm; } li { margin: .8mm 0; break-inside: avoid; }
table { border-collapse: collapse; width: 100%; } th, td { border-top: .5px solid #d8d0c0; padding: 1.5mm 2mm; vertical-align: top; text-align: left; font-weight: normal; }
th { width: 18%; color: #665f56; font-size: 9.5pt; } section { break-inside: auto; }
.foot { display: none; }
@media screen { body { margin: 16px; } }
</style><header><span class="keep">先生用・取り扱い注意</span><h1>${esc(title)}</h1><p class="sub">${esc(sub)}${sub ? '　' : ''}${d}</p></header>${body || '<p>（入れるものがありません）</p>'}`;
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0'; f.setAttribute('aria-hidden', 'true');
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch {} setTimeout(() => f.remove(), 60000); };
  return html;
}

// 何を入れるか・名前をどうするかを、下からの窓で選んでから出す
// opts: [{ k, label, on }]。make({ picks:Set, realName:boolean }) → { title, sub, blocks }
export function askAndPrint({ title = '印刷・PDFにする', opts = [], make, nameNote = '研究に協力した方・ほかの人の名前は、どちらでも仮名のままです。' }) {
  const html = `<form class="pr-form">
    <fieldset><legend>入れるもの</legend>${opts.map(o => `<label class="row"><input type="checkbox" name="pick" value="${esc(o.k)}" ${o.on ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}</fieldset>
    <fieldset><legend>学生の名前</legend><label class="row"><input type="radio" name="nm" value="alias" checked> 仮名のまま（おすすめ。紙が人の目にふれても安心）</label><label class="row"><input type="radio" name="nm" value="real"> 学生本人の名前を出す</label><p class="note">${esc(nameNote)}</p></fieldset>
    <p class="note">どのページの下にも「先生用・取り扱い注意」と入ります。印刷の画面で「PDFに保存」を選ぶとPDFになります。Wordで保存すると、あとから書き足せます（端末の中で作るだけで、どこにも送りません）。</p>
    <div class="sheet-btns"><button type="button" class="ghost" data-x>やめる</button><button type="button" data-word>📄 Word（.docx）で保存</button><button type="submit" class="primary">印刷の画面をひらく</button></div></form>`;
  const s = openSheet({ title, html, label: title });
  const fm = s.body.querySelector('form');
  s.body.querySelector('[data-x]').onclick = s.close;
  const build = () => make({ picks: new Set([...fm.querySelectorAll('[name=pick]:checked')].map(x => x.value)), realName: fm.querySelector('[name=nm]:checked').value === 'real' });
  fm.onsubmit = async e => {
    e.preventDefault();
    const doc = await build();
    s.close();
    setTimeout(() => printPages(doc), 250);
  };
  s.body.querySelector('[data-word]').onclick = async () => {
    const doc = await build();
    const { saveDocx } = await import('./docx.js');
    const name = saveDocx(doc);
    s.close();
    import('./owl.js').then(o => o.flyIn(`「${name}」を保存しました（ダウンロードの中にあります）`));
  };
  return s;
}
