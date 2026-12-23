// 文献の地図（v2.7）：確かめた文献の要旨を読みくらべて、同じ所・食いちがう所・まだ無い所を地図に並べ、仮説は「問い」で返す。
// ・作り手の決定（2026-12-23）：仮説の案や結論は書かない。返すのは問いだけ。書くのは先生。
// ・AIが読むのは、要旨（または先生のメモ）だけ。題名だけの文献は、中身を作ってしまうので入れない。
// ・AIの答えは、抜き出した文が要旨に本当にあるかを端末の中で照らす。無いものは地図に載せない。問いの形でないものも出さない。
// ・使えるのは文献の記録で「確認できた」文献だけ。撤回などの知らせがあるものは選べない。査読の原稿は使わない（ask が止める）。
// ・要旨を取りに行くとき外へ送るのは DOI だけ（Crossref → 無ければ OpenAlex。どちらも0円）。
import * as db from './store.js';
import { mask, unmask } from './anon.js';
import { sheetConfirm, sheetAlert } from './sheet.js';
import { arrived, addKotoba } from './tsuzuki.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nameBook = () => db.getKV('nameBook', { entries: [] });
const MIN = 2, MAX = 8, LONG = 3000;
const SRC = { crossref: 'Crossref の要旨', openalex: 'OpenAlex の要旨', self: '先生が入れた文', demo: '作りものの要旨' };

