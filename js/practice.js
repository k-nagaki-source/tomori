// 練習セット：全部の機能を試すための、架空の論文とデータ。
// ・人の名前・学会誌の名前・数字は、すべて作りものです（実在の人・研究とは関係ありません）。
// ・文献のうち1件だけ、本物の論文（Lorig & Holman, 2003）を入れてあります。「文献を確かめる」で「確認できた」になる見本です
//   （2026-12-03 に Crossref で実在を確認：doi 10.1207/s15324796abm2601_01）。「架空」とついた文献は「未確認」になるのが正しい動きです。
// ・わざと、まちがいを仕込んであります（下の PLANTED に一覧）。
import * as db from './store.js';
import { mask, addEntry, protectAliases, DEFAULT_LABELS } from './anon.js';
import { splitChapters, mechanicalCheck } from './check.js';

export const PLANTED = [
  ['名前の鍵', '本文に「佐伯さん」「三浦 所長」という名前が出てきます（鍵帳に入っていて、AIには「当事者A」などで送られます）'],
  ['機械チェック', '「、」と「，」の混在／全角と半角の数字の混在／です・ます調とである調の混在／一文が長すぎる文'],
  ['引用の食い違い', '本文にあるのに文献リストにない引用（卒論の 大森 2021、修論の Seligman 2011）／リストにあるのに本文で使っていない文献（架空 西田, 2018）'],
  ['出典のない数字', '「約6割」「3倍」など、出典が書かれていない数字の文'],
  ['引用の書き方', '年の書き方（2019）と 2020. の混在／ページのない文献／「ら」と「他」の混在'],
  ['文献の確かめ', '本物は Lorig & Holman (2003) の1件だけ。ほかは架空なので「未確認」と出ます'],
];

const SOTSURON = `地域で暮らす統合失調症のある人の服薬セルフマネジメントを支える訪問看護師の関わり
看護学部 4年　青葉 みのり

要旨
本研究の目的は、地域で暮らす統合失調症のある人の服薬セルフマネジメントを支える訪問看護師の関わりを明らかにすることである。訪問看護師5名に半構造化面接を行い、質的に分析した。その結果、4つのカテゴリーが見いだされた。

はじめに
精神科の入院患者は年々減っており、地域で暮らす人が増えています。地域で暮らす統合失調症のある人の約6割が、服薬を自分で管理することに難しさを感じているといわれる。服薬の中断は再入院のリスクを3倍に高める。
セルフマネジメントとは、病気とともに暮らす人が、自分の生活を自分で整えていく力のことである(Lorig & Holman, 2003）。山本ら（2019）は、訪問看護師の関わりが服薬の継続を支えると述べている。一方、大森（2021）は、支援者が先回りしすぎると本人の力を弱めると指摘している。
しかし，訪問看護師が服薬セルフマネジメントをどのように支えているのかを具体的に示した研究は少ない、と考えられる。

研究目的
地域で暮らす統合失調症のある人の服薬セルフマネジメントを支える訪問看護師の関わりを明らかにする。

研究方法
1．対象
A県内の訪問看護ステーション3か所に勤務し、精神科訪問看護の経験が３年以上ある看護師5名。ステーションの三浦 所長に紹介を依頼した。
2．データ収集
2025年7月から9月に、1人あたり40分から60分の半構造化面接を行った。面接では、利用者の佐伯さん（仮の呼び名ではなく実名で語られた）への関わりなど、具体的な場面を語ってもらった。
3．分析方法
逐語録を作成し、服薬セルフマネジメントを支える関わりが語られている部分を取り出してコード化し、似ているものを集めてサブカテゴリー、カテゴリーとした。
4．倫理的配慮
対象者には研究の目的と方法、参加は自由であること、途中でやめられることを文書と口頭で説明し、同意を得ました。録音は対象者の許可を得て行いました。データは鍵のかかる場所に保管しました。

結果
対象者は5名で、精神科訪問看護の経験は平均6.2年であった。分析の結果、【本人のやり方を聞く】【失敗を責めずに一緒に振り返る】【生活のリズムに薬を結びつける】【待つ】の4つのカテゴリーが見いだされた。
【本人のやり方を聞く】では、看護師は、薬の飲み方を指示するのではなく、本人がこれまでどのように工夫してきたかを尋ねていた。
【待つ】では、看護師は飲み忘れに気づいても、すぐに指摘せず、本人が気づくのを待っていたが、それは本人が自分で気づく体験を重ねることが次の自己管理につながると考えていたからであり、同時に、待っている間に症状が悪くならないかという不安も抱えながら、訪問のたびに様子を確かめるという細やかな見守りを続けていたということが語られた。

考察
本研究で見いだされた【待つ】という関わりは、大森（2021）のいう「先回りしない支援」と重なる。山本他（2019）の報告とも一致する。訪問看護師は、本人が自分で整える力を信じて関わっていたと考えられる。
この結果は、すべての訪問看護師に当てはまるといえる。

結論
訪問看護師は、本人のやり方を尊重し、待つことで、服薬セルフマネジメントを支えていた。

引用文献
Lorig, K. R., & Holman, H. R. (2003). Self-management education: History, definition, outcomes, and mechanisms. Annals of Behavioral Medicine, 26(1), 1-7.
山本架空子，川端架空男（2019）．精神科訪問看護における服薬支援の実際．架空看護学会誌，12（2），45-53．
西田架空美. 2018. 地域生活を支える看護. 架空地域ケア研究, 5.
`;

