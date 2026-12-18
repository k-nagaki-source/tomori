// ヘルプ：使い方・練習セット・試すことリスト・気づいたことメモ（すべて端末の中だけ）
import { sheetConfirm, sheetAlert } from './sheet.js';
import * as db from './store.js';
import { owlSVG, cheer, flyIn } from './owl.js';
import { loadPractice, removePractice, practiceLoaded, PLANTED, PRACTICE_FILES } from './practice.js';
import { loadPractice2, removePractice2, practice2Loaded, PLANTED2, PRACTICE2_FILES } from './practice2.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));


// いざというときの手引き（v1.55）。画面とおなじ中身を、1枚の紙（印刷・PDF）にもできる
const SOS = [
  ['📱 端末をなくした', [
    'iPhone・iPad：別の端末で「探す」（icloud.com/find）を開き、なくした端末を「消去」します。Android：「デバイスを探す」（google.com/android/find）で同じようにします。',
    'APIキーを入れていたなら、Anthropic のコンソール（console.anthropic.com）でそのキーを消します。消したキーは、もう使えません。',
    '新しい端末で Tomori を開き、「⋯ → 控え・修理 → 控えファイルで置き換える」で、Googleドライブに送っておいた控えを選びます。合言葉を入れると、学生の名前も戻ります。']],
  ['🧩 データがおかしい', [
    '「⋯ → 控え・修理」の一覧から、おかしくなる前の日を選んで「この時点に戻す」を押します（戻す前に、いまの状態も自動で控えます）。',
    'それでも直らないときは、「控えファイルで置き換える」で、外に出しておいた控えを選びます。',
    'それでもだめなら、非常口（下の「アプリが開かない」）から、中身を書き出して残します。']],
  ['🚪 アプリが開かない', [
    'まず、通信がつながっているか確かめて、ページを読み込み直します。',
    'それでも開かないときは、アドレスの最後に rescue.html をつけて開きます（非常口）。アプリ本体とは別に動くので、ここからデータを書き出せます。',
    '通信がつながってから、非常口かアプリの「⋯ → 控え・修理 → 🔧 修理する」を押します。データは消えません。']],
  ['🔑 APIキーが漏れたかもしれない', [
    'Anthropic のコンソールで、そのキーをすぐに消します。',
    '新しいキーを作り、Tomori の「設定 → AI」に入れ直します。',
    'コンソールで、使われた金額を確かめます。コンソールの側でも、月の上限を決めておくと安心です（Tomori の上限額は、Tomori から送る分だけを止めます）。']],
  ['✉ 学生の情報を、まちがえて外に出した', [
    'Tomori がAIに送るのは、名前を「学生A」などに伏せた文だけです。それでも、伏せきれていない文を送ったと気づいたら、送った先（Claude の会話など）を消します。',
    'いつ・何を・どこへ送ったかを、メモに残します。',
    '大学の決まりにしたがって、早めに個人情報の担当の窓口へ相談します（窓口の名前は、このアプリでは確かめていません）。']],
  ['🔁 端末を替える', [
    '古い端末で「⋯ → 控え・修理 → Googleドライブへ控えを送る」を押します。合言葉をつけると、名前の鍵帳もいっしょに送れます。',
    '新しい端末で「もう1台の控えを足す」を押し、その控えを選んで合言葉を入れます。APIキーは控えに入らないので、もう一度入れます。',
    '新しい端末で中身を確かめてから、古い端末は非常口で「全部消す」をします。']],
  ['🌱 お手入れする人がいなくなった', [
    'Tomori は、ホーム画面に入れてあれば、そのまま使い続けられます。通信がなくても、読む・書く・控えは動きます。',
    '週に1回、「Googleドライブへ控えを送る」を続けてください。',
    'この手引きを印刷して、手元に置いておいてください。']],
];
const QUICK = [['画面がおかしい', '⋯ → 控え・修理 → 🔧 修理する', '#backup'], ['前の状態に戻したい', '⋯ → 控え・修理 →「この時点に戻す」', '#backup'], ['アプリが開かない', 'アドレスの最後に rescue.html', 'rescue.html']];
export function printSos() {
  return import('./print.js').then(({ printPages }) => printPages({ title: 'Tomori いざというときの手引き', sub: '困ったときは、上から順に', blocks: [
    { h: 'まず、この3つ', rows: QUICK.map(([a, b]) => [a, b]) },
    ...SOS.map(([h, xs]) => ({ h: h.replace(/^\S+\s/, ''), items: xs, ordered: true }))] }));
}
const sosCard = () => `<div class="card sos-card" id="sos-card"><h3>🆘 困ったとき</h3>
  <ul class="sos-quick">${QUICK.map(([a, b, h]) => `<li><a href="${h}"><b>${a}</b><small>${b}</small></a></li>`).join('')}</ul>
  ${SOS.map(([h, xs]) => `<details><summary><b>${h}</b></summary><ol>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>`).join('')}
  <div class="row"><button type="button" class="ghost small" id="sos-print">この手引きを紙・PDFにする</button></div></div>`;


