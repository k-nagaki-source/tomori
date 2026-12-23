// 自分の研究（v2.6でできた「研究のつづき」を、v2.7.2で改名）：先生がご自分で書いた言葉を、なくさず、探させず、二度書かせないための3つの手助け。
// ①机の帯：書きかけの科研費の文へ1回で戻り、最後の一文に灯をともす ②問いは一度書けば、科研費・先輩の目・ヒントの3つの部屋へ
// ③申請書の部屋に、これまでの自分の言葉と確かめた文献を並べ、押すと入る（未確認の文献は、確かめるまで入らない）
// ・すべて端末の中だけ。AIもネットも使わない。文を書き足したり、言いかえたりもしない（入るのは先生の言葉そのまま）。
// ・査読の部屋のもの・学生にひもづくメモ・会議のメモは、材料に出さない。
// ・机の帯には中身を出さない（人に見られても、未発表の文が見えないように）。何日ぶりかも数えない。
import * as db from './store.js';
import { mask, unmask } from './anon.js';
import { openSheet } from './sheet.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nameBook = () => db.getKV('nameBook', { entries: [] });
const today = () => new Date().toLocaleDateString('ja-JP');
const day = at => at ? new Date(at).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) : '';
const calm = () => document.documentElement.dataset.fx === 'off' || document.documentElement.dataset.fx === 'quiet' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 置き場 ----------
// KV kenkyu：この端末の続き（pos＝最後に書いた見出し、study＝開いている研究、toi＝届けた問い、saves＝書き直さずに済んだ数、side＝材料の列を出すか）
let chain = Promise.resolve();
const state = () => db.getKV('kenkyu', {});
const update = fn => (chain = chain.catch(() => {}).then(async () => { const s = await state(); fn(s); await db.setKV('kenkyu', s); return s; }));
export const countSave = n => update(s => { const v = s.saves ||= { n: 0, from: new Date().toISOString() }; v.n = Math.max(0, v.n + n); });

// KV kotoba：日付つきの自分の言葉（from：tsuzuki＝トモリの問いへの答え、senpai＝先輩の問いへの答え、other＝もう1台で書いた文）。名前は伏せて置く
const FROM = { tsuzuki: 'トモリの問いへの答え', senpai: '先輩の問いへの答え', other: 'もう1台で書いた文', map: '文献の地図の問いへの答え' };
export async function addKotoba(text, from, ctx = '') {
  const list = await db.getKV('kotoba', []);
  list.unshift({ id: db.uid(), at: new Date().toISOString(), text: mask(text, await nameBook()), from, ...(ctx ? { ctx } : {}) });
  await db.setKV('kotoba', list);
}