const SHURON = `地域で暮らす精神障害のある人のセルフマネジメント自己評価尺度の開発：信頼性と妥当性の検討
看護学研究科 博士前期課程 2年　桐谷 航

要旨
目的：地域で暮らす精神障害のある人が、自分のセルフマネジメントを自分で評価できる尺度を開発し、信頼性と妥当性を検討する。方法：文献検討と当事者への聞き取りから項目案を作り、専門家による内容妥当性の検討を経て、就労継続支援事業所などを利用する人を対象に質問紙調査を行った。結果：探索的因子分析により4因子22項目が抽出された。結論：本尺度は一定の信頼性と妥当性を有すると考えられた。

Ⅰ．序論
地域で暮らす精神障害のある人にとって、セルフマネジメントは暮らしを自分で整えるための土台である。Lorig & Holman（2003）は、セルフマネジメントを医学的な管理、役割の管理、感情の管理の3つの課題からとらえた。国内では、精神障害のある人のおよそ半数が、退院後1年以内に何らかの生活上の困りごとを経験するといわれている。
既存の尺度の多くは、支援者が評価するものである（高瀬ら, 2020）。本人が自分で評価する尺度は少なく、ウェルビーイングの視点を含むものは見当たらない（Hartley et al., 2022）。
本研究の問いは、「本人が自分の言葉で、自分のセルフマネジメントをふり返ることのできる尺度は、どのような構造をもつか」である。

Ⅱ．研究目的
地域で暮らす精神障害のある人のセルフマネジメント自己評価尺度を開発し、信頼性と妥当性を検討する。

Ⅲ．研究方法
1．項目案の作成
文献検討と、当事者8名への聞き取りから、48項目の案を作成した。
2．内容妥当性の検討
精神看護学の研究者3名と精神科認定看護師2名、ピアサポーター2名に、各項目の適切さを4段階で評価してもらい、34項目とした。
3．調査対象と方法
B県とC県の就労継続支援事業所、地域活動支援センターを利用する20歳以上の人に、無記名の質問紙を配布した。配布数は420、回収数は268（回収率63.8%）、有効回答は251であった。
4．分析方法
項目分析ののち、探索的因子分析（最尤法、プロマックス回転）を行った。信頼性はクロンバックのα係数と、2週間あけた再テスト法（n=46）で確かめた。基準関連妥当性は、既存のリカバリー尺度との相関で確かめた。
5．倫理的配慮
所属大学の研究倫理審査委員会の承認を得た。対象者には、参加は自由であること、答えたくない質問には答えなくてよいことを文書で説明し、質問紙の投函をもって同意とみなした。

Ⅳ．結果
1．対象者の概要
有効回答251名の平均年齢は44.7歳（SD=11.3）で、統合失調症が58.2%、気分障害が24.3%であった。
2．因子分析
因子負荷量が.40未満の項目などを除き、4因子22項目が抽出された。第1因子は「自分の調子に気づく」、第2因子は「助けを求める」、第3因子は「暮らしのリズムを整える」、第4因子は「自分の楽しみを大切にする」と名づけた。累積寄与率は52.6%であった。
3．信頼性
尺度全体のα係数は.91、下位尺度は.78から.88であった。再テスト法の級内相関係数は.82であった。
4．妥当性
リカバリー尺度との相関はr=.61（p<.001）であった。

Ⅴ．考察
本尺度の4因子のうち「自分の楽しみを大切にする」は、既存の尺度にはみられない因子であり、ウェルビーイングの視点を反映していると考えられる。この点は、Seligman（2011）のPERMAモデルとも通じる。
一方、対象者は事業所を利用している人に限られており、事業所を利用していない人に結果を一般化することには慎重であるべきである。また、確認的因子分析は行っておらず、因子構造の安定性は今後の課題である。

Ⅵ．結論
地域で暮らす精神障害のある人のセルフマネジメント自己評価尺度（4因子22項目）を開発し、一定の信頼性と妥当性を確認した。

引用文献
Hartley, F. K., & Monroe, F. J. (2022). Self-rated self-management in community mental health: A fictional review. Fictional Journal of Community Nursing, 8(3), 101-115.
Lorig, K. R., & Holman, H. R. (2003). Self-management education: History, definition, outcomes, and mechanisms. Annals of Behavioral Medicine, 26(1), 1-7.
高瀬架空子，森架空郎，柏木架空江（2020）．精神障害者のセルフマネジメント評価の動向．架空精神看護学雑誌，29（1），12-21．
高瀬架空子（2020）．地域生活支援と尺度開発．架空精神看護学雑誌，29（2），30-38．
`;