// コツと裏ワザ（v1.56）。どれも、いまのアプリに本当にある動きだけ（画面で押して確かめたもの）
export const TIPS = [
  ['⏱ 時間を減らす', [
    ['今日の机は「次の一手」だけ見れば大丈夫', 'いま先生の番になっている1つだけを、大きく出しています。迷ったら、そのボタンを押すだけで進みます。'],
    ['次の稿は「書いた人」に同じ名前を', '同じ名前で入れると前の稿とつながり、「🔁 前の稿とくらべる」で直したところが色つきで見えます。前に確かめた文献も引き継ぎます。'],
    ['同じことを何度も書かない', 'カルテに2回以上書いた言葉は、「よく書く言葉」のボタンになります。押すだけで入ります。'],
    ['AIの下書きは、使うところだけ写す', 'コメント下書きの「✍ カルテに写す」で、よいと思った所だけをカルテへ。全部を使う必要はありません。'],
    ['夜に入れて、朝に受け取る', 'APIで聞くときは「やっといて」で裏で読ませると、料金が半分になります。翌朝「やっといての結果を受け取る」を押します。'],
    ['移動の時間に「聞く」', '論文の部屋の「▶ ラジオ」で、要点を約3分の声で聞けます。電車や歩きながら、次に何を見るかだけ決めておけます。'],
    ['締め切りは入れておくだけ', '論文の状態ボタンから、中間発表・本提出・審査の日を入れると、7日前から机のベルが知らせます。日付は「今日／1週間後／2週間後／1か月後」の早押しボタンが便利です。'],
    ['締め切りをスマホのカレンダーへ', '「⋯ → 📅 締め切りをカレンダーに」で、論文と査読の締め切りを1つのファイルにして、端末のカレンダーに入れられます。3日前と前の日の朝に知らせが出るので、アプリを開かなくても思い出せます。はじめは呼び名のままです。'],
    ['紙の原稿は撮るだけ', '論文を入れる欄の「写真」で、紙の原稿をページの順に撮って「文字にする」を押すと、端末の中で文字にして「貼り付け」の欄に入れます。写真も文字も、どこにも送りません。'],
    ['思いついたら、ひらめき帳', '「⋯ → 🗒 ひらめき帳」で、声・写真・文字のメモをすぐ残せます。学生にひもづけておくと、あとで学生ごとに探せます。会議を録るときは、はじめに「録音します」と伝えてください。']]],
  ['🧭 指導の質を上げる', [
    ['AIの前に、ひとこと', '「先に、ご自分の目で読んで感じたこと」を一言書いておくと、AIの下書きに見立てを引っぱられません。'],
    ['3人の目で読みくらべる', '観点の違う読み手を2〜4人立てて同じ論文を読み、「そろって言っていること」と「割れていること」に分けます。厳しめの読み手も選べます。'],
    ['「できるようになったこと」を書く', 'カルテの「もう少し書く」の中にある欄です。成長ノートの図に残り、面談メモでは「まず伝えること」として先頭に出ます。点数ではなく、その人の伸びが見えます。'],
    ['数字や文献は「調べ」タブで', '本当にある文献か、出典を確かめたい数字かを見ます。確かめられないものは「未確認」と出ます。']]],
  ['🔒 守りの裏ワザ', [
    ['席を立つ前に「⋯ → いま隠す」', '5分待たずに、すぐ画面を隠せます。どこかを押せば戻ります。'],
    ['紙にするときは仮名のまま', '印刷やWordにするとき、はじめは「学生A」などの仮名です。紙が人の目にふれても安心です。'],
    ['会議で画面を見せるとき', '成長ノートの図は「名前を隠す」にチェックを入れると、名前が消えます。'],
    ['査読を「外す」のは、こわくない', '外したあと10秒は「元に戻す」が出ます。そのあとも「しまった査読」に30日残り、「戻す」で一覧に帰ります。'],
    ['スマホは「ホーム画面に追加」', 'iPhoneは Safari の共有ボタンから「ホーム画面に追加」して開くと、データが消えにくくなります。くわしくは「⋯ → 📲 アプリとして置く」。2週間に1回は「Googleドライブへ控えを送る」を。'],
    ['はじめる前の3つの約束', '「⋯ → 🕯 はじめる前の3つの約束」で、Claudeの学習設定・控え・アプリとして置く、の3つが済んでいるか確かめられます。'],
    ['アイコンを長押し（Android・パソコン）', 'アプリとして置いたTomoriのアイコンを長押し（パソコンは右クリック）すると、「机」「ひらめき帳」「査読」へ直接とべます。iPhoneにはこの仕組みがありません。']]],
  ['🐾 ちょっとした楽しみ', [
    ['レンとリツをなでる', '横切っているときに押すと、立ち止まって目を細めます。何度かなでると……。'],
    ['レンとリツを呼ぶ', '「⋯」の下のほうにある「🐾 レンとリツを呼ぶ」から、横切る・だだこね・顔だけを、いつでも呼べます。'],
    ['いちばん喜ぶとき', 'カルテの「前よりできるようになったこと」を書いて保存したときです。'],
    ['オープニングは毎回ちがう', '季節で景色が変わり、ひとことも毎回変わります。どこを押しても先へ進めます。'],
    ['小さな音と振動', '「⋯」から、押したときの小さな音（ピコッ）と振動をオンにできます。'],
    ['💌 手紙', '「⋯」のいちばん上から、いつでも見られます。']]],
];
export const tipToday = () => { const all = TIPS.flatMap(([, xs]) => xs); const d = new Date(); return all[(d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % all.length]; };
export function printTips() {
  return import('./print.js').then(({ printPages }) => printPages({ title: 'Tomori コツと裏ワザ', sub: '知っていると、少し楽になること', blocks: TIPS.map(([h, xs]) => ({ h: h.replace(/^\S+\s/, ''), rows: xs })) }));
}
const tipsCard = () => { const t = tipToday(); return `<div class="card tips-card" id="tips-card"><h3>💡 コツと裏ワザ</h3>
  <div class="tip-today"><small>きょうのひとつ</small><b>${esc(t[0])}</b><p>${esc(t[1])}</p></div>
  ${TIPS.map(([h, xs]) => `<details><summary><b>${h}</b> <small class="note">${xs.length}</small></summary><dl>${xs.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl></details>`).join('')}
  <div class="row"><button type="button" class="ghost small" id="tips-print">紙・PDFにする</button></div></div>`; };

// 画面ごとの使い方
const GUIDE = [
  ['今日の机', '#desk', ['論文を入れる：ファイル・貼り付け・写真・声の4つの入れ方があります。', '「今すぐ見る」はその場で、「やっといて」は裏でまとめて（半額）読みます。', '入れる前に「名前の鍵」が出て、本名を「学生A」などに置き換えます。', '査読の締め切りが3日以内になると、上に🔔が出ます。']],
  ['論文の部屋', '#desk', ['机の論文カードを押すと開きます。左が論文、右がコメント下書き・機械チェック・カルテ・調べ物の4つのタブです。', '「▶ 論文ラジオ」「▶ 要点ラジオ」で、コメントを声で聞けます。', 'カルテに書いた言葉から、面談のときに手元で見る「面談メモ（先生用）」を作れます（印刷・PDF）。Tomoriは先生だけの道具で、学生に見せたり渡したりするものではありません。', '同じ人の前の稿があると、「🔁 前の稿とくらべる」で、直したところ・新しく書いたところが色つきで見えます（端末の中だけでくらべます）。', '「調べ物」タブで、文献が本当にあるか・出典を確かめたい数字・関連しそうな論文を確かめられます。気になったものは「問いにする」で、カルテの問いに写せます。', '本文の点線の言葉は、長押し（PCはクリック）で意味が出ます。']],
  ['部屋', '#rooms', ['先回りのヒント：テーマを書くと、ウェブからいろいろな見方の気づきを出典つきで持ってきます（有料・金額を先に表示）。', '調べ物の窓：論文を入れなくても、本文と文献を貼って確かめられます。', '科研費の部屋：材料を書くと、見出しごとのたたき台を作ります。様式（種目・年度）は自分で更新できます。', '成長ノート・用語辞書・尺度づくり・倫理審査と同意・英訳・新着論文の部屋があります（「見本」と出る部屋は、画面と動きだけの試作です）。']],
  ['査読の部屋', '#review', ['ここで書いたものはAIにもインターネットにも送りません。理由：査読で預かる原稿は著者の秘密で、多くの論文誌が原稿をAIに入れることを禁じているからです。判断も査読者が自分で行うものとされています。', '「チェックで組み立てる下書き」：観点ごとに ◯・△・× と一言メモをつけると、決まった言い回しで総評・よい点・主な指摘・細かな指摘が並びます（日本語・英語。AIは使いません）。', '締め切りの一覧と、分野別の言い回し帳（日本語・英語。自分の言い回しも足せます）があります。', 'メモを書いて「報告書の形に整える」を押すと、並べ直すだけの報告書ができます。']],
  ['アプリを育てる', '#grow', ['「こうなったらいいな」を書きためておく場所です。']],
  ['控え・修理', '#backup', ['毎日1回、自動で控えをとります。「この時点に戻す」で元に戻せます。', '画面がおかしいときは「🔧 修理する」。データはそのままです。', 'アプリが開かないとき・全部消したいときは「非常口」（アドレスの最後に rescue.html）。']],
  ['設定', '#settings', ['AIのキー・月の上限額・呼び名・名前の鍵帳・オープニング・演出の強さを変えられます。', 'AIのキーを入れないあいだは「練習モード」で、AIには何も送らず、見本の答えが返ります（0円）。']],
];

// 試すことリスト（上から順にやると、全部の機能を1回ずつ通れます）
const TRY = [
  ['はじめに', [['p0', '「練習セット」の箱の「練習セットを入れる」を押す'], ['p1', '今日の机に、論文カードが2枚と🔔のお知らせが出ているのを見る']]],
  ['論文の部屋（卒論・青葉さん）', [
    ['a1', '論文カードを開き、コメント下書きを読む。「▶ 論文ラジオ」「▶ 要点ラジオ」を鳴らして止める'],
    ['a2', '「機械チェック」タブで、句読点・文体・引用の食い違いが出ているのを見る'],
    ['a3', '本文の点線の言葉（例：セルフマネジメント）を長押し／クリックして意味を出す'],
    ['a4', '「調べ物」タブの「文献をまとめて確かめる」を押す（Lorig は「確認できた」、架空の文献は「未確認」になる）'],
    ['a5', '「出典が書かれていない数字」のリンク（e-Stat など）を1つ開く'],
    ['a6', '「章ごとの関連しそうな論文」で「探す」を押す'],
    ['a0', '下書きは畳まれています。「先に、ご自分の目で読んで感じたこと」に一言書くか、「書かずに下書きを見る」で開く。「📌 全体を通して」を読む'],
    ['a65', '下書きの「✍ カルテに写して直す」を押し、カルテの欄に入った文を自分の言葉に直す'],
    ['a7', 'カルテで「よく書く言葉」のボタンを押して入れ、「カルテに書く」（書いた行が灯る）'],
    ['a8', '「📋 面談メモをつくる（先生用）」→「今回のぶんだけ／全部」「機械チェックの一覧」を切りかえる →「印刷・PDFにする」'],
    ['a85', '上の「🔁 前の稿とくらべる」を開く（直したところ・新しく書いたところに色がつく）。「✓ 直っていた」を押す'],
    ['a9', '状態を「済」にする（レンとリツが走る）'],
  ]],
  ['論文の部屋（修論・桐谷さん）', [
    ['b1', '論文を開き、「内容へのコメント下書きを頼む」を押す（「Claudeで聞く」の画面 → コピーしてClaudeに貼る → 答えをコピーして「答えを貼り付ける」→「答えを受け取る」。または「練習の見本で試す」）'],
    ['b3', 'コメント下書きの下の「👀 ふたつの目で見直す」を押し、「確か／要確認」の印を見る'],
    ['b2', '「💡 この論文で先回りのヒント」を押し、ヒントを探してもらう（手紙が届く）'],
  ]],
  ['論文を自分で入れる', [
    ['c1', '下の「練習用ファイルを保存」でファイルを保存し、今日の机の「ファイル」から入れる（名前の鍵の画面が出る）'],
    ['c2', '「貼り付け」「写真」「声」のタブをひととおり開いてみる'],
    ['c3', '「やっといて」で入れ、あとで「やっといての結果を受け取る」を押す'],
  ]],
  ['部屋', [
    ['d1', '先回りのヒント：「📮 自動で届けてもらう」で 切／聞いてから／おまかせ を切りかえてみる'],
    ['d2', '科研費の部屋：材料が入っているので「トモリにたたき台を頼む」。「📄 様式」で種目と年度を変えてみる'],
    ['d3', '調べ物の窓・用語辞書・成長ノートを開く'],
    ['d4', '尺度づくり・倫理審査と同意の部屋で、日付をカレンダーで選ぶ'],
  ]],
  ['査読の部屋', [
    ['e1', '締め切りを1件足す（日付はカレンダーと「1週間後」ボタン）'],
    ['e2', '「チェックで組み立てる下書き」で ◯・△・× と一言メモをつけ、日本語と英語で組み立てて、メモ欄に入れる'], ['e4', '言い回し帳の分野を切りかえて押す。「自分の言い回し」を1つ足す'],
    ['e3', '「報告書の形に整える」→ コピー'],
  ]],
  ['仕上げ', [
    ['f1', '設定で「演出」を ひかえめ／なし に変えて、動きのちがいを見る'],
    ['f2', '控え・修理で「いま控えをとる」'],
    ['f3', 'スマホの幅でも開いてみる'],
    ['f4', '「練習セット」の箱の「練習セットを片づける」を押す'],
  ]],
];

export async function renderHelp(view) {
  window.__TOMORI_ROOM = 'help';
  const loaded = await practiceLoaded();
  const loaded2 = await practice2Loaded();
  const ticks = await db.getKV('helpTicks', {});
  const notes = await db.getKV('helpNotes', '');
  const all = TRY.flatMap(([, xs]) => xs), doneN = all.filter(([k]) => ticks[k]).length;
  view.innerHTML = `<section class="narrow help">
    <div class="hub-head">${owlSVG({ size: 64, mood: 'tilt' })}<div><h2>ヘルプ</h2><p class="note">使い方と、練習のための道具です。ここにあるものは、すべて端末の中だけで動きます。</p></div></div>

    <div class="help-search"><input type="search" id="help-q" placeholder="🔍 ヘルプをさがす（例：控え、締め切り、印刷）" aria-label="ヘルプをさがす"><p class="note" id="help-qn" aria-live="polite"></p></div>

    ${sosCard()}

    ${tipsCard()}

    <div class="card" id="letter-card" hidden><h3>💌 <span id="letter-title"></span></h3>
      <div class="row"><button type="button" class="primary" id="letter-open">手紙を見る</button></div><p class="note" id="letter-note"></p></div>

    <div class="card tour-card" id="tour-card"><h3>🦉 トモリの案内（画面の上で）</h3>
      <p class="note">トモリが、画面のボタンを1つずつ照らして、その場所で説明します。とちゅうでいつでも終われます。どの画面でも「⋯ → この画面の案内」から呼べます。</p>
      <div class="row tour-btns-help">${[['desk', '机'], ['paper', '論文の部屋'], ['review', '査読'], ['rooms', '道具'], ['growth', '学生']].map(([k, t]) => `<button type="button" class="ghost small" data-tour="${k}">${t}の案内</button>`).join('')}</div>
      <button type="button" class="ghost small" id="tour-reset">はじめての部屋で、また「案内しましょうか」と聞いてもらう</button></div>

    <div class="card"><h3>📖 画面ごとの使い方</h3>
      ${GUIDE.map(([h, href, xs]) => `<details><summary><b>${h}</b></summary><ul>${xs.map(x => `<li>${x}</li>`).join('')}</ul><a class="small" href="${href}">${h === '論文の部屋' ? '今日の机から開く' : 'この画面を開く'}</a></details>`).join('')}
      <details><summary><b>ラジオの声を、もっと自然にする</b></summary><ul>
        <li>声は「設定 → 声」で選べて、試し聴きできます。「おまかせ」は、その端末でいちばん自然な声を自動で選びます。</li>
        <li><b>パソコン</b>：Microsoft Edge で開くと、「Microsoft Nanami Online (Natural)」など人に近い声が無料で使えます（オンラインの声。名前を伏せた文だけを送ります）。Chrome では「Google 日本語」になります。</li>
        <li><b>iPhone</b>：iPhoneの「設定」→「アクセシビリティ」→「読み上げコンテンツ」→「声」→「日本語」で声を選ぶと、「拡張」などの高品質な声を無料でダウンロードできます（100MB以上になることがあるので Wi-Fi で）。入れたあと Tomori を開き直し、「設定 → 声」の一覧に出てくるか確かめてください。<small class="note">※ この手順はAppleの案内をもとに書いています。入れた声がTomoriの一覧に出るかどうかは、iPhoneの実機ではまだ確かめていません。</small></li>
        <li>読む文をどこにも送りたくないときは、「端末の中の声だけ使う」にチェックを入れてください。</li></ul></details>
      <details><summary><b>戻りたいとき</b></summary><ul><li>左上の「← 戻る」で、ひとつ前の画面に戻れます。</li><li>左上のトモリを押すと、いつでも今日の机に戻れます。</li><li>データを前の状態に戻したいときは、「控え・修理」の「この時点に戻す」。</li><li>アプリが開かないときは、<a href="rescue.html">🚪 非常口</a>から、データの書き出しと修理ができます。</li></ul></details>
      <details><summary><b>お金がかかるのは、どこ？</b></summary><ul><li>AIに頼むときは、聞き方を2つから選べます。「Claudeで聞く」は0円（ご自分のClaudeに貼って、答えを貼り戻します）。「APIで聞く」は少額で、送る前に金額をお見せします。</li><li>「やっといて」と、自動ヒントの「おまかせ」は、APIだけで動きます。</li><li>機械チェック、名前の鍵、文献の確かめ（Crossref）、関連論文さがし（OpenAlex）、査読の部屋は0円です。</li><li>AIのキーを入れていないあいだは練習モードで、すべて0円です。</li></ul></details>
    </div>

    <div class="card"><h3>🎒 練習セット</h3>
      <p>架空の卒論と修士論文、カルテ、査読の締め切り、科研費の材料をまとめて入れます。人の名前・学会誌・数字は作りものです（文献の確かめを試せるよう、文献リストに実在の論文を少しだけ混ぜてあります。下の答え合わせの一覧に書いてあります）。いまのデータは消えません（先に控えをとります）。</p>
      <div class="row"><button type="button" id="pr-load" class="primary" ${loaded ? 'disabled' : ''}>${loaded ? '練習セットは入っています' : '練習セットを入れる'}</button>
        <button type="button" id="pr-remove" class="ghost" ${loaded ? '' : 'disabled'}>練習セットを片づける</button>
        <button type="button" id="pr-files">練習用ファイルを保存（2つ）</button></div>
      <details><summary class="note">わざと仕込んである「まちがい」の一覧（答え合わせ用）</summary>
        <ul>${PLANTED.map(([k, v]) => `<li><b>${k}</b>：${v}</li>`).join('')}</ul></details>
    </div>


    <div class="card" id="pr2-card"><h3>🎒 練習セット2（本番に近い練習）</h3>
      <p>修士論文の<b>初稿と2稿</b>、番号で引用する<b>卒論</b>（下書きはまだ頼んでいない状態）、<b>査読のメモ2本ぶん</b>を入れます。稿をくらべる・名前の伏せ漏れ・文献の確かめ・ふたつの目・査読の切りかえを、ひととおり試せます。人の名前・施設・学会誌・調査の数字は作りものです（文献の確かめを試せるよう、実在の論文を3件だけ混ぜてあります）。いまのデータは消えません（先に控えをとります）。練習セット（1つめ）と一緒に入れておけます。</p>
      <div class="row"><button type="button" id="pr2-load" class="primary" ${loaded2 ? 'disabled' : ''}>${loaded2 ? '練習セット2は入っています' : '練習セット2を入れる'}</button>
        <button type="button" id="pr2-remove" class="ghost" ${loaded2 ? '' : 'disabled'}>練習セット2を片づける</button>
        <button type="button" id="pr2-files">練習用ファイルを保存（3つ）</button></div>
      <details><summary class="note">わざと仕込んである「まちがい」と、試せることの一覧（答え合わせ用）</summary>
        <ul>${PLANTED2.map(([k, v]) => `<li><b>${k}</b>：${v}</li>`).join('')}</ul></details>
    </div>

    <div class="card"><h3>☑ 試すことリスト <small class="note" id="try-n">${doneN} / ${all.length}</small></h3>
      <p class="note">上から順にやると、全部の機能を1回ずつ通れます。チェックは端末に残ります。</p>
      ${TRY.map(([h, xs]) => `<h4>${h}</h4><ul class="try">${xs.map(([k, t]) => `<li><label class="row"><input type="checkbox" data-try="${k}" ${ticks[k] ? 'checked' : ''}> <span>${t}</span></label></li>`).join('')}</ul>`).join('')}
      <div class="row end"><button type="button" class="ghost small" id="try-reset">チェックを全部はずす</button></div>
    </div>

    <div class="card"><h3>📝 気づいたことメモ</h3>
      <p class="note">試していて気になったこと・直したいことを書きためてください。「コピー」して、そのままアプリの作り手に渡せます。</p>
      <textarea id="help-notes" rows="6" placeholder="例：論文の部屋の「戻る」が分かりにくい／ラジオの声が速い">${esc(notes)}</textarea>
      <div class="row end"><button type="button" id="notes-copy">コピー</button></div>
    </div>

  </section>`;

  const $ = s => view.querySelector(s);
  $('#sos-print').onclick = () => printSos();
  // ヘルプの検索（v1.63）：言葉を含む項目だけを残して、ひらく。端末の中でさがすだけ
  { const cards = [...view.querySelectorAll('.help-page > .card, section > .card')].filter(c => !c.closest('.help-search'));
    $('#help-q').oninput = e => {
      const words = e.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean); let hit = 0;
      for (const c of cards) {
        const ds = [...c.querySelectorAll('details')];
        if (!words.length) { c.hidden = false; ds.forEach(d => { d.hidden = false; d.open = false; }); continue; }
        const has = el => words.every(w => el.textContent.toLowerCase().includes(w));
        if (ds.length) { let any = false; ds.forEach(d => { const m = has(d); d.hidden = !m; d.open = m; if (m) { any = true; hit++; } }); const head = c.querySelector('h3'); c.hidden = !any && !(head && has(head)); if (!any && head && has(head)) { ds.forEach(d => d.hidden = false); hit++; } }
        else { c.hidden = !has(c); if (!c.hidden) hit++; }
      }
      $('#help-qn').textContent = words.length ? (hit ? `${hit}件 見つかりました` : '見つかりませんでした。ちがう言葉でもためしてください（例：「戻す」「消す」「AI」）') : '';
    }; }
  $('#tips-print').onclick = () => printTips();
  import('./letter.js').then(async L => { const i = await L.letterInfo(); $('#letter-card').hidden = false; $('#letter-title').textContent = i.title || '手紙'; $('#letter-note').textContent = i.id ? '' : i.local ? 'いまは、このPCの中のテスト用の動画を流します（公開したアプリには入りません）。' : 'まだリンクが入っていません。押すと、入れる場所へご案内します。'; $('#letter-open').onclick = () => L.openLetter(); });
  $('#pr-load').onclick = async () => { await loadPractice(); ticks.p0 = true; await db.setKV('helpTicks', ticks); location.hash = '#desk'; };
  $('#pr-remove').onclick = async () => { if (!await sheetConfirm('練習セットで足した論文・カルテ・締め切りを片づけます。\n（練習の論文に書き足したカルテも一緒に消えます。先に控えをとります）')) return; await removePractice(); renderHelp(view); };
  $('#pr2-load').onclick = async () => { await loadPractice2(); location.hash = '#desk'; };
  $('#pr2-remove').onclick = async () => { if (!await sheetConfirm('練習セット2で足した論文・カルテ・査読のメモを片づけます。\n（練習の論文に書き足したカルテも一緒に消えます。先に控えをとります）')) return; await removePractice2(); renderHelp(view); };
  $('#pr2-files').onclick = () => PRACTICE2_FILES.forEach(([name, text], i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }, i * 600));
  $('#pr-files').onclick = () => PRACTICE_FILES.forEach(([name, text], i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }, i * 600));
  view.querySelectorAll('[data-try]').forEach(c => c.onchange = async () => {
    ticks[c.dataset.try] = c.checked; await db.setKV('helpTicks', ticks);
    const n = all.filter(([k]) => ticks[k]).length; $('#try-n').textContent = `${n} / ${all.length}`;
    if (n === all.length && c.checked) cheer('ぜんぶ試せました。おつかれさまでした');
  });
  view.querySelectorAll('[data-tour]').forEach(x => x.onclick = () => import('./tour.js').then(m => m.startTour(x.dataset.tour)));
  $('#tour-reset').onclick = async () => { const m = await import('./tour.js'); await m.resetTours(); const s = await db.getKV('tourSeen', {}); s.desk = true; await db.setKV('tourSeen', s); flyIn('わかりました。はじめての部屋で、またお声がけします'); };
  $('#try-reset').onclick = async () => { await db.setKV('helpTicks', {}); renderHelp(view); };
  $('#help-notes').oninput = e => db.setKV('helpNotes', e.target.value);
  $('#notes-copy').onclick = () => navigator.clipboard.writeText($('#help-notes').value).catch(() => {});
}