// ---------- ② 問いは、一度書けば3つの部屋へ ----------
const ROOM = { kaken: '申請書の部屋', senpai: '厳しい質問をもらう', hint: '研究のヒント' };
const isPractice = kd => (kd.mat?.theme || '').includes('（練習）');
const read = {
  kaken: async () => (await db.getKV('kakenDraft', {})).mat?.question || '',
  senpai: async () => (await db.getKV('senpai', {})).text || '',
  hint: async () => db.getKV('hintSeed', ''),
};
const write = {
  kaken: async (t, bk) => { const d = await db.getKV('kakenDraft', {}); await db.setKV('kakenDraft', { ...d, mat: { ...(d.mat || {}), question: unmask(t, bk) } }); },
  senpai: async t => { const d = await db.getKV('senpai', { last: '' }); await db.setKV('senpai', { ...d, text: t, who: 'self', stage: 'idea' }); },
  hint: async t => db.setKV('hintSeed', t),
};
// 部屋で書きかえた文は、届け直しても上書きしない（前に届けた文のままか、空のときだけ入れる）
export async function deliver(from, value) {
  const bk = await nameBook(), text = mask(value.trim(), bk), sent = { ...((await state()).toi?.sent || {}) }, done = [], kept = []; let wrote = 0;
  for (const r of Object.keys(ROOM)) {
    if (r === from) { sent[r] = text; continue; }
    const cur = mask(String(await read[r]()).trim(), bk);
    if (cur && cur !== text && cur !== sent[r]) { kept.push(r); continue; }
    if (cur !== text) { await write[r](text, bk); wrote++; }
    sent[r] = text; done.push(r);
  }
  await update(s => { s.toi = { text, at: new Date().toISOString(), sent }; });
  if (wrote) await countSave(wrote);
  return { done, kept };
}
// まだ何も書いていない部屋に入ったとき、ほかの部屋の問いを欄に出しておく
export async function arrived() {
  const kd = await db.getKV('kakenDraft', {}); if (isPractice(kd)) return '';
  return (await state()).toi?.text || mask((kd.mat?.question || '').trim(), await nameBook());
}
// 部屋の問いの欄の下に置く、届けるボタン
export function toiBar(field, room, { note = '', store = null } = {}) {
  const box = document.createElement('div'); box.className = 'toi-bar';
  box.innerHTML = `<button type="button" class="ghost small">🕯 この問いを、ほかの部屋にも届ける</button><span class="note" role="status">${esc(note)}</span>`;
  (field.closest('label') || field).after(box);
  const st = $('span', box);
  $('button', box).onclick = async () => {
    if (!field.value.trim()) { st.textContent = '上の欄に問いを書いてから押してください'; field.focus(); return; }
    await store?.(field.value);
    const { done, kept } = await deliver(room, field.value);
    const names = l => l.map(r => ROOM[r]).join('と');
    st.textContent = [done.length ? `${names(done)}に届きました。` : '', kept.length ? `${names(kept)}には別の文が入っているので、そのままにしました。` : '', done.includes('hint') ? '検索に出すのは、先生が言葉を見て押したときだけです。' : ''].join('');
    if (done.length && !calm()) { const i = document.createElement('img'); i.src = 'img/dogs/ren-walk.webp'; i.alt = ''; i.className = 'toi-ren'; box.append(i); setTimeout(() => i.remove(), 1900); }
  };
  return box;
}

