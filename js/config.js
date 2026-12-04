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
export const TRIAL = true;              // お試し版のしるしを画面に出す（本番にするとき false）
export const BACKUP_KEEP = 10;          // 控えを何世代とっておくか

export const COLORS = {
  kinari: '#F6F1E7', green: '#7A8B6F', greenDark: '#4F5D47',
  akari: '#E08A3C', sumi: '#2E2B28', line: '#3A3631',
};
