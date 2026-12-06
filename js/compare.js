// 稿をくらべる：前の稿と今の稿を、文ごとに照らして「直した／新しく書いた／今の稿にない」を見せる。
// すべて端末の中で計算する。AIもネットも使わない。くらべるのは、名前を伏せたままの文（画面に出すときだけ本名に戻す）。
// ねらいは、直しの「採点」ではなく、学生がどこに手を入れたかを先生がすぐ見つけて、育ちをいっしょに喜べること。
// 削ること（言いすぎや、出典のない数字を自分で消す）も、直しのうちとして見せる。
import * as db from './store.js';
import { unmask, mask } from './anon.js';
import { isRefHead } from './check.js';
import { extractRefs, numberClaims } from './factcheck.js';
import { owlSVG, glow, flyIn } from './owl.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sentences = t => (t || '').split(/\r?\n/).flatMap(l => l.match(/[^。．！？]*[。．！？]+|[^。．！？]+$/g) || []).map(x => x.trim()).filter(Boolean);
const key = s => s.normalize('NFKC').replace(/[\s　、，,]/g, '');
const G = new Map();
const grams = s => { let g = G.get(s); if (g) return g; const k = key(s); g = new Set(); for (let i = 0; i + 2 <= k.length; i++) g.add(k.slice(i, i + 2)); if (G.size > 20000) G.clear(); G.set(s, g); return g; };
const similar = (a, b) => { const A = grams(a), B = grams(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return (2 * n) / (A.size + B.size); };
// 文献の行をくらべるための形（空白・記号・ダッシュのちがいをならす）
export const refKey = s => (s || '').normalize('NFKC').replace(/[\s　.,，．、。:：;；()（）\[\]［］\-–—‐−]/g, '').toLowerCase();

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

// 前の稿と今の稿をくらべる。表紙（冒頭）と文献リストは、文のくらべからは外す（文献は別に見る）。
export function diffPapers(prev, cur) {
  const body = p => p.chapters.filter(c => !isRefHead(c.title) && c.title !== '冒頭');
  const A = body(prev).flatMap(c => sentences(c.text).map(s => ({ s, ch: c.title })));
  const B = body(cur).flatMap(c => sentences(c.text).map(s => ({ s, ch: c.title, no: c.no })));
  const big = A.length * B.length > 6e6; // とても長い論文どうしは、計算を軽くする
  const { keepA, keepB } = big ? (() => { const set = new Set(A.map(x => key(x.s))); const setB = new Set(B.map(x => key(x.s))); return { keepA: A.map(x => setB.has(key(x.s))), keepB: B.map(x => set.has(key(x.s))) }; })() : lcs(A.map(x => key(x.s)), B.map(x => key(x.s)));
  const gone = A.filter((_, i) => !keepA[i]).map(x => ({ ...x, used: false }));
  const out = B.map((x, j) => {
    if (keepB[j]) return { ...x, kind: 'same' };
    let best = null, bs = 0;
    // 同じ章の中なら、少し似ているだけでも「書き直した」と見る。章がちがうときは、よく似ている場合だけ。
    for (const g of gone) { if (g.used) continue; const sc = similar(g.s, x.s) + (g.ch === x.ch ? 0.25 : 0); if (sc > bs) { bs = sc; best = g; } }
    if (best && bs >= 0.5) { best.used = true; return { ...x, kind: 'changed', before: best.s }; }
    return { ...x, kind: 'added' };
  });
  const removed = gone.filter(g => !g.used);
  const count = k => out.filter(x => x.kind === k).length;
  // 文献リスト：増えた／減った／書き方が変わった
  const ra = extractRefs(prev.chapters), rb = extractRefs(cur.chapters);
  const ka = new Map(ra.map(r => [refKey(r), r])), kb = new Map(rb.map(r => [refKey(r), r]));
  const refAdded = [], refGone = [], refChanged = [];
  const goneRefs = ra.filter(r => !kb.has(refKey(r))).map(r => ({ r, used: false }));
  for (const r of rb) { if (ka.has(refKey(r))) continue; const m = goneRefs.filter(g => !g.used).map(g => [g, similar(g.r, r)]).sort((x, y) => y[1] - x[1])[0]; if (m && m[1] >= 0.7) { m[0].used = true; refChanged.push({ before: m[0].r, after: r }); } else refAdded.push(r); }
  for (const g of goneRefs) if (!g.used) refGone.push(g.r);
  // 前の稿で「出典を確かめたい数字」だった文は、今どうなったか
  const nowText = cur.chapters.map(c => c.text).join('\n'), nowNums = new Set(numberClaims(cur.chapters).map(n => key(n.text)));
  const nums = numberClaims(prev.chapters).map(n => { const k = key(n.text); const still = key(nowText).includes(k); return { text: n.text, state: nowNums.has(k) ? 'same' : still ? 'cited' : (out.find(o => o.kind === 'changed' && key(o.before) === k) ? 'rewritten' : 'gone'), now: out.find(o => o.kind === 'changed' && key(o.before) === k)?.s }; });
  return { out, removed, changed: count('changed'), added: count('added'), same: count('same'), gone: removed.length, big, refAdded, refGone, refChanged, nums };
}

export async function renderCompare(view, id) {
  window.__TOMORI_ROOM = 'compare';
  const cur = await db.get('papers', id);
  if (!cur) { location.hash = '#desk'; return; }
  const book = await db.getKV('nameBook', { entries: [] });
  const show = t => unmask(t || '', book);
  const named = !/未登録/.test(cur.alias || ''); // 書いた人が未登録の論文どうしは、同じ人とみなさない
  const others = (await db.all('papers')).filter(p => named && p.id !== cur.id && p.alias === cur.alias).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const older = others.filter(p => (p.createdAt || '') <= (cur.createdAt || ''));
  let prev = others.find(p => p.id === cur.prevId) || older[0] || others[0] || null;

  const draw = async () => {
    if (!prev) {
      view.innerHTML = `<section class="narrow compare"><a href="#paper/${cur.id}" class="back">← 論文の部屋</a><h2>🔁 稿をくらべる</h2>
        <div class="empty">${owlSVG({ size: 64, mood: 'tilt' })}<p>${esc(show(cur.alias))}さんの、くらべる相手の稿がまだありません。<br>同じ「書いた人」で前の稿を入れておくと、ここで並べて見られます。</p></div></section>`;
      return;
    }
    view.innerHTML = `<section class="narrow compare"><p class="note" role="status">くらべています…（長い論文は、少し時間がかかります）</p></section>`;
    await new Promise(r => setTimeout(r, 30)); // 「くらべています」を先に見せる
    const d = diffPapers(prev, cur);
    const prevKarte = (await db.karteOf(prev.id)).filter(k => !['クロちゃん', 'トモリ'].includes(k.who) && !/^状態を「|^（読んで最初に感じたこと）/.test(k.what || ''));
    const lines = (t) => (t || '').split(/\n/).map(x => x.trim()).filter(x => x.length >= 4);
    const asks = prevKarte.flatMap(k => [...lines(k.what).map(t => ({ t, kind: 'what' })), ...lines(k.ask).map(t => ({ t, kind: 'ask' })), ...lines(k.next).map(t => ({ t, kind: 'next' }))]);
    const byCh = new Map(); for (const x of d.out) { if (!byCh.has(x.no)) byCh.set(x.no, { title: x.ch, items: [] }); byCh.get(x.no).items.push(x); }
    const touched = d.changed + d.added + d.gone;
    const head = touched ? `前の稿から、<b>${touched}か所</b>に手が入っています。` : '前の稿と、文はほとんど同じです。';
    const numLabel = { same: 'そのまま', cited: '文は残り、出典がついたようです', rewritten: '書き直されています', gone: '今の稿にはありません（削った）' };
    const writeBox = (i, kind, def) => `<div class="cmp-write" data-w="${kind}-${i}" hidden><textarea rows="2">${esc(def)}</textarea><div class="row end"><button type="button" class="ghost small" data-wx>やめる</button><button type="button" class="primary small" data-ws="${kind}">${kind === 'ask' ? 'カルテの「問い」に入れる' : 'カルテの「できるようになったこと」に書く'}</button></div></div>`;
    view.innerHTML = `<section class="compare only">
      <h2>🔁 稿をくらべる <small>${esc(show(cur.alias))}</small></h2>
      <div class="card cmp-head">${owlSVG({ size: 56, mood: touched ? 'smile' : 'tilt' })}<div><p id="cmp-sum">${head}</p>
        ${touched ? `<div class="cmp-chips">${d.changed ? `<span class="cmp-chip"><b>${d.changed}</b>書き直した</span>` : ''}${d.added ? `<span class="cmp-chip"><b>${d.added}</b>新しく書いた</span>` : ''}${d.gone ? `<span class="cmp-chip"><b>${d.gone}</b>削った・まとめた</span>` : ''}</div>` : ''}
        <p class="small row"><button type="button" class="ghost small" id="cmp-print">🖨 印刷・PDF</button></p>
        <p class="small"><a href="#room/growth">📈 成長ノートで、稿ごとの変化を図で見る</a></p>
        <p class="note">前の稿：${others.length > 1 ? `<select id="cmp-prev">${others.map(p => `<option value="${p.id}" ${p.id === prev.id ? 'selected' : ''}>${esc(show(p.title || '論文'))}（${new Date(p.createdAt).toLocaleDateString('ja-JP')}）</option>`).join('')}</select>` : `${esc(show(prev.title || '論文'))}（${new Date(prev.createdAt).toLocaleDateString('ja-JP')}）`}　→　今の稿：${esc(show(cur.title || '論文'))}（${new Date(cur.createdAt).toLocaleDateString('ja-JP')}）</p>
        <details class="cmp-how"><summary class="small">くらべ方について</summary><p class="note">文ごとに端末の中でくらべています（AIは使いません）。よく似た文は「書き直した」、前の稿にない文は「新しく書いた」と見なしています。目安なので、内容がよくなったかどうかは、先生の目で確かめてください。表紙と文献リストは、文のくらべからは外しています。${d.big ? '長い論文なので、並び順は見ずに、同じ文があるかどうかだけでくらべています。' : ''}</p></details></div></div>
      ${asks.length ? `<details class="card cmp-asks-card" open><summary><b>前の稿で、先生が伝えたこと（${asks.length}）</b></summary><p class="note">下の色のついた文と見くらべて、手が入っていたら、先生の言葉で書きとめられます。まだのところは、次の面談で聞く問いにできます。</p>
        <ul class="cmp-asks${asks.length > 4 ? ' clip' : ''}">${asks.map((a, i) => `<li><div class="cmp-ask-row"><span>${a.kind === 'next' ? '<small class="note">次にやること：</small>' : a.kind === 'ask' ? '<small class="note">問い：</small>' : ''}${esc(show(a.t))}</span><span class="row"><button type="button" class="small" data-open="grew-${i}">✓ 手が入っていた</button><button type="button" class="ghost small" data-open="ask-${i}">途中 → 次に聞く</button></span></div>
          ${writeBox(i, 'grew', a.kind === 'next' ? `「${show(a.t)}」に、取り組めていました。` : `「${show(a.t)}」に、自分で手を入れていました。`)}${writeBox(i, 'ask', `前に話した「${show(a.t).slice(0, 30)}」は、その後どう考えましたか。`)}</li>`).join('')}</ul>${asks.length > 4 ? `<button type="button" class="ghost small cmp-more" data-unclip>ほか ${asks.length - 4} 件を見る</button>` : ''}</details>` : ''}
      ${d.removed.length ? `<details class="card cmp-gone-card" ${d.removed.length <= 8 ? 'open' : ''}><summary><b>削った・まとめた文 ${d.removed.length}</b> <small class="note">（前の稿にあって、今の稿にない文。削るのも、直しのうちです）</small></summary><ul class="cmp-gone">${d.removed.map((x, i) => `<li><div class="cmp-ask-row"><span><small class="note">${esc(x.ch)}</small> <span class="cmp-removed">${esc(show(x.s))}</span></span><button type="button" class="ghost small" data-open="cut-${i}">自分で削れた</button></div>${writeBox(i, 'cut', `「${show(x.s).slice(0, 40)}${x.s.length > 40 ? '…' : ''}」を、自分で見直して削っていました。`)}</li>`).join('')}</ul></details>` : ''}
      ${d.nums.length ? `<div class="card"><h3>前の稿で「出典を確かめたい数字」だった文</h3><ul class="cmp-nums">${d.nums.map(n => `<li><span class="fc-st ${n.state === 'same' ? 'unk' : 'has'}">${numLabel[n.state]}</span> ${esc(show(n.text)).slice(0, 80)}${n.now ? `<br><small class="note">今：${esc(show(n.now)).slice(0, 90)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${d.refAdded.length + d.refGone.length + d.refChanged.length ? `<details class="card" open><summary><b>文献リスト</b> <small class="note">増えた ${d.refAdded.length}・減った ${d.refGone.length}・書き方が変わった ${d.refChanged.length}</small></summary>
        <ul class="cmp-refs">${d.refAdded.map(r => `<li><span class="cmp-added"><b class="cmp-plus">＋</b>${esc(show(r))}</span></li>`).join('')}${d.refChanged.map(x => `<li><span class="cmp-changed">${esc(show(x.after))}<small class="cmp-before">前：${esc(show(x.before))}</small></span></li>`).join('')}${d.refGone.map(r => `<li><span class="cmp-removed">${esc(show(r))}</span> <small class="note">（今の稿にない）</small></li>`).join('')}</ul></details>` : ''}
      <div class="cmp-legend"><span class="cmp-changed">書き直した</span><span class="cmp-added"><b class="cmp-plus">＋</b>新しく書いた</span><label class="row"><input type="checkbox" id="cmp-only" checked> 手が入ったところだけ見る（外すと全文）</label></div>
      ${[...byCh.values()].map(c => { const n = c.items.filter(x => x.kind !== 'same').length; return `<div class="card cmp-ch ${n ? '' : 'quiet'}"><h3>${esc(c.title)} ${n ? `<small class="cmp-n">${n}か所</small>` : '<small class="note">同じ</small>'}</h3>
        <div class="cmp-text">${c.items.map(x => x.kind === 'same' ? `<span class="cmp-same">${esc(show(x.s))}</span>` : x.kind === 'changed' ? `<span class="cmp-changed">${esc(show(x.s))}<small class="cmp-before">前：${esc(show(x.before))}</small></span>` : `<span class="cmp-added"><b class="cmp-plus" aria-label="新しく書いた">＋</b>${esc(show(x.s))}</span>`).join('')}</div></div>`; }).join('')}
    </section>`;
    if (touched) glow(view.querySelector('#cmp-sum'));
    const sel = view.querySelector('#cmp-prev');
    if (sel) sel.onchange = async () => { prev = others.find(p => p.id === sel.value); cur.prevId = prev.id; await db.put('papers', cur); draw(); };
    view.querySelector('[data-unclip]')?.addEventListener('click', e => { view.querySelector('.cmp-asks').classList.remove('clip'); e.currentTarget.remove(); });
    view.querySelector('#cmp-print').onclick = async () => {
      const { askAndPrint } = await import('./print.js');
      const me = book.entries.filter(e => e.alias === cur.alias);
      askAndPrint({ title: '稿くらべを印刷・PDFに', opts: [
        { k: 'asks', label: '前の稿で先生が伝えたこと', on: true },
        { k: 'changed', label: '書き直した文（前と今）', on: true },
        { k: 'added', label: '新しく書いた文', on: false },
        { k: 'gone', label: '削った・まとめた文', on: false },
        { k: 'nums', label: '出典を確かめたい数字のその後', on: true }],
        make: async ({ picks, realName }) => {
          const nm = t => realName ? unmask(t || '', { entries: me }) : (t || '');
          const ch = d.out.filter(x => x.kind === 'changed'), ad = d.out.filter(x => x.kind === 'added');
          return { title: `稿くらべ：${nm(cur.alias)}`, sub: `前の稿 ${new Date(prev.createdAt).toLocaleDateString('ja-JP')} → 今の稿 ${new Date(cur.createdAt).toLocaleDateString('ja-JP')}・手が入った ${touched}か所（書き直した ${d.changed}・新しく書いた ${d.added}・削った ${d.gone}）`,
            blocks: [
              picks.has('asks') && { h: '前の稿で、先生が伝えたこと', items: asks.map(a => (a.kind === 'next' ? '次にやること：' : a.kind === 'ask' ? '問い：' : '') + nm(a.t)) },
              picks.has('changed') && { h: `書き直した文（${ch.length}）`, rows: ch.map(x => [x.ch, `今：${nm(x.s)}\n前：${nm(x.before)}`]) },
              picks.has('added') && { h: `新しく書いた文（${ad.length}）`, rows: ad.map(x => [x.ch, nm(x.s)]) },
              picks.has('gone') && { h: `削った・まとめた文（${d.removed.length}）`, rows: d.removed.map(x => [x.ch, nm(x.s)]) },
              picks.has('nums') && { h: '出典を確かめたい数字のその後', rows: d.nums.map(n => [numLabel[n.state], nm(n.text) + (n.now ? `\n今：${nm(n.now)}` : '')]) },
            ] };
        } });
    };
    view.querySelector('#cmp-only').onchange = e => view.querySelector('.compare').classList.toggle('only', e.target.checked);
    // 押すと、先生が直せる欄が開く（決まった文をそのまま書かない）
    view.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const box = view.querySelector(`[data-w="${b.dataset.open}"]`); box.hidden = !box.hidden; if (!box.hidden) box.querySelector('textarea').focus(); });
    view.querySelectorAll('[data-wx]').forEach(b => b.onclick = () => b.closest('.cmp-write').hidden = true);
    view.querySelectorAll('[data-ws]').forEach(b => b.onclick = async () => {
      const box = b.closest('.cmp-write'); const text = box.querySelector('textarea').value.trim(); if (!text) return;
      const m = mask(text, book); // 保存は、名前を伏せた形で
      if (b.dataset.ws === 'ask') {
        const dr = (await db.getKV('kformDraft-' + cur.id, null)) || { what: '', ask: '', good: '', next: '', grew: '' };
        dr.ask = (dr.ask?.trim() ? dr.ask.replace(/\s+$/, '') + '\n' : '') + text; await db.setKV('kformDraft-' + cur.id, dr);
        flyIn('今の稿のカルテの「学生への問い」に入れました（書きかけとして残っています）');
      } else {
        await db.put('karte', { id: db.uid(), paperId: cur.id, at: new Date().toISOString(), who: 'teacher', what: '', grew: m, share: true, fromCompare: true });
        flyIn('カルテの「できるようになったこと」に書きました');
      }
      box.hidden = true; const li = box.closest('li'); li.classList.add('done'); glow(li);
    });
  };
  if (prev && cur.prevId !== prev.id) { cur.prevId = prev.id; await db.put('papers', cur); }
  await draw();
}