// ---------- ③ 申請書の部屋：自分の言葉と、確かめた文献を並べる ----------
const grams = t => { const s = (t || '').normalize('NFKC').replace(/[\s、。・，．（）()「」]/g, ''), o = new Set(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); if (!/^[ぁ-ん]{2}$/.test(g)) o.add(g); } return o; };
const near = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const g of b) if (a.has(g)) n++; return n / Math.sqrt(b.size); };
export async function materials(withStudies = false) {
  const bk = await nameBook(), u = t => unmask(t || '', bk);
  const memo = (await db.getKV('memos', [])).filter(m => !m.alias && m.kind !== 'meet' && m.text?.trim()).map(m => ({ id: 'm' + m.id, at: m.at, src: 'メモ帳', text: u(m.text.trim()) }));
  const own = (await db.getKV('kotoba', [])).map(k => ({ id: 'k' + k.id, at: k.at, src: FROM[k.from] || '', ctx: k.ctx || '', text: u(k.text) }));
  const { loadBook } = await import('./checkbook.js');
  const refs = Object.entries((await loadBook()).refs).map(([k, e]) => ({ id: 'r' + k, at: e.at || '', ref: true, line: e.line, doi: e.doi || '', url: /^https?:\/\//i.test(e.url || '') ? e.url : '', text: u(e.line), state: e.watch?.hits?.length ? 'warn' : e.status === 'ok' ? 'ok' : 'unk' }));
  const L = withStudies ? await db.getKV('jibun', []) : [];
  const sum = L.flatMap(x => [...(x.cl || []).map(c => ({ id: 'c' + c.id, at: c.at, src: '研究のまとめ（言えること）', ctx: u(x.title), text: u(c.t) })), ...(x.body?.trim() ? [{ id: 's' + x.id, at: x.at, src: '研究のまとめ', ctx: u(x.title), text: u(x.body.trim()) }] : []), ...(x.qs || []).flatMap(q => q.a.map(a => ({ id: 'a' + a.id, at: a.at, src: '自分の研究', ctx: u(q.t), text: u(a.t) })))]);
  return { words: [...sum, ...own, ...memo].sort((a, b) => (b.at || '').localeCompare(a.at || '')), refs };
}

let opening = false; // 机の帯から来たとき true
export async function setupKaken(el, { d, SECS }) {
  const secs = $('#kk-secs', el), st0 = await state(), main = k => secs.querySelector(`[data-mine="${CSS.escape(k)}"]`);
  let mat = await materials(true), all = { word: false, ref: false }, q = '', last = null;
  let target = SECS.some(([k]) => k === st0.pos?.k) ? st0.pos.k : (SECS.find(([k]) => k === 's1') || SECS[0])[0];
  const head = k => SECS.find(s => s[0] === k)?.[1] || '';

  // 列（パソコン）と、欄ごとのボタン（スマホ・列をしまったとき）
  const grid = document.createElement('div'); grid.className = 'tz-grid' + (st0.side === false ? ' tz-off' : '');
  secs.before(grid); grid.append(secs);
  const side = document.createElement('aside'); side.className = 'tz-side'; side.setAttribute('aria-label', '自分の言葉と、確かめた文献'); grid.append(side);
  for (const [k] of SECS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost small tz-open'; b.dataset.tz = k; main(k).closest('label').before(b);
    b.onclick = () => { target = k; const s = openSheet({ title: '押すと入ります', html: '<div class="tz-side in-sheet"></div>' }); draw(s.body.firstChild, s.close); };
    const u = document.createElement('p'); u.className = 'tz-undo'; u.dataset.u = k; u.hidden = true; u.setAttribute('role', 'status'); main(k).closest('label').after(u);
  }
  const wide = () => getComputedStyle(side).display !== 'none';
  const label = () => { const n = mat.words.length + mat.refs.filter(r => r.state === 'ok').length; secs.querySelectorAll('.tz-open').forEach(b => { b.textContent = n ? `🕯 自分の言葉と文献から入れる（${n}）` : '🕯 自分の言葉と文献'; }); };

  function draw(box, close) {
    const words = Object.values(d.mine).join('\n'), ctx = grams([head(target), d.mine[target], d.mat.question, d.mat.theme].join('\n'));
    const hit = x => !q || q.split(/\s+/).every(w => (x.text + ' ' + x.src).toLowerCase().includes(w));
    const rank = l => l.filter(hit).map((x, i) => ({ x, s: near(ctx, grams(x.text)) - i / 1e4 })).sort((a, b) => b.s - a.s).map(o => o.x); // いまの見出しに近い順（端末の中だけで比べる）
    const W = rank(mat.words), ok = rank(mat.refs.filter(r => r.state === 'ok')), un = rank(mat.refs.filter(r => r.state !== 'ok'));
    const cut = (l, n, key) => all[key] || q ? l : l.slice(0, n);
    const card = (x, sub) => `<button type="button" class="tz-card" data-id="${esc(x.id)}"><small>${esc(sub)}${words.includes(x.text) ? '・もう入っています' : ''}</small>${esc(x.text.length > 110 ? x.text.slice(0, 110) + '…' : x.text)}</button>`;
    const more = (l, n, key) => l.length > n && !all[key] && !q ? `<button type="button" class="ghost small" data-more="${key}">ほか${l.length - n}件も見る</button>` : '';
    const none = !mat.words.length && !mat.refs.length;
    box.innerHTML = `<div class="tz-hd"><b>自分の言葉と文献</b>${close ? '' : '<button type="button" class="ghost small" data-side>しまう</button>'}</div>
      <p class="note">押すと「${esc(head(target).slice(0, 24))}${head(target).length > 24 ? '…' : ''}」に、そのまま入ります。</p>
      ${none ? '<p>まだありません。「メモ帳」に残したことと、先輩の問いへの答えが、日付つきでここに並びます。</p><a href="#room/memo" class="small">メモ帳をひらく</a>' : `
      ${mat.words.length + mat.refs.length > 6 ? `<input type="search" data-q value="${esc(q)}" placeholder="言葉でさがす" aria-label="材料をさがす">` : ''}
      ${cut(W, 5, 'word').map(x => card(x, `${day(x.at) ? day(x.at) + ' の' : ''}${x.src}${x.ctx ? `（${x.ctx.slice(0, 16)}）` : ''}`)).join('')}${more(W, 5, 'word')}
      ${ok.length ? `<h4>確かめた文献 <small class="note">実在を確認。中身は先生が読む</small></h4>${cut(ok, 4, 'ref').map(x => card(x, '文献の記録')).join('')}${more(ok, 4, 'ref')}${mat.refs.filter(r => r.state === 'ok').length > 1 ? '<a href="#room/chizu" class="small">🗺 読みくらべて、問いをもらう</a>' : ''}` : ''}
      ${un.length ? `<details ${q ? 'open' : ''}><summary>まだ入れられない文献 ${un.length}件</summary>${un.slice(0, 12).map(x => `<button type="button" class="tz-card un" data-un="${esc(x.id)}"><small>${x.state === 'warn' ? '⚠ 撤回などの知らせがあります' : '未確認・先に確かめる'}</small>${esc(x.text.slice(0, 110))}</button>`).join('')}</details>` : ''}
      ${q && !W.length && !ok.length && !un.length ? '<p class="note">見つかりませんでした。</p>' : ''}`}
      <p class="note">研究に協力した方の語りの原文は、ここにも、メモ帳にも入れないでください。</p>
      ${close ? '' : '<img class="tz-ritsu" src="img/dogs/ritsu-look.webp" alt="そばで見守るリツ" loading="lazy">'}`;
    const re = () => draw(box, close);
    box.querySelectorAll('.tz-card').forEach(b => b.onpointerdown = e => { if (e.pointerType === 'mouse') e.preventDefault(); }); // 書いている欄のカーソルを動かさない
    box.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { const x = [...mat.words, ...mat.refs].find(y => y.id === b.dataset.id); close?.(); put(x); });
    box.querySelectorAll('[data-un]').forEach(b => b.onclick = () => { const x = mat.refs.find(y => y.id === b.dataset.un); close?.(); verify(x); });
    box.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { all[b.dataset.more] = true; re(); });
    box.querySelector('[data-side]')?.addEventListener('click', () => { grid.classList.add('tz-off'); back.hidden = false; update(s => { s.side = false; }); });
    const qi = box.querySelector('[data-q]'); if (qi) qi.oninput = () => { q = qi.value.trim().toLowerCase(); re(); const n = box.querySelector('[data-q]'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); };
  }
  const back = document.createElement('button'); back.type = 'button'; back.className = 'ghost small tz-back'; back.textContent = '🕯 自分の言葉と文献を横に出す'; back.hidden = st0.side !== false; grid.before(back);
  back.onclick = () => { grid.classList.remove('tz-off'); back.hidden = true; update(s => { s.side = true; }); paint(); };
  const paint = () => { label(); if (wide()) draw(side, null); };

  // 入れる：カーソルのある所へ（まだ触っていなければ、いちばん後ろへ）。すぐ1つ戻せる
  function put(x) {
    const night = secs.querySelector(`.tz-now[data-k="${CSS.escape(target)}"] textarea`), t = night || main(target);
    const p = last === t ? t.selectionStart : t.value.length, a = t.value.slice(0, p), b = t.value.slice(p);
    const chunk = (a && !a.endsWith('\n') ? '\n' : '') + x.text + (b && !b.startsWith('\n') ? '\n' : ''), before = t.value;
    t.value = a + chunk + b; const after = t.value;
    t.dispatchEvent(new Event('input', { bubbles: true })); t.focus({ preventScroll: true }); t.setSelectionRange(p + chunk.length, p + chunk.length); last = t;
    t.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    if (!calm()) { t.classList.remove('tz-lit'); void t.offsetWidth; t.classList.add('tz-lit'); }
    countSave(1);
    const u = secs.querySelector(`[data-u="${CSS.escape(target)}"]`); u.hidden = false;
    u.innerHTML = `<span>${esc(x.ref ? '確かめた文献が入りました' : `${day(x.at) ? day(x.at) + ' の' : ''}先生の言葉が入りました`)}</span><button type="button" class="ghost small">1つ戻す</button>`;
    u.querySelector('button').onclick = () => {
      // あとから書き足した文は消さずに、入れた分だけを抜く
      const v = t.value === after ? before : t.value.split(chunk).length === 2 ? t.value.replace(chunk, () => '') : null;
      if (v === null) { u.firstChild.textContent = '入れた言葉に手が入っているので、そのままにしました'; u.querySelector('button').remove(); return; }
      t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); countSave(-1); u.innerHTML = '<span>1つ戻しました</span>'; paint();
    };
    paint();
  }

  // 未確認の文献：先生が原本を見て「確かめた」を押すまで入らない
  function verify(x) {
    const link = x.doi ? `https://doi.org/${encodeURI(x.doi)}` : x.url || `https://cir.nii.ac.jp/all?q=${encodeURIComponent(x.text.slice(0, 80))}`;
    const s = openSheet({ title: x.state === 'warn' ? '撤回などの知らせがある文献です' : '先に、この文献を確かめる', html: `<p>${esc(x.text)}</p>
      <p><a href="${esc(link)}" target="_blank" rel="noopener">${x.doi || x.url ? '元のページを開く' : 'CiNii でさがす（この文献の行だけを送ります）'}</a></p>
      ${x.state === 'warn' ? '<p class="note">知らせの中身は「文献の記録」で見られます。申請書には入れられません。</p><div class="sheet-btns"><a href="#room/checkbook">文献の記録をひらく</a></div>'
        : '<label>どこで確かめたか（書名・ページ・所蔵など。空でもかまいません）<input data-note></label><div class="sheet-btns"><button type="button" class="ghost" data-no>まだ</button><button type="button" class="primary" data-yes>自分で確かめた・入れる</button></div>'}` });
    $('[data-no]', s.body)?.addEventListener('click', s.close);
    $('[data-yes]', s.body)?.addEventListener('click', async () => {
      const { putRef } = await import('./checkbook.js');
      await putRef(x.line, { status: 'ok', how: 'self', doi: x.doi, url: x.url, note: mask($('[data-note]', s.body).value.trim(), await nameBook()) });
      mat = await materials(true); s.close(); put(mat.refs.find(r => r.id === x.id) || x);
    });
  }

  // どこを書いているかを覚える（この端末の続き）
  secs.addEventListener('focusin', e => { const c = e.target.closest?.('.kk-sec'), k = c?.querySelector('[data-mine]')?.dataset.mine; if (!k) return; if (e.target.matches('[data-mine], .tz-now textarea')) last = e.target; if (k !== target) { target = k; if (wide()) draw(side, null); } });
  let tm = 0;
  secs.addEventListener('input', e => { const k = e.target.dataset?.mine; if (!k) return; clearTimeout(tm); tm = setTimeout(() => update(s => { s.pos = { k, at: new Date().toISOString() }; }), 300); });

  toiBar(el.querySelector('[data-mat="question"]'), 'kaken');
  if (!(d.mat.question || '').trim()) { const t = await arrived(); if (t) { const f = el.querySelector('[data-mat="question"]'); f.value = unmask(t, await nameBook()); f.dispatchEvent(new Event('input')); $('.toi-bar span', el).textContent = '前に届けた問いが入っています。直してもかまいません'; } }
  paint();
  if (opening) { opening = false; await light(); }

  // ① 机から来たとき：最後の一文に灯をともし、そのすぐ下から書けるようにする
  async function light() {
    const w = SECS.filter(([k]) => (d.mine[k] || '').trim()).map(s => s[0]);
    const k = w.includes(st0.pos?.k) ? st0.pos.k : w.at(-1) || target; target = k;
    const t = main(k), lab = t.closest('label'), raw = t.value, base = raw.replace(/\s+$/, ''), own = !base && mat.words[0];
    const [headTxt, lastTxt] = splitLast(base), box = document.createElement('div'); box.className = 'tz-now'; box.dataset.k = k;
    box.innerHTML = `<p class="tz-koko"><img src="img/owl.png" width="36" height="36" alt=""><b>${base ? 'ここから、でしたね' : 'この言葉から、始められます'}</b></p>
      <div class="tz-body">${base ? `<p>${esc(headTxt).replace(/\n/g, '<br>')}<mark>${esc(lastTxt)}</mark></p>` : own ? `<p><mark>${esc(own.text)}</mark></p><button type="button" class="small" data-own>この言葉を、下に入れる</button>` : ''}
      <textarea rows="4" aria-label="このつづき" placeholder="ここから書けます"></textarea></div>
      <div class="row"><button type="button" class="primary" data-end>ここまでにする</button><button type="button" class="ghost" data-full>全文をなおす</button><small class="note">書いた分は、すぐ残ります。この端末で書いた続きです。</small></div>`;
    lab.before(box); lab.hidden = true;
    const n = $('textarea', box); last = n;
    n.addEventListener('input', () => { t.value = n.value.trim() ? raw + n.value : raw; t.dispatchEvent(new Event('input', { bubbles: true })); });
    $('[data-own]', box)?.addEventListener('click', e => { e.target.remove(); put(own); });
    $('[data-end]', box).onclick = () => { kept = Date.now(); location.hash = '#desk'; };
    $('[data-full]', box).onclick = () => { box.remove(); lab.hidden = false; last = t; t.rows = Math.min(16, Math.max(6, Math.ceil(t.value.length / 34))); t.focus(); t.setSelectionRange(t.value.length, t.value.length); };
    const body = $('.tz-body', box);
    paint();
    requestAnimationFrame(() => { box.scrollIntoView({ block: 'center' }); body.scrollTop = body.scrollHeight; n.focus({ preventScroll: true }); });
  }
}
export function splitLast(t) {
  const m = (t || '').match(/^([\s\S]*?)([^。！？!?\n]+[。！？!?」』）]*)$/);
  return m ? [m[1], m[2]] : ['', t || ''];
}

