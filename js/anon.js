// 名前の鍵：本名や学籍番号を、AIに送る前に端末の中で「学生A」などに置き換える。
// 対応表（鍵帳）は端末の中だけ。画面に出すときだけ本名に戻す。

export const DEFAULT_LABELS = { student: '学生', person: '協力者', coresearcher: '共同研究者', other: '関係者' };
const OLD_BASES = ['当事者']; // 前の版で付けた仮名（当事者A など）は、そのまま使える
export const KIND_NAMES = { student: '学生', person: '研究に協力した方', coresearcher: '共同研究者', other: 'その他' };

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function letter(n) { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = LETTERS[m] + s; n = Math.floor((n - 1) / 26); } return s; }

// 鍵帳 = { entries: [{ real, alias, kind }] }
export function nextAlias(book, kind, labels = DEFAULT_LABELS) {
  const base = labels[kind] || DEFAULT_LABELS[kind] || '関係者';
  const used = new Set([...book.entries.map(e => e.alias), ...(book.retired || [])]); // 外した人の仮名は、別の人に使い回さない（古い論文が別人の名前で出ないように）
  for (let i = 0; ; i++) { const a = base + letter(i); if (!used.has(a)) return a; }
}

export function addEntry(book, real, kind = 'student', labels) {
  real = (real || '').trim();
  if (!real) return null;
  const found = book.entries.find(e => norm(e.real) === norm(real));
  if (found) return found;
  const e = { real, alias: nextAlias(book, kind, labels), kind };
  book.entries.push(e);
  return e;
}

// ---- 文字をそろえる（全角・半角、異体字）。1文字は1文字のまま置き換えるので、元の文の位置とずれない ----
const VAR = { '髙': '高', '﨑': '崎', '德': '徳', '濵': '浜', '濱': '浜', '邊': '辺', '邉': '辺', '齋': '斉', '齊': '斉', '斎': '斉', '澤': '沢', '廣': '広', '國': '国', '嶋': '島', '嶌': '島', '櫻': '桜', '眞': '真', '惠': '恵', '榮': '栄', '圓': '円', '條': '条', '靜': '静', '淺': '浅', '瀨': '瀬', '龍': '竜', '曾': '曽', '彌': '弥', '壽': '寿', '將': '将', '晴': '晴', '淵': '渕', '萬': '万', '與': '与', '藏': '蔵', '櫛': '櫛', '塚': '塚', '吉': '吉', '𠮷': '吉' };
const canonChar = c => { const v = VAR[c] || c; const n = v.normalize('NFKC'); return [...n].length === 1 ? n : v; };
export const canon = s => [...(s || '')].map(canonChar).join('');
const norm = s => canon(s).replace(/[\s　]/g, '');
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 呼び方（さん・先生など）。姓や名が1文字のとき、また空白なしで登録された名前の前半だけが出てきたときは、これが続く場合だけ伏せる。
const HON = '(?=[\\s　]*(?:さん|氏|君|くん|ちゃん|様|さま|先生|教授|准教授|講師|助教|師長|所長|院長|主任|看護師|保健師|ら(?![ぁ-ん])))';
// 姓だけ・名だけの形：後ろが漢字でない、または肩書きが続くときだけ（「山田町」「山田太郎」は別のもの）
const PART = '(?:(?![一-鿿々])|(?=先生|教授|准教授|講師|助教|師長|所長|院長|主任|看護師|保健師|氏|君|様))';
const loose = t => [...norm(t)].map(esc).join('[\\s　]*'); // 文字の間の空白（均等割り・全角空白）を許す

// 1人ぶんの「伏せる形」の一覧（長いものから）
function nameRules(real) {
  const parts = canon(real).split(/[\s　]+/).filter(Boolean);
  const rules = [loose(real)];
  if (parts.length >= 2) {
    const fam = parts[0], given = parts.slice(1).join('');
    for (const p of [fam, given]) rules.push([...p].length >= 2 ? loose(p) + PART : esc(p) + HON);
  } else {
    const cs = [...norm(real)];
    // 空白なしで登録された日本語の名前（3〜6文字）：前半の1〜3文字＋呼び方（山田花子 → 山田さん）
    if (cs.length >= 3 && cs.length <= 6 && /^[一-鿿々ぁ-んァ-ヶー]+$/.test(cs.join(''))) for (let n = Math.min(3, cs.length - 1); n >= 1; n--) rules.push(cs.slice(0, n).map(esc).join('[\\s　]*') + HON);
  }
  return [...new Set(rules)].filter(Boolean);
}

