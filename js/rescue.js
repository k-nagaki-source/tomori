// 非常口：アプリ本体（app.js・store.js）を読み込まずに、端末の保管庫（IndexedDB）を直接読む。
// アプリ本体が壊れて開かないときでも、ここからデータを書き出せるようにするため。
// 書き出す形は「控え・修理」の「Googleドライブへ控えを送る」と同じ（アプリの「控えファイルで置き換える」「もう1台の控えを足す」で読める）。
import { lockBook } from './lock.js';

const DB_NAME = 'tomori';
const STORES = ['kv', 'papers', 'karte', 'wishes', 'batches'];
// 外へ出さないもの（app.js の EXPORT_SKIP と同じ。査読の部屋のもの＝review で始まるものも出さない）
const SKIP = ['nameBook', 'classRoster', 'apiKey', 'folderHandle', 'reviewMemo', 'reviewMarks', 'reviewList', 'reviewTicks', 'reviewType', 'myPhrases', 'teacherName', 'letterTitle', 'letterUrl', 'ciniiAppId', 'researchmapId'];
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;

// 保管庫を、作り直さずに開く（無いときは null。版を指定しないので、中身を書き換えない）
function openDb() {
  return new Promise(res => {
    let made = false;
    const r = indexedDB.open(DB_NAME);
    r.onupgradeneeded = () => { made = true; }; // もともと無かった
    r.onsuccess = () => { const db = r.result; if (made || !db.objectStoreNames.length) { db.close(); indexedDB.deleteDatabase(DB_NAME); res(null); } else res(db); };
    r.onerror = () => res(null);
    r.onblocked = () => res(null);
  });
}
function getAll(db, store) {
  return new Promise(res => {
    if (!db.objectStoreNames.contains(store)) return res([]);
    try { const q = db.transaction(store, 'readonly').objectStore(store).getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); }
    catch { res([]); }
  });
}

let DB = null, BACKUPS = [];
async function showState() {
  DB = await openDb();
  const el = $('#r-state p');
  if (!DB) { el.textContent = 'この端末には、Tomori のデータが見つかりませんでした（まだ使っていない・もう消した）。'; $('#r-export').disabled = true; return; }
  const [papers, karte, backups] = await Promise.all([getAll(DB, 'papers'), getAll(DB, 'karte'), getAll(DB, 'backups')]);
  BACKUPS = backups.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  el.textContent = `読めました：論文 ${papers.length}本・カルテ ${karte.length}件・自動の控え ${BACKUPS.length}世代。`;
  $('#r-src').innerHTML = `<option value="now">いまのデータ（ふつうはこちら）</option>` + BACKUPS.map((b, i) => `<option value="${i}">自動の控え：${new Date(b.at).toLocaleString('ja-JP')}（${String(b.note || '').replace(/[<>&"]/g, '')}）</option>`).join('');
}

async function exportData() {
  const msg = $('#r-export-msg'); msg.textContent = '';
  const p1 = $('#r-pass').value, p2 = $('#r-pass2').value;
  if (p1 && p1.length < 6) { msg.textContent = '合言葉は6文字以上にしてください。'; return; }
  if (p1 !== p2) { msg.textContent = '合言葉が2回とも同じになっていません。'; return; }
  $('#r-export').disabled = true; msg.textContent = '書き出しています…';
  try {
    const src = $('#r-src').value;
    let data;
    if (src === 'now') { data = {}; for (const s of STORES) data[s] = await getAll(DB, s); }
    else data = structuredClone(BACKUPS[+src]?.data || {});
    const kv = data.kv || [];
    const book = kv.find(r => r.id === 'nameBook')?.value;
    data.kv = kv.filter(r => !SKIP.includes(r.id) && !String(r.id).startsWith('review'));
    delete data.backups;
    if (p1 && book) data.nameBookLocked = await lockBook(book, p1);
    const cr = kv.find(r => r.id === 'classRoster')?.value; if (p1 && cr) data.classRosterLocked = await lockBook(cr, p1); // 授業の名簿（v2.1）
    const text = JSON.stringify(data);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `Tomori控え_非常口_${stamp()}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    msg.textContent = `書き出しました（${(text.length / 1024).toFixed(0)}KB）。${p1 && book ? '名前の鍵帳も、合言葉の鍵つきで入れました。' : '名前の鍵帳は入れていません。'}ダウンロードしたファイルを、ご自身のGoogleドライブに置いてください。`;
    $('#r-done-export').checked = true; checkWipe();
  } catch (e) { msg.textContent = '書き出せませんでした：' + (e?.message || e); }
  $('#r-export').disabled = false;
}

async function unregisterAll() {
  for (const r of (await navigator.serviceWorker?.getRegistrations?.()) || []) await r.unregister();
  if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
}

const checkWipe = () => { $('#r-wipe').disabled = !($('#r-done-export').checked && $('#r-word').value.trim() === 'けす'); };

async function wipe() {
  const msg = $('#r-wipe-msg');
  if (!confirm('この端末の Tomori を、全部消します。元に戻せません。よろしいですか？')) return;
  $('#r-wipe').disabled = true; msg.textContent = '消しています…';
  try {
    DB?.close(); DB = null;
    await new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = res; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('ほかのタブで Tomori が開いています。そのタブを閉じてから、もう一度押してください。')); });
    await unregisterAll();
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    msg.textContent = '全部消しました。この端末に Tomori のデータは残っていません。下の「Tomori にもどる」から開くと、はじめての設定から始まります。';
    $('#r-state p').textContent = 'データはありません（消しました）。'; $('#r-export').disabled = true;
  } catch (e) { msg.textContent = '消しきれませんでした：' + (e?.message || e); $('#r-wipe').disabled = false; }
}

$('#r-export').onclick = exportData;
$('#r-repair').onclick = async () => { if (!navigator.onLine) { alert('いまは通信がつながっていません。修理は、通信がつながってから押してください（データはそのままです）。'); return; } await unregisterAll(); DB?.close(); location.href = './'; };
$('#r-done-export').onchange = checkWipe; $('#r-word').oninput = checkWipe;
$('#r-wipe').onclick = wipe;
showState();
