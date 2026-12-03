// 稿をくらべる：前の稿と今の稿を、文ごとに照らして「直した／新しく書いた／なくした」を見せる。
// すべて端末の中で計算する。AIもネットも使わない。くらべるのは、名前を伏せたままの文（画面に出すときだけ本名に戻す）。
// ねらいは、直しの「採点」ではなく、学生がどこに手を入れたかを先生がすぐ見つけて、成長をいっしょに喜べること。
import * as db from './store.js';
import { unmask } from './anon.js';
import { isRefHead } from './check.js';
import { owlSVG, glow } from './owl.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sentences = t => (t || '').split(/\r?\n/).flatMap(l => l.match(/[^。．！？]*[。．！？]+|[^。．！？]+$/g) || []).map(x => x.trim()).filter(Boolean);
const key = s => s.normalize('NFKC').replace(/[\s　、，,]/g, '');
const G = new Map();
const grams = s => { let g = G.get(s); if (g) return g; const k = key(s); g = new Set(); for (let i = 0; i + 2 <= k.length; i++) g.add(k.slice(i, i + 2)); if (G.size > 20000) G.clear(); G.set(s, g); return g; };
const similar = (a, b) => { const A = grams(a), B = grams(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return (2 * n) / (A.size + B.size); };

// 文の並びをくらべる（共通する文の、いちばん長い並びを見つける）
function lcs(a, b) {
  const n = a.length, m = b.length, w = m + 1;
  const t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const keepA = new Array(n).fill(false), keepB = new Array(m).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { keepA[i] = keepB[j] = true; i++; j++; } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++; }
  return { keepA, keepB };
}

// 前の稿と今の稿をくらべる。戻り値：今の稿の章ごとの文（same／changed（前の文つき）／added）と、なくした文
export function diffPapers(prev, cur) {
  const body = p => p.chapters.filter(c => !isRefHead(c.title));
  const A = body(prev).flatMap(c => sentences(c.text).map(s => ({ s, ch: c.title })));
  const B = body(cur).flatMap(c => sentences(c.text).map(s => ({ s, ch: c.title, no: c.no })));
  const big = A.length * B.length > 6e6; // とても長い論文どうしは、計算を軽くする
  const { keepA, keepB } = big ? (() => { const set = new Set(A.map(x => key(x.s))); const setB = new Set(B.map(x => key(x.s))); return { keepA: A.map(x => setB.has(key(x.s))), keepB: B.map(x => set.has(key(x.s))) }; })() : lcs(A.map(x => key(x.s)), B.map(x => key(x.s)));
  const gone = A.filter((_, i) => !keepA[i]).map(x => ({ ...x, used: false }));
  const out = B.map((x, j) => {
    if (keepB[j]) return { ...x, kind: 'same' };
    // なくした文の中に、よく似た文があれば「直した」とみなす
    let best = null, bs = 0;
    // 同じ章の中なら、少し似ているだけでも「書き直した」と見る。章がちがうときは、よく似ている場合だけ。
    for (const g of gone) { if (g.used) continue; const sc = similar(g.s, x.s) + (g.ch === x.ch ? 0.25 : 0); if (sc > bs) { bs = sc; best = g; } }
    if (best && bs >= 0.5) { best.used = true; return { ...x, kind: 'changed', before: best.s }; }
    return { ...x, kind: 'added' };
  });
  const removed = gone.filter(g => !g.used);
  const count = k => out.filter(x => x.kind === k).length;
  return { out, removed, changed: count('changed'), added: count('added'), same: count('same'), gone: removed.length, big };
}

