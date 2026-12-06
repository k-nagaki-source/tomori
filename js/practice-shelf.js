// 練習セットを「しまう」「しまった状態のまま戻す」（v1.60）
// しまう：練習の論文・カルテ・査読のメモを、そのままの形で端末の中の棚（KV practiceStash）に移し、画面からは消す。
// 戻す：棚から、しまったときと同じ状態で戻す。はじめの状態に入れ直すときは、棚は使わない（loadPractice2 など）。
import * as db from './store.js';
import { removePractice } from './practice.js';
import { removePractice2 } from './practice2.js';

export const stashInfo = () => db.getKV('practiceStash', null);

export async function stashPractice() {
  const s1 = await db.getKV('practiceSet', null), s2 = await db.getKV('practiceSet2', null);
  if (!s1 && !s2) return false;
  const ids = [...(s1?.papers || []), ...(s2?.papers || [])];
  const papers = (await Promise.all(ids.map(id => db.get('papers', id)))).filter(Boolean);
  const karte = (await db.all('karte')).filter(k => ids.includes(k.paperId));
  const drafts = {}; for (const id of ids) { const v = await db.getKV('kformDraft-' + id, null); if (v) drafts[id] = v; }
  const reviews = (await db.getKV('reviewList', [])).filter(r => r.practice || r.practice2);
  const rs = await db.getKV('reviewStash', {}), rids = reviews.map(r => r.id), stashR = {}; for (const k of rids) if (rs[k]) stashR[k] = rs[k];
  const names = [...(s1?.names || []), ...(s2?.names || [])];
  const book = (await db.getKV('nameBook', { entries: [] })).entries.filter(e => names.includes(e.real));
  await db.snapshot('練習セットをしまう前の自動控え').catch(() => {});
  await db.setKV('practiceStash', { at: new Date().toISOString(), s1, s2, papers, karte, drafts, reviews, reviewStash: stashR, book });
  if (s1) await removePractice(); if (s2) await removePractice2();
  return true;
}

export async function restorePractice() {
  const st = await stashInfo(); if (!st) return false;
  if (await db.getKV('practiceSet', null)) await removePractice();
  if (await db.getKV('practiceSet2', null)) await removePractice2();
  for (const p of st.papers) await db.put('papers', p);
  for (const k of st.karte) await db.put('karte', k);
  for (const [id, v] of Object.entries(st.drafts || {})) await db.setKV('kformDraft-' + id, v);
  const rl = (await db.getKV('reviewList', [])).filter(r => !st.reviews.some(x => x.id === r.id));
  await db.setKV('reviewList', [...rl, ...st.reviews]);
  await db.setKV('reviewStash', { ...(await db.getKV('reviewStash', {})), ...(st.reviewStash || {}) });
  const book = await db.getKV('nameBook', { entries: [] });
  for (const e of st.book || []) if (!book.entries.some(x => x.real === e.real && x.alias === e.alias)) book.entries.push(e);
  await db.setKV('nameBook', book);
  if (st.s1) await db.setKV('practiceSet', st.s1);
  if (st.s2) await db.setKV('practiceSet2', st.s2);
  await db.del('kv', 'practiceStash');
  return true;
}
