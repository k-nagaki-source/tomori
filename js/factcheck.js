// 裏取りの手がかり（文献・数字の確認）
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

import { sheetConfirm, sheetAlert } from './sheet.js';
import { isRefHead, hanDigits } from './check.js';
import { findRef, findNum, putRef, putNum, loadBook } from './checkbook.js';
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
      if (!/[0-9０-９]+(?:[.．][0-9０-９]+)?\s*(?:%|％|割|人|名|倍|件|万|億|兆|ポイント|歳|円|床)|(?:およそ|約|ほぼ)?(?:半数|過半数|大半|大多数)|[0-9０-９一二三四五六七八九十]+分の[0-9０-９一二三四五六七八九十]+|[数何]割/.test(s)) continue;
      if (/[（(][^）)]*(?:19|20)[\d０-９]{2}[a-z]?[^（(]*[）)]/.test(hanDigits(s))) continue;
      if (/\[\d{1,3}(?:[,\-–]\d{1,3})*\]|[^\d\s(（]\d{1,3}[)）][。、，,]?$|[^\d\s(（]\d{1,3}[)）](?=[。、，,])/.test(hanDigits(s))) continue; // 番号で出典を示している文
      if (/本研究|本調査|対象者|回答者|参加者|分析の結果|結果[、,]/.test(s)) continue; // 自分の研究の結果はのぞく
      if (/方法|対象|倫理|結果/.test(c.title) || /面接|インタビュー|質問紙|に勤務|を対象|逐語|配布|回収|有効回答|承認/.test(s)) continue; // 自分の研究の進め方・人数
      out.push({ chapter: c.title, text: s.trim() });
    }
  }
  out.more = Math.max(0, out.length - 20); // 20件をこえたぶん（黙って捨てず、件数を見せる）
  const top = out.slice(0, 20); top.more = out.more; return top;
}

// 文の中の、調べるときの手がかりになる言葉
export function keywords(s, n = 4) {
  const words = (s.match(/[一-鿿゠-ヿ]{2,}|[A-Za-z]{4,}/g) || []).filter(w => !/^(である|ある|おり|こと|もの|ため|など|による|された|している|について|における)$/.test(w));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, n).join(' ');
}

// 調べ先へ渡す言葉は、名前を伏せたままの文から作る（本名に戻した文からは作らない）。仮名（学生A など）も除く。
export const safeWords = (masked, n) => keywords(masked
  .replace(/[一-鿿ぁ-んァ-ヶ]{1,6}[A-Z]{1,2}(?![a-zA-Z])/g, ' ')                                                   // 仮名（学生A など）
  .replace(/[一-鿿々ァ-ヶー]{1,8}(?:ら|他|ほか)?\s*[（(]\s*(?:19|20)\d{2}[a-z]?\s*[）)]/g, ' ')                      // 山田ら（2019）
  .replace(/[A-Z][A-Za-z\-]+(?:\s*(?:&|and)\s*[A-Z][A-Za-z\-]+)?(?:\s*et al\.?)?\s*[,，]?\s*[（(]?\s*(?:19|20)\d{2}[a-z]?\s*[）)]?/g, ' ') // Lorig & Holman (2003)
  .replace(/本研究|本調査|本稿|同様|以下|以上|[一-鿿]*(?:学部|学科|研究科|大学院|大学)|博士前期課程|博士後期課程|サブカテゴリー|カテゴリー/g, ' '), n);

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

