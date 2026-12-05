// 確かめ帳：文献や数字を「確かめた結果」を、論文をこえて1冊にためる。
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