// 練習の「前の稿」（初稿）。いまの卒論とくらべると、直したところ・新しく書いたところが見える。
const SOTSURON_PREV = SOTSURON
  .replace('地域で暮らす統合失調症のある人の服薬セルフマネジメントを支える訪問看護師の関わりを明らかにする。\n\n研究方法', '訪問看護師がどのように関わっているかを調べる。\n\n研究方法')
  .replace('セルフマネジメントとは、病気とともに暮らす人が、自分の生活を自分で整えていく力のことである(Lorig & Holman, 2003）。', 'セルフマネジメントは大切である。')
  .replace(/4．倫理的配慮\n[^\n]*\n/, '')
  .replace(/【待つ】では、[^\n]*\n/, '')
  .replace('一方、大森（2021）は、支援者が先回りしすぎると本人の力を弱めると指摘している。\n', '')
  .replace('訪問看護師は、本人が自分で整える力を信じて関わっていたと考えられる。', '訪問看護師はよく関わっていた。');

const COMMENT_1 = `【練習セットの見本です。本物のAIの答えではありません】

**よいところ**
- 問いと目的が、はじめにの最後で一文にまとまっていて、読み手が迷いません。

**気になる点（大事な順）**
- 「約6割」「3倍」という数字に出典がありません。どの調査の数字か、確かめられるでしょうか。
- 先行研究の2つの立場（支える／先回りしすぎる）を並べたあと、この研究がどちらの問いに答えるのかが書かれていません。

**学生への問いかけ**
- この研究で「新しく分かること」を一文で書くと、どうなりますか？`;
const COMMENT_2 = `【練習セットの見本です。本物のAIの答えではありません】

**よいところ**
- 【待つ】の場面が具体的で、看護師の迷いまで伝わります。

**気になる点（大事な順）**
- 「すべての訪問看護師に当てはまるといえる」は、5名の語りからは言いすぎかもしれません。どこまで言えるでしょうか。
- 【待つ】の説明が一文で200字を超えています。どこで区切ると伝わりやすいでしょうか。

**学生への問いかけ**
- 「待つ」と「何もしない」は、どこがちがうと考えますか？`;

