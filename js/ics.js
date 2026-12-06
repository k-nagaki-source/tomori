// 締め切りをカレンダーへ（v1.64）
// 論文の提出の締め切り（中間発表・本提出・審査）と、査読の締め切りを、.ics ファイルにして端末の中で作る。
// どこにも送らない。ファイルを開くと、端末のカレンダーアプリが「追加しますか」と聞く。
// 名前は、はじめは呼び名（学生A など）のまま。カレンダーはiCloudやGoogleに同期されることがあるため、本名は選んだときだけ入れる。
import * as db from './store.js';
import { unmask } from './anon.js';
import { openSheet, sheetAlert } from './sheet.js';

const KINDS = [['mid', '中間発表'], ['final', '本提出'], ['exam', '審査']];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icsText = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// 1行は75バイトまで（RFC 5545）。日本語は1字3バイトなので、字の途中で切らないように折り返す
const fold = line => { const enc = new TextEncoder(); const out = []; let cur = '', n = 0; for (const ch of line) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; } out.push(cur); return out.join('\r\n '); };
const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const dayDiff = ds => Math.round((new Date(ds + 'T00:00') - today0()) / 864e5);
const named = a => a && !/未登録/.test(a);
const ymdC = ds => ds.replace(/-/g, '');
const nextDay = ds => { const d = new Date(ds + 'T00:00'); d.setDate(d.getDate() + 1); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

// これからの締め切りを集める（過ぎたもの・済の学生・済の査読は入れない）
export async function collectDues({ alias = null } = {}) {
  const papers = await db.all('papers'), out = [];
  const groups = new Map();
  for (const p of papers) { const key = named(p.alias) ? 'a:' + p.alias : 'p:' + p.id; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p); }
  for (const [key, ps] of groups) {
    if (alias && key !== 'a:' + alias && key !== 'p:' + alias) continue;
    const latest = ps.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))[0];
    if (latest.status === 'done') continue;
    const d = ps.map(x => x.dues).find(x => x && Object.values(x).some(Boolean)) || {};
    for (const [k, l] of KINDS) if (d[k] && dayDiff(d[k]) >= 0) out.push({ uid: `tomori-${key.replace(/[^\w-]/g, c => c.charCodeAt(0).toString(36))}-${k}`, date: d[k], kind: l, who: latest.alias || '', paperId: latest.id, type: 'paper' });
  }
  if (!alias) for (const r of await db.getKV('reviewList', [])) if (!r.done && r.due && dayDiff(r.due) >= 0) out.push({ uid: `tomori-rv-${r.id || r.title}`, date: r.due, kind: '査読', title: r.title || '', type: 'review' });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function makeIcs(items, { real = false, book = { entries: [] } } = {}) {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const name = w => real ? unmask(w, book) : w;
  const ev = items.map(x => {
    const sum = x.type === 'review' ? `【Tomori】査読の締め切り${real && x.title ? `：${x.title}` : ''}` : `【Tomori】${name(x.who) || '論文'}の${x.kind}`;
    const desc = x.type === 'review' ? 'Tomoriの査読の部屋で、メモと印を確かめましょう。' : 'Tomoriで論文をひらいて、カルテの「次の一手」を見直しましょう。';
    return ['BEGIN:VEVENT', `UID:${x.uid}@tomori.local`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${ymdC(x.date)}`, `DTEND;VALUE=DATE:${nextDay(x.date)}`, `SUMMARY:${icsText(sum)}`, `DESCRIPTION:${icsText(desc)}`, 'TRANSP:TRANSPARENT',
      // 知らせ：3日前の朝9時と、前の日の朝9時（終日の予定なので、当日0時からさかのぼる）
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(sum)}（3日後）`, 'TRIGGER:-P2DT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(sum)}（明日）`, 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'].map(fold).join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tomori//shimekiri//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Tomori 締め切り', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

function save(text, fileName) {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = fileName; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// 窓を開く：何が入るかを先に見せて、「カレンダーに入れる」で1つのファイルにする
export async function openCalendarSheet({ alias = null, label = '' } = {}) {
  const items = await collectDues({ alias });
  if (!items.length) { await sheetAlert(alias ? 'この学生には、これからの締め切りが入っていません。上の「提出の締め切り」で日付を選ぶと、カレンダーに入れられます。' : 'これからの締め切りが、まだ入っていません。論文の「状態」の窓か、査読の部屋で日付を入れると、ここからカレンダーに入れられます。', { title: '📅 カレンダーに入れる' }); return; }
  const book = await db.getKV('nameBook', { entries: [] }), pref = await db.getKV('icsReal', false);
  const line = (x, real) => x.type === 'review' ? `査読${real && x.title ? `「${esc(x.title)}」` : ''}` : `${esc(real ? unmask(x.who, book) : x.who) || '論文'}の${x.kind}`;
  const list = real => items.map(x => `<li><span>${esc(x.date.replace(/-/g, '/'))}</span> ${line(x, real)}</li>`).join('');
  const s = openSheet({ title: '📅 締め切りをカレンダーに', html: `
    <p class="note">${label ? esc(label) + 'の' : ''}これからの締め切り ${items.length}件を、1つのファイルにします。開くと、端末のカレンダーが「追加しますか」と聞きます。3日前と前の日の朝9時に知らせが出ます（カレンダーアプリによっては、知らせが付かないことがあります）。</p>
    <ul class="ics-list">${list(pref)}</ul>
    <label class="row ics-real"><input type="checkbox" id="ics-real" ${pref ? 'checked' : ''}> 本名と査読の題名も入れる</label>
    <p class="note">カレンダーは、iCloudやGoogleに同期されることがあります。はじめは呼び名（学生A など）のままにしています。ファイルは端末の中で作るだけで、Tomoriからどこにも送りません。</p>
    <div class="sheet-btns"><button type="button" class="ghost" data-x>やめる</button><button type="button" class="primary" id="ics-go">カレンダーへ</button></div>` });
  const cb = s.body.querySelector('#ics-real');
  cb.onchange = async () => { s.body.querySelector('.ics-list').innerHTML = list(cb.checked); await db.setKV('icsReal', cb.checked); };
  s.body.querySelector('[data-x]').onclick = s.close;
  s.body.querySelector('#ics-go').onclick = async () => {
    const t = new Date(), stamp = `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`;
    save(makeIcs(items, { real: cb.checked, book }), `tomori-shimekiri-${stamp}.ics`);
    s.close();
    await sheetAlert('締め切りのファイルを作りました。\n開くと、カレンダーに追加できます（iPhoneは「すべて追加」、パソコンはダウンロードしたファイルをダブルクリック）。\n日付を変えたときは、もう一度ここから入れてください（カレンダーによっては前の予定が残るので、そのときは古いほうを消してください）。', { title: '📅 カレンダーに入れる', face: 'smile' });
  };
}