// 論文の部屋の「文献・数字の確認」に出す
// 確かめた結果の印（保存してあるものも、同じ形で描く）
function refMark(v) {
  if (!v) return { cls: '', text: '—', tip: '' };
  if (v.watch?.hits?.length) return { cls: 'year', text: `⚠ ${v.watch.hits[0].kind}の知らせ（文献の記録）`, tip: 'Crossref に、この文献の撤回などの知らせがあります。文献の記録の「撤回の見張り」で見つけたものです。原本で確かめてください' };
  if (v.how === 'self') return { cls: 'ok', text: '先生が確かめた' + (v.fromBook ? '（文献の記録）' : ''), tip: '先生が現物やウェブで確かめて、文献の記録に書きとめたものです' };
  if (v.fromBook && v.status === 'ok') return { cls: 'ok', text: '確認できた（文献の記録）', tip: 'ほかの論文や前の稿で、同じ文献を確かめた結果です。巻号・ページは目で確かめてください' };
  if (v.why) return { cls: 'net', text: 'つながらず', tip: 'データベースにつながりませんでした。見つからなかったのではありません。もう一度確かめられます' };
  if (v.status === 'ok') return { cls: 'ok', text: v.carried ? '確認できた（前の稿で）' : '確認できた', tip: (v.carried ? '前の稿で確かめた結果を引き継いでいます（文献の行が同じだったため）。本文での使い方が合っているかは、この稿で見てください。' : '') + '題名・1人目の著者・年が、データベースと合いました。巻号・ページは目で確かめてください' };
  if (v.status === 'year') return { cls: 'year', text: v.carried ? '年がちがう？（前の稿で）' : '年がちがう？', tip: v.carried ? '前の稿で確かめた結果を引き継いでいます' : '' };
  return { cls: 'unk', text: v.carried ? '未確認（前の稿でも）' : '未確認', tip: 'データベースで確かめられませんでした。本・報告書・ウェブ資料・学位論文は、もともと載っていないことが多く、「存在しない」という意味ではありません' };
}
function refDetail(v) {
  if (!v) return '';
  if (v.how === 'self') return `<div class="fc-doi">${v.note ? esc(v.note) : '確かめた'}${v.src ? `　<a href="${safeHref(v.src)}" target="_blank" rel="noopener">出どころ</a>` : ''} <small class="note">${v.at ? new Date(v.at).toLocaleDateString('ja-JP') : ''}</small></div>`;
  if (v.url && !v.doi) return `<div class="fc-doi">${v.status === 'year' ? `CiNiiでは${esc(v.year)}年。` : ''}CiNiiで見つかりました：<a href="${safeHref(v.url)}" target="_blank" rel="noopener">${esc(v.title).slice(0, 80)}</a> <small>${esc(v.journal)}</small></div>`;
  if (v.doi) return `<div class="fc-doi">${v.status === 'year' ? `データベースでは${esc(v.year)}年。` : ''}<a href="https://doi.org/${esc(v.doi)}" target="_blank" rel="noopener">${esc(v.title).slice(0, 80)}</a> <small>${esc(v.journal)}</small></div>`;
  if (v.candUrl) return `<div class="fc-doi">CiNiiに似た候補：<a href="${safeHref(v.candUrl.url)}" target="_blank" rel="noopener">${esc(v.candUrl.title).slice(0, 80)}</a>（著者や年は確かめられていません。同じものかは目で確かめてください）</div>`;
  if (v.cand) return `<div class="fc-doi">似た候補：<a href="https://doi.org/${esc(v.cand.doi)}" target="_blank" rel="noopener">${esc(v.cand.title).slice(0, 80)}</a>（同じものかは目で確かめてください）</div>`;
  if (v.why) return `<div class="fc-doi note">${esc(v.why)}</div>`;
  return '';
}