const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ago = n => new Date(Date.now() - n * 864e5).toISOString();

export const practiceLoaded = async () => !!(await db.getKV('practiceSet', null));

// 練習セットを入れる（いまのデータには手をつけず、足すだけ。先に控えをとる）
export async function loadPractice() {
  if (await practiceLoaded()) return false;
  await db.snapshot('練習セットを入れる前の控え');
  const book = await db.getKV('nameBook', { entries: [] });
  const labels = await db.getKV('labels', DEFAULT_LABELS);
  const had = new Set(book.entries.map(e => e.real));
  const names = [['青葉 みのり', 'student'], ['桐谷 航', 'student'], ['佐伯', 'person'], ['三浦', 'other']];
  const ent = {};
  for (const [real, kind] of names) ent[real] = addEntry(book, real, kind, labels);
  await db.setKV('nameBook', book);
  const added = names.map(n => n[0]).filter(r => !had.has(r));

  const make = (raw, author, title, mode, status, createdDaysAgo) => {
    const text = mask(protectAliases(raw, labels), book);
    return { id: db.uid(), alias: ent[author].alias, title, mode, status, text, chapters: splitChapters(text), mech: mechanicalCheck(text), comments: {}, createdAt: ago(createdDaysAgo), practice0: true };
  };
  const p0 = make(SOTSURON_PREV, '青葉 みのり', '卒論・初稿（練習）', 'thesis', 'done', 24);
  const p1 = make(SOTSURON, '青葉 みのり', '卒論・服薬セルフマネジメント（練習）', 'thesis', 'drafted', 9);
  p1.prevId = p0.id; p1.stage = 'mid';
  const p2 = make(SHURON, '桐谷 航', '修論・自己評価尺度（練習）', 'grad', 'reading', 2);
  const no = (p, t) => p.chapters.find(c => c.title.includes(t))?.no;
  if (no(p1, 'はじめに')) p1.comments[no(p1, 'はじめに')] = COMMENT_1;
  if (no(p1, '考察')) p1.comments[no(p1, '考察')] = COMMENT_2;
  await db.put('papers', p0); await db.put('papers', p1); await db.put('papers', p2);

  const kIds = [];
  const k = async (paperId, daysAgo, who, what, extra = {}) => { const id = db.uid(); kIds.push(id); await db.put('karte', { id, paperId, at: ago(daysAgo), who, what, ...extra }); };
  await k(p0.id, 23, 'teacher', '研究目的を、一文ではっきり書きましょう。\n倫理的配慮が書かれていません。', { next: '「待つ」関わりの場面を、もう少し具体的に書く', share: true });
  await k(p1.id, 9, 'トモリ', `論文を受け取り、${p1.chapters.length}つの章に分けました。機械チェックで${p1.mech.length}件の気づき。`);
  await k(p1.id, 8, 'teacher', '数字には出典をつけましょう。\n目的と結論が対応しているか、見直しましょう。', { next: '「約6割」「3倍」の出どころを探す', share: true });
  await k(p1.id, 3, 'teacher', '数字には出典をつけましょう。\n「待つ」の場面はとてもよく書けています。', { next: '考察の言いすぎを直す', good: '【待つ】の場面が具体的で、看護師の迷いまで伝わる', ask: '「待つ」と「何もしない」は、どこがちがうと考えますか？', grew: '目的が一文で書けるようになった', share: true });
  await k(p2.id, 2, 'トモリ', `論文を受け取り、${p2.chapters.length}つの章に分けました。機械チェックで${p2.mech.length}件の気づき。`);
  await k(p2.id, 1, 'teacher', '目的と結論が対応しているか、見直しましょう。', { next: '確認的因子分析を行うか、限界に書く', share: true });

  const rl = await db.getKV('reviewList', []);
  rl.push({ title: '架空看護学会誌 1回目（練習）', due: day(2), done: false, practice: true }, { title: 'Fictional Journal 再査読（練習）', due: day(12), done: false, practice: true });
  await db.setKV('reviewList', rl);

  const kd = await db.getKV('kakenDraft', {});
  let kaken = false;
  if (!Object.values(kd.mat || {}).join('').trim()) {
    kaken = true;
    await db.setKV('kakenDraft', { ...kd, mat: { theme: '精神障害のある人、セルフマネジメント、ウェルビーイング、地域生活（練習）', question: 'ウェルビーイングの考え方に基づくプログラムは、地域で暮らす人の自己管理を支えられるか', past: '2022 架空の論文：服薬支援に関する研究（架空誌）\n2024 架空の論文：セルフマネジメント評価尺度の開発（架空誌）', method: '介入研究、地域の事業所2か所、尺度での前後比較', scale: '基盤研究(C)・3年' }, ai: kd.ai || {}, mine: kd.mine || {} });
  }
  let seed = false;
  if (!(await db.getKV('hintSeed', ''))) { seed = true; await db.setKV('hintSeed', '地域で暮らす精神障害のある人のセルフマネジメントを、ウェルビーイングの考え方で支えるプログラム'); }
  await db.setKV('practiceSet', { at: new Date().toISOString(), papers: [p0.id, p1.id, p2.id], karte: kIds, names: added, kaken, seed });
  return true;
}

