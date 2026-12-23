// 端末の中の保管庫（IndexedDB）。名前の対応表もここにだけ置く。外へは出さない。
import { BACKUP_KEEP } from './config.js';

const DB_NAME = 'tomori';
const STORES = ['kv', 'papers', 'karte', 'backups', 'wishes', 'batches'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) {
        const os = db.createObjectStore(s, { keyPath: 'id' });
        if (s === 'karte') os.createIndex('paperId', 'paperId');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('保存できませんでした（空き容量など）'));
  });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const put = (store, obj) => tx(store, 'readwrite', s => s.put(obj));
export const get = (store, id) => tx(store, 'readonly', s => s.get(id));
export const del = (store, id) => tx(store, 'readwrite', s => s.delete(id));
export const all = (store) => tx(store, 'readonly', s => s.getAll());

export async function getKV(key, fallback) {
  const r = await get('kv', key);
  return r ? r.value : fallback;
}
export const setKV = (key, value) => put('kv', { id: key, value });

export async function karteOf(paperId) {
  // 論文の数が増えても遅くならないよう、索引（paperId）で、その論文のカルテだけを取り出す
  const list = await tx('karte', 'readonly', s => s.index('paperId').getAll(paperId));
  return (list || []).sort((a, b) => a.at.localeCompare(b.at));
}

// ---- 控え（バックアップ）と元に戻す ----
export async function dumpAll() {
  const out = {};
  for (const s of STORES) if (s !== 'backups') out[s] = await all(s);
  return out;
}

export async function snapshot(note = '') {
  const data = await dumpAll();
  const b = { id: uid(), at: new Date().toISOString(), note, data };
  // 古い控えを先に片づけてから、新しい控えを置く（空きが少ないときに、新しい控えが置けなくなるのを防ぐ）
  // 毎日の自動控えは、新しい5日分を先に守る（設定を何度も保存しても、何日か前の控えが押し出されないように）
  const old = (await all('backups')).map(x => ({ id: x.id, at: x.at, daily: x.note === '毎日の自動控え' })).sort((a, b) => b.at.localeCompare(a.at));
  const guard = new Set(old.filter(o => o.daily).slice(0, 5).map(o => o.id));
  const room = Math.max(0, BACKUP_KEEP - 1 - guard.size);
  for (const o of old.filter(o => !guard.has(o.id)).slice(room)) await del('backups', o.id);
  await put('backups', b);
  return b;
}

export async function restore(backupId) {
  const b = await get('backups', backupId);
  if (!b) throw new Error('控えが見つかりません');
  await snapshot('元に戻す直前の自動控え');
  await loadDump(b.data);
}

// 読み込んでも消さないもの：AIのキー・保管フォルダ・使った金額（上限を守るため、巻き戻さない）。
// 名前の鍵帳は、読み込む控えに入っていないとき（外へ出した控えファイル）は、いまのものを残す。
const KEEP_ALWAYS = ['apiKey', 'folderHandle', 'usage', 'batchReserve', 'setupDone', 'openedOnce'];
export async function loadDump(data) {
  const db = await open();
  const curKv = await all('kv');
  const incoming = new Set((data.kv || []).map(r => r.id));
  // 外へ出す控えに入れていない項目（査読の部屋のもの・呼び名・手紙・CiNiiのID・鍵帳）は、読み込む控えに無ければ、いまのものを残す
  const KEEP_IF_MISSING = ['nameBook', 'classRoster', 'reviewMemo', 'reviewMarks', 'reviewList', 'reviewTicks', 'reviewType', 'myPhrases', 'teacherName', 'letterTitle', 'letterUrl', 'letterSeen', 'ciniiAppId', 'researchmapId', 'fx', 'aiRoute', 'voiceName', 'voiceRate', 'voiceLocalOnly', 'voiceOnlineOk', 'feel'];
  const keep = curKv.filter(r => KEEP_ALWAYS.includes(r.id) || String(r.id).startsWith('usageLog-') || ((KEEP_IF_MISSING.includes(r.id) || String(r.id).startsWith('review')) && !incoming.has(r.id)));
  if (data.kv) data = { ...data, kv: [...data.kv.filter(r => !keep.some(k => k.id === r.id)), ...keep] };
  // 全部の保管場所を1つの書きこみにまとめる。途中でつまずいたら、何も変えずに元のまま（途中まで消えることがない）
  const stores = Object.keys(data).filter(s => STORES.includes(s) && s !== 'backups' && Array.isArray(data[s]));
  if (!stores.length) throw new Error('控えの中身が読めませんでした（何も変えていません）');
  await new Promise((res, rej) => {
    const t = db.transaction(stores, 'readwrite');
    t.oncomplete = res; t.onerror = () => rej(t.error || new Error('書きこめませんでした')); t.onabort = () => rej(t.error || new Error('読みこみを取りやめました（何も変えていません）'));
    try {
      for (const s of stores) { const os = t.objectStore(s); os.clear(); for (const row of data[s]) os.put(row); }
    } catch (e) { try { t.abort(); } catch {} rej(new Error('控えの中に読めない行がありました（何も変えていません）：' + e.message)); }
  });
}

