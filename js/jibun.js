// 自分の研究（v3.2）：先生ご自身の研究を、研究ごとに書き、深め、まとめていく場所。#room/kenkyu
// ①歩み（7つの灯籠）②まとめ（本文。押すと、書いた言葉と確かめた文献が入る）③問いと考え（答えは消さずに重ねる）④文献の星
// v3.1：確かな理論（riron.js）から、いまの研究に近い見方を3つ出し、問いを1回で「問いと考え」へ置く。灯籠には、その段階の確かな進め方と出典を添える
// ・申請書は、まとめた研究の使い道の1つとして一番下に置く（科研費は研究費の名前で、研究そのものではない）。
// ・AIもネットも使わない。文を足したり、言いかえたりもしない。遅れの印・何日ぶりかは出さない。
// ・研究に協力した方の語りの原文は入れない。学生にひもづくメモと、査読のものは、材料に出さない。
// v3.2：研究のまとめを「いま言えること」の1文ずつで育てる（cl）。支える文献・食いちがう文献を結び、トモリは決まった問いを返すだけ。何をもとにした仕組みかを、ボタンの上に押す前から出す（riron.js の MOTO）
//   cl：[{id,at,t,up:[文献の鍵],down:[文献の鍵],open:まだ分からないこと,log:[{at,t}]（前の言い方）,ok:{at,sig}（まだ言えると確かめた日と、そのときの文献）}]
// KV jibun：[{ id, at, title, toi, toiLog:[{at,t}], body, step:{ 0〜6:{lit,memo} }, qs:[{id,at,t,src:理論の鍵,a:[{id,at,t,k:何段目の問いか}]}], refs:[文献の記録の鍵] }]。名前は伏せて置く
import * as db from './store.js';
import { mask, unmask } from './anon.js';
import { openSheet, sheetConfirm } from './sheet.js';
import { listen, voiceStatus } from './voice.js';
import { LAYER, REF, RIRON, METHOD, FUKAMERU, MOTO, WHO, whoOf, rironFrom, nearRiron } from './riron.js';
import { motoCard, byline } from './matome.js';
import { YOYAKU, yoyakuHtml, refsOf } from './yoyaku.js';
import { materials, nextFromDesk, countSave, toiBar, studyPick, checkWrote, ASK } from './tsuzuki.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = at => at ? new Date(at).toLocaleDateString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '';
const now = () => new Date().toISOString();
const press = (el, f) => { el.onclick = f; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; };

const STEP = [
  ['問い', 'この研究で、だれの暮らしの何が見えるようになりますか'],
  ['文献', 'まだだれも答えていないのは、どこですか'],
  ['計画', 'その問いに、この方法がいちばん近いのはなぜですか'],
  ['倫理', '協力してくださる方にとって、負担になることは何ですか'],
  ['データ', '予想とちがう結果が出たら、何を見なおしますか'],
  ['論文', '読んだ人に、ひとつだけ残すなら何ですか'],
  ['届ける', 'この結果を、最初に手わたしたい人はだれですか']];
// 研究で使う部屋への道。部屋を足したら、ここにも足す
const PLACES = [['読む・考える', ['checkbook', 'chizu', 'senpai', 'hint', 'memo']], ['進める', ['scale', 'ethics']], ['研究費に応募する', ['kaken']]];

// 書きこみは1つずつ順番に（打つたびに残すので、重なっても消えないように）
let saving = Promise.resolve();
const edit = fn => (saving = saving.catch(() => {}).then(async () => { const l = await db.getKV('jibun', []); const r = fn(l) || l; await db.setKV('jibun', r); return r; }));
const nameOf = (s, i) => s.title?.trim() || (s.toi || s.body || '').trim().replace(/\s+/g, ' ').slice(0, 14) || `研究${i + 1}`;