// 論文の部屋の「調べ物」に出す。opts：guard（名前の見張り）、ciniiId、save(p)（確かめた結果を論文に保存）、toAsk(文)（カルテの「学生への問い」に写す）
const isJaRef = r => /[ぁ-んァ-ン一-鿿]/.test(r);
// 英語の文献の題名を、日本語にざっくり訳す（文献の行だけを送る。名前の鍵を通したもの。本文は送らない）
export async function translateRefs(p, list, { silent = false, capYen = 0 } = {}) {
  const { ask } = await import('./ai.js');
  const { getKV } = await import('./store.js');
  const book = await getKV('nameBook', { entries: [] });
  const user = list.map((r, i) => `${i + 1}. ${r}`).join('\n');
  const jobs = [{ customId: 'refja-' + (p.id || 'x'), system: 'あなたは学術文献の題名を日本語に訳す係です。渡された英語の文献の行それぞれについて、論文や本の「題名」だけを、自然な日本語に訳してください。著者名・誌名・年は訳さず、書き足しもしないでください。答えは、渡した番号と同じ番号で「1. 訳」の形の行だけにしてください。わからない語は無理に訳さず、英語のまま残してください。', user }];
  const r = await ask(jobs, { title: '英語の文献の題名を日本語に', maxTokens: Math.min(4000, 120 + list.length * 90), book, silent, silentCapYen: capYen });
  if (!r || r.skipped || !r.results?.length) return r?.skipped ? { skipped: r.why } : null;
  const text = r.results[0].text || '';
  const got = {}; for (const line of text.split(/\n/)) { const m = line.match(/^\s*(\d+)[.．)）]\s*(.+)$/); if (m && list[+m[1] - 1]) got[list[+m[1] - 1]] = m[2].trim(); }
  p.refJa = { ...(p.refJa || {}), ...got };
  return { n: Object.keys(got).length };
}
export function renderFactPane(el, p, show, opts = {}) {
  const refs = extractRefs(p.chapters);
  const noYear = refsNoYear(p.chapters);
  const skip = new Set(p.numSkip || []);
  const numsAll = numberClaims(p.chapters);
  const nums = numsAll.filter(n => !skip.has(n.text));
  const cites = (p.mech || []).filter(m => m.kind === '引用');
  const body = p.chapters.filter(c => !REF_HEAD.test(c.title) && c.text.trim().length > 40);
  const sty = styleCheck(refs, p.chapters.filter(c => !REF_HEAD.test(c.title)).map(c => c.text).join('\n'));
  const chk = { ...(p.refChk || {}) }; // 確かめた結果（文献の行がキー。行が変われば、もう一度確かめる）
  // 文献の記録にある文献は、調べなおさずに結果を出す（この論文にまだ結果がないときだけ。先生が確かめた印は、機械の「未確認」より先に出す）
  const saved = [];
  if (opts.book) for (const r of refs) { const e = findRef(opts.book, r); if (e && (!chk[r] || chk[r].why || (e.how === 'self' && chk[r].status !== 'ok'))) { chk[r] = { ...e, fromBook: true }; if (!(e.papers || []).includes(p.id)) saved.push(p.id + '|' + r.slice(0, 80)); } }
  if (saved.length) import('./store.js').then(async ({ getKV, setKV }) => { const old = await getKV('bookSaves', []); const set = new Set(old); saved.forEach(k => set.add(k)); if (set.size !== old.length) await setKV('bookSaves', [...set].slice(-2000)); }).catch(() => {}); // 文献の記録のおかげで、調べなおさずに済んだ文献（論文×文献で1回だけ数える）
  const selfBtn = (r, i) => opts.book && !(chk[r] && chk[r].status === 'ok' && chk[r].how !== 'self') ? `<button type="button" class="ghost small fc-self" data-i="${i}">${chk[r]?.how === 'self' ? '書きとめを直す' : '✓ 自分で確かめた'}</button>` : '';
  const selfForm = (kind, i, v = {}) => `<form class="fc-selfform" data-kind="${kind}" data-i="${i}"><label>${kind === 'ref' ? 'どう確かめたか' : 'どこの数字か（出典）'}<input name="note" value="${esc(v.note || '')}" placeholder="${kind === 'ref' ? '例：図書館で本を見た／学生に奥付を見せてもらった' : '例：厚生労働省 患者調査 令和2年'}"></label><label>リンク（あれば）<input name="src" type="url" inputmode="url" value="${esc(v.src || '')}" placeholder="https://"></label><div class="row end"><button type="button" class="ghost small" data-x>やめる</button><button class="primary small">文献の記録に書きとめる</button></div></form>`;
  const ask = (label, text) => opts.toAsk ? `<button type="button" class="ghost small fc-ask" data-ask="${esc(text)}">${label}</button>` : '';
  const short = (t, n = 36) => { const x = show(t).replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
  const nextStep = r => `<div class="fc-next">つぎの一手：①下のリンクで題名を探す ②なければ、学生に現物（表紙・奥付・URL）を見せてもらう。本・報告書・ウェブ資料は、データベースに載らないことが多いです。 ${ask('問いにする', `文献「${short(refQuery(r) || r)}」は、どこで読みましたか。現物（表紙や奥付）を見せてもらえますか。`)}</div>`;
  const topLine = () => { const st = refs.map(r => chk[r]); const u = st.filter(v => v && !v.why && v.status === 'unk').length, net = st.filter(v => v && v.why).length, not = st.filter(v => !v).length;
    return `一緒に確かめること：${not === refs.length && refs.length ? `文献 ${refs.length}件（まだ確かめていません）` : `文献 ${u}件${not ? `（ほかに、まだ確かめていない ${not}件）` : ''}`}${net ? `（つながらず ${net}件）` : ''}・数字 ${nums.length}件・本文と文献の食い違い ${cites.length}件`; };
  el.innerHTML = `
    <p class="fc-top" role="status">${topLine()}</p>${opts.book ? `<p class="small fc-booklink"><a href="#room/checkbook">📒 文献の記録をひらく</a> <span class="note">（確かめた結果は、ほかの論文や次の稿でも使えます）</span></p>` : ''}
    <details class="fc" open><summary><b>📚 文献リスト ${refs.length}件</b></summary>
      ${refs.length ? `${opts.save && refs.some(r => !isJaRef(r) && !p.refJa?.[r]) ? `<div class="card fc-ja-bar"><div class="row"><button type="button" class="small" id="fc-ja-all">英語の題名を日本語に（${refs.filter(r => !isJaRef(r) && !p.refJa?.[r]).length}件）</button></div><p class="note">次の画面で「Claudeで聞く（0円）」か「APIで聞く（有料）」を選べます。APIのときは、送る前に金額をお見せします。訳は「AIの訳・目安」として、英語の下に並べます。</p>${opts.apiKey ? `<label class="row note"><input type="checkbox" id="fc-ja-auto" ${opts.autoJa ? 'checked' : ''}> 次から、論文をひらいたらAPIで自動で訳す（1回 多くて${opts.autoJaCap}円まで。今月の上限の中で。こえるときは訳しません）</label>` : ''}</div>` : ''}<div class="row"><button type="button" class="primary small" id="fc-run">${refs.some(r => !chk[r] || chk[r].why) ? (refs.some(r => chk[r] && !chk[r].why) ? '残りを確かめる' : '文献をまとめて確かめる') : 'もう一度ぜんぶ確かめる'}</button></div>
      <p class="note">文献の行だけを、公開の論文データベース（Crossref${opts.ciniiId ? '。見つからない日本語の文献は、題名だけを CiNii にも' : ''}）に送って照らします。AIではなく0円で、本文は送りません。</p>
      <details class="fc-more"><summary class="note">くわしく（印の意味）</summary><p class="note">「確認できた」は、題名・1人目の著者・年がデータベースと合ったという意味で、巻号やページは目で確かめてください。「未確認」は「存在しない」という意味ではありません。日本語の文献、本・報告書・ウェブ資料は、データベースに載っていないことが多いです。「つながらず」は、通信がうまくいかなかっただけです。${opts.ciniiId ? '' : '「設定」に CiNii の登録ID（無料）を入れると、国内の論文データベースにも自動で照らせます。'}</p></details>
      ${noYear.length ? `<p class="note">年が読めない行が${noYear.length}件あり、下の一覧に入っていません（未確認）：${noYear.slice(0, 3).map(x => esc(show(x)).slice(0, 30) + '…').join('／')}</p>` : ''}
      <ol class="fc-refs">${refs.map((r, i) => { const m = refMark(chk[r]); return `<li data-i="${i}"><span class="fc-st ${m.cls}" title="${esc(m.tip)}">${m.text}</span> ${esc(show(r))}${!isJaRef(r) ? (p.refJa?.[r] ? `<div class="fc-ja"><span class="fc-st ai" title="AIが訳した目安です。正しい訳かどうかは、もとの英語で確かめてください">AIの訳・目安</span> ${esc(show(p.refJa[r]))}</div>` : opts.save ? `<div class="fc-ja"><button type="button" class="ghost small fc-ja-one" data-i="${i}">日本語でざっくり</button></div>` : '') : ''}<div class="fc-res">${refDetail(chk[r])}${chk[r] && !chk[r].why && chk[r].status === 'unk' ? nextStep(r) : ''}</div><div class="fc-links">${opts.guard && opts.guard(r).length ? '<small class="note">名前らしい言葉が入っているので、調べ先のリンクは出していません。</small>' : linkRow(refQuery(r), ['cinii', 'jstage', 'scholar', 'pubmed'])}</div><div class="fc-selfbox">${selfBtn(r, i)}</div></li>`; }).join('')}</ol>
      <p class="note">リンクを押すと、文献の題名らしい部分が、その検索サイトに送られます。</p>`
      : '<p class="note">「引用文献」「参考文献」の見出しが見つかりませんでした。</p>'}
    </details>
    <details class="fc"><summary><b>🔢 出典を確かめたい数字 ${nums.length}件</b></summary>
      ${nums.length ? `<p class="note">出典がついていないかもしれない文です（機械が拾ったので、学生自身の結果が混じることがあります。そのときは「これは学生自身の結果」で外せます）。リンクを押すと、「手がかり」の言葉がその検索サイトに送られます。</p>
      <ul class="fc-list">${nums.map((n, i) => { const s = show(n.text); const k = safeWords(n.text); const nb = opts.book && findNum(opts.book, n.text); return `<li>${nb ? `<span class="fc-st ok" title="文献の記録に出典を書きとめてあります">出典あり（文献の記録）</span> ` : ''}${esc(s.length > 90 ? s.slice(0, 90) + '…' : s)}<br><small class="note">${esc(n.chapter)}　手がかり：${esc(k)}</small>${nb ? `<div class="fc-doi">${esc(show(nb.note || ''))}${nb.src ? `　<a href="${safeHref(nb.src)}" target="_blank" rel="noopener">出どころ</a>` : ''}</div>` : ''}<div class="fc-links">${opts.guard && opts.guard(k).length ? '<small class="note">名前らしい言葉が入っているので、調べ先のリンクは出していません。</small>' : linkRow(k, ['estat', 'gov', 'cinii', 'scholar'])}</div><div class="row">${ask('問いにする', `「${short(n.text, 40)}」の数字とは、どこで出会いましたか。`)}${opts.save ? `<button type="button" class="ghost small fc-mine" data-n="${i}">これは学生自身の結果</button>` : ''}${opts.book ? `<button type="button" class="ghost small fc-numsrc" data-n="${i}">${nb ? '出典を直す' : '出典を書きとめる'}</button>` : ''}</div><div class="fc-selfbox"></div></li>`; }).join('')}</ul>${numsAll.more ? `<p class="note">ほかに${numsAll.more}件あります（はじめの20件だけ出しています）。</p>` : ''}` : '<p class="note">見つかりませんでした。</p>'}
    </details>
    <details class="fc"><summary><b>🔗 本文と文献リストの食い違い ${cites.length}件</b></summary>
      ${cites.length ? `<p class="note">入れ忘れか、読んだけれど使わなかったのか。本人に聞いてみると早いところです。</p><ul class="fc-list">${cites.map(c => `<li>${esc(c.hint)}<br><small>${esc(show(c.snippet || ''))}</small> ${c.snippet ? ask('問いにする', `「${short(c.snippet, 30)}」は、文献リストへの入れ忘れでしょうか。それとも、読んだけれど本文では使わなかったのでしょうか。`) : ''}</li>`).join('')}</ul>` : '<p class="note">見つかりませんでした（端末の中で照らしています）。</p>'}
    </details>
    <details class="fc"><summary><b>✍ 引用の書き方のそろい ${sty.length}件</b></summary>
      ${sty.length ? `<p class="note">学会ごとの規定ではなく、「この論文の中でそろっているか」を見ています。どの書式に合わせるかは、先生の指定に従ってください。</p><ul class="fc-list">${sty.map(x => `<li>${esc(x.hint)}${x.list.length ? `<br>${x.list.map(r => `<small>・${esc(show(r)).slice(0, 70)}</small>`).join('<br>')}` : ''}</li>`).join('')}</ul>` : '<p class="note">気になるずれは見つかりませんでした（端末の中で見ています）。</p>'}
    </details>
    <details class="fc"><summary><b>📖 章ごとの関連しそうな論文</b></summary>
      <p class="note">「探す言葉」だけを、公開の論文データベース OpenAlex に送って探します（本文は送りません。AIではなく0円）。学生の独自の結果にあたる言葉は、送る前に消してください。出てきた論文は<b>読んで確かめるまで「未確認」</b>です。先生が先に目を通し、学生には「どんな言葉で探しましたか」と聞く手がかりにどうぞ。</p>
      <ul class="fc-list fc-rel">${body.map((c, i) => { const k = /結果|考察/.test(c.title) ? '' : safeWords(c.text, 4); return `<li data-ch="${i}"><b>${esc(c.title)}</b><br><small class="note">探す言葉：<input class="fc-kw" value="${esc(k)}" placeholder="${/結果|考察/.test(c.title) ? '（学生の結果が入る章なので、空にしてあります）' : ''}"></small> <button type="button" class="small fc-rel-go">探す</button><div class="fc-links"></div><div class="fc-rel-out"></div></li>`; }).join('')}</ul>
      <p class="note">大学の図書館で契約があれば、<a href="https://search.jamas.or.jp/" target="_blank" rel="noopener">医中誌Web</a>（国内の医学・看護）や <a href="https://www.medicalonline.jp/" target="_blank" rel="noopener">メディカルオンライン</a>（本文）も使えます（有料・ログインが要ります）。</p>
    </details>`;
  // 「探す言葉」を直すと、下のリンクも同じ言葉になる
  el.querySelectorAll('.fc-rel li[data-ch]').forEach(li => { const kw = li.querySelector('.fc-kw'), box = li.querySelector('.fc-links'); const draw = () => { box.innerHTML = !kw.value.trim() ? '' : opts.guard && opts.guard(kw.value).length ? '<small class="note">名前らしい言葉が入っているので、リンクは出していません。</small>' : linkRow(kw.value.trim(), ['cinii', 'jstage']); }; kw.addEventListener('input', draw); draw(); });
  el.querySelectorAll('.fc-ask').forEach(b => b.onclick = () => opts.toAsk(b.dataset.ask));
  // 文献の記録に書きとめる（文献：自分で確かめた／数字：出典）
  const rerender = () => { const open = [...el.querySelectorAll('details.fc')].map(d => d.open); renderFactPane(el, p, show, opts); el.querySelectorAll('details.fc').forEach((d, i) => d.open = open[i]); };
  const openForm = (btn, kind, i, v) => {
    const box = btn.closest('li').querySelector('.fc-selfbox'); box.innerHTML = selfForm(kind, i, v);
    const fm = box.querySelector('form'); fm.querySelector('[name=note]').focus();
    fm.querySelector('[data-x]').onclick = rerender;
    fm.onsubmit = async e => {
      e.preventDefault();
      const note = fm.note.value.trim(), src = fm.src.value.trim();
      if (!note && !src) { fm.note.focus(); return; }
      if (src && !/^https?:\/\//i.test(src)) { fm.src.setCustomValidity('https:// から始まるリンクを入れてください'); fm.src.reportValidity(); fm.src.setCustomValidity(''); return; }
      const m = opts.mask ? opts.mask(note) : note; // 書きとめにも名前の鍵を通す
      if (kind === 'ref') { const r = refs[i]; const v = { status: 'ok', how: 'self', note: m, src, at: new Date().toISOString() }; await putRef(r, v, p.id); (p.refChk ||= {})[r] = v; chk[r] = v; if (opts.save && p.id) await opts.save(p); }
      else { await putNum(nums[i].text, { note: m, src }, p.id); }
      Object.assign(opts.book, await loadBook());
      import('./owl.js').then(o => o.flyIn('文献の記録に書きとめました。ほかの論文でも、この結果が出ます'));
      rerender();
    };
  };
  const jaGo = async (list, btn) => {
    if (btn) btn.disabled = true;
    try { const r = await translateRefs(p, list); if (r?.n) { await opts.save(p); import('./owl.js').then(o => o.flyIn(`${r.n}件の題名を、日本語にしました（AIの訳・目安）`)); rerender(); } else if (r !== null) import('./owl.js').then(o => o.flyIn('訳を受け取れませんでした。答えが「1. 訳」の形になっているか、見てください')); }
    catch (e) { import('./sheet.js').then(m => m.sheetAlert('訳でつまずきました：' + e.message)); }
    if (btn?.isConnected) btn.disabled = false;
  };
  el.querySelectorAll('.fc-ja-one').forEach(b => b.onclick = () => jaGo([refs[+b.dataset.i]], b));
  el.querySelector('#fc-ja-all')?.addEventListener('click', e => jaGo(refs.filter(r => !isJaRef(r) && !p.refJa?.[r]), e.currentTarget));
  el.querySelector('#fc-ja-auto')?.addEventListener('change', e => opts.setAutoJa?.(e.target.checked));
  el.querySelectorAll('.fc-self').forEach(b => b.onclick = () => { const i = +b.dataset.i; openForm(b, 'ref', i, chk[refs[i]]?.how === 'self' ? { ...chk[refs[i]], note: show(chk[refs[i]].note || '') } : {}); });
  el.querySelectorAll('.fc-numsrc').forEach(b => b.onclick = () => { const i = +b.dataset.n; const nb = findNum(opts.book, nums[i].text); openForm(b, 'num', i, nb ? { ...nb, note: show(nb.note || '') } : {}); });
  el.querySelectorAll('.fc-mine').forEach(b => b.onclick = async () => { (p.numSkip ||= []).push(nums[+b.dataset.n].text); await opts.save(p); const open = [...el.querySelectorAll('details.fc')].map(d => d.open); renderFactPane(el, p, show, opts); el.querySelectorAll('details.fc').forEach((d, i) => d.open = open[i]); });
  el.querySelectorAll('.fc-rel-go').forEach(b => b.onclick = async () => {
    const li = b.closest('li'); const out = li.querySelector('.fc-rel-out'); const q = li.querySelector('.fc-kw').value.trim();
    if (!q) { out.innerHTML = '<p class="note">探す言葉を入れてください。</p>'; return; }
    if (opts.guard && opts.guard(q).length) { out.innerHTML = '<p class="note">名前らしい言葉が入っているので送りませんでした。探す言葉をなおしてください。</p>'; return; }
    b.disabled = true; out.innerHTML = '<p class="note">探しています…</p>';
    try {
      const r = await fetch(`https://api.openalex.org/works?search=${enc(q)}&per-page=3&sort=relevance_score:desc&select=title,doi,publication_year,id,primary_location`);
      if (!r.ok) throw new Error(r.status === 429 ? '今日の無料の回数を使い切ったようです。明日また試してください' : `つながりませんでした（${r.status}）`);
      const items = (await r.json()).results || [];
      out.innerHTML = items.length ? `<ul>${items.map(w => `<li><span class="fc-st unk">未確認</span> <a href="${safeHref(w.doi || w.id)}" target="_blank" rel="noopener">${esc(w.title || '（題名なし）').slice(0, 90)}</a> <small>${esc(w.publication_year)}${w.primary_location?.source?.display_name ? '・' + esc(w.primary_location.source.display_name) : ''}</small></li>`).join('')}</ul>` : '<p class="note">見つかりませんでした。日本語の論文は上の CiNii・J-STAGE から探してください。</p>';
    } catch (e) { out.innerHTML = `<p class="note">${/[぀-ヿ一-鿿]/.test(e.message) ? esc(e.message) : 'つながりませんでした（通信が切れているか、今日の無料の回数を使い切ったのかもしれません）。少し待って、もう一度お試しください'}</p>`; }
    b.disabled = false;
  });
  const run = el.querySelector('#fc-run');
  if (run) run.onclick = async () => {
    const redoAll = !refs.some(r => !chk[r] || chk[r].why);
    const todo = refs.map((r, i) => [i, r]).filter(([, r]) => redoAll || !chk[r] || chk[r].why);
    if (!await sheetConfirm(`文献リストの${todo.length}行を、公開の論文データベース（Crossref${opts.ciniiId ? '。見つからない日本語の文献は、題名だけを CiNii にも' : ''}）に送って照らします。\n送るのは文献の行だけです（名前の鍵を通したもの）。本文は送りません。AIは使いません。0円です。\n\nよろしいですか？`)) return;
    run.disabled = true; run.textContent = '確かめています…';
    let fail = 0, stopped = false;
    for (const [i, r] of todo) {
      if (!el.isConnected) return; // 別の画面へ行ったら、そこでやめる（残りは送らない）
      const li = el.querySelector(`li[data-i="${i}"]`); const st = li.querySelector('.fc-st'), res = li.querySelector('.fc-res');
      if (opts.guard && opts.guard(r).length) { st.className = 'fc-st unk'; st.textContent = '送らず'; res.innerHTML = '<div class="fc-doi note">名前らしい言葉が入っているので、送りませんでした。</div>'; continue; }
      st.className = 'fc-st'; st.textContent = '…';
      const v = await verifyRef(r, 1, opts.ciniiId || '');
      const keep = { status: v.status, doi: v.doi, url: v.url, title: v.title, year: v.year, journal: v.journal, cand: v.cand ? { doi: v.cand.doi, title: v.cand.title } : null, candUrl: v.candUrl ? { url: v.candUrl.url, title: v.candUrl.title } : null, why: v.why, at: new Date().toISOString() };
      (p.refChk ||= {})[r] = keep; chk[r] = keep;
      const m = refMark(keep); st.className = 'fc-st ' + m.cls; st.textContent = m.text; st.title = m.tip;
      res.innerHTML = refDetail(keep) + (!keep.why && keep.status === 'unk' ? nextStep(r) : '');
      res.querySelectorAll('.fc-ask').forEach(b => b.onclick = () => opts.toAsk(b.dataset.ask));
      if (opts.save && !keep.why) await opts.save(p); // つながらなかったものは残さない（次にまた確かめる）
      if (opts.book && !keep.why) await putRef(r, keep, p.id); // 文献の記録にも（ほかの論文・次の稿で使う）
      fail = keep.why ? fail + 1 : 0;
      if (fail >= 2) { stopped = true; break; } // 2件つづけてつながらなければ、いったん止める（混んでいる・オフライン）
      await new Promise(r => setTimeout(r, 400)); // 相手のサーバーにやさしく
    }
    if (!el.isConnected) return;
    for (const r of refs) if (chk[r]?.why) delete p.refChk[r];
    run.disabled = false; run.textContent = stopped || refs.some(r => !chk[r] || chk[r].why) ? '残りを確かめる' : 'もう一度ぜんぶ確かめる';
    el.querySelector('.fc-top').textContent = topLine();
    const okN = refs.filter(r => chk[r] && !chk[r].why && chk[r].status === 'ok').length;
    import('./owl.js').then(o => o.flyIn(stopped ? 'データベースにつながりにくいようです。少し待って「残りを確かめる」をどうぞ' : `${refs.length}件のうち${okN}件、確かめられました`));
  };
}
// リンク先は http(s) だけ
const safeHref = u => /^https?:\/\//i.test(u || '') ? esc(u) : '#';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