// もう1台（スマホ⇔PC）の控えを「足す」。いまのデータは消さず、同じ論文は新しい方で上書きする。
// 端末ごとの設定（使用額・はじめての設定など）は持ち込まない。
const LOCAL_ONLY_KV = ['apiKey', 'nameBook', 'classRoster', 'folderHandle', 'setupDone', 'openedOnce', 'lastDailyBackup', 'tokPerChar', 'usage', 'batchReserve', 'opening', 'practiceSet', 'hintAuto', 'kenkyu'];
const at = x => x?.up || x?.at || '';
const DEFAULT_KAKEN_KEYS = ['gaiyo', 's1', 's2', 's3', 's4', 's5', 's6', 'noryoku', 'jinken'];
// 自分で書いたものを、消さずに合わせる（v2.6）。前の版は「いまの端末にもうあれば取り込まない」だったので、
// もう1台で書いた科研費の文・メモ帳が、控えを足しても渡らなかった。
// cur・inc は { KVの名前: 中身 }。返すのは、書きこむもの（put）・新しく入った数（n）・ぶつかったので両方残した数（both）
export function mergeKV(cur, inc) {
  const put = {}, words = []; let n = 0, both = 0;
  const have = k => cur[k] !== undefined && cur[k] !== null, got = k => inc[k] !== undefined && inc[k] !== null;
  const byId = (k, clash) => { // 番号のついた一覧（番号が同じなら1つにする）
    const out = [...(cur[k] || [])], ids = new Map(out.map((x, i) => [x.id, i])); let ch = 0;
    for (const x of inc[k] || []) { if (!ids.has(x.id)) { ids.set(x.id, out.length); out.push(x); ch++; } else if (clash) ch += clash(out, ids.get(x.id), x); }
    if (ch) { put[k] = out.sort((a, b) => at(b).localeCompare(at(a))); n += ch; }
  };
  // メモ帳：同じメモを両方の端末で直していたら、2つとも残す
  if (got('memos') && have('memos')) byId('memos', (out, i, x) => {
    const a = (out[i].text || '').trim(), b = (x.text || '').trim();
    if (a === b || a.includes(b)) return 0;
    if (b.includes(a)) { out[i] = { ...out[i], text: x.text }; return 1; }
    if (out.some(y => y.id !== x.id && (y.text || '').trim() === b)) return 0;
    out.push({ ...x, id: x.id + '-2', media: '', mtype: '' }); both++; return 1;
  });
  // 自分の研究：文は、続きを書いただけなら長いほう。ちがう文なら、もう1台のほうも別の研究として残す。歩み・問いと考え・文献は、足し合わせる
  if (got('jibun') && have('jibun')) byId('jibun', (out, i, x) => {
    const T = ['title', 'toi', 'body'], val = (s, k) => (s[k] || '').trim(), a = out[i], add = (p, q, key) => { const m = [...(p || [])]; for (const y of q || []) if (!m.some(z => key(z) === key(y))) m.push(y); return m; };
    if (T.some(k => !val(a, k).startsWith(val(x, k)) && !val(x, k).startsWith(val(a, k)))) {
      if (out.some(y => y.id === x.id + '-2' && T.slice(1).every(k => val(y, k) === val(x, k)))) return 0;
      out.push({ ...x, id: x.id + '-2', title: `${x.title || '研究'}（もう1台）` }); both++; return 1;
    }
    const m = { ...a }; for (const k of T) if (val(x, k).length > val(a, k).length) m[k] = x[k];
    const qs = add(a.qs, x.qs, q => q.id).map(q => { const o = (x.qs || []).find(y => y.id === q.id); return o ? { ...q, a: add(q.a, o.a, z => z.id).sort((p, r) => at(p).localeCompare(at(r))) } : q; }); if (qs.length) m.qs = qs;
    const refs = [...new Set([...(a.refs || []), ...(x.refs || [])])]; if (refs.length) m.refs = refs;
    const log = add(a.toiLog, x.toiLog, z => z.t).sort((p, r) => at(p).localeCompare(at(r))); if (log.length) m.toiLog = log;
    for (const [k, v] of Object.entries(x.step || {})) { const o = a.step?.[k] || {}; (m.step = { ...(m.step || {}) })[k] = { lit: !!(o.lit || v.lit), memo: (v.memo || '').length > (o.memo || '').length ? v.memo : o.memo || '' }; }
    // いま言えること：新しい言い方を表に、古いほうは歩みに残す。結んだ文献は足し合わせる
    const cl = add(a.cl, x.cl, c => c.id).map(c => { const o = (x.cl || []).find(y => y.id === c.id), p = (a.cl || []).find(y => y.id === c.id); if (!o || !p) return c;
      const [nw, od] = at(o) > at(p) ? [o, p] : [p, o], log = add(add(nw.log, od.log, z => z.t), nw.t === od.t ? [] : [{ at: od.at, t: od.t }], z => z.t).filter(z => z.t !== nw.t).sort((q, r) => at(q).localeCompare(at(r))), un = k => [...new Set([...(nw[k] || []), ...(od[k] || [])])], up = un('up');
      return { ...nw, up, down: un('down').filter(k => !up.includes(k)), open: (od.open || '').length > (nw.open || '').length ? od.open : nw.open || '', log, ...([p.ok, o.ok].some(Boolean) ? { ok: [p.ok, o.ok].filter(Boolean).sort((q, r) => at(r).localeCompare(at(q)))[0] } : {}) }; }); if (cl.length) m.cl = cl;
    if (JSON.stringify(m) === JSON.stringify(a)) return 0;
    if (at(x) > at(a)) m.at = x.at; out[i] = m; return 1;
  });
  if (got('bunkenMap') && have('bunkenMap')) byId('bunkenMap'); // 文献の地図（v2.7）
  // 自動で届いた文献（v3.5）：足し合わせる。要約のあるほうを残す。「要らない」は両方のものを合わせる
  if (got('todoki') && have('todoki')) { const c = cur.todoki, x = inc.todoki, m = new Map((c.items || []).map(y => [y.id, y])); let ch = 0;
    for (const y of x.items || []) if (!m.has(y.id) || (y.sum && !m.get(y.id).sum)) { m.set(y.id, y); ch++; }
    const no = [...new Set([...(c.no || []), ...(x.no || [])])]; if (no.length > (c.no || []).length) ch++;
    if (ch) { put.todoki = { ...c, items: [...m.values()].sort((p, q) => at(q).localeCompare(at(p))), no }; n += ch; } }
  if (got('abst') && have('abst')) { const add = Object.entries(inc.abst).filter(([k, a]) => a.text && !cur.abst[k]?.text); if (add.length) { put.abst = { ...cur.abst, ...Object.fromEntries(add) }; n += add.length; } }
  if (got('classes') && have('classes')) { // 授業は、こちらに無い授業だけを足す（同じ授業は、いまの端末のものを残す）
    const add = inc.classes.filter(c => !cur.classes.some(x => x.id === c.id));
    if (add.length) { put.classes = [...cur.classes, ...add]; n += add.length; }
  }
  // 科研費：空の欄には入れる。続きを書いただけなら長いほう。ちがう文なら、いまの欄はそのまま、もう1台の文は「自分の言葉」に残す
  if (got('kakenDraft') && have('kakenDraft')) {
    const c = structuredClone(cur.kakenDraft), x = inc.kakenDraft, wrote = Object.values(c.mine || {}).join('').trim(); let ch = 0;
    const form = (have('kakenForm') || wrote ? cur.kakenForm : inc.kakenForm), keys = form?.sections?.map(s => s[0]) || DEFAULT_KAKEN_KEYS;
    const heads = Object.fromEntries((inc.kakenForm?.sections || []).map(s => [s[0], s[1]]));
    const same = (inc.kakenForm?.sections || []).map(s => s[0]).join() === (cur.kakenForm?.sections || []).map(s => s[0]).join();
    for (const part of ['mat', 'mine', 'ans']) for (const [k, v] of Object.entries(x[part] || {})) {
      const b = (v || '').trim(), a = (c[part]?.[k] || '').trim(); if (!b || a.includes(b)) continue;
      const seen = part === 'mat' || keys.includes(k);
      if (seen && (!a || b.startsWith(a))) { (c[part] ||= {})[k] = v; ch++; continue; }
      words.push({ id: `other-${part}-${k}-${hash(b)}`, at: x.at || '', text: b, from: 'other', ctx: heads[k] || (same ? '' : '前の様式の欄') });
    }
    for (const k of ['ai', 'panel']) if (x[k] && !Object.keys(c[k] || {}).length && Object.keys(x[k]).length) { c[k] = x[k]; ch++; }
    if (ch) { put.kakenDraft = c; n += ch; }
  }
  // 自分の言葉（つづき・先輩の問いへの答え・ぶつかった文）
  { const old = cur.kotoba || [], out = [...old];
    for (const w of [...(inc.kotoba || []), ...words]) if (!out.some(y => y.id === w.id || (y.text === w.text && y.from === w.from))) { out.push(w); if (w.from === 'other') both++; else n++; }
    if (out.length > old.length) put.kotoba = out.sort((a, b) => at(b).localeCompare(at(a))); }
  // 文献の記録：先生が確かめた印 ＞ 確認できた ＞ 新しいほう
  if (got('checkBook') && have('checkBook')) {
    const c = structuredClone(cur.checkBook), rank = e => e.how === 'self' ? 2 : e.status === 'ok' ? 1 : 0; let ch = 0;
    for (const kind of ['refs', 'nums']) for (const [k, e] of Object.entries(inc.checkBook[kind] || {})) {
      const o = (c[kind] ||= {})[k]; if (!o) { c[kind][k] = e; ch++; continue; }
      const win = rank(e) > rank(o) || (rank(e) === rank(o) && at(e) > at(o)) ? e : o;
      const m = { ...win }, ps = [...new Set([...(o.papers || []), ...(e.papers || [])])]; if (ps.length) m.papers = ps;
      const watch = [o.watch, e.watch].filter(Boolean).sort((a, b) => (b.hits?.length || 0) - (a.hits?.length || 0) || at(b).localeCompare(at(a)))[0]; if (watch) m.watch = watch; // 撤回の知らせは落とさない
      if (JSON.stringify(m) !== JSON.stringify(o)) { c[kind][k] = m; ch++; }
    }
    if (ch) { put.checkBook = c; n += ch; }
  }
  if (got('senpai') && have('senpai')) {
    const c = structuredClone(cur.senpai), x = inc.senpai; let ch = 0;
    if (!(c.text || '').trim() && x.text) { c.text = x.text; c.who = x.who; c.stage = x.stage; ch++; }
    if (!c.last && x.last) { Object.assign(c, { last: x.last, lastAt: x.lastAt, lastWho: x.lastWho || x.who, lastPractice: x.lastPractice }); ch++; }
    const log = [...(c.log || [])], add = [...(x.log || []), ...(x.last && x.last !== c.last && !x.lastPractice ? [{ at: x.lastAt || '', who: x.lastWho || x.who, text: x.last }] : [])].filter(l => l.text !== c.last && !log.some(y => y.text === l.text));
    if (add.length) { c.log = [...log, ...add].sort((a, b) => at(b).localeCompare(at(a))); ch += add.length; }
    if (ch) { put.senpai = c; n += ch; }
  }
  if (have('hintSeed') && !String(cur.hintSeed).trim() && inc.hintSeed) { put.hintSeed = inc.hintSeed; n++; }
  if (got('hintLog') && have('hintLog')) {
    const add = inc.hintLog.filter(h => !cur.hintLog.some(y => y.at === h.at));
    if (add.length) { put.hintLog = [...cur.hintLog, ...add].sort((a, b) => at(b).localeCompare(at(a))); n += add.length; }
  }
  // 科研費の様式：こちらに書いた文があるのに様式が無い（＝はじめの様式）なら、もう1台の様式に替えない（書いた欄が見えなくなるため）
  const skip = !have('kakenForm') && Object.values(cur.kakenDraft?.mine || {}).join('').trim() ? ['kakenForm'] : [];
  // ほかの設定など：こちらに無いものだけ足す
  for (const k of Object.keys(inc)) if (!have(k) && !(k in put) && k !== 'kotoba' && !skip.includes(k)) { put[k] = inc[k]; n++; }
  return { put, n, both };
}
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
export async function mergeDump(data) {
  const db = await open();
  let n = 0;
  for (const s of Object.keys(data)) {
    if (!STORES.includes(s) || s === 'backups' || s === 'kv') continue; // kv は下で、書いたものを合わせる
    const rows = data[s] || [];
    await new Promise((res, rej) => {
      const t = db.transaction(s, 'readwrite');
      const os = t.objectStore(s);
      for (const row of rows) {
        const g = os.get(row.id);
        g.onsuccess = () => {
          const cur = g.result;
          const newer = !cur || (row.updatedAt || row.createdAt || row.at || '') >= (cur.updatedAt || cur.createdAt || cur.at || '');
          if (newer) { os.put(row); n++; }
        };
      }
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }
  const obj = rows => Object.fromEntries((rows || []).map(r => [r.id, r.value]));
  const inc = obj((data.kv || []).filter(r => !LOCAL_ONLY_KV.includes(r.id) && !String(r.id).startsWith('usageLog-')));
  const m = mergeKV(obj(await all('kv')), inc);
  await tx('kv', 'readwrite', os => { for (const [id, value] of Object.entries(m.put)) os.put({ id, value }); });
  return { n: n + m.n, both: m.both };
}

// 1日1回、自動で控えをとる
export async function dailySnapshot() {
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // 端末の暦の日付（世界標準時にしない）
  const last = await getKV('lastDailyBackup', '');
  if (last === today) return false;
  await snapshot('毎日の自動控え');
  await setKV('lastDailyBackup', today);
  return true;
}
