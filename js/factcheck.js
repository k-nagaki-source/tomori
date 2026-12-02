// 裏取りの手がかり（調べ物の窓）
// ・端末の中だけ：文献リストの取り出し、出典のない数字の文さがし、調べ先リンクづくり（0円・どこにも送らない）
// ・押したときだけ外へ：文献リストの「1行」を、公開の論文データベース Crossref に照らす（AIではない・無料）。
//   送るのは名前の鍵を通したあとの文献の行だけ。論文の本文は送らない。査読の部屋からは使わない。
// 確かめられないものは必ず「未確認」と書く。見つかったように見えても、最後は先生の目で確かめる。

const enc = encodeURIComponent;
export const LINKS = {
  cinii: q => ['CiNii', `https://cir.nii.ac.jp/all?q=${enc(q)}`],
  jstage: q => ['J-STAGE', `https://www.jstage.jst.go.jp/result/global/-char/ja?globalSearchKey=${enc(q)}`],
  scholar: q => ['Google Scholar', `https://scholar.google.com/scholar?q=${enc(q)}`],
  pubmed: q => ['PubMed', `https://pubmed.ncbi.nlm.nih.gov/?term=${enc(q)}`],
  estat: q => ['e-Stat（政府統計）', `https://www.e-stat.go.jp/stat-search?page=1&query=${enc(q)}`],
  gov: q => ['国の資料（go.jp）', `https://www.google.com/search?q=${enc(q + ' site:go.jp')}`],
};
const linkRow = (q, keys) => keys.map(k => { const [n, u] = LINKS[k](q); return `<a href="${u}" target="_blank" rel="noopener">${n}</a>`; }).join('');

const REF_HEAD = /^\s*(引用文献|参考文献|文献|References)\s*$/;

// 文献リストの行を取り出す（見出しの次から）
export function extractRefs(chapters) {
  const ch = chapters.find(c => REF_HEAD.test(c.title));
  if (!ch) return [];
  return ch.text.split(/\r?\n/).map(s => s.trim()).filter(s => s.length > 12 && /(19|20)\d{2}/.test(s));
}

// 出典のない数字の文（％・割・人・倍など）。同じ文に（著者, 年）があれば除く。
export function numberClaims(chapters) {
  const out = [];
  for (const c of chapters) {
    if (REF_HEAD.test(c.title)) continue;
    for (const s of c.text.replace(/\n/g, '').split(/(?<=。)/)) {
      if (!/[0-9０-９]+(?:[.．][0-9０-９]+)?\s*(?:%|％|割|人|名|倍|件|万|億|ポイント)/.test(s)) continue;
      if (/[（(][^）)]*(?:19|20)\d{2}[a-z]?[）)]/.test(s)) continue;
      if (/本研究|本調査|対象者|回答者|参加者|分析の結果|結果[、,]/.test(s)) continue; // 自分の研究の結果はのぞく
      out.push({ chapter: c.title, text: s.trim() });
    }
  }
  return out.slice(0, 20);
}

// 文の中の、調べるときの手がかりになる言葉
export function keywords(s, n = 4) {
  const words = (s.match(/[一-鿿゠-ヿ]{2,}|[A-Za-z]{4,}/g) || []).filter(w => !/^(である|ある|おり|こと|もの|ため|など|による|された|している|について|における)$/.test(w));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, n).join(' ');
}

// 文献の行から、題名らしいところを取る（調べ先リンク用）
export function refQuery(line) {
  const t = line.match(/[「『](.+?)[」』]/)?.[1] || line.match(/\)\.?\s*([^.]{8,}?)\./)?.[1] || line.match(/[）)]\s*[．.]?\s*(.{8,60}?)[．.。]/)?.[1];
  return (t || line.replace(/^[^（(]*[（(](19|20)\d{2}[a-z]?[）)][．.]?\s*/, '').slice(0, 60)).trim();
}