// 番号のたぐい。そろえた文（全角数字は半角になっている）に当てる。ok(前の1文字, 後ろの1文字) で、統計値（p=0.000123 など）を除く。
const notNum = (b, a) => !/[\d.,]/.test(b) && !/[\d.]/.test(a);
const PATTERNS = [
  { re: /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,6}/g, label: '［メール］', why: 'メールアドレス' },
  { re: /〒\s?\d{3}[-‐−]?\d{4}|\d{3}[-‐−]\d{4}(?=\s*[一-鿿]{2,4}[都道府県市区町村])/g, label: '［郵便番号］', why: '郵便番号' },
  { re: /(?:明治|大正|昭和|平成|令和|19\d{2}|20\d{2})\s?\d{0,2}\s?年\s?\d{1,2}\s?月\s?\d{1,2}\s?日\s?(?:生まれ|生|誕生)/g, label: '［生年月日］', why: '生年月日' },
  { re: /0[5789]0[\s‐−-]\d{4}[\s‐−-]\d{4}|\+81[\s-]?\d{1,4}[\s-]?\d{1,4}[\s-]?\d{3,4}/g, label: '［電話］', why: '電話番号' },
  { re: /0\d{1,4}[-‐ー−(（]\d{1,4}[-‐ー−)）]\d{3,4}/g, label: '［電話］', why: '電話番号' },
  { re: /0[5789]0\d{8}/g, label: '［電話］', why: '電話番号', ok: notNum },
  { re: /[A-Za-z]{0,2}\d{6,10}/g, label: '［番号］', why: '学籍番号などの番号', ok: notNum },
  { re: /\d{2}[A-Za-z]{1,2}\d{3,6}/g, label: '［番号］', why: '学籍番号などの番号', ok: (b, a) => !/[\w.]/.test(b) && !/[\w]/.test(a) },
  { re: /\d{2}[-‐−]\d{4,6}/g, label: '［番号］', why: '学籍番号などの番号', ok: (b, a) => !/[\d.,\-‐−]/.test(b) && !/[\d\-‐−]/.test(a) },
];

// 文の中から、伏せる場所をぜんぶ見つける。戻り値：[{ from, to, label, why }]（文字の番号は元の文のもの）
function findHits(text, book) {
  const o = [...(text || '')], cs = o.map(canonChar), c = cs.join('');
  const pos = []; let p = 0; cs.forEach((x, i) => { for (let k = 0; k < x.length; k++) pos[p++] = i; }); pos[p] = cs.length;
  const hits = [];
  const add = (m, label, why) => hits.push({ from: pos[m.index], to: pos[m.index + m[0].length], label, why, len: m[0].length });
  for (const e of book?.entries || []) for (const r of nameRules(e.real)) for (const m of c.matchAll(new RegExp(r, 'g'))) if (m[0] && !((r.endsWith(HON) || r.endsWith(PART)) && /[一-鿿々]/.test(c[m.index - 1] || ''))) add(m, e.alias, `${e.alias}の本名（${[...m[0]].length}文字）`);
  for (const pt of PATTERNS) for (const m of c.matchAll(pt.re)) { if (pt.ok && !pt.ok(c[m.index - 1] || '', c[m.index + m[0].length] || '')) continue; add(m, pt.label, pt.why); }
  // 長いものを先に取り、重なるものは捨てる
  hits.sort((a, b) => b.len - a.len || a.from - b.from);
  const used = new Array(o.length).fill(false), keep = [];
  for (const h of hits) { let free = true; for (let i = h.from; i < h.to; i++) if (used[i]) { free = false; break; } if (!free) continue; for (let i = h.from; i < h.to; i++) used[i] = true; keep.push(h); }
  return { o, keep: keep.sort((a, b) => a.from - b.from) };
}

// 送る前の置き換え
export function mask(text, book) {
  const { o, keep } = findHits(text, book);
  let out = '', at = 0;
  for (const h of keep) { out += o.slice(at, h.from).join('') + h.label; at = h.to; }
  return out + o.slice(at).join('');
}

