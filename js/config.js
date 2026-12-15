// Tomori の設定値（ここを書き換えると全体に効く）
// 料金は 2026-12-02 に Claude 公式の料金表で確認した値（1Mトークンあたりのドル）。
// https://platform.claude.com/docs/en/about-claude/pricing
export const MODELS = {
  'claude-sonnet-5-5': { label: 'Sonnet 5.5（おすすめ）', inUsd: 2, outUsd: 10 },
  'claude-haiku-5-5':  { label: 'Haiku 5.5（安い・軽い）', inUsd: 0.10, outUsd: 0.50, longInUsd: 0.50, longOutUsd: 2.50, longFrom: 100000 },
  'claude-opus-5-5':   { label: 'Opus 5.5（いちばん賢い・高い）', inUsd: 4, outUsd: 20 },
};
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const BATCH_DISCOUNT = 0.5;      // 「やっといて」（まとめて処理）は半額
export const DEFAULT_YEN_PER_USD = 150; // 設定画面で変えられる
export const DEFAULT_MONTHLY_CAP_YEN = 3000;
export const DESK_SIZE_TOKENS = 200000; // 書類の山メーターの「机の広さ」。安全側に小さめ
export const API_BASE = 'https://api.anthropic.com';
export const API_VERSION = '2023-06-01';
// 版の番号はここ一か所だけ。上げると、画面上のアプリ名の横の表示と、端末の控え（sw.js の CACHE 名）の両方が変わる
export const VERSION = '2.0';
// 版の番号を押すと出る「この版で変わったこと」。版を上げたら、いちばん上に3行ほど足す（古いものは2つ前まで見せる）
export const CHANGES = [
  { v: '2.0', items: [
    '灯がともる日：お試し版の札が外れました。はじめて開いた日に1回だけ、トモリがお知らせします',
    'はじめる前の3つの約束（Claudeの学習設定・控え・アプリとして置く）を「⋯」から確かめられます',
    '「⋯ → アプリとして置く」：iPhone・Android・パソコンそれぞれの置き方を案内します',
    'これからは、新しい版になってはじめて開いたときに、変わったことをお知らせします',
    '手紙（ビデオレター）を、机からすぐ見られるようにしました。動画はGoogleドライブに置いたままです',
  ] },
  { v: '1.70', items: [
    'トモリの案内：画面の大事なボタンを1つずつ照らして、その場所から吹き出しで説明します',
    'はじめて机をひらいたときに1回だけ出ます。ほかの部屋では「案内しましょうか」と小さく聞くだけです',
    'いつでも「⋯ → この画面の案内」と「ヘルプ」から、もう一度見られます',
  ] },
  { v: '1.69', items: [
    'アプリ名の横に、いまの版の番号を小さく出すようにしました',
    '版の番号を押すと、この版で変わったことが見られます（この窓です）',
    '版の番号を一か所で決める作りにして、書き換え忘れによる版のずれが起きないようにしました',
  ] },
  { v: '1.68', items: [
    '手紙：「Googleドライブで見る」ボタンを付けました',
    '手紙：小さい画面でも「閉じる」が見えるようにしました',
  ] },
  { v: '1.67', items: [
    '手紙：リンクを貼るだけで入る窓と、iPhone（iOS 26）向けの案内を足しました',
  ] },
];
// 手紙（ビデオレター）の場所：Googleドライブのファイルの番号だけ。動画そのものはドライブにあり、アプリにも公開の場所にも置かない。
// ドライブ側で共有した人（先生のGoogleアカウント）しか見られないので、番号が見えても中身は見られない。端末に別のリンクが入っていれば、そちらを使う（v2.0）
export const LETTER = { id: '12SqteqKyDi0T-Wl_CNpwFKsglttGnBI8', title: '手紙' };
export const TRIAL = false;             // お試し版のしるしを画面に出す（本番にするとき false）
export const BACKUP_KEEP = 10;          // 控えを何世代とっておくか

export const COLORS = {
  kinari: '#F6F1E7', green: '#7A8B6F', greenDark: '#4F5D47',
  akari: '#E08A3C', sumi: '#2E2B28', line: '#3A3631',
};