// ---------- ① 机の帯 ----------
let kept = 0; // 「ここまでにする」を押した時刻（机で一度だけ「預かりました」と出す）
// トモリの問い（答えの例は出さない。1日に1つ、日替わり）
export const ASK = ['続けられなかった人から、何を学べますか', 'この研究で、いちばん最初に喜んでほしいのは誰ですか', 'いま「当たり前」と思っていて、まだ確かめていないことは何ですか',
  '予想と逆の結果が出たら、何が分かったことになりますか', '数字では見えないことを、どうやって見ますか', '10年前の自分に、この研究を一言で説明するなら', 'この研究を、しないことに決めているのは何ですか', '最近、現場や教室で「あれ？」と思ったことは何ですか'];
// 入口は「自分の研究」ひとつ。名前は変えない・消さない（変わったり消えたりすると、探せない）
export const checkWrote = async () => { wroteK = !!(Object.values((await db.getKV('kakenDraft', {})).mine || {}).join('').trim() || (await db.getKV('kotoba', [])).length || (await db.getKV('jibun', [])).some(s => s.qs?.some(q => q.a.length))); };
const thanks = () => { const on = Date.now() - kept < 60000; kept = 0; return on ? '<div class="tz-kept" role="status"><img src="img/face-sleepy.png" width="56" height="56" alt=""><b>ここは、預かりました</b></div>' : ''; };
export async function deskBand() {
  // ひと月に1日だけ、書き直さずに済んだ数を1行で見せる（数だけを端末の中で数えている）
  let line = ''; const v = (await state()).saves;
  if (v?.n >= 3 && Date.now() - new Date(v.from) > 30 * 864e5 && (v.told === today() || !v.toldAt || Date.now() - v.toldAt > 30 * 864e5)) { line = `これまでに${v.n}回、同じことを書き直さずに済みました`; if (v.told !== today()) await update(x => { x.saves.told = today(); x.saves.toldAt = Date.now(); }); }
  return `${thanks()}<div class="tz-band"><a class="tz-go" href="#room/kenkyu"><img src="img/owl.png" width="38" height="38" alt=""><span><b>自分の研究</b><small>${line || '研究のまとめを書く・問い・文献'}</small></span><i aria-hidden="true">›</i></a></div>`;
}
// 「自分の研究」の中身は jibun.js。どの研究を開いているかだけ、この端末に覚える
export const studyPick = async id => { if (id) await update(s => { s.study = id; }); return (await state()).study; };
let wroteK = false; // 書きかけの申請書があるときだけ、最後の一文へ連れていく
export const nextFromDesk = () => { opening = wroteK; };