// 論文にもとから「学生A」などと書いてあると、戻すときに別の人の本名に化ける。取り込むときに、見えない区切りを1つはさんで別物にしておく。
export function protectAliases(text, labels = DEFAULT_LABELS) {
  const bases = [...new Set([...Object.values(DEFAULT_LABELS), ...OLD_BASES, ...Object.values(labels || {})])].filter(Boolean).map(esc).join('|');
  return (text || '').replace(new RegExp(`(${bases})(?=[A-Z](?![a-zA-Z]))`, 'g'), '$1\u2060');
}

// 画面に出すときだけ本名に戻す
export function unmask(text, book) {
  let out = text || '';
  const list = [...book.entries].sort((a, b) => b.alias.length - a.alias.length);
  for (const e of list) out = out.replace(new RegExp(esc(e.alias) + '(?![A-Z])', 'g'), e.real);
  return out;
}

// 最後の見張り：送る文章に本名・番号が残っていないか。残っていたら送らない。
export function guard(text, book) {
  return [...new Set(findHits(text, book).keep.map(h => h.why.replace(/ \d+件$/, '')))];
}

// もうひとつの見張り（鍵帳とは別の決まり）：鍵帳にない「名前かもしれない言葉」を拾う。送るのは止めず、送る前の画面で見せる。
const COMMON = /^(患者|利用者|対象者|参加者|協力者|当事者|家族|皆|みな|看護師|保健師|助産師|医師|学生|院生|先輩|後輩|子ども|子供|お子|お母|お父|母親|父親|息子|娘|夫|妻|本人|相手|他|各|全|担当|指導|主治|訪問|病棟|外来|実習|お客|お医者|ご家族|ご本人|お一人|皆様|[A-ZＡ-Ｚ])$/;
export function suspects(text, book) {
  const c = canon(text || ''), out = new Set();
  for (const m of c.matchAll(/((?:[一-鿿々]{1,4}[ 　])?[一-鿿々]{1,4}|[ァ-ヶー]{2,8}|[ぁ-ん]{2,5})(さん|氏|君|くん|ちゃん|様|先生|教授|師長|所長|院長)/g)) {
    let v = m[1];
    if (/[ 　]/.test(v) && (COMMON.test(v.split(/[ 　]/)[0]) || /^(一方|他方|以下|以上|今回|当時|現在|同様|結果|最後|次|後日|当日|前回|実際|事例|対象)$/.test(v.split(/[ 　]/)[0]))) v = v.split(/[ 　]/)[1]; // 「患者 山田さん」は、名前だけにする
    if (COMMON.test(v) || /[はがをにでとのもへや]$/.test(v) && /^[ぁ-ん]+$/.test(v)) continue;
    out.add(v + m[2]);
  }
  for (const m of c.matchAll(/([一-鿿々ァ-ヶー]{2,10}|[ぁ-ん]{2,6})(病院|医院|クリニック|診療所|訪問看護ステーション|ステーション|大学|高校|学園|施設|事業所|作業所|センター|ホーム)/g)) {
    if (/^(所属|所属する|勤務先の|実習先の|大学|精神科|総合|一般|地域|当|本|同|各|某|公立|私立|国立|県立|市立|単科|看護|医科|医療|福祉|介護|就労継続支援|就労移行支援|地域活動支援|訪問看護|特別養護老人|グループ|デイケア|保健|共同|小規模|福祉)+$/.test(m[1])) continue;
    if (/^[ぁ-ん]+$/.test(m[1]) && /[ぁ-ん]/.test(c[m.index - 1] || '')) continue; // 「…のような病院」などは除く
    out.add(/^[ぁ-ん]+$/.test(m[1]) && m[1].length > 3 ? m[0].replace(/^[がはをにでとのもへや]/, '') : m[0]); // 「…がひまわり病院」の助詞を落とす
  }
  // 名前がなくても、組み合わさると個人が分かる書き方
  for (const m of c.matchAll(/[一-鿿]{2,4}[都道府県][一-鿿ぁ-んァ-ヶ]{1,6}[市区町村郡][^\s、。]{0,12}?\d{1,4}[-‐−]\d{1,4}(?:[-‐−]\d{1,4})?|[一-鿿ぁ-んァ-ヶ]{2,6}[市区町村][一-鿿ぁ-んァ-ヶ]{1,8}\d{1,4}[-‐−]\d{1,4}(?:[-‐−]\d{1,4})?|[一-鿿ぁ-んァ-ヶ]{2,6}[市区町村][一-鿿ぁ-んァ-ヶ]{1,8}\d{1,2}丁目/g)) out.add(m[0] + '（住所？）');
  const detail = [/\d{1,3}歳(?:代)?の?(?:男性|女性)/, /(?:入院歴|罹病期間|通院歴|在院)\s?\d{1,2}\s?年/, /[一-鿿ぁ-んァ-ヶ]{2,6}[市区町村](?:在住|出身|に住む)/].filter(re => re.test(c)).length;
  if (detail >= 2) out.add('年齢・性別・地名・入院歴などの組み合わせ（個人が分かるかもしれません）');
  const all = [...out];
  return all.length > 12 ? [...all.slice(0, 12), `ほか${all.length - 12}件`] : all;
}