export async function renderJibun(el) {
  await saving.catch(() => {});
  const { ROOMS } = await import('./rooms.js'), bk = await db.getKV('nameBook', { entries: [] }), u = t => unmask(t || '', bk), m = t => mask(t || '', bk);
  let list = await db.getKV('jibun', []); const mat = await materials(); let okRefs = mat.refs.filter(r => r.state === 'ok');
  const pick = await studyPick(), cur = list.find(s => s.id === pick) || list[0] || { id: db.uid(), at: now(), title: '', toi: '', body: '' };
  const redraw = () => renderJibun(el), go = async id => { await studyPick(id); await redraw(); };
  // いまの研究を書きかえて残す。何も書いていないうちは、空の研究をつくらない
  const save = fn => { fn(cur); cur.at = now(); return edit(l => { const i = l.findIndex(x => x.id === cur.id); if (i >= 0) l[i] = cur; else if ([cur.title, cur.toi, cur.body].join('').trim() || cur.qs?.length || cur.refs?.length || cur.cl?.length || cur.step) l.push(cur); list = l; }); };

  el.innerHTML = `
    <section class="jb-road" aria-label="研究の歩み">
      <div class="jb-tabs" role="group" aria-label="研究をえらぶ">${list.map((s, i) => `<button type="button" aria-pressed="${s.id === cur.id}" data-study="${esc(s.id)}">${esc(u(nameOf(s, i)))}</button>`).join('')}${list.length ? '<button type="button" class="jb-new" data-new>＋ べつの研究</button>' : ''}</div>
      <p class="jb-lead"></p><div class="jb-scene"></div><p class="jb-src"></p></section>
    <div class="jb-cols">
      <section class="card jb-main"><h3>研究のまとめ</h3>
        <label>研究の名前（あとからで大丈夫）<input data-f="title" placeholder="例：地域で暮らす人のセルフマネジメント"></label>
        <label>明らかにしたいこと<textarea data-f="toi" rows="2" placeholder="この研究で、何を知りたいですか"></textarea></label>
        <details class="jb-log" hidden><summary></summary><ul></ul></details>
        <div class="jb-cl"></div>
        <label>まとめの文章<textarea data-f="body" rows="10" placeholder="分かったこと・考えていること・気になっていること。思いついた順で大丈夫です"></textarea></label>
        <div class="jb-foot"><small class="note" role="status" data-st>書いた分は、すぐ残ります。端末の中だけに置き、AIには送りません。</small><button type="button" class="ghost small" data-undo hidden>↶ 1つ戻す</button></div></section>
      <aside class="card jb-side" aria-label="まとめに使えるもの"></aside></div>
    <section class="card jb-ri" aria-label="確かな理論から考える"></section>
    <section class="card jb-qs"><h3>問いと考え</h3><p class="note">考えは消さずに、日付つきで重なっていきます。</p><div class="jb-qbody"></div></section>
    <section class="jb-sky"><h3>この研究の文献</h3><p class="jb-skyn"></p><div class="jb-skybox"></div><div class="row"><button type="button" data-refs>この研究の文献をえらぶ</button><a href="#room/lookup">新しい文献を確かめる</a></div></section>
    ${PLACES.map(([h, ids]) => `<h3 class="kq-h">${h}</h3><div class="room-grid">${ids.map(id => ROOMS.find(r => r.id === id)).map(r => `<a class="room-card" href="#room/${r.id}"><span class="room-ic">${r.icon}</span><b>${r.name}</b><small>${r.line}</small></a>`).join('')}</div>`).join('')}
    ${list.length ? '<p class="jb-del"><button type="button" class="ghost small" data-del>この研究を消す</button></p>' : ''}`;

  const f = k => $(`[data-f="${k}"]`, el), body = f('body'), note = t => { $('[data-st]', el).textContent = t; };
  const kept = p => p.then(() => note('残しました'), () => note('残せませんでした。端末の空きを確かめてください'));
  for (const k of ['title', 'toi', 'body']) f(k).value = u(cur[k]);
  const grow = () => { body.style.height = 'auto'; body.style.height = Math.min(body.scrollHeight + 4, innerHeight * .75) + 'px'; }; grow();

  // ---------- ① 歩み：7つの灯籠。順番どおりでなくてよい ----------
  const lit = i => !!cur.step?.[i]?.lit;
  function road() {
    const box = $('.jb-scene', el), W = box.clientWidth; if (!W) return;
    const nar = W < 640, H = nar ? 250 : 236, n = STEP.filter((_, i) => lit(i)).length, nx = STEP.findIndex((_, i) => !lit(i));
    const P = STEP.map((_, i) => nar ? (i < 4 ? [W * (.14 + i * .24), 74 + (i % 2) * 10] : [W * (.8 - (i - 4) * .28), 178 + (i % 2) * 8]) : [W * (.08 + i * .14), 128 - Math.sin(i * 1.05 + .2) * 26]);
    let d = `M${P[0][0] - 60} ${P[0][1] + 30}`, [px, py] = [P[0][0] - 60, P[0][1] + 30];
    P.forEach(([x, y], i) => { const yy = y + 24; d += nar && i === 4 ? ` C${W * 1.04} ${py} ${W * 1.04} ${yy} ${x} ${yy}` : ` C${(px + x) / 2} ${py} ${(px + x) / 2} ${yy} ${x} ${yy}`; px = x; py = yy; });
    const o = P[nx < 0 ? 6 : nx], ow = nar ? 34 : 50;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="height:${H}px" role="group" aria-label="歩みの灯籠"><path d="${d}" fill="none" stroke="#8A9479" stroke-width="${nar ? 14 : 20}" stroke-linecap="round" opacity=".5"/>
      ${P.map(([x, y], i) => `<g class="jb-lan" tabindex="0" role="button" data-i="${i}" aria-label="${STEP[i][0]}、${lit(i) ? '灯っています' : 'これから'}" transform="translate(${x} ${y})">${lit(i) ? '<circle r="32" fill="#F6B26B" opacity=".16"/><circle r="21" fill="#F6B26B" opacity=".24"/>' : ''}<path d="M0-24v7" stroke="#F6F1E7" stroke-width="2"/><path d="M-11-9q11-13 22 0l3 22q-14 5-28 0z" fill="${lit(i) ? '#F6B26B' : '#3B4A3C'}" stroke="#F6F1E7" stroke-width="2" stroke-linejoin="round"/><rect class="hit" x="-26" y="-28" width="52" height="78" rx="12" fill="transparent"/><text y="42" text-anchor="middle">${STEP[i][0]}</text></g>`).join('')}
      <image href="img/owl-night.png" width="${ow}" height="${ow * 1.17}" x="${o[0] - ow / 2}" y="${o[1] - ow * 1.17 - 26}" pointer-events="none"/></svg>`;
    $('.jb-lead', el).textContent = nx < 0 ? '7つの灯が、ぜんぶともっています。' : n ? `${n}つの灯がともっています。進んだところの灯籠を押してください。` : '進んだところの灯籠を押すと、灯がともります。どこからでも大丈夫です。';
    $('.jb-road .jb-src', el).textContent = '灯籠の中の「確かな進め方」は、オックスフォード大学・トロント大学などの研究者の論文をもとにしています';
    box.querySelectorAll('.jb-lan').forEach(g => press(g, () => step(+g.dataset.i)));
  }
  // 出典：原典へのリンクと「この研究の文献に入れる」。入れても、中身を読むのは先生
  const refHtml = k => `<div class="jb-ref">${whoOf(k) ? `<b class="jb-who">${whoOf(k)}</b>` : ''}<small>${esc(REF[k][0])}</small>${YOYAKU[k] ? `<details class="ym-in"><summary>要約を読む：${YOYAKU[k][1]}</summary>${yoyakuHtml(k)}</details>` : ''}<span><a href="https://doi.org/${encodeURI(REF[k][1])}" target="_blank" rel="noopener">原典のページ</a><button type="button" class="ghost small" data-ref="${k}">この研究の文献に入れる</button></span></div>`;
  function wireRefs(box) {
    box.querySelectorAll('[data-ref]').forEach(b => b.onclick = async () => {
      b.disabled = true; const [line, doi] = REF[b.dataset.ref], { putRef, refKey, findRef, loadBook } = await import('./checkbook.js');
      if (!findRef(await loadBook(), line)) await putRef(line, { status: 'ok', how: 'db', doi, src: 'Crossref・OpenAlex', note: '実在を確認（2026-12-23）。中身はまだ読んでいません' });
      await save(c => { c.refs = [...new Set([...(c.refs || []), refKey(line)])]; }); await reload(); b.textContent = '文献に入れました'; sky(); side();
    });
  }
  const reload = async () => { const x = await materials(); mat.refs = x.refs; okRefs = x.refs.filter(r => r.state === 'ok'); };
  function step(i) {
    const [n, q] = STEP[i], old = cur.step?.[i] || {};
    const s = openSheet({ title: n, html: `<p class="tz-q">${q}</p><label>ひとこと（書かなくても灯せます）<textarea rows="3">${esc(u(old.memo))}</textarea></label><details class="jb-how"><summary><span>この段階の、確かな進め方（${METHOD[i].length}）<small>${[...new Set(METHOD[i].map(x => WHO[x[2]]).filter(Boolean))].slice(0, 2).join('・')}などの研究者の論文をもとに</small></span></summary><ul>${METHOD[i].map(([w, d, r]) => `<li><b>${w}</b><p>${d}</p>${refHtml(r)}</li>`).join('')}</ul></details><div class="sheet-btns"><button type="button" class="ghost" data-k>言葉だけ残す</button><button type="button" class="primary" data-l>${old.lit ? '灯す前に戻す' : '灯をともす'}</button></div>` });
    wireRefs(s.body);
    const put = async on => { await save(c => { (c.step ||= {})[i] = { lit: on, memo: m($('textarea', s.body).value.trim()) }; }); s.close(); road(); $(`.jb-lan[data-i="${i}"]`, el)?.focus({ preventScroll: true }); };
    $('[data-k]', s.body).onclick = () => put(!!old.lit); $('[data-l]', s.body).onclick = () => put(!old.lit);
  }

  // ---------- ② まとめ ----------
  el.querySelectorAll('[data-f]').forEach(t => t.addEventListener('input', () => { if (t === body) { grow(); $('[data-undo]', el).hidden = true; } kept(save(c => { c[t.dataset.f] = m(t.value); })); }));
  for (const k of ['title', 'toi', 'body']) f(k).addEventListener('change', () => riron());
  // 「明らかにしたいこと」が変わったら、前の言い方も残す（同じ日は最後の1つだけ）
  f('toi').addEventListener('change', async () => { const t = m(f('toi').value.trim()); if (!t) return; await save(c => { const L = c.toiLog ||= [], z = L.at(-1); if (z?.t === t) return; if (z && day(z.at) === day(now())) L.pop(); L.push({ at: now(), t }); }); log(); });
  function log() { const L = cur.toiLog || [], d = $('.jb-log', el); d.hidden = L.length < 2; $('summary', d).textContent = `問いの移り変わり（${L.length}）`; $('ul', d).innerHTML = [...L].reverse().map(x => `<li><small>${day(x.at)}</small><p>${esc(u(x.t))}</p></li>`).join(''); }
  toiBar(f('toi'), 'jibun');
  let before = '';
  async function insert(text, btn) {
    before = body.value; body.value = body.value.trim() ? body.value.replace(/\s+$/, '') + '\n\n' + text : text; grow();
    await kept(save(c => { c.body = m(body.value); })); await countSave(1); btn.textContent = '入れました'; note('まとめの最後に入れました'); $('[data-undo]', el).hidden = false;
  }
  $('[data-undo]', el).onclick = async e => { body.value = before; grow(); e.target.hidden = true; await save(c => { c.body = m(before); }); await countSave(-1); note('1つ戻しました'); side(); };
  function side() {
    const own = (cur.qs || []).flatMap(q => q.a.map(a => ({ id: a.id, at: a.at, src: '問いと考え', ctx: u(q.t), text: u(a.t) }))), steps = Object.entries(cur.step || {}).filter(([, s]) => s.memo).map(([i, s]) => ({ id: 'step' + i, at: '', src: `歩み「${STEP[i][0]}」`, text: u(s.memo) }));
    const words = [...own, ...steps, ...mat.words].sort((a, b) => (b.at || '').localeCompare(a.at || '')), mine = new Set(cur.refs || []), refs = [...okRefs].sort((a, b) => mine.has(b.id.slice(1)) - mine.has(a.id.slice(1)));
    const li = x => `<li><small>${[x.at && !x.ref ? day(x.at) : '', x.ref ? '' : x.src, x.ctx].filter(Boolean).map(esc).join('・')}</small><p>${esc(x.text)}</p><button type="button" class="ghost small" data-put="${esc(x.id)}">まとめに入れる</button></li>`;
    const cut = (l, n) => `<ul>${l.slice(0, n).map(li).join('')}</ul>${l.length > n ? `<details><summary>ほか${l.length - n}件も見る</summary><ul>${l.slice(n).map(li).join('')}</ul></details>` : ''}`;
    $('.jb-side', el).innerHTML = `<h3>まとめに使えるもの</h3><h4>書いた言葉${words.length ? ` <small class="note">${words.length}</small>` : ''}</h4>${words.length ? cut(words, 3) : '<p class="note">「問いと考え」と<a href="#room/memo">メモ帳</a>に書いたことが、ここに並びます。</p>'}
      <h4>確かめた文献${refs.length ? ` <small class="note">${refs.length}</small>` : ''}</h4>${refs.length ? cut(refs, 2) : '<p class="note"><a href="#room/lookup">文献・数字の確認</a>で確かめた文献が、ここに並びます。</p>'}`;
    $('.jb-side', el).querySelectorAll('[data-put]').forEach(b => b.onclick = () => insert([...words, ...refs].find(y => y.id === b.dataset.put).text, b));
  }

  // ---------- ②' いま言えること：1文ずつ、根拠と結んで育てる ----------
  let openC = '';
  const allRef = k => mat.refs.find(r => r.id === 'r' + k), sig = c => [...(c.up || []).map(k => '+' + k), ...(c.down || []).map(k => '-' + k)].sort().join('|') + '|' + [...(c.up || []), ...(c.down || [])].map(k => allRef(k)?.state || '').join('');
  const motoSpan = k => `<small class="jb-src">${MOTO[k].b}</small>`;
  // 作り手の方針：考えが湧くのは、指示・命令・ヒントからではなく、極上の質問から。t＝たしかめる問い、d＝その先へ連れていく問い（はい・いいえで終わらない形）
  // トモリの問い。文献の結びつきだけを見て選ぶ（中身は読まない・AIは使わない）
  function askOf(c) {
    const links = [...(c.up || []), ...(c.down || [])];
    if (links.some(k => allRef(k)?.state === 'warn')) return { t: 'つないだ文献に、撤回などの知らせがあります。この文は、まだ言えますか', d: 'この文献がなくても、この文を言える理由は残りますか' };
    if (!c.up?.length && c.ok?.sig !== sig(c)) return { t: 'この文を支える文献は、どれですか。先生ご自身の調査なら、そのままで大丈夫です', d: 'この文は、だれの、どんな言葉や場面から生まれましたか' };
    if (c.ok?.sig === sig(c) && Date.now() - new Date(c.ok.at) < 90 * 864e5) return null;
    return c.down?.length ? { t: '食いちがう文献があります。この文は、まだ言えますか', d: 'どちらも正しいとしたら、何がちがう場面を見ているのでしょう' } : { t: 'この文は、まだ言えますか', d: c.log?.length ? '前の言い方から、先生の中でいちばん変わったのは何ですか' : 'この文をいちばん聞かせたいのは、だれですか。その人は、何と言いそうですか' };
  }
  // 「文献の地図」で、結んだ文献と食いちがう所が見つかっている文献
  async function against(c) { const s = new Set(); for (const mp of await db.getKV('bunkenMap', [])) for (const it of mp.diff || []) { const ks = it.q.map(([i]) => mp.refs[i]?.k); if (ks.some(k => c.up?.includes(k))) ks.forEach(k => k && !c.up.includes(k) && s.add(k)); } return s; }
  function claims(focus) {
    const C = cur.cl || [], box = $('.jb-cl', el);
    const row = c => { const q = askOf(c), on = c.id === openC, chips = [c.up?.length ? `支える ${c.up.length}` : '', c.down?.length ? `食いちがう ${c.down.length}` : '', c.open ? 'まだ分からないこと' : ''].filter(Boolean).join('・');
      const list = (ks, h) => ks?.length ? `<h5>${h}</h5><ul>${ks.map(k => { const r = allRef(k); return `<li>${esc(r ? r.text : '（記録から消えた文献）')}${r && r.state !== 'ok' ? ` <b class="un">${r.state === 'warn' ? '⚠ 撤回などの知らせ' : '未確認'}</b>` : ''}</li>`; }).join('')}</ul>` : '';
      return `<li class="jb-c${on ? ' on' : ''}" data-c="${esc(c.id)}"><button type="button" class="jb-ct" aria-expanded="${on}"><i class="${q ? 'ask' : 'ok'}" aria-hidden="true"></i><span>${esc(u(c.t))}<small>${chips || 'まだ結んでいません'}${q ? '・トモリの問いがあります' : ''}</small></span></button>
        ${on ? `<div class="jb-cb">${q ? `<div class="jb-cq"><img src="img/owl.png" width="34" height="34" alt=""><p>${q.t}<small>${q.d}</small></p></div>` : `<p class="note">${day(c.ok.at)} に「まだ言える」と確かめました</p>`}
          <div class="jb-pair"><button type="button" class="jb-m" data-up><b>支える文献を結ぶ</b>${motoSpan('tsunagu')}</button><button type="button" class="jb-m" data-down><b>食いちがう文献を結ぶ</b>${motoSpan('tsunagu')}</button></div>
          ${list(c.up, '支える文献')}${list(c.down, '食いちがう文献')}
          <label>まだ分からないこと<textarea rows="2" data-open placeholder="この文について、まだ言えないことは何ですか">${esc(u(c.open))}</textarea></label>
          <div class="jb-pair"><button type="button" class="jb-m" data-still><b>まだ言えます</b>${motoSpan('ikiru')}</button><button type="button" class="jb-m" data-say><b>言い直す</b>${motoSpan('ikiru')}</button></div>
          ${c.log?.length ? `<details class="jb-hist"><summary>この文の歩み（${c.log.length + 1}）</summary><ul>${[{ at: c.at, t: c.t }, ...[...c.log].reverse()].map(x => `<li><small>${day(x.at)}</small><p>${esc(u(x.t))}</p></li>`).join('')}</ul></details>` : ''}
          <div class="row"><button type="button" class="ghost small" data-cdel>この文を消す</button></div></div>` : ''}</li>`; };
    box.innerHTML = `<h4>いま言えること</h4><button type="button" class="jb-moto" data-moto><span>オックスフォード大学・ケンブリッジ大学・ハーバード大学医学部の研究者の考えをもとにした、まとめ方です</span><small>くわしく見る ›</small></button>
      <ul class="jb-clist">${C.map(row).join('')}</ul>
      <label>${C.length ? 'もう1文' : 'いま言えることを、1文で'}<textarea rows="2" data-cn placeholder="例：強みに目を向けると、働き続けやすくなる"></textarea></label>
      <div class="jb-pair"><button type="button" class="jb-m" data-cadd><b>この1文を足す</b>${motoSpan('tsugi')}</button>${C.length ? `<button type="button" class="jb-m" data-cflow><b>文章に並べる</b><small class="jb-src">言えることと文献を、下の「まとめの文章」へ</small></button>` : ''}</div>
      <p class="note">先に先生が書き、トモリの問いは、そのあとに出ます。${MOTO.saki.b}しています。問いで返すのは、${MOTO.toi.b}しています。</p>`;
    const cn = $('[data-cn]', box);
    $('[data-moto]', box).onclick = moto;
    $('[data-cadd]', box).onclick = async () => { const t = cn.value.trim(); if (!t) { cn.focus(); return; } const id = db.uid(); await kept(save(s => (s.cl ||= []).push({ id, at: now(), t: m(t), up: [], down: [], open: '', log: [] }))); openC = id; claims(); $(`[data-c="${id}"] .jb-ct`, box)?.focus({ preventScroll: true }); };
    $('[data-cflow]', box)?.addEventListener('click', async e => {
      const cite = k => { const r = allRef(k); if (!r || r.state !== 'ok') return ''; const x = r.text.match(/^(.+?)[\s.]*[（(](\d{4})/); return x ? `${x[1].split(',')[0].trim()}, ${x[2]}` : r.text.slice(0, 16); };
      const txt = C.map(c => { const a = (c.up || []).map(cite).filter(Boolean), b = (c.down || []).map(cite).filter(Boolean); return u(c.t).replace(/[。．.]+$/, '') + (a.length ? `（${a.join('; ')}）` : '') + '。' + (b.length ? `一方、食いちがう報告もある（${b.join('; ')}）。` : '') + (c.open ? `まだ分からないこと：${u(c.open).replace(/[。．.]+$/, '')}。` : ''); }).join('\n');
      const b = e.currentTarget.querySelector('b'); await insert(txt, b); setTimeout(() => { if (b.isConnected) b.textContent = '文章に並べる'; }, 2500);
    });
    box.querySelectorAll('.jb-c').forEach(li => {
      const c = C.find(x => x.id === li.dataset.c), on = (s, f) => $(s, li)?.addEventListener('click', f);
      on('.jb-ct', () => { openC = openC === c.id ? '' : c.id; claims(); $(`[data-c="${c.id}"] .jb-ct`, box)?.focus({ preventScroll: true }); });
      on('[data-up]', () => pickRefs(c, 'up')); on('[data-down]', () => pickRefs(c, 'down'));
      $('[data-open]', li)?.addEventListener('input', e => kept(save(() => { c.open = m(e.target.value); })));
      on('[data-still]', async () => { await kept(save(() => { c.ok = { at: now(), sig: sig(c) }; })); claims(); });
      on('[data-say]', () => { const s = openSheet({ title: '言い直す', html: `<p class="note">前の言い方は消えずに、日付つきで残ります。</p><label>いま言えること<textarea rows="3">${esc(u(c.t))}</textarea></label><div class="sheet-btns"><button type="button" class="primary" data-yes>この言い方にする</button></div>` }), t = $('textarea', s.body); t.focus();
        $('[data-yes]', s.body).onclick = async () => { const v = m(t.value.trim()); if (!v) { t.focus(); return; } s.close(); if (v !== c.t) await kept(save(() => { (c.log ||= []).push({ at: c.at, t: c.t }); c.t = v; c.at = now(); c.ok = { at: now(), sig: sig(c) }; })); claims(); }; });
      on('[data-cdel]', async () => { if (!await sheetConfirm('この文を消しますか？ 結んだ文献の記録は残ります。', { ok: '消す', cancel: 'やめる' })) return; await kept(save(s => { s.cl = s.cl.filter(x => x.id !== c.id); })); openC = ''; claims(); });
    });
  }
  async function pickRefs(c, k) {
    const other = k === 'up' ? 'down' : 'up', near = k === 'down' ? await against(c) : new Set(), mine = new Set(cur.refs || []), key = r => r.id.slice(1);
    const L = mat.refs.filter(r => !c[other]?.includes(key(r)) && (r.state !== 'warn' || c[k]?.includes(key(r)))).sort((a, b) => near.has(key(b)) - near.has(key(a)) || mine.has(key(b)) - mine.has(key(a)) || (b.state === 'ok') - (a.state === 'ok'));
    const s = openSheet({ title: k === 'up' ? '支える文献を結ぶ' : '食いちがう文献を結ぶ', html: `<p class="jb-src">${MOTO.tsunagu.b}した結び方です</p>${L.length ? `<div class="jb-pick">${L.map(r => `<label><input type="checkbox" value="${esc(key(r))}" ${c[k]?.includes(key(r)) ? 'checked' : ''} ${r.state === 'unk' && !c[k]?.includes(key(r)) ? 'disabled' : ''}><span>${esc(r.text)}${near.has(key(r)) ? ' <b class="jb-near">文献の地図で、食いちがう所あり</b>' : ''}${r.state === 'unk' ? ' <b class="un">未確認・先に確かめる</b>' : ''}</span></label>`).join('')}</div><div class="sheet-btns"><button type="button" class="primary" data-yes>これにする</button></div>` : '<p>結べる文献が、まだありません。「文献・数字の確認」で確かめた文献が、ここに並びます。</p><div class="sheet-btns"><a href="#room/lookup">文献・数字の確認へ</a></div>'}` });
    $('a[href^="#"]', s.body)?.addEventListener('click', () => s.close());
    $('[data-yes]', s.body)?.addEventListener('click', async () => { const v = [...s.body.querySelectorAll('input:checked')].map(x => x.value), seen = new Set(L.map(key)); s.close(); await kept(save(x => { c[k] = [...(c[k] || []).filter(y => !seen.has(y)), ...v]; x.refs = [...new Set([...(x.refs || []), ...v])]; })); claims(); sky(); side(); });
  }
  function moto() {
    const s = openSheet({ title: 'このまとめ方の、もとになった考え', html: `<p class="note">それぞれの研究者の考えをもとに、トモリの作り手が組み合わせた形です。大学がトモリを認めたり、薦めたりしているものではありません。</p>${['tsugi', 'tsunagu', 'ikiru', 'saki', 'toi'].map(k => motoCard(k, r => r.map(refHtml).join(''))).join('')}<p class="note">論文は要旨まで確かめました。引用する前に、原典を読んでください。</p><div class="sheet-btns"><a href="#room/matome">「研究のまとめ方」でゆっくり読む</a></div>` });
    wireRefs(s.body); $('a[href^="#"]', s.body).addEventListener('click', () => s.close());
  }

  // ---------- 確かな理論から考える ----------
  const addQ = async (t, src) => { await save(c => (c.qs ||= []).push({ id: db.uid(), at: now(), t: m(t), ...(src ? { src } : {}), a: [] })); sel = cur.qs.length - 1; qs(); riron(); $('.jb-qs', el).scrollIntoView({ block: 'start' }); const go = () => $('[data-an]', el)?.focus({ preventScroll: true }); go(); if (document.querySelector('dialog.closing')) setTimeout(go, 260); }; // 窓が閉じきると、押す前の場所へ戻されるので、もう一度
  function riron() {
    const Q = cur.qs || [], done = new Set(Q.map(q => q.src).filter(Boolean)), cnt = Object.fromEntries(LAYER.map(([k]) => [k, Q.filter(q => RIRON[q.src]?.l === k).length]));
    const text = [u(cur.title), u(cur.toi), u(cur.body), ...(cur.cl || []).map(c => u(c.t)), ...Q.flatMap(q => q.a.map(a => u(a.t)))].join('\n'), near = nearRiron(text, done), top = near.slice(0, 3), dark = LAYER.filter(([k]) => !cnt[k]);
    const card = ({ id, hit }) => { const r = RIRON[id], n = r.q.find(t => !Q.some(q => u(q.t) === t)) || r.q[0]; return `<li class="jb-rc"><small>${LAYER.find(l => l[0] === r.l)[1]}${hit.length ? `・研究の言葉「${esc(hit[0])}」から` : ''}</small><b>${byline(r)}</b><small class="jb-src">${rironFrom(id)}</small><p class="jb-rq">${n}</p><div class="row"><button type="button" data-tq="${id}">この問いで考える</button><button type="button" class="ghost small" data-th="${id}">どんな理論？</button></div></li>`; };
    $('.jb-ri', el).innerHTML = `<h3>確かな理論から考える</h3><p class="note">研究で広く使われてきた理論が、先生の研究に問いかけます。答えは書きません。出典は、すべて実在を確かめてあります。</p>
      <div class="jb-layer" role="group" aria-label="見た深さ">${LAYER.map(([k, n]) => `<button type="button" data-l="${k}" class="${cnt[k] ? 'on' : ''}" aria-label="${n}、${cnt[k] ? `問い${cnt[k]}つ` : 'まだ'}"><i aria-hidden="true"></i>${n}</button>`).join('')}</div>
      <p class="note">${!dark.length ? '5つの深さ、ぜんぶから考えました。' : done.size ? `まだ見ていない深さ：${dark.map(d => d[1]).join('・')}` : '心の奥から社会のしくみまで、5つの深さがあります。押すと、その深さの理論が出ます。'}</p>
      <ul class="jb-rl">${top.map(card).join('')}</ul>`;
    const box = $('.jb-ri', el);
    box.querySelectorAll('[data-tq]').forEach(b => b.onclick = () => addQ(b.closest('li').querySelector('.jb-rq').textContent, b.dataset.tq));
    box.querySelectorAll('[data-th]').forEach(b => b.onclick = () => theory(b.dataset.th));
    box.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const L = Object.entries(RIRON).filter(([, r]) => r.l === b.dataset.l), s = openSheet({ title: LAYER.find(l => l[0] === b.dataset.l)[1], html: `<div class="jb-tl">${L.map(([id, r]) => `<button type="button" class="ghost" data-ti="${id}"><b>${byline(r)}</b><small class="jb-src">${rironFrom(id)}</small><small>${r.x}</small></button>`).join('')}</div>` }); s.body.querySelectorAll('[data-ti]').forEach(g => g.onclick = () => { s.close(); theory(g.dataset.ti); }); });
  }
  function theory(id) {
    const r = RIRON[id], s = openSheet({ title: byline(r), html: `<p>${r.x}</p><h4>先生の研究への問い</h4><ul class="jb-tq">${r.q.map((t, i) => `<li><p>${t}</p><button type="button" class="small" data-q="${i}">この問いで考える</button></li>`).join('')}</ul><h4>気をつけること</h4><p>${r.care}</p><h4>出典：もとの文献と、その後の研究</h4>${refsOf(id).map(refHtml).join('')}<p class="note">説明はトモリのまとめです。論文に引用する前に、原典を読んでください。</p>` });
    wireRefs(s.body); s.body.querySelectorAll('[data-q]').forEach(b => b.onclick = async () => { s.close(); await addQ(r.q[+b.dataset.q], id); });
  }

  // ---------- ③ 問いと考え：答えは消さずに重ねる（年輪） ----------
  let sel = Math.max(0, (cur.qs || []).length - 1);
  function rings(Q) {
    const tot = Q.reduce((a, q) => a + 30 + q.a.length * 10, 0), k = Math.min(1, 180 / tot); let r = 26; const R = 26 + tot * k + 8; // 輪の大きさに合わせて切り取る（はじめの1つでも小さく見えないように）
    return `<svg class="jb-rings" viewBox="${220 - R} ${220 - R} ${R * 2} ${R * 2}" role="group" aria-label="問いの年輪">${Q.map((q, i) => { const w = (30 + q.a.length * 10) * k, on = i === sel, g = `<g class="jb-ring" data-i="${i}" tabindex="0" role="button" aria-label="${i + 1}つめの問い、考え${q.a.length}つ"><circle cx="220" cy="220" r="${r + w / 2}" fill="none" stroke="${on ? '#F7E3CF' : '#EDEFE4'}" stroke-width="${Math.max(2, w - 2)}"/>${q.a.map((_, j) => `<circle cx="220" cy="220" r="${r + (j + 1) * w / (q.a.length + 1)}" fill="none" stroke="#7A8B6F" stroke-width="2.5"/>`).join('')}<circle cx="220" cy="220" r="${r + w - 1}" fill="none" stroke="${on ? '#E08A3C' : '#4F5D47'}" stroke-width="${on ? 4 : 2}" ${q.a.length ? '' : 'stroke-dasharray="3 8" stroke-linecap="round"'}/></g>`; r += w; return g; }).join('')}<circle cx="220" cy="220" r="20" fill="#7A8B6F"/></svg>`;
  }
  // 考えが重なるごとに、根拠→別の説明→反対の結果→当てはまらない人→変わったこと、と1つずつ問う（書かなくてもよい）
  const lv = q => q.a.length < FUKAMERU.length ? q.a.length : 0;
  function qs() {
    const Q = cur.qs || [], q = Q[sel], box = $('.jb-qbody', el);
    box.innerHTML = `${q ? `<div class="jb-q2">${rings(Q)}<div><p class="note">${day(q.at)} の問い（${sel + 1} / ${Q.length}）${Q.length > 1 ? '　輪を押すと、ほかの問いが出ます' : ''}</p><p class="tz-q">${esc(u(q.t))}</p>${RIRON[q.src] ? `<button type="button" class="ghost small jb-from" data-from>${byline(RIRON[q.src])}の見方</button>` : ''}
        ${q.a.map(a => `<div class="jb-a"><small>${day(a.at)}${a.k ? '・' + FUKAMERU[a.k] : ''}</small><p>${esc(u(a.t))}</p></div>`).join('')}
        <label><span class="jb-dan">${FUKAMERU[lv(q)]}</span>${[2, 3].includes(lv(q)) ? `<small class="jb-src">${MOTO.tsuyoi.b}（1964年の「強い推論」）</small>` : ''}<textarea rows="3" data-an placeholder="途中の考えで大丈夫です"></textarea></label><div class="row"><button type="button" class="primary" data-add>重ねる</button><button type="button" class="ghost" data-mic hidden>🎙 声で書く</button>${q.a.length ? '<button type="button" class="ghost" data-cite>確かめた文献を添える</button><button type="button" class="ghost small" data-pop>↶ 1つ戻す</button>' : ''}</div></div></div>` : '<p>まだ問いはありません。1つ選ぶところから始められます。</p>'}
      <div class="row"><button type="button" class="${q ? 'ghost' : 'primary'}" data-ask>トモリから問いをもらう</button><button type="button" class="ghost" data-own>自分で問いを書く</button></div>`;
    box.querySelectorAll('.jb-ring').forEach(g => press(g, () => { sel = +g.dataset.i; qs(); }));
    const an = $('[data-an]', box);
    if (q) {
      let stop = null; const mic = $('[data-mic]', box); voiceStatus().then(v => { mic.hidden = !v.ok; }); // 端末の中だけで聞き取れるときだけ出す
      mic.onclick = () => { if (stop) { stop(); stop = null; mic.textContent = '🎙 声で書く'; return; } mic.textContent = '■ 止める'; stop = listen(an, st => { if (st !== 'start') { stop = null; mic.textContent = '🎙 声で書く'; } }); };
      $('[data-add]', box).onclick = async () => { const t = an.value.trim(); if (!t) { an.focus(); return; } await save(() => q.a.push({ id: db.uid(), at: now(), t: m(t), ...(lv(q) ? { k: lv(q) } : {}) })); await checkWrote(); qs(); side(); riron(); };
      $('[data-from]', box)?.addEventListener('click', () => theory(q.src));
      $('[data-cite]', box)?.addEventListener('click', () => {
        const mine = new Set(cur.refs || []), L = [...okRefs].sort((a, b) => mine.has(b.id.slice(1)) - mine.has(a.id.slice(1)));
        const s = openSheet({ title: '確かめた文献を添える', html: L.length ? `<div class="jb-tl">${L.map((r, i) => `<button type="button" class="ghost" data-c="${i}">${esc(r.text)}</button>`).join('')}</div>` : '<p>確かめた文献が、まだありません。理論の「出典」か「文献・数字の確認」から入れられます。</p>' });
        s.body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { s.close(); an.value = (an.value.trim() ? an.value.trimEnd() + '\n' : '') + '（' + L[+b.dataset.c].text + '）'; an.focus(); });
      });
      $('[data-pop]', box)?.addEventListener('click', async () => { const x = q.a.at(-1), draft = an.value; await save(() => q.a.pop()); qs(); side(); $('[data-an]', el).value = u(x.t) + (draft ? '\n' + draft : ''); });
    }
    $('[data-ask]', box).onclick = async e => { const d = new Date(), n = ASK.length, s = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(), t = ASK.map((_, i) => ASK[(s + i) % n]).find(t => !Q.some(q => u(q.t) === t)); if (!t) { e.target.disabled = true; e.target.textContent = 'トモリの問いは、これでぜんぶです'; return; } await addQ(t); };
    $('[data-own]', box).onclick = () => { const s = openSheet({ title: '自分で問いを書く', html: '<label>問い<textarea rows="3" placeholder="いま、気になっていること"></textarea></label><div class="sheet-btns"><button type="button" class="primary" data-yes>この問いを置く</button></div>' }); const t = $('textarea', s.body); t.focus(); $('[data-yes]', s.body).onclick = async () => { if (!t.value.trim()) { t.focus(); return; } const v = t.value.trim(); s.close(); await addQ(v); }; };
  }

  // ---------- ④ この研究の文献：確かめた文献だけが灯る。線は「文献の地図」で見つかった、同じ所・食いちがう所 ----------
  async function sky() {
    const box = $('.jb-skybox', el), W = box.clientWidth; if (!W) return;
    const R = (cur.refs || []).map(k => mat.refs.find(r => r.id === 'r' + k)).filter(Boolean), n = R.length, on = R.filter(r => r.state === 'ok').length;
    $('.jb-skyn', el).textContent = n ? `${n}本のうち${on}本を確かめました。星を押すと、文献が出ます。` : mat.refs.length ? '文献の記録から、この研究で使うものをえらぶと、星になって並びます。' : 'まだ文献の記録がありません。文献を確かめると、ここで選べるようになります。';
    if (!n) { box.innerHTML = ''; return; }
    const cols = Math.max(2, Math.floor(W / 170)), rows = Math.ceil(n / cols), H = Math.max(200, rows * 110), at = {};
    R.forEach((r, i) => { const c = i % cols, y = Math.floor(i / cols), k = Math.min(cols, n - y * cols); at[r.id.slice(1)] = [W * (c + .5) / k, H * (y + .5) / rows + Math.sin(i * 2.3 + 1) * (rows > 1 ? 16 : 40) - 12]; });
    const line = {}; for (const mp of await db.getKV('bunkenMap', [])) for (const kind of ['same', 'diff']) for (const it of mp[kind] || []) { const ks = it.q.map(([i]) => mp.refs[i]?.k).filter(k => at[k]); ks.slice(1).forEach((k, i) => { line[[ks[i], k].sort().join('\n') + kind] = [ks[i], k, kind]; }); }
    const L = Object.values(line);
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="height:${H}px" role="group" aria-label="文献の星">${L.map(([a, b, k]) => `<line x1="${at[a][0]}" y1="${at[a][1]}" x2="${at[b][0]}" y2="${at[b][1]}" stroke="${k === 'same' ? '#F6B26B' : '#CBD2C2'}" stroke-width="2" ${k === 'same' ? '' : 'stroke-dasharray="3 6"'} opacity=".8"/>`).join('')}
      ${R.map((r, i) => { const [x, y] = at[r.id.slice(1)], t = r.text; return `<g class="jb-star" tabindex="0" role="button" data-i="${i}" aria-label="${esc(t)}、${r.state === 'ok' ? '確かめた' : '未確認'}" transform="translate(${x} ${y})">${r.state === 'ok' ? '<circle r="20" fill="#F6B26B" opacity=".2"/><circle r="8" fill="#F6B26B"/>' : '<circle r="8" fill="#2C382E" stroke="#CBD2C2" stroke-width="2" stroke-dasharray="3 4"/>'}<circle class="hit" r="24" fill="transparent"/><text y="38" text-anchor="middle">${esc(t.length > 10 ? t.slice(0, 10) + '…' : t)}</text>${r.state === 'ok' ? '' : '<text y="55" text-anchor="middle" class="un">未確認</text>'}</g>`; }).join('')}</svg>${L.length ? '<p class="jb-key">実線＝同じ所がある　点線＝食いちがう所がある（「文献の地図」から）</p>' : ''}`;
    box.querySelectorAll('.jb-star').forEach(g => press(g, () => { const r = R[+g.dataset.i], s = openSheet({ title: r.state === 'ok' ? '確かめた文献' : r.state === 'warn' ? '⚠ 撤回などの知らせがある文献' : '未確認の文献', html: `<p>${esc(r.text)}</p>${r.doi || r.url ? `<p><a href="${esc(r.doi ? 'https://doi.org/' + encodeURI(r.doi) : r.url)}" target="_blank" rel="noopener">元のページを開く</a></p>` : ''}<div class="sheet-btns"><button type="button" class="ghost" data-off>この研究から外す</button><a href="#room/checkbook">文献の記録をひらく</a></div>` }); $('a[href^="#"]', s.body).onclick = () => s.close(); $('[data-off]', s.body).onclick = async () => { await save(c => { c.refs = c.refs.filter(k => 'r' + k !== r.id); }); s.close(); sky(); side(); }; }));
  }
  $('[data-refs]', el).onclick = () => {
    const has = new Set(cur.refs || []);
    const s = openSheet({ title: 'この研究の文献をえらぶ', html: mat.refs.length ? `<div class="jb-pick">${mat.refs.map(r => `<label><input type="checkbox" value="${esc(r.id.slice(1))}" ${has.has(r.id.slice(1)) ? 'checked' : ''}><span>${esc(r.text)}${r.state === 'ok' ? '' : ' <b class="un">未確認</b>'}</span></label>`).join('')}</div><div class="sheet-btns"><button type="button" class="primary" data-yes>これにする</button></div>` : '<p>まだ文献の記録がありません。「文献・数字の確認」で確かめると、ここで選べます。</p><div class="sheet-btns"><a href="#room/lookup">文献・数字の確認へ</a></div>' });
    $('a[href^="#"]', s.body)?.addEventListener('click', () => s.close());
    $('[data-yes]', s.body)?.addEventListener('click', async () => { const v = [...s.body.querySelectorAll('input:checked')].map(x => x.value), seen = new Set(mat.refs.map(r => r.id.slice(1))); await save(c => { c.refs = [...(c.refs || []).filter(k => v.includes(k) || !seen.has(k)), ...v.filter(k => !has.has(k))]; }); s.close(); sky(); side(); });
  };

  // ---------- 研究を行き来する ----------
  el.querySelectorAll('[data-study]').forEach(b => b.onclick = () => go(b.dataset.study));
  $('[data-new]', el)?.addEventListener('click', async () => { const id = db.uid(); await edit(l => { l.push({ id, at: now(), title: '', toi: '', body: '' }); }); await go(id); f('toi').focus(); });
  $('[data-del]', el)?.addEventListener('click', async () => {
    if (!await sheetConfirm(`「${f('title').value.trim() || 'この研究'}」を消しますか？ まとめ・歩み・問いと考えが消えます。メモ帳と文献の記録は残ります。`, { ok: '消す', cancel: 'やめる' })) return;
    await edit(l => l.filter(x => x.id !== cur.id)); await redraw();
  });
  $('.room-card[href="#room/kaken"]', el).addEventListener('click', nextFromDesk); // 書きかけの申請書があれば、最後の一文から

  road(); log(); side(); claims(); riron(); qs(); await sky();
  let w = innerWidth; const re = () => { if (!el.isConnected || !$('.jb-road', el)) { removeEventListener('resize', re); return; } if (innerWidth !== w) { w = innerWidth; road(); sky(); } }; addEventListener('resize', re);
}
