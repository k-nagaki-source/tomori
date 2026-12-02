// 名前の鍵：本名や学籍番号を、AIに送る前に端末の中で「学生A」などに置き換える。
// 対応表（鍵帳）は端末の中だけ。画面に出すときだけ本名に戻す。

export const DEFAULT_LABELS = { student: '学生', person: '当事者', coresearcher: '共同研究者', other: '関係者' };
export const KIND_NAMES = { student: '学生', person: '当事者の方', coresearcher: '共同研究者', other: 'その他' };

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function letter(n) { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = LETTERS[m] + s; n = Math.floor((n - 1) / 26); } return s; }

// 鍵帳 = { entries: [{ real, alias, kind }] }
export function nextAlias(book, kind, labels = DEFAULT_LABELS) {
  const base = labels[kind] || DEFAULT_LABELS[kind] || '関係者';
  const used = new Set(book.entries.map(e => e.alias));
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

const norm = s => (s || '').replace(/[\s　]/g, '');

// 本名の書き方のゆれ（空白あり・なし・姓だけ・名だけ）をすべて拾う
function variants(real) {
  const v = new Set([real, norm(real)]);
  const parts = real.split(/[\s　]+/).filter(p => p.length >= 2);
  if (parts.length >= 2) { parts.forEach(p => v.add(p)); v.add(parts.join('　')); v.add(parts.join(' ')); }
  return [...v].filter(Boolean);
}

const PATTERNS = [
  // 統計値（p=0.000123 など）を壊さないよう、前に小数点・数字があるものは対象外
  { re: /(?<![\d.,．])[A-Za-z]{0,2}\d{6,10}(?![\d.])/g, label: '［番号］', why: '学籍番号などの番号' },
  { re: /[\w.+-]+@[\w-]+\.[\w.-]+/g, label: '［メール］', why: 'メールアドレス' },
  { re: /0\d{1,4}[-‐ー−]\d{1,4}[-‐ー−]\d{3,4}/g, label: '［電話］', why: '電話番号' },
];

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 送る前の置き換え
export function mask(text, book) {
  let out = text;
  const pairs = [];
  for (const e of book.entries) for (const v of variants(e.real)) pairs.push([v, e.alias]);
  pairs.sort((a, b) => b[0].length - a[0].length);
  for (const [v, a] of pairs) out = out.replace(new RegExp(esc(v), 'g'), a);
  for (const p of PATTERNS) out = out.replace(p.re, p.label);
  return out;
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
  const hits = [];
  for (const e of book.entries) for (const v of variants(e.real)) if (text.includes(v)) hits.push(`${e.alias}の本名（${v.length}文字）`);
  for (const p of PATTERNS) { const m = text.match(p.re); if (m) hits.push(`${p.why} ${m.length}件`); }
  return [...new Set(hits)];
}

// 論文の表紙などから「名前らしいもの」を拾って、鍵にかける候補を出す
export function detectCandidates(text, book) {
  const cands = new Map();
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
  // 「〇〇さん」「〇〇氏」「〇〇君」の呼びかけ（漢字2〜4文字）
  for (const m of text.matchAll(/([一-鿿]{2,4})(さん|氏|君|くん|様)/g)) {
    const v = m[1];
    if (!book.entries.some(e => norm(e.real).includes(v)) && !cands.has(v)) cands.set(v, 'person');
  }
  const numbers = [];
  for (const p of PATTERNS) for (const m of text.matchAll(p.re)) numbers.push(`${p.why}`);
  return { names: [...cands].map(([real, kind]) => ({ real, kind })), numberCount: numbers.length };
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
