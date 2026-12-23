// 二段構えのチェック
// ① 機械チェック（端末の中だけ・0円）：誤字っぽいところ・体裁・引用の照合
// ② 内容へのコメント下書き（AI）：章ごとに頼む。ここでは頼む文面（指示）を作るだけ

// 文献リストの見出しか（「Ⅶ．引用文献」「7. 引用・参考文献」「【文献一覧】」「文　献」「REFERENCES」なども拾う）
export function isRefHead(line) {
  const t = (line || '').normalize('NFKC').replace(/[\s【】\[\]()〔〕<>《》■□◆◇●○・:：]/g, '').replace(/^(第?[0-9ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVXivx一二三四五六七八九十]+章?[.、．]?)/, '');
  return t.length <= 12 && /^((引用|参考|引用参考|参考引用|引用及び参考|引用および参考)?文献(一覧|リスト|目録)?|references?|bibliography|workscited)$/i.test(t);
}
// 全角の数字を半角にそろえる（年や番号を読むため。文字数は変わらない）
export const hanDigits = s => (s || '').replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0));
const HEAD = /^\s*(第[一二三四五六七八九十〇\d０-９]+章.*|[0-9０-９]{1,2}[\.．、]\s*\S.*|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+[\.．、\s]\S.*|はじめに|序論|序章|研究目的|研究方法|方法|結果|考察|結論|おわりに|謝辞|要旨|要約|Abstract|引用文献|参考文献|文献)\s*$/;

// 章ごとに分ける（長い論文は章ごとに読む）
export function splitChapters(text) {
  const lines = text.split(/\r?\n/);
  // 「はじめに」「研究方法」「Ⅰ．序論」「第1章」などの大きな見出しが2つ以上ある論文では、
  // 「1．対象」「2．データ収集」のような番号だけの見出しは、小見出しとして親の章の中に残す（章が細かくなりすぎないように）。
  const SUB = /^\s*[0-9０-９]{1,2}[\.．、]\s*\S/;
  const isHead = ln => ln.trim().length <= 40 && (HEAD.test(ln) || isRefHead(ln));
  const big = lines.filter(ln => isHead(ln) && !SUB.test(ln)).length;
  const chs = [];
  let inRefs = false; // 文献リストに入ったら、番号つきの文献の行を見出しと取りちがえない
  let cur = { title: '冒頭', lines: [] };
  for (const ln of lines) {
    const refHead = isRefHead(ln);
    if ((refHead || (!inRefs && HEAD.test(ln) && !(big >= 2 && SUB.test(ln)))) && ln.trim().length <= 40) {
      inRefs = refHead;
      if (cur.lines.join('').trim()) chs.push(cur);
      cur = { title: ln.trim(), lines: [] };
    } else cur.lines.push(ln);
  }
  if (cur.lines.join('').trim()) chs.push(cur);
  return chs.map((c, i) => ({ no: i + 1, title: c.title, text: c.lines.join('\n').trim() }));
}