// 論文の表紙などから「名前らしいもの」を拾って、鍵にかける候補を出す
export function detectCandidates(text, book) {
  const cands = new Map();
  const has = v => book.entries.some(e => norm(e.real).includes(norm(v)));
  const lines = text.split(/\r?\n/).slice(0, 80); // 表紙・前書きのあたり
  const label = /(氏\s*名|名\s*前|著\s*者|提\s*出\s*者|学生氏名|指導教員|指導教授|共同研究者|研究協力者)\s*[:：]?\s*(.+)/;
  for (const ln of lines) {
    const m = ln.match(label);
    if (m) {
      const val = m[2].replace(/(学籍番号|学生番号|[（(［\[]).*$/, '').replace(/[、，,。．:：\s　]+$/, '').trim();
      const kind = /指導|共同|協力/.test(m[1]) ? 'coresearcher' : 'student';
      if (val && val.length <= 20 && !book.entries.some(e => norm(e.real) === norm(val))) cands.set(val, kind);
    }
  }
  // 「〇〇さん」「〇〇先生」などの呼びかけと、施設の名前
  const notes = [];
  for (const s of suspects(text, book)) {
    if (/（住所？）$|個人が分かるかもしれません|^ほか\d+件$/.test(s)) { notes.push(s); continue; } // 名前ではない注意は、別に出す
    const v = s.replace(/(さん|氏|君|くん|ちゃん|様|先生|教授|師長|所長|院長)$/, '');
    const isPlace = v === s;
    if (!has(v) && !cands.has(v)) cands.set(v, isPlace ? 'other' : /先生|教授/.test(s) ? 'coresearcher' : 'person');
  }
  return { names: [...cands].map(([real, kind]) => ({ real, kind })), numberCount: findHits(text, { entries: [] }).keep.length, notes };
}

// もう1台の鍵帳を足す。同じ本名は今の仮名にそろえ、仮名がぶつかるときは新しい仮名を付ける。
// 戻り値は「もう1台の仮名 → この端末の仮名」の読みかえ表。
export function mergeBooks(local, other, labels = DEFAULT_LABELS) {
  const remap = {};
  for (const e of other.entries || []) {
    const same = local.entries.find(x => norm(x.real) === norm(e.real));
    if (same) { if (same.alias !== e.alias) remap[e.alias] = same.alias; continue; }
    if (local.entries.some(x => x.alias === e.alias)) {
      const n = { real: e.real, alias: nextAlias(local, e.kind, labels), kind: e.kind };
      local.entries.push(n); remap[e.alias] = n.alias;
    } else local.entries.push({ real: e.real, alias: e.alias, kind: e.kind });
  }
  return remap;
}

// 読みかえ表で、論文・カルテの中の仮名を一度に書きかえる（入れかわりがあっても崩れない）
export function remapAliases(obj, remap) {
  const keys = Object.keys(remap);
  if (!keys.length) return obj;
  keys.sort((a, b) => b.length - a.length);
  const re = new RegExp('(' + keys.map(esc).join('|') + ')(?![A-Z])', 'g');
  const walk = v => typeof v === 'string' ? v.replace(re, m => remap[m])
    : Array.isArray(v) ? v.map(walk)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  return walk(obj);
}