// ---------- 要旨を取りに行く ----------
const plain = x => new DOMParser().parseFromString(String(x || '').replace(/<jats:title>[\s\S]*?<\/jats:title>/g, ' '), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
export const fromIndex = ix => { const w = []; for (const [k, ps] of Object.entries(ix || {})) for (const p of ps) w[p] = k; return w.filter(Boolean).join(' '); }; // OpenAlex は「言葉→出てくる場所」の形で持っている
export async function fetchAbstract(doi) {
  const id = encodeURIComponent(doi); let reached = false;
  try { const r = await fetch(`https://api.crossref.org/works/${id}`); if (r.ok || r.status === 404) reached = true; if (r.ok) { const t = plain((await r.json()).message?.abstract); if (t.length > 60) return { text: t, src: 'crossref' }; } } catch {}
  try { const r = await fetch(`https://api.openalex.org/works/doi:${id}?select=id,abstract_inverted_index`); if (r.ok || r.status === 404) reached = true; if (r.ok) { const t = fromIndex((await r.json()).abstract_inverted_index).trim(); if (t.length > 60) return { text: t, src: 'openalex' }; } } catch {}
  return { text: '', reached };
}

// ---------- 頼み方と、答えの確かめ ----------
export const SECT = ['同じ所', '食いちがう所', 'まだ無い所', '問い'];
export function mapSystem() {
  return `あなたは「Tomori」。研究者が、いくつかの文献の要旨を読みくらべるのを手伝う、もうひとりの読み手です。
大切にすること：答えを渡さず、足元を照らす。仮説・結論・研究計画の案は書かない。考えるための問いを返す。
厳守：
- 下に渡す要旨だけを読む。ほかの文献・数字・知識を足さない。
- 「${SECT[0]}」「${SECT[1]}」は、2本以上の要旨から、根拠になる所を原文のまま一字も変えずに抜き出す（訳さない・縮めない）。抜き出せないなら書かない。
- 見出しは日本語で、30字以内。言いすぎない。
- 「${SECT[2]}」は、渡した要旨の中に見当たらないことだけを書く。「世の中にまだ研究が無い」とは書かない。
- 「${SECT[3]}」は、必ず「〜か」で終わる問いにする。答えや仮説をほのめかさない。
- 研究に協力した人を病名でひとまとめに呼ばない。
出力（この形のまま。前置きは書かない）：
## ${SECT[0]}
- 見出し
[1]「要旨から抜き出した文」
[2]「要旨から抜き出した文」
（1〜4個）
## ${SECT[1]}
（同じ形で、0〜3個）
## ${SECT[2]}
- 一行（1〜3個。抜き出しは要らない）
## ${SECT[3]}
- 一行（3個）`;
}
export const mapUser = (refs, toi) => `${toi ? `【研究の問い】\n${toi}\n\n` : ''}【要旨】\n${refs.map((r, i) => `[${i + 1}] ${r.title}\n${r.text}`).join('\n\n')}`;
const flat = s => String(s || '').normalize('NFKC').replace(/[\s「」『』"“”'‘’]/g, '').toLowerCase();
// 抜き出しが、その番号の要旨に本当にあるかを照らす。載せるのは、2本以上で確かめられたものだけ
export function parseMap(answer, refs) {
  const T = refs.map(r => flat(r.text)), out = { same: [], diff: [], gap: [], ask: [], drop: 0 }, KEY = ['same', 'diff', 'gap', 'ask'];
  const parts = String(answer || '').replace(/\*\*/g, '').split(new RegExp(`^[ \\t]*(?:#{1,4}[ \\t]*)?(${SECT.join('|')})[ \\t]*$`, 'm')) /* ## が落ちた貼り付けでも読む */;
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const n = SECT.findIndex(h => parts[i].includes(h)); if (n < 0) continue;
    const items = []; let cur = null;
    for (const line of parts[i + 1].split('\n')) {
      const qs = [...line.matchAll(/[\[［]\s*([0-9０-９]{1,2})\s*[\]］]\s*[「"“]([^\n]+?)[」"”](?=\s*(?:[\[［、,。]|$))/g)];
      const head = line.replace(/^\s*(?:[-・•*]|[0-9０-９]+[.．)）])\s*/, '').trim(); // 「-」が落ちた貼り付けでも読む
      if (head && !/^(?:[\[［]\s*[0-9０-９]|（[0-9０-９])/.test(head)) { cur = { t: (qs.length ? head.slice(0, head.search(/[\[［]\s*[0-9０-９]/)) : head).replace(/[：:]\s*$/, '').trim(), q: [] }; items.push(cur); }
      if (cur) for (const m of qs) cur.q.push([Number(m[1].normalize('NFKC')) - 1, m[2].trim()]);
    }
    for (const it of items) {
      if (n >= 2) { const ok = it.t && (n === 2 || /か[。？?]?\s*$|[？?]\s*$/.test(it.t)); if (ok) out[KEY[n]].push(it.t); else out.drop++; continue; }
      const good = it.q.filter(([r, q], j, a) => T[r] && flat(q).length >= 6 && T[r].includes(flat(q)) && a.findIndex(x => x[0] === r) === j);
      if (it.t && good.length >= 2) out[KEY[n]].push({ t: it.t, q: good }); else out.drop++;
    }
  }
  return out;
}

// ---------- 見本（作りもの。どこにも送らない） ----------
const DEMO = {
  toi: '地域で暮らす人が、自分の力で暮らしを整えることを支えられるか',
  refs: [
    { title: '架空の文献A（2019）ふり返りノートの試み', text: '訪問看護を利用する20名が3か月間ふり返りノートを使った。自己管理の得点は使用後に上がった。続けた人は、調子の波が見えるようになったと述べた。' },
    { title: '架空の文献B（2021）仲間との話し合い', text: '地域の事業所で月2回の話し合いを半年行った。自己管理の得点は使用後に上がった。一方で、書くことを負担に感じ、記録をやめた人が3割いた。' },
    { title: '架空の文献C（2022）電話による支え', text: '電話で週1回声をかける群と、ふだんどおりの群を比べた。3か月後の自己管理の得点に、群のあいだの差はみられなかった。' },
    { title: '架空の文献D（2024）家族から見た変化', text: '同居する家族12名に話をきいた。本人が自分で決める場面が増えたと語られた。得点は測っていない。' }].map(r => ({ ...r, src: 'demo' })),
  answer: `## 同じ所
- 取り組みのあと、得点が上がった
[1]「自己管理の得点は使用後に上がった」
[2]「自己管理の得点は使用後に上がった」
- 本人の気づきや決める力が語られる
[1]「調子の波が見えるようになったと述べた」
[4]「本人が自分で決める場面が増えたと語られた」
- 半年後も続いていた
[2]「半年後も効果が続いた」
[3]「差は続いていた」
## 食いちがう所
- 比べる群を置くと、差が見えない
[1]「自己管理の得点は使用後に上がった」
[3]「群のあいだの差はみられなかった」
- 記録は、助けにも負担にもなる
[1]「調子の波が見えるようになったと述べた」
[2]「書くことを負担に感じ、記録をやめた人が3割いた」
## まだ無い所
- やめた人が、その後どう暮らしたか
- 本人が「整った」と感じる基準
## 問い
- 続けられなかった人から、何を学べますか
- 得点が上がらなくても、暮らしが整ったと言えるのはどんなときですか
- 何と比べたら、支えになったと言えますか` };

// ---------- 画面 ----------
let demoOn = false, showId = null, making = false;
export async function renderChizu(el) {
  const maps = await db.getKV('bunkenMap', []), bk = await nameBook(), show = t => unmask(t || '', bk);
  if (demoOn) return drawMap(el, { id: 'demo', at: '', toi: DEMO.toi, refs: DEMO.refs, ...parseMap(DEMO.answer, DEMO.refs) }, show, true);
  const cur = making ? null : maps.find(m => m.id === showId) || maps[0];
  if (cur) return drawMap(el, cur, show, false, maps);
  return drawPick(el, maps, bk, show);
}

async function drawPick(el, maps, bk, show) {
  const { loadBook } = await import('./checkbook.js');
  const abst = await db.getKV('abst', {}), book = (await loadBook()).refs;
  const refs = Object.entries(book).filter(([, e]) => e.status === 'ok' && !e.watch?.hits?.length).map(([k, e]) => ({ k, line: e.line, title: e.title ? `${e.title}${e.year ? `（${e.year}）` : ''}` : e.line, doi: e.doi || '', at: e.at || '' })).sort((a, b) => !!abst[b.k]?.text - !!abst[a.k]?.text || b.at.localeCompare(a.at));
  const toi = show(await arrived()), pick = new Set(refs.slice(0, 5).map(r => r.k)); let q = '';
  const enough = refs.length >= MIN;
  el.innerHTML = `<p class="note">確かめた文献の要旨を読みくらべて、<b>同じ所・食いちがう所・まだ無い所</b>を地図にします。仮説や結論は書きません。考えるための<b>問い</b>を返します。</p>
    ${maps.length ? '<div class="row"><button type="button" class="ghost small" id="cz-back">‹ 前の地図を見る</button></div>' : ''}
    ${enough ? `<div class="card"><h3>読みくらべる文献 <small class="note" id="cz-n" role="status"></small></h3>
      ${refs.length > 8 ? '<input type="search" id="cz-q" placeholder="言葉でさがす" aria-label="文献をさがす">' : ''}
      <ul class="cz-list"></ul>
      <p class="note">文献の記録で「確認できた」文献だけが並びます。要旨は、DOI だけを Crossref と OpenAlex に送って取りに行きます（0円）。日本語の文献は、要旨が見つからないことが多いので、そのときは貼ってください。</p></div>
    <div class="card"><label>いまの研究の問い（空でもかまいません）<textarea id="cz-toi" rows="2">${esc(toi)}</textarea></label>
      <p class="note">AIに送るのは、選んだ文献の題名と要旨、この問いだけです。送る前に、中身を見られます。</p>
      <div class="row end"><button type="button" class="ghost" id="cz-demo">見本の地図を見る</button><button type="button" class="primary" id="cz-go">地図をつくる</button></div></div>`
    : `<div class="card"><p>確かめた文献が2本以上あると、地図をつくれます（いま ${refs.length}本）。論文の部屋の「調べ」や「文献・数字の確認」で確かめた文献が、ここに並びます。</p><div class="row"><button type="button" class="primary" id="cz-demo">見本の地図を見る</button><button type="button" class="ghost" id="cz-look">文献を確かめる</button></div></div>`}`;
  $('#cz-demo', el).onclick = () => { demoOn = true; renderChizu(el); };
  $('#cz-look', el)?.addEventListener('click', () => { location.hash = '#room/lookup'; });
  $('#cz-back', el)?.addEventListener('click', () => { making = false; renderChizu(el); });
  if (!enough) return;
  const count = () => { $('#cz-n', el).textContent = pick.size > MAX ? `${MAX}本までにしてください（いま ${pick.size}本）` : `${pick.size}本を選んでいます`; $('#cz-go', el).disabled = pick.size < MIN || pick.size > MAX; };
  const list = () => {
    $('.cz-list', el).innerHTML = refs.filter(r => !q || (show(r.line) + r.title).toLowerCase().includes(q)).slice(0, 60).map(r => { const a = abst[r.k];
      return `<li><label class="row"><input type="checkbox" data-k="${esc(r.k)}" ${pick.has(r.k) ? 'checked' : ''}><span>${esc(show(r.title))}</span></label>
        <details ${a?.none && pick.has(r.k) ? 'open' : ''}><summary>${a?.text ? `要旨あり（${SRC[a.src] || ''}）` : a?.none ? '要旨が見つかりませんでした。貼ると使えます' : r.doi ? '要旨は、つくるときに取りに行きます' : 'DOIがないので、要旨を貼ってください'}</summary><textarea rows="4" data-a="${esc(r.k)}" aria-label="要旨か、読んだメモ" placeholder="要旨を貼るか、読んで分かったことを書いてください">${esc(show(a?.text))}</textarea></details></li>`; }).join('') || '<li class="note">見つかりませんでした。</li>';
    $('.cz-list', el).querySelectorAll('[data-k]').forEach(c => c.onchange = () => { c.checked ? pick.add(c.dataset.k) : pick.delete(c.dataset.k); count(); });
    $('.cz-list', el).querySelectorAll('[data-a]').forEach(t => t.onchange = async () => { const v = mask(t.value.trim(), bk), k = t.dataset.a; if (v) { abst[k] = { text: v, src: 'self', at: new Date().toISOString() }; pick.add(k); } else delete abst[k]; await db.setKV('abst', abst); t.closest('details').querySelector('summary').textContent = v ? '要旨あり（先生が入れた文）' : '要旨は空です'; $(`[data-k="${CSS.escape(k)}"]`, el).checked = pick.has(k); count(); });
  };
  list(); count();
  $('#cz-q', el)?.addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); list(); });
  $('#cz-go', el).onclick = async () => {
    const b = $('#cz-go', el), sel = refs.filter(r => pick.has(r.k)), need = sel.filter(r => !abst[r.k]?.text && r.doi); b.disabled = true;
    let off = 0;
    for (let i = 0; i < need.length; i++) { b.textContent = `要旨を取りに行っています… ${i + 1}/${need.length}`; const a = await fetchAbstract(need[i].doi); if (a.text) abst[need[i].k] = { text: mask(a.text, bk), src: a.src, at: new Date().toISOString() }; else if (a.reached) abst[need[i].k] = { none: true, at: new Date().toISOString() }; else off++; }
    if (need.length) { await db.setKV('abst', abst); list(); }
    b.textContent = '地図をつくる'; b.disabled = false;
    const have = sel.filter(r => abst[r.k]?.text), lack = sel.length - have.length;
    if (have.length < MIN) { sheetAlert(`${off ? 'データベースにつながらなかった文献があります。' : ''}要旨のある文献が2本に足りません。文献の下の欄に、要旨か読んだメモを貼ってください。題名だけでは、中身を作ってしまうので地図にしません。`, { face: 'tilt' }); return; }
    if (lack && !await sheetConfirm(`${lack}本は、要旨がまだありません。要旨のある${have.length}本だけで地図をつくりますか？`, { title: '要旨のない文献があります', ok: `${have.length}本でつくる`, cancel: '要旨を貼る' })) return;
    const use = have.map(r => ({ k: r.k, line: r.line, doi: r.doi, title: mask(r.title, bk), text: abst[r.k].text.slice(0, LONG), src: abst[r.k].src })), t = mask($('#cz-toi', el).value.trim(), bk);
    const { ask } = await import('./ai.js'); let res;
    try { res = await ask([{ customId: 'chizu-' + Date.now(), system: mapSystem(), user: mask(mapUser(use, t), bk) }], { title: '文献の地図', maxTokens: 3000, book: bk }); } catch (e) { sheetAlert('頼めませんでした：' + e.message); return; }
    const out = res?.results?.[0]?.text; if (!out) return;
    if (/練習の見本/.test(out.slice(0, 40))) { demoOn = true; return renderChizu(el); }
    const m = { id: db.uid(), at: new Date().toISOString(), toi: t, refs: use, ...parseMap(out, use) };
    if (!m.same.length && !m.diff.length && !m.ask.length) { sheetAlert('地図にできませんでした。抜き出した文が、要旨の中に見つからなかったためです。もう一度頼むか、要旨を見直してください。'); return; }
    await db.setKV('bunkenMap', [m, ...(await db.getKV('bunkenMap', []))].slice(0, 10)); making = false; showId = m.id; await renderChizu(el); window.scrollTo(0, 0);
  };
}

function drawMap(el, m, show, demo, maps = []) {
  const n = m.refs.length, day = at => new Date(at).toLocaleDateString('ja-JP');
  const row = (kind, it, i) => { const on = it.q.map(x => x[0]), a = Math.min(...on), b = Math.max(...on);
    return `<li class="cz-row ${kind}"><details ${kind === 'same' && i === 0 ? 'open' : ''}><summary><b>${esc(show(it.t))}</b><span class="cz-line" style="--n:${n};--a:${a};--b:${b}" aria-label="文献 ${on.map(x => x + 1).sort((x, y) => x - y).join('・')}"><i class="cz-bar"></i>${m.refs.map((_, j) => `<i class="${on.includes(j) ? 'on' : ''}">${on.includes(j) ? j + 1 : ''}</i>`).join('')}</span></summary>
      ${it.q.map(([r, q]) => `<blockquote><small>${r + 1}　${esc(show(m.refs[r].title).slice(0, 60))}</small>「${esc(show(q))}」</blockquote>`).join('')}</details></li>`; };
  const sect = (name, note, body) => `<section class="cz-sec"><h3>${name} <small class="note">${note}</small></h3>${body}</section>`;
  el.innerHTML = `${demo ? '<p class="cz-demo" role="status">これは見本です。文献も中身も作りもので、AIにも送っていません。</p>' : ''}
    ${m.toi ? `<p class="cz-toi"><small class="note">いまの問い</small>${esc(show(m.toi))}</p>` : ''}
    <div class="cz-grid"><div class="card cz-map">
      ${sect('● 同じ所', '押すと、要旨の文が出ます', m.same.length ? `<ul>${m.same.map((x, i) => row('same', x, i)).join('')}</ul>` : '<p class="note">2本以上で確かめられたものは、ありませんでした。</p>')}
      ${sect('◆ 食いちがう所', '', m.diff.length ? `<ul>${m.diff.map((x, i) => row('diff', x, i)).join('')}</ul>` : '<p class="note">2本以上で確かめられたものは、ありませんでした。</p>')}
      ${m.gap.length ? sect('○ まだ無い所', `この${n}本の要旨の中では`, `<ul>${m.gap.map(t => `<li class="cz-gap">${esc(show(t))}</li>`).join('')}</ul><p class="note"><span class="fc-st unk">未確認</span> 要旨だけを読んだ見立てです。本文や、ほかの文献には書いてあるかもしれません。</p>`) : ''}
      ${m.drop ? `<p class="note">要旨の中に見つからなかった抜き出しなど、${m.drop}件は載せていません。</p>` : ''}
      <details class="cz-refs"><summary>読みくらべた${n}本</summary><ol>${m.refs.map(r => `<li>${esc(show(r.line || r.title))} <small class="note">${SRC[r.src] || ''}</small>${r.doi ? ` <a href="https://doi.org/${encodeURI(r.doi)}" target="_blank" rel="noopener">元の論文</a>` : ''}</li>`).join('')}</ol></details></div>
    <div class="cz-ask"><h3>地図からの問い</h3><p class="note">答えは書いてありません。思いついたところまで書くと、「自分の研究」に日付つきで残ります。申請書にも使えます。</p>
      ${m.ask.map((t, i) => `<div class="card"><p class="cz-q">${esc(show(t))}</p><textarea rows="3" id="cz-a${i}" aria-label="${esc(show(t))}への答え" placeholder="3行でも、一言でも"></textarea><div class="row end"><span class="note" role="status"></span><button type="button" class="small" data-keep="${i}">残しておく</button></div></div>`).join('') || '<p class="note">問いは届きませんでした。</p>'}</div></div>
    <div class="row cz-foot"><button type="button" class="${demo ? 'primary' : 'ghost'}" id="cz-new">${demo ? '自分の文献でつくる' : '新しい地図をつくる'}</button>${demo ? '' : '<button type="button" class="ghost small" id="cz-del">この地図を消す</button>'}<a href="#room/kaken" class="small">申請書の部屋へ</a></div>
    ${maps.length > 1 ? `<details class="card"><summary>前の地図 ${maps.length - 1}枚</summary>${maps.filter(x => x.id !== m.id).map(x => `<p><button type="button" class="ghost small" data-map="${esc(x.id)}">${day(x.at)}　${x.refs.length}本${x.toi ? `　${esc(show(x.toi).slice(0, 24))}` : ''}</button></p>`).join('')}</details>` : ''}`;
  $('#cz-new', el).onclick = () => { demoOn = false; making = true; renderChizu(el); window.scrollTo(0, 0); };
  $('#cz-del', el)?.addEventListener('click', async () => { if (!await sheetConfirm('この地図を消しますか？ 残した答えと、文献の記録の文献は消えません。', { ok: '消す', cancel: 'やめる' })) return; await db.setKV('bunkenMap', (await db.getKV('bunkenMap', [])).filter(x => x.id !== m.id)); showId = null; renderChizu(el); });
  el.querySelectorAll('[data-map]').forEach(b => b.onclick = () => { showId = b.dataset.map; renderChizu(el); window.scrollTo(0, 0); });
  el.querySelectorAll('[data-keep]').forEach(b => b.onclick = async () => {
    const t = $('#cz-a' + b.dataset.keep, el), st = b.previousElementSibling; if (!t.value.trim()) { t.focus(); return; }
    if (demo) { st.textContent = '見本なので、残していません'; return; }
    await addKotoba(t.value.trim(), 'map', m.ask[b.dataset.keep]); t.value = ''; st.textContent = '残しました。「自分の研究」に並びます';
  });
}