const norm = s => (s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');

// Crossref に照らす。{status: 'ok'|'year'|'unk', doi, title, year}
export async function verifyRef(line, retry = 1) {
  const v = await verifyOnce(line);
  if (v.why && retry > 0) { await new Promise(r => setTimeout(r, 1500)); return verifyRef(line, retry - 1); }
  return v;
}
async function verifyOnce(line) {
  const year = line.match(/(19|20)\d{2}/)?.[0];
  try {
    const r = await fetch(`https://api.crossref.org/works?rows=3&select=DOI,title,issued,container-title&query.bibliographic=${enc(line.slice(0, 300))}`);
    if (!r.ok) return { status: 'unk', why: `つながりませんでした（${r.status}）` };
    const items = (await r.json()).message?.items || [];
    const L = norm(line);
    let best = null;
    for (const it of items) {
      const t = it.title?.[0] || ''; const nt = norm(t);
      if (nt.length < 6) continue;
      const hit = L.includes(nt) ? 1 : (() => { let m = 0; for (let i = 0; i + 4 <= nt.length; i += 4) if (L.includes(nt.slice(i, i + 4))) m++; return m / Math.max(1, Math.floor(nt.length / 4)); })();
      const y = String(it.issued?.['date-parts']?.[0]?.[0] || '');
      if (!best || hit > best.hit) best = { hit, doi: it.DOI, title: t, year: y, journal: it['container-title']?.[0] || '' };
    }
    if (best && best.hit >= 0.7) return { ...best, status: !year || best.year === year ? 'ok' : 'year' };
    return { status: 'unk', cand: best && best.hit >= 0.5 ? best : null };
  } catch { return { status: 'unk', why: 'つながりませんでした（オフラインなど）' }; }
}

// 論文の部屋の「調べ物の窓」に出す
export function renderFactPane(el, p, show, opts = {}) {
  const refs = extractRefs(p.chapters);
  const nums = numberClaims(p.chapters);
  const cites = (p.mech || []).filter(m => m.kind === '引用');
  el.innerHTML = `
    <details class="fc" open><summary><b>📚 文献リスト ${refs.length}件</b></summary>
      ${refs.length ? `<p class="note">「確かめる」を押すと、文献の行だけを公開の論文データベース（Crossref）に照らします。AIではなく、本文も送りません。日本語の文献は見つからないことが多いので、そのときは下のリンクから。</p>
      <button type="button" class="small" id="fc-run">文献をまとめて確かめる</button>
      <ol class="fc-refs">${refs.map((r, i) => `<li data-i="${i}"><span class="fc-st">—</span> ${esc(show(r))}<div class="fc-links">${linkRow(refQuery(show(r)), ['cinii', 'jstage', 'scholar', 'pubmed'])}</div></li>`).join('')}</ol>`
      : '<p class="note">「引用文献」「参考文献」の見出しが見つかりませんでした。</p>'}
    </details>
    <details class="fc" ${cites.length ? 'open' : ''}><summary><b>🔗 本文と文献リストの食い違い ${cites.length}件</b></summary>
      ${cites.length ? `<ul class="fc-list">${cites.map(c => `<li>${esc(c.hint)}<br><small>${esc(show(c.snippet || ''))}</small></li>`).join('')}</ul>` : '<p class="note">見つかりませんでした（端末の中で照らしています）。</p>'}
    </details>
    <details class="fc" ${nums.length ? 'open' : ''}><summary><b>🔢 出典が書かれていない数字 ${nums.length}件</b></summary>
      ${nums.length ? `<p class="note">学生自身の結果ではない数字に、出典がついていないかもしれない文です。調べ先の候補を出しています（どれも検索ページを開くだけ）。</p>
      <ul class="fc-list">${nums.map(n => { const s = show(n.text); const k = keywords(s); return `<li>${esc(s.length > 90 ? s.slice(0, 90) + '…' : s)}<br><small class="note">${esc(n.chapter)}　手がかり：${esc(k)}</small><div class="fc-links">${linkRow(k, ['estat', 'gov', 'cinii', 'scholar'])}</div></li>`; }).join('')}</ul>` : '<p class="note">見つかりませんでした。</p>'}
    </details>`;
  const run = el.querySelector('#fc-run');
  if (run) run.onclick = async () => {
    if (!confirm(`文献リストの${refs.length}行を、公開の論文データベース（Crossref）に照らします。\n送るのは文献の行だけです（名前の鍵を通したもの）。本文は送りません。AIは使いません。0円です。\n\nよろしいですか？`)) return;
    run.disabled = true; run.textContent = '確かめています…';
    for (const [i, r] of refs.entries()) {
      const li = el.querySelector(`li[data-i="${i}"]`); const st = li.querySelector('.fc-st');
      if (opts.guard && opts.guard(r).length) { st.className = 'fc-st unk'; st.textContent = '送らず'; continue; }
      st.textContent = '…';
      const v = await verifyRef(r);
      st.className = 'fc-st ' + v.status;
      st.textContent = v.status === 'ok' ? '確認できた' : v.status === 'year' ? '年がちがう？' : '未確認';
      if (v.doi) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">${v.status === 'year' ? `データベースでは${esc(v.year)}年。` : ''}<a href="https://doi.org/${esc(v.doi)}" target="_blank" rel="noopener">${esc(v.title).slice(0, 80)}</a> <small>${esc(v.journal)}</small></div>`);
      else if (v.cand) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">似た候補：<a href="https://doi.org/${esc(v.cand.doi)}" target="_blank" rel="noopener">${esc(v.cand.title).slice(0, 80)}</a>（同じものかは目で確かめてください）</div>`);
      else if (v.why) li.insertAdjacentHTML('beforeend', `<div class="fc-doi note">${esc(v.why)}</div>`);
      await new Promise(r => setTimeout(r, 400)); // 相手のサーバーにやさしく
    }
    run.textContent = '確かめ終わりました';
  };
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