export function mechanicalCheck(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  const add = (kind, line, hint, snippet) => out.push({ kind, line, hint, snippet: (snippet || '').slice(0, 60) });

  const refStart = lines.findIndex(l => isRefHead(l)); // 文献リストの中は、文の長さを見ない
  lines.forEach((ln, i) => {
    const n = i + 1;
    if (/[。、]{2,}|[，．]{2,}/.test(ln)) add('句読点', n, '句読点が重なっています', ln);
    if (/[、，][。．]|[。．][、，]/.test(ln)) add('句読点', n, '句読点の並びが不自然です', ln);
    if (/[ｦ-ﾟ]/.test(ln)) add('体裁', n, '半角カタカナが混ざっています', ln);
    if (/[0-9]/.test(ln) && /[０-９]/.test(ln)) add('体裁', n, '数字の全角と半角が同じ行に混ざっています', ln);
    if (/、/.test(ln) && /，/.test(ln)) add('体裁', n, '「、」と「，」が混ざっています', ln);
    if (/(\S)\1{2,}/.test(ln.replace(/[ー─…・.\-=＝*＊　 0-9０-９]/g, ''))) add('誤字?', n, '同じ文字が3つ以上続いています', ln);
    if (refStart < 0 || i < refStart) for (const s of (ln.match(/[^。]*。|[^。]+$/g) || [])) if (s.length > 140) add('読みやすさ', n, `一文が${s.length}字あります（目安120字）`, s);
    // かっこの開きと閉じを、順に数える。「1)」「12）」のような、番号で引く書式の片かっこ（開きがなく、すぐ前が数字）は数えない。
    { let bal = 0, bad = false; for (let k = 0; k < ln.length; k++) { const ch = ln[k]; if (ch === '（' || ch === '(') bal++; else if (ch === '）' || ch === ')') { if (bal > 0) bal--; else if (!/[0-9０-９]/.test(ln[k - 1] || '')) bad = true; } }
      if (bad || bal > 0) add('体裁', n, '括弧の開き・閉じの数が合いません', ln); }
    const ko = (ln.match(/「/g) || []).length, kc = (ln.match(/」/g) || []).length;
    if (ko !== kc) add('体裁', n, '「」の開き・閉じの数が合いません', ln);
  });

  // 文体（である調・です/ます調）の混在
  // 語り・引用（「」『』の中）は数えない（協力者の言葉は、です・ます調で当然なので）。文献リストより後ろも数えない。
  // どちらかが多いときは、少ない方の文を、行の番号つきで最大5つ示す（1か所だけ混ざった「〜ました。」を見落とさないため）。
  {
    const DESU = /(です|ます|でした|ました|ません|でしょう|ましょう)。/, DEARU = /(である|た|だ|ない|れる|る|う)。/;
    const hits = { desu: [], dearu: [] };
    const ack = lines.findIndex(l => /^\s*謝\s*辞\s*$/.test(l)); // 謝辞は、です・ます調で書くことが多いので数えない
    lines.forEach((ln, i) => {
      if (refStart >= 0 && i >= refStart) return;
      if (ack >= 0 && i >= ack && (refStart < ack || i < refStart)) return;
      const plain = ln.replace(/「[^」]*」|『[^』]*』/g, '');
      for (const sen of (plain.match(/[^。]*。/g) || [])) {
        if (DESU.test(sen)) hits.desu.push({ line: i + 1, sen }); else if (DEARU.test(sen)) hits.dearu.push({ line: i + 1, sen });
      }
    });
    const nD = hits.desu.length, nA = hits.dearu.length;
    if (nD && nA) {
      const minor = nD <= nA ? 'desu' : 'dearu', many = Math.max(nD, nA), few = Math.min(nD, nA);
      const base = minor === 'desu' ? 'である調' : 'です・ます調', other = minor === 'desu' ? 'です・ます調' : 'である調';
      if (many >= few * 3) hits[minor].slice(0, 5).forEach(h => add('文体', h.line, `全体は${base}ですが、ここは${other}です`, h.sen.trim()));
      else add('文体', 0, `です・ます調（${nD}文）とである調（${nA}文）が混ざっています（語りの「」の中は数えていません）`, '');
    }
  }

  out.push(...citationCheck(text));
  return out;
}

