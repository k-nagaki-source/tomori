// 裏取りの手がかり（調べ物の窓）
// ・端末の中だけ：文献リストの取り出し、出典のない数字の文さがし、調べ先リンクづくり（0円・どこにも送らない）
// ・押したときだけ外へ：文献リストの「1行」を、公開の論文データベース Crossref に照らす（AIではない・無料）。
//   関連論文さがしは、章の言葉（4つほど）だけを OpenAlex に送る（AIではない・無料・鍵なしは1日の回数に上限）。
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

import { isRefHead, hanDigits } from './check.js';
const REF_HEAD = { test: isRefHead };
// 文献の年：かっこの中の年を先に、なければ行の最後の4桁（「…1910-1915，2020．」のページを年と読まない）
export const refYear = line => { const t = hanDigits(line); return t.match(/[（(]\s*((?:19|20)\d{2})[a-z]?\s*[）)]/)?.[1] || [...t.matchAll(/(?:19|20)\d{2}/g)].filter(m => !/[\d\-–]/.test(t[m.index - 1] || '') && !/[\d\-–]/.test(t[m.index + 4] || '')).map(m => m[0]).pop() || t.match(/(?:19|20)\d{2}/)?.[0]; };

// 文献リストの行を取り出す（見出しの次から）
export function extractRefs(chapters) {
  const ch = chapters.find(c => REF_HEAD.test(c.title));
  if (!ch) return [];
  return ch.text.split(/\r?\n/).map(s => s.trim()).filter(s => s.length > 12 && /(19|20)\d{2}/.test(hanDigits(s)));
}
// 文献リストの中で、年が読めずに照らせない行（黙って落とさず、件数を見せる）
export function refsNoYear(chapters) {
  const ch = chapters.find(c => REF_HEAD.test(c.title));
  return ch ? ch.text.split(/\r?\n/).map(s => s.trim()).filter(s => s.length > 12 && !/(19|20)\d{2}/.test(hanDigits(s))) : [];
}