export async function renderCompare(view, id) {
  window.__TOMORI_ROOM = 'compare';
  const cur = await db.get('papers', id);
  if (!cur) { location.hash = '#desk'; return; }
  const book = await db.getKV('nameBook', { entries: [] });
  const show = t => unmask(t || '', book);
  const named = /未登録/.test(cur.alias || '') ? false : true; // 書いた人が未登録の論文どうしは、同じ人とみなさない
  const others = (await db.all('papers')).filter(p => named && p.id !== cur.id && p.alias === cur.alias).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const older = others.filter(p => (p.createdAt || '') <= (cur.createdAt || ''));
  let prev = others.find(p => p.id === cur.prevId) || older[0] || others[0] || null;

  const draw = async () => {
    if (!prev) {
      view.innerHTML = `<section class="narrow compare"><a href="#paper/${cur.id}" class="back">← 論文の部屋</a><h2>🔁 稿をくらべる</h2>
        <div class="empty">${owlSVG({ size: 64, mood: 'tilt' })}<p>${esc(show(cur.alias))}さんの、くらべる相手の稿がまだありません。<br>同じ「書いた人」で前の稿を入れておくと、ここで並べて見られます。</p></div></section>`;
      return;
    }
    const d = diffPapers(prev, cur);
    const prevKarte = (await db.karteOf(prev.id)).filter(k => !['クロちゃん', 'トモリ'].includes(k.who) && !/^状態を「|^（読んで最初に感じたこと）/.test(k.what));
    const asks = prevKarte.flatMap(k => [...(k.what || '').split(/\n/), ...(k.next || '').split(/\n/)]).map(x => x.trim()).filter(x => x.length >= 4);
    const byCh = new Map(); for (const x of d.out) { if (!byCh.has(x.no)) byCh.set(x.no, { title: x.ch, items: [] }); byCh.get(x.no).items.push(x); }
    const touched = d.changed + d.added;
    const head = touched ? `前の稿から、<b>${touched}か所</b>に手が入っています。${d.changed ? `直したところ ${d.changed}・` : ''}${d.added ? `新しく書いたところ ${d.added}` : ''}${d.gone ? `・今の稿にない文 ${d.gone}` : ''}` : d.gone ? `新しく書いた文はありませんが、前の稿にあった文が <b>${d.gone}</b> なくなっています（下の「今の稿にない文」）。` : '前の稿と、文はほとんど同じです。';
    view.innerHTML = `<section class="compare">
      <a href="#paper/${cur.id}" class="back">← 論文の部屋</a>
      <h2>🔁 稿をくらべる <small>${esc(show(cur.alias))}</small></h2>
      <div class="card cmp-head">${owlSVG({ size: 56, mood: touched ? 'smile' : 'tilt' })}<div><p id="cmp-sum">${head}</p>
        <p class="note">前の稿：${others.length > 1 ? `<select id="cmp-prev">${others.map(p => `<option value="${p.id}" ${p.id === prev.id ? 'selected' : ''}>${esc(show(p.title || '論文'))}（${new Date(p.createdAt).toLocaleDateString('ja-JP')}）</option>`).join('')}</select>` : `${esc(show(prev.title || '論文'))}（${new Date(prev.createdAt).toLocaleDateString('ja-JP')}）`}　→　今の稿：${esc(show(cur.title || '論文'))}（${new Date(cur.createdAt).toLocaleDateString('ja-JP')}）</p>
        <p class="note">文ごとに端末の中でくらべています（AIは使いません）。よく似た文は「直した」、前の稿にない文は「新しく書いた」と見なしています。目安なので、内容がよくなったかどうかは、先生の目で確かめてください。${d.big ? '長い論文なので、並び順は見ずに、同じ文があるかどうかだけでくらべています。' : ''}</p></div></div>
      ${asks.length ? `<div class="card"><h3>前の稿で、先生が伝えたこと</h3><p class="note">直っていたら「✓」を押すと、今の稿のカルテの「前よりできるようになったこと」に書けます。</p>
        <ul class="cmp-asks">${asks.map((a, i) => `<li><span>${esc(show(a))}</span><button type="button" class="small" data-grew="${i}">✓ 直っていた</button></li>`).join('')}</ul></div>` : ''}
      <div class="cmp-legend"><span class="cmp-changed">直した</span><span class="cmp-added">新しく書いた</span><label class="row"><input type="checkbox" id="cmp-only"> 手が入ったところだけ見る</label></div>
      ${[...byCh.values()].map(c => { const n = c.items.filter(x => x.kind !== 'same').length; return `<div class="card cmp-ch ${n ? '' : 'quiet'}"><h3>${esc(c.title)} ${n ? `<small class="cmp-n">${n}か所</small>` : '<small class="note">変わりなし</small>'}</h3>
        <div class="cmp-text">${c.items.map(x => x.kind === 'same' ? `<span class="cmp-same">${esc(show(x.s))}</span>` : x.kind === 'changed' ? `<span class="cmp-changed">${esc(show(x.s))}<small class="cmp-before">前：${esc(show(x.before))}</small></span>` : `<span class="cmp-added"><b class="cmp-plus" aria-label="新しく書いた">＋</b>${esc(show(x.s))}</span>`).join('')}</div></div>`; }).join('')}
      ${d.removed.length ? `<details class="card"><summary><b>今の稿にない文 ${d.removed.length}</b> <small class="note">（前の稿にあった文。削った・まとめた・書きかえた、など）</small></summary><ul class="cmp-gone">${d.removed.map(x => `<li><small class="note">${esc(x.ch)}</small> ${esc(show(x.s))}</li>`).join('')}</ul></details>` : ''}
    </section>`;
    if (touched) glow(view.querySelector('#cmp-sum'));
    const sel = view.querySelector('#cmp-prev');
    if (sel) sel.onchange = async () => { prev = others.find(p => p.id === sel.value); cur.prevId = prev.id; await db.put('papers', cur); draw(); };
    view.querySelector('#cmp-only').onchange = e => view.querySelector('.compare').classList.toggle('only', e.target.checked);
    view.querySelectorAll('[data-grew]').forEach(b => b.onclick = async () => {
      const text = `「${asks[b.dataset.grew]}」に、自分で手を入れて直せました`;
      await db.put('karte', { id: db.uid(), paperId: cur.id, at: new Date().toISOString(), who: 'teacher', what: '', grew: text, share: true, fromCompare: true });
      b.disabled = true; b.textContent = '✓ カルテに書きました'; glow(b.closest('li'));
    });
  };
  if (prev && cur.prevId !== prev.id) { cur.prevId = prev.id; await db.put('papers', cur); }
  await draw();
}