// 練習セットを片づける（練習で足したものだけ。練習の論文に自分で書いたカルテも一緒に消えます）
export async function removePractice() {
  const s = await db.getKV('practiceSet', null);
  if (!s) return false;
  await db.snapshot('練習セットを片づける前の控え');
  for (const k of await db.all('karte')) if (s.papers.includes(k.paperId)) await db.del('karte', k.id);
  for (const id of s.papers) await db.del('papers', id);
  await db.setKV('reviewList', (await db.getKV('reviewList', [])).filter(r => !r.practice));
  const book = await db.getKV('nameBook', { entries: [] });
  const rest = JSON.stringify([await db.all('papers'), await db.all('karte')]);
  book.entries = book.entries.filter(e => !s.names.includes(e.real) || rest.includes(e.alias)); // 本物の論文で使われている仮名は残す
  await db.setKV('nameBook', book);
  if (s.kaken) { const kd = await db.getKV('kakenDraft', {}); if ((kd.mat?.theme || '').includes('（練習）') && !Object.values(kd.mine || {}).join('').trim()) {
    // 練習の問いを3つの部屋へ届けていたら、それもいっしょに片づける（v2.6）
    const kq = await db.getKV('kenkyu', {}), t = kq.toi?.text;
    if (t && t === (kd.mat?.question || '').trim()) { const sp = await db.getKV('senpai', null); if (sp?.text === t) await db.setKV('senpai', { ...sp, text: '' }); if ((await db.getKV('hintSeed', '')) === t) await db.setKV('hintSeed', ''); delete kq.toi; await db.setKV('kenkyu', kq); }
    await db.setKV('kakenDraft', { ...kd, mat: {}, ai: {} }); } }
  if (s.seed) await db.setKV('hintSeed', '');
  await db.del('kv', 'practiceSet');
  return true;
}

// ファイル読み込みを試すための文章（ヘルプから保存できる）
export const PRACTICE_FILES = [['練習_卒論_青葉みのり.txt', SOTSURON], ['練習_修論_桐谷航.txt', SHURON]];
