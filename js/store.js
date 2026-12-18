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
const LOCAL_ONLY_KV = ['apiKey', 'nameBook', 'classRoster', 'folderHandle', 'setupDone', 'openedOnce', 'lastDailyBackup', 'tokPerChar', 'usage', 'batchReserve', 'opening', 'practiceSet', 'hintAuto'];
export async function mergeDump(data) {
  const db = await open();
  let n = 0;
  for (const s of Object.keys(data)) {
    if (!STORES.includes(s) || s === 'backups') continue;
    const rows = (data[s] || []).filter(r => !(s === 'kv' && (LOCAL_ONLY_KV.includes(r.id) || String(r.id).startsWith('usageLog-'))));
    await new Promise((res, rej) => {
      const t = db.transaction(s, 'readwrite');
      const os = t.objectStore(s);
      for (const row of rows) {
        const g = os.get(row.id);
        g.onsuccess = () => {
          const cur = g.result;
          if (s === 'kv' && cur) return; // 設定や自分で書いた文（科研費・査読メモなど）は、いまの端末のものを残す
          const newer = !cur || (row.updatedAt || row.createdAt || row.at || '') >= (cur.updatedAt || cur.createdAt || cur.at || '');
          if (newer) { os.put(row); n++; }
        };
      }
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  }
  return n;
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