// 本文の引用と、文献リストの照合
export function citationCheck(text) {
  const out = [];
  text = hanDigits(text);
  const allLines = text.split(/\r?\n/);
  const hi = allLines.findIndex(l => isRefHead(l));
  if (hi < 0) { out.push({ kind: '引用', line: 0, hint: '文献リスト（引用文献・参考文献）の見出しが見つかりません。照合はしていません（未確認）', snippet: '' }); return out; }
  const idx = allLines.slice(0, hi).join('\n').length;
  // 番号で引用する書式（「鈴木1)」「[3]」。看護・医学に多い）は、著者と年では照らせない。照合せずに、そう伝える。
  const refLines = allLines.slice(hi + 1).map(l => l.trim()).filter(Boolean);
  const numbered = refLines.filter(l => /^[\[(（]?\d{1,3}[\])）.．:：]/.test(l)).length;
  const marks = (text.slice(0, idx).match(/[^\d\s(（]\s?\d{1,3}[)）](?![\d年月日回名人件%])|\[\d{1,3}(?:[,\-–]\d{1,3})*\]/g) || []).length;
  if (refLines.length && numbered >= Math.max(2, refLines.length * 0.5) || marks >= 3 && numbered >= 1) {
    out.push({ kind: '引用', line: 0, hint: `番号で引用する書式のようです（番号つきの文献 ${numbered}件）。この書式は、本文と文献リストの照合ができません（未確認）。番号の対応は目で確かめてください`, snippet: '' });
    return out;
  }
  // 「Lorig & Holman (2003)」「山田・田中（2020）」のような複数の著者は、1人目の名前で照らす
  const body = text.slice(0, idx).replace(/([A-Z][A-Za-z\-]+)\s*(?:&|＆|and)\s*[A-Z][A-Za-z\-]+/g, '$1').replace(/([一-鿿々ぁ-んァ-ヶー]{1,8})(?:・[一-鿿々ぁ-んァ-ヶー]{1,8}){1,3}(?=\s?[（(]\s?(?:19|20)\d{2})/g, '$1').replace(/([一-鿿々ァ-ヶー]{1,8})ほか(?=\s?[（(,，])/g, '$1ら'), refs = text.slice(idx);
  const key = (a, y) => `${a.replace(/\s|ら|他|et al\.?/g, '').replace(/髙/g, '高').replace(/[齋齊斎]/g, '斉').replace(/﨑/g, '崎').replace(/[濵濱]/g, '浜').replace(/[邊邉]/g, '辺').replace(/澤/g, '沢')}|${y}`;
  const cited = new Map();
  const re = /([一-鿿々゠-ヿA-Z][一-鿿々゠-ヿa-zA-Z\-]{0,15})(?:ら|他|\s?et al\.?)?\s?[（(,，]\s?((?:19|20)\d{2}[a-z]?)/g;
  const NOT_AUTHOR = /(調査|報告|報告書|統計|白書|結果|研究|年度|時点|現在|以降|以前|から|まで)$/;
  for (const m of body.matchAll(re)) if (!NOT_AUTHOR.test(m[1])) cited.set(key(m[1], m[2]), `${m[1]}（${m[2]}）`);
  const listed = new Map();
  for (const ln of refs.split(/\r?\n/).slice(1)) {
    const m = ln.match(/^\s*([一-鿿々゠-ヿA-Z][一-鿿々゠-ヿa-zA-Z\-]{0,15}).*?((?:19|20)\d{2}[a-z]?)/);
    if (m) listed.set(key(m[1], m[2]), ln.trim());
  }
  const surname = k => k.split('|')[0];
  const year = k => k.split('|')[1];
  const listedHas = k => [...listed.keys()].some(l => year(l) === year(k) && (surname(l).startsWith(surname(k)) || surname(k).startsWith(surname(l))));
  const citedHas = k => [...cited.keys()].some(c => year(c) === year(k) && (surname(c).startsWith(surname(k)) || surname(k).startsWith(surname(c))));
  for (const [k, label] of cited) if (!listedHas(k)) out.push({ kind: '引用', line: 0, hint: '本文にあるのに文献リストに見当たりません', snippet: label });
  for (const [k, ln] of listed) if (!citedHas(k)) out.push({ kind: '引用', line: 0, hint: '文献リストにあるのに本文で引用されていないようです', snippet: ln });
  return out;
}

// ② 内容コメントの下書きを頼むときの指示（Tomoriの考え方をここに込める）
export const STAGES = { first: '初稿（まず大きな筋を）', mid: '中間稿（筋は見えてきた）', last: '最終稿に近い（仕上げ）' };
export function commentSystem(mode, stage = 'first') {
  const base = `あなたは「Tomori」。看護学の大学教員が学生の論文を指導するのを支える、もうひとりの読み手です。
大切にすること：答えを渡すのではなく、足元を照らす。学生の代わりに書き直さない。学生が自分で考えて直せるよう、気づきと問いを渡す。弱い優しさではなく、強い優しさで。
厳守：
- 文章を書き換えた完成版は出さない。直す方向と理由だけを示す。
- 文献・数字・事実は、本文に根拠がなければ「未確認」と明記する。本文に書かれていない著者名・年・題名・統計値を、新しく挙げない（あなたには文献の存在を確かめられない）。
- 名前は「学生A」などの仮名のまま扱い、本名を推測しない。
- 書き手の人柄・理解度・能力については書かない（「理解していない」「基本ができていない」など）。書くのは、文章と研究の中身についてだけ。
- 研究に協力した人を、病名や「患者」でひとまとめに呼ばない。本文の呼び方（「参加者」「利用者」「協力者A」など）に合わせ、その人の力や工夫が書かれた所は大切に扱う。
- これは先生が仕上げるための下書き。言い切りすぎず、先生が選べる形で出す。
出力（日本語・見出しはこのとおり）：
## よいところ（0〜2点。本文の言葉を引いて具体的に。見当たらなければ、この見出しごと書かない）
## 気になる点（大事な順・最大3点。どこの箇所か、なぜ気になるか）
## 学生への問いかけ（1〜2問）
## 確かめが必要なこと（数字・文献・事実。確かめられないものは「未確認」）`;
  const m = mode === 'grad'
    ? `\n今回は【大学院生】の論文。見る観点：新しさ（先行研究との違いが明確か）、厳密さ（方法の妥当性、尺度の信頼性・妥当性、統計の使い方、限界の書き方）、倫理的配慮。`
    : `\n今回は【卒業論文】。見る観点：基本ができているか（問い・目的・方法・結果・考察の対応、引用の作法、倫理的配慮、結果と考察の区別）。高度すぎる要求はしない。`;
  const st = stage === 'last' ? `
稿の段階：【最終稿に近い】。大きな組み替えは求めず、対応のずれ・言いすぎ・書式など、仕上げで直せる点を中心に。`
    : stage === 'mid' ? `
稿の段階：【中間稿】。筋の通り方と、足りない根拠・説明を中心に。細かな表現は後でよい。`
    : `
稿の段階：【初稿】。細かな表現より、問い・目的・方法の筋が通っているかを先に。指摘は少なく、大事なものから。`;
  return base + m + st + `
この章だけでなく、添えられた【要旨・研究目的】と照らして、章どうしの対応も見る。ただし、渡されていない章の中身は推測しない（見えないことは「ほかの章で確かめてください」と書く）。`;
}

// 章をまたぐ対応を見られるよう、各章に「要旨」と「研究目的」を添える（短く切る）
export function paperContext(chapters) {
  const pick = re => chapters.find(c => re.test(c.title))?.text || '';
  const ab = pick(/要旨|要約|抄録|Abstract/i), aim = pick(/目的/);
  return [ab && `＜要旨＞\n${ab.slice(0, 700)}`, aim && `＜研究目的＞\n${aim.slice(0, 400)}`].filter(Boolean).join('\n\n');
}
export function commentUser(chapter, paperAlias, context = '') {
  const ctx = context && !/要旨|要約|抄録|目的/.test(chapter.title) ? `\n\n【要旨・研究目的】（照らすための参考。ここへのコメントは不要）\n${context}` : '';
  return `論文（${paperAlias}）の「${chapter.title}」の部分です。この部分について、上の形でコメントの下書きをください。${ctx}\n\n----\n${chapter.text}`;
}

// 全体を通した1回：章ごとの指摘が多くなりすぎないよう、「今回直す3点」に絞る
export function overallSystem(mode, stage = 'first') {
  return `あなたは「Tomori」。看護学の大学教員が学生の論文を指導するのを支える、もうひとりの読み手です。
大切にすること：答えを渡すのではなく、足元を照らす。学生が「これならできそう」と思える数に絞る。弱い優しさ（ただほめる）でも冷たい指摘でもなく、学生の力を信じた強い優しさで。
いまは${mode === 'grad' ? '大学院生の論文' : '卒業論文'}の、${STAGES[stage] || STAGES.first}です。
渡されるのは、論文の骨組み（各章の見出しと書き出し、要旨、目的、結論）です。全文ではないので、見えない部分は推測しない。
出力（日本語・見出しはこのとおり・全体で400字以内）：
## 今回、まず取り組む点（大事な順・最大3点。少なければ少ないほどよい）
（1点ずつ「どこの／何が／なぜ大事か」を1〜2文で。直し方の答えは書かず、方向だけ）
## 章どうしの対応で気になること（あれば1〜2点）
（問い・目的・方法・結果・考察・結論のつながり。なければ「大きなずれは見当たりません」）
## この論文のよいところ（1点）
（本文に根拠のある、具体的なこと。なければ書かない）
厳守：本文に書かれていない著者名・年・題名・統計値を挙げない。文献リストは渡していないので、文献の有無や正しさについては言わない。文章の書き直し案を出さない。書き手の人柄・能力については書かない。研究に協力した人を、病名や「患者」でひとまとめに呼ばない（本文の呼び方に合わせる）。名前は仮名のまま扱う。`;
}
export function overallUser(chapters, paperAlias) {
  const outline = chapters.filter(c => !isRefHead(c.title) && !/謝辞/.test(c.title)).map(c => `■ ${c.title}\n${/要旨|要約|抄録|目的|結論|おわりに/.test(c.title) ? c.text.slice(0, 900) : c.text.slice(0, 260) + (c.text.length > 260 ? '…' : '')}`).join('\n\n');
  return `論文（${paperAlias}）の骨組みです。上の形で、全体を通した見立てをください。\n\n----\n${outline}`;
}

// ③ ふたつの目：別の観点のAIが、①のコメント下書きを本文と照らして見直す（確か／要確認の印をつけるだけ。書き直さない）
export function secondSystem() {
  return `あなたは「Tomori」のふたつめの目。別のAIが書いた「コメントの下書き」を、論文の本文と照らして点検する役です。
立場：下書きを書いたAIとは別の、疑う目で読む。下書きに合わせない。最後に決めるのは先生なので、判定ではなく「印」と理由だけを渡す。
やること：下書きの「よいところ」「気になる点」「確かめが必要なこと」の1点ずつについて、本文に根拠があるかを確かめ、1行で書く。
- 本文に根拠がある → [確か] 指摘の要約 ― 根拠になる本文の言葉（10〜20字をそのまま）
- 本文から確かめられない、言いすぎ、読みちがいの恐れがある → [要確認] 指摘の要約 ― 理由を一言
- 文献・統計・数字が正しいかどうかは、あなたには確かめられない。その種の指摘は必ず [要確認]（出典を確かめる必要あり）とする。
最後に、下書きが見落としていそうな大事な点があれば1つだけ → [追加の気づき] 内容 ― 根拠になる本文の言葉
厳守：本文にないことを作らない。文章の書き直し案は出さない。研究に協力した人を、病名や「患者」でひとまとめに呼ばない（本文の呼び方に合わせる）。名前は仮名のまま扱う。上の3種類の行だけを出力し、前置きやまとめは書かない。`;
}
export function secondUser(chapter, comment, paperAlias) {
  return `論文（${paperAlias}）の「${chapter.title}」の部分と、それへのコメント下書きです。下書きを点検してください。\n\n【本文】\n${chapter.text}\n\n【コメント下書き】\n${comment}`;
}

// ---- 3人の目（まなざし会議）：観点を変えた読み手を、1回の依頼の中で何人か立てる ----
// 観点の名前に、実在の人の名前は入れない（その人の考えを作り出してしまうため）。
export const VIEW_PRESETS = [
  { id: 'v-teacher', name: '指導教員の目', look: '問い・目的・方法・結果・考察の筋が通っているか。章どうしの対応', strength: 'normal' },
  { id: 'v-reviewer', name: '査読者の目', look: '方法の厳密さ、言いすぎ、限界の書き方、先行研究との違い', strength: 'strict' },
  { id: 'v-person', name: '当事者・協力者の目', look: '語りの扱い方、言葉づかい、協力者の力や工夫が書かれているか、傷つける書き方がないか', strength: 'normal' },
  { id: 'v-practice', name: '臨床・実践の目', look: '現場で何が変わるか、実践への示唆が結果から言える範囲か', strength: 'normal' },
  { id: 'v-stat', name: '統計・量の目', look: '数字の出し方、尺度、分析と結論の対応', strength: 'normal' },
  { id: 'v-senpai', name: '厳しい先輩の目', look: '隠れた前提、隣の分野からの視点、主張を揺るがす反証の問い、構成の組み直し（理論への貢献・方法の厳密さ・実践へのインパクトの水準で）', strength: 'strict' },
  { id: 'v-newcomer', name: '初めて読む人の目', look: '専門外の人に伝わるか、用語の説明、読む順番', strength: 'gentle' },
];
export const STRENGTHS = { gentle: 'やさしく', normal: 'ふつう', strict: 'きびしく（批判的に）' };
const STRENGTH_TEXT = {
  gentle: '書き手が次の一歩を踏み出せるよう、穏やかに。気になる点は大事なものだけ。',
  normal: '率直に、ただし根拠を添えて。',
  strict: '批判的に読む。弱いところ・言いすぎ・反論されそうな所を遠慮なく挙げる。ただし向けるのは文章と研究の中身だけで、書き手その人ではない。',
};
export function panelSystem(views, mode, stage = 'first') {
  return `あなたは「Tomori」。看護学の大学教員が、論文を${views.length}人の違う観点から読み比べるのを支えます。
これから、あなたは下の${views.length}人の読み手を順に演じます。1人ずつ、その観点だけで読んでください。ほかの人に合わせない。同じことを言うときは、その観点から見た理由で言う。
${views.map((v, i) => `${i + 1}. 「${v.name}」 見るところ：${v.look}／強さ：${STRENGTHS[v.strength] || 'ふつう'}（${STRENGTH_TEXT[v.strength] || STRENGTH_TEXT.normal}）`).join('\n')}
厳守（どの読み手も同じ）：
- 答えを渡さず、足元を照らす。書き換えた文・完成版は出さない。直す方向と理由、問いだけ。
- 本文にない文献・数字・事実を新しく挙げない。確かめられないものは「未確認」と書く。
- 書き手の人柄・能力は評価しない。研究に協力した人を病名や「患者」でひとまとめに呼ばない。名前は仮名のまま。
- 実在の人物になりきらない。
いまは${mode === 'grad' ? '大学院生の論文' : '卒業論文'}の、${STAGES[stage] || STAGES.first}です。
出力（日本語・見出しはこのとおり）：
${views.map(v => `## ${v.name}（${STRENGTHS[v.strength] || 'ふつう'}）\n- 気になる点（最大2つ。どこの箇所か・なぜか）\n- 問い（1つ）`).join('\n')}
## そろって言っていること（2人以上が、別の理由で同じ所を挙げたもの。なければ「なし」）
## 意見が割れていること（観点によって見方が分かれた所。先生が決めるところ。なければ「なし」）`;
}
// 科研費の申請書を、観点のちがう読み手で読みくらべる（v1.62）。読むのは先生が「先生の言葉で」に書いた文だけ
export const KAKEN_VIEWS = [
  { id: 'k-same', name: '同じ分野の審査委員の目', look: '学術的な問いの新しさ、先行研究との差、方法で問いに答えられるか、計画の実行可能性', strength: 'strict' },
  { id: 'k-near', name: '隣の分野の審査委員の目', look: '専門外にも意義が伝わるか、用語の説明、なぜ今この研究か', strength: 'normal' },
  { id: 'k-ethic', name: '研究倫理・当事者の目', look: '協力者への負担と配慮、同意と個人情報、当事者の力を生かす書き方か', strength: 'normal' },
  { id: 'k-fund', name: '計画と予算の目', look: '年次計画と体制、経費が計画と対応しているか、達成の見通し', strength: 'normal' },
];
export function kakenPanelSystem(views) {
  return panelSystem(views, 'grad', 'first').replace('論文を', '科研費の研究計画調書（下書き）を').replace(/いまは大学院生の論文の、[^\n]*\n/, 'いまは、先生ご自身が書いた科研費の研究計画調書の下書きです。審査で問われそうなところを、観点ごとに挙げてください。\n');
}
export function panelUser(chapters, paperAlias) {
  const body = chapters.filter(c => !isRefHead(c.title)).map(c => `【${c.title}】\n${c.text}`).join('\n\n');
  return `論文（${paperAlias}）です。上の読み手それぞれの観点で読んでください。\n\n----\n${body}`;
}

// 直し方の見本（v1.52）：Tomoriは学生の文を直さない。表記の機械的なところだけ「いま→直すと」の例を見せ、文の中身は直し方の考え方だけを示す。
const zen2han = s => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
export function fixGuide(m) {
  const s = m.snippet || '', h = m.hint || '';
  const ex = (after, how) => ({ now: s, after: after !== s ? after : '', how });
  if (/句読点が重なって/.test(h)) return ex(s.replace(/([。、])[。、]+/g, '$1').replace(/([，．])[，．]+/g, '$1'), '重なった句読点を1つにします。');
  if (/句読点の並び/.test(h)) return ex(s.replace(/[、，]([。．])/g, '$1').replace(/([。．])[、，]/g, '$1'), '文の終わりは「。」だけにします。');
  if (/半角カタカナ/.test(h)) return ex(s.replace(/[ｦ-ﾟ]+/g, x => x.normalize('NFKC')), '半角のカタカナを全角にします。');
  if (/数字の全角と半角/.test(h)) return ex(zen2han(s), '論文全体で、数字をどちらかに揃えます（横書きは半角が多い。学科・投稿先の決まりがあればそれに合わせます）。');
  if (/「、」と「，」/.test(h)) return ex(s.replace(/，/g, '、').replace(/．/g, '。'), '論文全体で、どちらかに揃えます（例は「、」に揃えた場合。学科・投稿先の決まりを先に確かめます）。');
  if (/同じ文字が3つ/.test(h)) return { now: s, after: '', how: '打ち間違いでないか、声に出して読んで確かめます。わざとなら、そのままで大丈夫です。' };
  if (/一文が/.test(h)) return { now: s, after: '', how: '「〜が、」「〜し、」「〜ため、」のところで2つの文に分けられないか見ます。主語と述語を近づけると読みやすくなります（書き直すのは学生本人です）。' };
  if (/括弧の開き/.test(h)) return { now: s, after: '', how: '（ と ）を1組ずつ指でなぞって数えます。全角（）と半角()を混ぜないようにします。' };
  if (/「」の開き/.test(h)) return { now: s, after: '', how: '「 と 」を1組ずつ数えます。引用が次の行に続くときは、閉じ忘れが起きやすいところです。' };
  if (m.kind === '文体') return { now: s, after: '', how: '論文は「である調」に揃えるのが基本です（例：〜しました。→〜した。〜です。→〜である。）。協力者の語りの「」の中は、そのままにします。' };
  if (/本文にあるのに文献リスト/.test(h)) return { now: s, after: '', how: '文献リストに足すか、本文の名前・年の書き違いがないか確かめます（文献の記録で照らせます）。' };
  if (/文献リストにあるのに本文/.test(h)) return { now: s, after: '', how: '本文で使っていなければリストから外します。使っているなら、本文の名前・年の書き方を見直します。' };
  if (/番号で引用/.test(h)) return { now: '', after: '', how: '本文の番号と文献リストの番号を、1つずつ目で照らします。' };
  if (/見出しが見つかりません/.test(h)) return { now: '', after: '', how: '「引用文献」「参考文献」の見出しを1行で入れると、照らせるようになります。' };
  return { now: s, after: '', how: '' };
}
// いまと直すとのちがう文字に印をつける（短い文なので、素直に最長共通部分列で）
export function diffMark(a, b, esc) {
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0, j = 0, A = '', B = '';
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { A += esc(a[i]); B += esc(b[j]); i++; j++; }
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { B += `<ins>${esc(b[j])}</ins>`; j++; }
    else { A += `<del>${esc(a[i])}</del>`; i++; }
  }
  return [A.replace(/<\/del><del>/g, ''), B.replace(/<\/ins><ins>/g, '')];
}