// 出典のない数字の文（％・割・人・倍など）。同じ文に（著者, 年）があれば除く。
export function numberClaims(chapters) {
  const out = [];
  for (const c of chapters) {
    if (REF_HEAD.test(c.title)) continue;
    for (const s of (c.text.replace(/\n/g, '').match(/[^。]*。|[^。]+$/g) || [])) {
      if (!/[0-9０-９]+(?:[.．][0-9０-９]+)?\s*(?:%|％|割|人|名|倍|件|万|億|ポイント)/.test(s)) continue;
      if (/[（(][^）)]*(?:19|20)[\d０-９]{2}[a-z]?[^（(]*[）)]/.test(hanDigits(s))) continue;
      if (/\[\d{1,3}(?:[,\-–]\d{1,3})*\]|[^\d\s(（]\d{1,3}[)）][。、，,]?$|[^\d\s(（]\d{1,3}[)）](?=[。、，,])/.test(hanDigits(s))) continue; // 番号で出典を示している文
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

// 調べ先へ渡す言葉は、名前を伏せたままの文から作る（本名に戻した文からは作らない）。仮名（学生A など）も除く。
const safeWords = (masked, n) => keywords(masked.replace(/[一-鿿ぁ-んァ-ヶ]{1,6}[A-Z]{1,2}(?![a-zA-Z])/g, ' '), n);

// 引用の書き方のそろい（端末の中だけ）。特定の学会の規定ではなく「同じ論文の中でそろっているか」を見る。
export function styleCheck(refs, body) {
  const out = [];
  const add = (hint, list) => list.length && out.push({ hint, list: list.slice(0, 4) });
  const count = (re) => refs.filter(r => re.test(r));
  // 1) 年の書き方（日本語の文献どうし・英語の文献どうしで見る。日本語は全角、英語は半角、はよくある決まりなので）
  const isJa = r => /[ぁ-んァ-ン一-鿿]/.test(r);
  for (const [name, g] of [['日本語', refs.filter(isJa)], ['英語', refs.filter(r => !isJa(r))]]) {
    const yz = g.filter(r => /（(19|20)\d{2}[a-z]?）/.test(r)), yh = g.filter(r => /\((19|20)\d{2}[a-z]?\)/.test(r)), yn = g.filter(r => !/[（(](19|20)\d{2}[a-z]?[）)]/.test(r));
    if ([yz, yh, yn].filter(x => x.length).length > 1) add(`${name}の文献で、発行年の書き方がまざっています（全角かっこ${yz.length}件・半角かっこ${yh.length}件・かっこなし${yn.length}件）`, [...(yz.length <= yh.length ? yz : yh), ...yn]);
  }
  // 2) 日本語文献の区切り記号
  const ja = refs.filter(r => /[ぁ-んァ-ン一-鿿]/.test(r));
  const p1 = ja.filter(r => /．/.test(r)), p2 = ja.filter(r => /[^0-9A-Za-z]\.\s?/.test(r) && !/．/.test(r));
  if (p1.length && p2.length) add(`日本語の文献で、区切りの「．」と「.」がまざっています`, p1.length <= p2.length ? p1 : p2);
  const c1 = ja.filter(r => /，/.test(r)), c2 = ja.filter(r => /、/.test(r) && !/，/.test(r));
  if (c1.length && c2.length) add(`日本語の文献で、「，」と「、」がまざっています`, c1.length <= c2.length ? c1 : c2);
  // 3) ページ・巻号の抜け
  add('ページ（例：10-20）が見当たらない文献があります（本・ウェブ資料なら問題ないこともあります）', refs.filter(r => !/\d+\s*[-–—‐－~～]\s*\d+|pp?\.\s*\d+|\d+\s*頁|e\d{3,}/.test(r)));
  // 4) DOIの書き方
  const d1 = count(/doi:\s*10\./i), d2 = count(/https?:\/\/(dx\.)?doi\.org\//i);
  if (d1.length && d2.length) add('DOIの書き方（doi: と https://doi.org/）がまざっています', d1.length <= d2.length ? d1 : d2);
  // 5) 同じ著者・同じ年なのに a/b がない
  const key = r => (r.match(/^\s*([^\s,，、.（(]+)/)?.[1] || '') + '|' + (r.match(/(19|20)\d{2}[a-z]?/)?.[0] || '');
  const seen = {}; for (const r of refs) (seen[key(r)] ||= []).push(r);
  add('同じ著者・同じ年の文献があるのに、2019a・2019b のような区別がありません', Object.values(seen).filter(g => g.length > 1 && !/(19|20)\d{2}[a-z]/.test(g[0])).flat());
  // 6) 英語文献のならび（著者名のアルファベット順）
  const en = refs.filter(r => /^[A-Z]/.test(r.trim()));
  for (let i = 1; i < en.length; i++) if (en[i].trim().localeCompare(en[i - 1].trim(), 'en', { sensitivity: 'base' }) < 0) { add('英語の文献が、著者名のアルファベット順になっていないところがあります', [en[i - 1], en[i]]); break; }
  // 7) 本文の書き方：「ら」と「他」、et al. と「ら」
  const ra = (body.match(/[一-鿿ァ-ン]{1,6}ら[（(]/g) || []).length, hoka = (body.match(/[一-鿿ァ-ン]{1,6}他[（(]/g) || []).length;
  if (ra && hoka) out.push({ hint: `本文の引用で「〇〇ら」（${ra}か所）と「〇〇他」（${hoka}か所）がまざっています`, list: [] });
  const bz = (body.match(/[（][^）]{0,30}(19|20)\d{2}[a-z]?[）]/g) || []).length, bh = (body.match(/[(][^)]{0,30}(19|20)\d{2}[a-z]?[)]/g) || []).length;
  if (bz && bh) out.push({ hint: `本文の引用のかっこに、全角（${bz}か所）と半角（${bh}か所）がまざっています（英語の文献だけ半角にする決まりなら問題ありません）`, list: [] });
  return out;
}

// 文献の行から、題名らしいところを取る（調べ先リンク用）
export function refQuery(line) {
  const t = line.match(/[「『](.+?)[」』]/)?.[1] || line.match(/\)\.?\s*([^.]{8,}?)\./)?.[1] || line.match(/[）)]\s*[．.]?\s*(.{8,60}?)[．.。]/)?.[1];
  return (t || line.replace(/^[^（(]*[（(](19|20)\d{2}[a-z]?[）)][．.]?\s*/, '').slice(0, 60)).trim();
}

const norm = s => (s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');

// 文献を照らす。まず Crossref（鍵なし・無料）。見つからず、日本語の文献で、CiNii の登録ID（無料）が設定にあれば CiNii にも照らす。
// {status: 'ok'|'year'|'unk', doi, url, title, year, by}
export async function verifyRef(line, retry = 1, ciniiId = '') {
  let v = await verifyOnce(line);
  if (v.status === 'unk' && !v.why && ciniiId && /[぀-ヿ一-鿿]/.test(line)) { const c = await verifyCinii(line, ciniiId); if (c.status !== 'unk' || !v.cand) v = c.status !== 'unk' ? c : { ...v, tried: 'cinii' }; }
  if (v.why && retry > 0) { await new Promise(r => setTimeout(r, 1500)); return verifyRef(line, retry - 1, ciniiId); }
  return v;
}
// CiNii Research の OpenSearch（登録ID appid が必須：https://support.nii.ac.jp/ja/cinii/api/developer ）。送るのは題名らしい部分だけ。
async function verifyCinii(line, appid) {
  const year = refYear(line);
  const title = refQuery(line);
  if (!title || title.length < 6) return { status: 'unk' };
  try {
    const r = await fetch(`https://cir.nii.ac.jp/opensearch/articles?title=${enc(title)}&count=5&format=json&appid=${enc(appid)}`);
    if (!r.ok) return { status: 'unk', why: `CiNiiにつながりませんでした（${r.status}）` };
    const items = (await r.json()).items || [];
    const L = norm(line);
    let cand = null;
    for (const it of items) {
      const t = typeof it.title === 'string' ? it.title : (it.title?.['@value'] || ''); const nt = norm(t);
      const journal = it['prism:publicationName'] || ''; const jn = norm(journal);
      if (nt.length < 6 || !L.includes(nt)) continue;
      const y = String(it['prism:publicationDate'] || it['dc:date'] || '').slice(0, 4);
      const url = it.link?.['@id'] || it['@id'] || '';
      // CiNii の著者名（「山田 太郎」など）の、はじめの人の姓
      const cr = [].concat(it['dc:creator'] || it.creator || []).map(x => typeof x === 'string' ? x : (x?.['@value'] || x?.name || '')).filter(Boolean)[0] || '';
      const fam = cr.split(/[\s　,，]+/)[0] || '';
      const strong = nt.length >= 8 && nt !== jn && fam && authorOk(line, fam) && year && y;
      const hit = { url, title: t, year: y, journal, by: 'CiNii' };
      if (strong) return { ...hit, status: y === year ? 'ok' : 'year' };
      cand ||= { ...hit, doi: '' }; // 題名は合うが、著者か年を確かめられない → 似た候補どまり
    }
    if (cand) return { status: 'unk', candUrl: cand };
    return { status: 'unk' };
  } catch { return { status: 'unk', why: 'CiNiiにつながりませんでした' }; }
}
// 1人目の著者の姓が、文献の行の「著者のところ」（年より前。なければはじめの60字）に、語として入っているか。
// 英字の姓は語の区切りで見る（Li が public に当たらないように）。日本語の姓は1字でも、行の頭から10字までにあればよい。
export function authorOk(line, family) {
  const fam = (family || '').normalize('NFKC').toLowerCase().trim();
  if (!fam) return false;
  const t = hanDigits(line).normalize('NFKC').toLowerCase();
  const y = t.search(/(?:19|20)\d{2}/);
  const head = t.slice(0, y > 3 ? y : 60);
  if (/^[a-z'’\- ]+$/.test(fam)) return new RegExp(`(^|[^a-z])${fam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(head);
  const h = head.replace(/[\s　,，・、]/g, '');
  return fam.length >= 2 ? h.includes(fam.replace(/\s/g, '')) : h.slice(0, 10).includes(fam);
}
// Crossref に照らす。「確認できた」は、題名がそのまま全部入っていて、1人目の著者の姓があり、年も合うときだけ。
// 題名が似ているだけ・短すぎる・雑誌名と同じ、は「似た候補」どまり（別の論文を「確認できた」と言わないため）。
async function verifyOnce(line) {
  const year = refYear(line);
  try {
    const r = await fetch(`https://api.crossref.org/works?rows=3&select=DOI,title,issued,container-title,author&query.bibliographic=${enc(line.slice(0, 300))}`);
    if (!r.ok) return { status: 'unk', why: `つながりませんでした（${r.status}）` };
    const items = (await r.json()).message?.items || [];
    const L = norm(line);
    let best = null;
    for (const it of items) {
      const t = it.title?.[0] || ''; const nt = norm(t); const jn = norm(it['container-title']?.[0] || '');
      if (nt.length < 6) continue;
      const exact = L.includes(nt) && nt.length >= (/[぀-ヿ一-鿿]/.test(t) ? 8 : 15) && nt !== jn;
      const hit = exact ? 1 : (() => { let m = 0; for (let i = 0; i + 4 <= nt.length; i += 4) if (L.includes(nt.slice(i, i + 4))) m++; return Math.min(0.99, m / Math.max(1, Math.floor(nt.length / 4))); })();
      const author = authorOk(line, it.author?.[0]?.family || it.author?.[0]?.name || '');
      const y = String(it.issued?.['date-parts']?.[0]?.[0] || '');
      const score = hit + (author ? 0.5 : 0);
      if (!best || score > best.score) best = { score, hit, exact, author, doi: it.DOI, title: t, year: y, journal: it['container-title']?.[0] || '' };
    }
    if (best && best.exact && best.author) return { ...best, status: !year || best.year === year ? 'ok' : 'year' };
    return { status: 'unk', cand: best && best.hit >= 0.5 ? best : null };
  } catch { return { status: 'unk', why: 'つながりませんでした（オフラインなど）' }; }
}

// 論文の部屋の「調べ物の窓」に出す
export function renderFactPane(el, p, show, opts = {}) {
  const refs = extractRefs(p.chapters);
  const noYear = refsNoYear(p.chapters);
  const nums = numberClaims(p.chapters);
  const cites = (p.mech || []).filter(m => m.kind === '引用');
  const body = p.chapters.filter(c => !REF_HEAD.test(c.title) && c.text.trim().length > 40);
  const sty = styleCheck(refs, p.chapters.filter(c => !REF_HEAD.test(c.title)).map(c => c.text).join('\n'));
  el.innerHTML = `
    <details class="fc" open><summary><b>📚 文献リスト ${refs.length}件</b></summary>
      ${refs.length ? `<p class="note">「確かめる」を押すと、文献の行だけを公開の論文データベース（Crossref）に照らします。AIではなく、本文も送りません。日本語の文献は見つからないことが多いです。${opts.ciniiId ? 'そのときは、国内の論文データベース CiNii にも題名だけを照らします。' : '「設定」に CiNii の登録ID（無料）を入れると、国内の論文データベースにも自動で照らせます。'}どちらでも見つからないものは「未確認」と出します。「確認できた」は題名・1人目の著者・年が合ったという意味で、巻号やページは目で確かめてください。本・報告書・ウェブ資料は載っていないことが多く、「未確認」は「存在しない」という意味ではありません。</p>${noYear.length ? `<p class="note">年が読めない行が${noYear.length}件あり、下の一覧に入っていません（未確認）：${noYear.slice(0, 3).map(x => esc(show(x)).slice(0, 30) + '…').join('／')}</p>` : ''}
      <button type="button" class="small" id="fc-run">文献をまとめて確かめる</button>
      <ol class="fc-refs">${refs.map((r, i) => `<li data-i="${i}"><span class="fc-st">—</span> ${esc(show(r))}<div class="fc-links">${linkRow(refQuery(r), ['cinii', 'jstage', 'scholar', 'pubmed'])}</div></li>`).join('')}</ol>`
      : '<p class="note">「引用文献」「参考文献」の見出しが見つかりませんでした。</p>'}
    </details>
    <details class="fc" ${sty.length ? 'open' : ''}><summary><b>✍ 引用の書き方のそろい ${sty.length}件</b></summary>
      ${sty.length ? `<p class="note">学会ごとの規定ではなく、「この論文の中でそろっているか」を見ています。どの書式に合わせるかは、先生の指定に従ってください。</p><ul class="fc-list">${sty.map(x => `<li>${esc(x.hint)}${x.list.length ? `<br>${x.list.map(r => `<small>・${esc(show(r)).slice(0, 70)}</small>`).join('<br>')}` : ''}</li>`).join('')}</ul>` : '<p class="note">気になるずれは見つかりませんでした（端末の中で見ています）。</p>'}
    </details>
    <details class="fc" ${cites.length ? 'open' : ''}><summary><b>🔗 本文と文献リストの食い違い ${cites.length}件</b></summary>
      ${cites.length ? `<ul class="fc-list">${cites.map(c => `<li>${esc(c.hint)}<br><small>${esc(show(c.snippet || ''))}</small></li>`).join('')}</ul>` : '<p class="note">見つかりませんでした（端末の中で照らしています）。</p>'}
    </details>
    <details class="fc" ${nums.length ? 'open' : ''}><summary><b>🔢 出典が書かれていない数字 ${nums.length}件</b></summary>
      ${nums.length ? `<p class="note">学生自身の結果ではない数字に、出典がついていないかもしれない文です。調べ先の候補を出しています（どれも検索ページを開くだけ）。</p>
      <ul class="fc-list">${nums.map(n => { const s = show(n.text); const k = safeWords(n.text); return `<li>${esc(s.length > 90 ? s.slice(0, 90) + '…' : s)}<br><small class="note">${esc(n.chapter)}　手がかり：${esc(k)}</small><div class="fc-links">${linkRow(k, ['estat', 'gov', 'cinii', 'scholar'])}</div></li>`; }).join('')}</ul>` : '<p class="note">見つかりませんでした。</p>'}
    </details>
    <details class="fc"><summary><b>📖 章ごとの関連しそうな論文</b></summary>
      <p class="note">章の中の言葉（4つほど）だけを、公開の論文データベース OpenAlex で探します。本文は送りません。AIではなく0円です。出てきた論文は<b>読んで確かめるまで「未確認」</b>です。学生に「読んでみたら？」と渡す手がかりにどうぞ。大学の図書館で契約があれば、<a href="https://search.jamas.or.jp/" target="_blank" rel="noopener">医中誌Web</a>（国内の医学・看護）や <a href="https://www.medicalonline.jp/" target="_blank" rel="noopener">メディカルオンライン</a>（本文）も使えます（有料・ログインが要ります）。</p>
      <ul class="fc-list fc-rel">${body.map((c, i) => { const k = safeWords(c.text, 4); return `<li data-ch="${i}"><b>${esc(c.title)}</b><br><small class="note">探す言葉：<input class="fc-kw" value="${esc(k)}"></small> <button type="button" class="small fc-rel-go">探す</button><div class="fc-links">${linkRow(k, ['cinii', 'jstage'])}</div><div class="fc-rel-out"></div></li>`; }).join('')}</ul>
    </details>`;
  el.querySelectorAll('.fc-rel-go').forEach(b => b.onclick = async () => {
    const li = b.closest('li'); const out = li.querySelector('.fc-rel-out'); const q = li.querySelector('.fc-kw').value.trim();
    if (!q) return;
    if (opts.guard && opts.guard(q).length) { out.innerHTML = '<p class="note">名前らしい言葉が入っているので送りませんでした。探す言葉をなおしてください。</p>'; return; }
    b.disabled = true; out.innerHTML = '<p class="note">探しています…</p>';
    try {
      const r = await fetch(`https://api.openalex.org/works?search=${enc(q)}&per-page=3&sort=relevance_score:desc&select=title,doi,publication_year,id,primary_location`);
      if (!r.ok) throw new Error(r.status === 429 ? '今日の無料の回数を使い切ったようです。明日また試してください' : `つながりませんでした（${r.status}）`);
      const items = (await r.json()).results || [];
      out.innerHTML = items.length ? `<ul>${items.map(w => `<li><span class="fc-st unk">未確認</span> <a href="${esc(w.doi || w.id)}" target="_blank" rel="noopener">${esc(w.title || '（題名なし）').slice(0, 90)}</a> <small>${esc(w.publication_year)}${w.primary_location?.source?.display_name ? '・' + esc(w.primary_location.source.display_name) : ''}</small></li>`).join('')}</ul>` : '<p class="note">見つかりませんでした。日本語の論文は上の CiNii・J-STAGE から探してください。</p>';
    } catch (e) { out.innerHTML = `<p class="note">${esc(e.message)}</p>`; }
    b.disabled = false;
  });
  const run = el.querySelector('#fc-run');
  if (run) run.onclick = async () => {
    if (!confirm(`文献リストの${refs.length}行を、公開の論文データベース（Crossref）に照らします。\n送るのは文献の行だけです（名前の鍵を通したもの）。本文は送りません。AIは使いません。0円です。\n\nよろしいですか？`)) return;
    run.disabled = true; run.textContent = '確かめています…';
    for (const [i, r] of refs.entries()) {
      const li = el.querySelector(`li[data-i="${i}"]`); const st = li.querySelector('.fc-st');
      if (opts.guard && opts.guard(r).length) { st.className = 'fc-st unk'; st.textContent = '送らず'; continue; }
      st.textContent = '…';
      const v = await verifyRef(r, 1, opts.ciniiId || '');
      st.className = 'fc-st ' + v.status;
      st.textContent = v.status === 'ok' ? '確認できた' : v.status === 'year' ? '年がちがう？' : '未確認';
      st.title = v.status === 'ok' ? '題名・1人目の著者・年が、データベースと合いました。巻号・ページは目で確かめてください' : v.status === 'unk' ? 'データベースで確かめられませんでした。本・報告書・ウェブ資料・学位論文は、もともと載っていないことが多く、「存在しない」という意味ではありません' : '';
      if (v.url && !v.doi) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">${v.status === 'year' ? `CiNiiでは${esc(v.year)}年。` : ''}CiNiiで見つかりました：<a href="${safeHref(v.url)}" target="_blank" rel="noopener">${esc(v.title).slice(0, 80)}</a> <small>${esc(v.journal)}</small></div>`);
      else if (v.doi) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">${v.status === 'year' ? `データベースでは${esc(v.year)}年。` : ''}<a href="https://doi.org/${esc(v.doi)}" target="_blank" rel="noopener">${esc(v.title).slice(0, 80)}</a> <small>${esc(v.journal)}</small></div>`);
      else if (v.candUrl) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">CiNiiに似た候補：<a href="${safeHref(v.candUrl.url)}" target="_blank" rel="noopener">${esc(v.candUrl.title).slice(0, 80)}</a>（著者や年は確かめられていません。同じものかは目で確かめてください）</div>`);
      else if (v.cand) li.insertAdjacentHTML('beforeend', `<div class="fc-doi">似た候補：<a href="https://doi.org/${esc(v.cand.doi)}" target="_blank" rel="noopener">${esc(v.cand.title).slice(0, 80)}</a>（同じものかは目で確かめてください）</div>`);
      else if (v.why) li.insertAdjacentHTML('beforeend', `<div class="fc-doi note">${esc(v.why)}</div>`);
      await new Promise(r => setTimeout(r, 400)); // 相手のサーバーにやさしく
    }
    run.textContent = '確かめ終わりました';
    const okN = el.querySelectorAll('.fc-st.ok').length; import('./owl.js').then(o => o.flyIn(`${refs.length}件のうち${okN}件、確かめられました`));
  };
}
// リンク先は http(s) だけ
const safeHref = u => /^https?:\/\//i.test(u || '') ? esc(u) : '#';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
