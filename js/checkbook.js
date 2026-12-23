// 文献の記録：文献や数字を「確かめた結果」を、論文をこえて1冊にためる。
// 同じ文献がほかの学生・次の稿に出てきたら、もう調べなくてよい。データベースに載らない本や報告書は、先生が現物で確かめた印を残せる。
// しまう場所は端末の中（KV 'checkBook'）。控えファイルに入る。AIには送らない。行や書きとめは名前の鍵を通した形でしまう。
import * as db from './store.js';
// compare.js の refKey と同じ形（読みこみの輪を作らないよう、ここにも置く）
export const refKey = s => (s || '').normalize('NFKC').replace(/[\s　.,，．、。:：;；()（）\[\]［］\-–—‐−]/g, '').toLowerCase();

const KEY = 'checkBook';
export const numKey = s => (s || '').normalize('NFKC').replace(/[\s　、，,。．]/g, '');
export async function loadBook() { const b = await db.getKV(KEY, null); return { refs: {}, nums: {}, ...(b || {}) }; }
export const saveBook = b => db.setKV(KEY, b);
export const findRef = (b, line) => b.refs[refKey(line)] || null;
export const findNum = (b, text) => b.nums[numKey(text)] || null;
const addPaper = (e, id) => { if (id && !(e.papers ||= []).includes(id)) e.papers.push(id); return e; };

// 文献：データベースで確かめた結果（つながらなかったものは入れない）／先生が自分で確かめた結果
export async function putRef(line, v, paperId) {
  if (!line || v?.why) return null;
  const b = await loadBook(), k = refKey(line), old = b.refs[k];
  // 先生が自分で確かめた印は、機械の「未確認」で上書きしない
  if (old?.how === 'self' && v.how !== 'self' && v.status !== 'ok') { addPaper(old, paperId); await saveBook(b); return old; }
  const e = { line, status: v.status, how: v.how || 'db', doi: v.doi || '', url: v.url || '', title: v.title || '', year: v.year || '', journal: v.journal || '', src: v.src || '', note: v.note || '', at: new Date().toISOString(), papers: old?.papers || [] };
  b.refs[k] = addPaper(e, paperId); await saveBook(b); return e;
}
// 数字：出典を書きとめる
export async function putNum(text, v, paperId) {
  const b = await loadBook(), k = numKey(text), old = b.nums[k];
  b.nums[k] = addPaper({ text, src: v.src || '', note: v.note || '', status: v.status || 'self', at: new Date().toISOString(), papers: old?.papers || [] }, paperId);
  await saveBook(b); return b.nums[k];
}
export async function dropEntry(kind, k) { const b = await loadBook(); delete b[kind][k]; await saveBook(b); }

// 撤回の見張り（v1.62）：文献の記録の DOI つきの文献について、Crossref に「撤回・取り下げ・懸念表明」の知らせがないかを見る。
// 送るのは DOI だけ（論文の中身・名前は送らない）。Crossref の記録にあるものしか分からない：「知らせなし」は「撤回されていない」の証明ではない。
// 見る所（Crossref の説明による）：撤回の知らせの記録の update-to（type: retraction など、source: publisher / retraction-watch）。
// 元の論文の記録の update-to / updated-by にも同じ形で入ることがある（どちらに入るかは、ここから実際に確かめられていない＝未確認）。
const BAD = { retraction: '撤回', withdrawal: '取り下げ', removal: '削除', expression_of_concern: '懸念表明', 'expression-of-concern': '懸念表明' };
const pickBad = (list, doi) => (list || []).filter(u => BAD[(u.type || '').toLowerCase()] && (!doi || !u.DOI || u.DOI.toLowerCase() === doi.toLowerCase()));
export async function checkRetraction(doi) {
  const enc = encodeURIComponent;
  const hits = [];
  const r1 = await fetch(`https://api.crossref.org/works/${enc(doi)}`);
  if (r1.ok) { const m = (await r1.json()).message || {}; for (const u of [...pickBad(m['update-to']), ...pickBad(m['updated-by'])]) hits.push({ kind: BAD[u.type.toLowerCase()], src: u.source || '', notice: u.DOI && u.DOI.toLowerCase() !== doi.toLowerCase() ? u.DOI : '', date: u.updated?.['date-time'] || '' }); }
  else if (r1.status !== 404) throw new Error('Crossref ' + r1.status);
  const r2 = await fetch(`https://api.crossref.org/works?filter=updates:${enc(doi)}&rows=5`);
  if (r2.ok) for (const it of (await r2.json()).message?.items || []) for (const u of pickBad(it['update-to'], doi)) hits.push({ kind: BAD[u.type.toLowerCase()], src: u.source || '', notice: it.DOI || '', date: u.updated?.['date-time'] || '' });
  const seen = new Set();
  return hits.filter(h => { const k = h.kind + h.notice; if (seen.has(k)) return false; seen.add(k); return true; });
}
export async function watchAll(onStep) {
  const b = await loadBook();
  const list = Object.values(b.refs).filter(e => e.doi);
  let hit = 0, err = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i]; onStep?.(i + 1, list.length);
    try { const h = await checkRetraction(e.doi); e.watch = { at: new Date().toISOString(), hits: h }; if (h.length) hit++; }
    catch { e.watch = { at: new Date().toISOString(), err: true }; err++; }
    await new Promise(r => setTimeout(r, 150));
  }
  b.watchAt = new Date().toISOString();
  await saveBook(b);
  return { n: list.length, hit, err };
}
