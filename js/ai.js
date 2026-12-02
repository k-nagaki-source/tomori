// AIの呼び出し口。ここ以外からAIへは送らない。
// 送る前に必ず：①査読の部屋なら止める ②本名・番号が残っていないか見張る ③金額を見せて、もう一度押してもらう
import { MODELS, DEFAULT_MODEL, BATCH_DISCOUNT, DEFAULT_YEN_PER_USD, DEFAULT_MONTHLY_CAP_YEN, API_BASE, API_VERSION } from './config.js';
import { getKV, setKV, put, uid } from './store.js';
import { guard } from './anon.js';

export async function settings() {
  return {
    apiKey: await getKV('apiKey', ''),
    model: await getKV('model', DEFAULT_MODEL),
    yen: Number(await getKV('yenPerUsd', DEFAULT_YEN_PER_USD)),
    cap: Number(await getKV('monthlyCapYen', DEFAULT_MONTHLY_CAP_YEN)),
  };
}

const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

export async function monthUsage() {
  const u = await getKV('usage', {});
  return u[monthKey()] || { yen: 0, calls: 0, inTok: 0, outTok: 0 };
}

async function recordUsage(inTok, outTok, batch, note) {
  const s = await settings();
  const yen = yenOf(s.model, inTok, outTok, batch, s.yen);
  const u = await getKV('usage', {});
  const k = monthKey();
  const m = u[k] || { yen: 0, calls: 0, inTok: 0, outTok: 0 };
  m.yen += yen; m.calls += 1; m.inTok += inTok; m.outTok += outTok;
  u[k] = m;
  await setKV('usage', u);
  await put('kv', { id: 'usageLog-' + uid(), value: { at: new Date().toISOString(), inTok, outTok, yen, batch, note } });
  document.dispatchEvent(new CustomEvent('tomori:usage'));
  return yen;
}

export function yenOf(model, inTok, outTok, batch, yenPerUsd) {
  const p = MODELS[model] || MODELS[DEFAULT_MODEL];
  const long = p.longFrom && inTok > p.longFrom;
  const usd = (inTok * (long ? p.longInUsd : p.inUsd) + outTok * (long ? p.longOutUsd : p.outUsd)) / 1e6;
  return usd * (batch ? BATCH_DISCOUNT : 1) * yenPerUsd;
}

const headers = key => ({
  'content-type': 'application/json',
  'x-api-key': key,
  'anthropic-version': API_VERSION,
  'anthropic-dangerous-direct-browser-access': 'true', // 自分の端末から自分のキーで呼ぶための指定
});

function assertNotReviewRoom() {
  if (window.__TOMORI_ROOM === 'review') throw new Error('査読の部屋ではAIを使いません（鍵がかかっています）');
}

// 入力トークンの見積もり（端末の中だけで計算。2回目のボタンを押すまで、何ひとつ外へ送らない）
// 文字数 × 係数。係数は最初は多めの1.3にしておき、実際に使った量で自動的に合わせていく。
async function estimateTokens(system, user) {
  const perChar = Number(await getKV('tokPerChar', 1.3));
  return Math.ceil(((system || '').length + user.length) * perChar) + 20;
}
async function calibrate(chars, actualIn) {
  if (!chars || !actualIn) return;
  const old = Number(await getKV('tokPerChar', 1.3));
  const now = actualIn / chars;
  await setKV('tokPerChar', Math.max(0.5, Math.min(3, old * 0.6 + now * 0.4 * 1.1))); // 少し多めに見積もる側へ
}

// ---- 金額の確認ダイアログ（1回目のボタン → ここで金額を見せる → 2回目のボタンで初めて送る）----
function confirmDialog({ title, rows, preview, canSend, warn, sendLabel }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'cost-dialog';
    d.innerHTML = `
      <h3>${title}</h3>
      <table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>
      ${warn ? `<p class="warn">${warn}</p>` : ''}
      <details><summary>送る文章をのぞく（名前が「学生A」などになっているか確認）</summary><pre class="preview"></pre></details>
      <div class="row end">
        <button type="button" class="ghost" data-a="no">やめる</button>
        <button type="button" class="primary" data-a="yes" ${canSend ? '' : 'disabled'}>${sendLabel}</button>
      </div>`;
    d.querySelector('.preview').textContent = preview;
    document.body.appendChild(d);
    d.showModal();
    d.addEventListener('click', e => {
      const a = e.target.dataset?.a;
      if (!a) return;
      d.close(); d.remove(); resolve(a === 'yes');
    });
    d.addEventListener('cancel', () => { d.remove(); resolve(false); });
  });
}

const fmtYen = y => y === 0 ? '0円' : y < 1 ? '1円未満' : `約${Math.round(y).toLocaleString()}円`;

/**
 * AIに頼む（今すぐ or やっといて）
 * jobs: [{ customId, system, user }]  ※user は匿名化ずみの文章
 * opts: { title, batch, maxTokens, book }
 */
export async function ask(jobs, { title = 'AIに頼む', batch = false, maxTokens = 2500, book }) {
  assertNotReviewRoom();
  const s = await settings();

  // 見張り：本名・番号が1つでも残っていたら送らない
  const allText = jobs.map(j => j.user).join('\n');
  const leaks = guard(allText, book || { entries: [] });
  if (leaks.length) {
    alert('送るのを止めました。\nまだ本名・番号が残っています：\n・' + leaks.join('\n・') + '\n\n名前の鍵帳に登録してから、もう一度お試しください。');
    return null;
  }

  let inTok = 0;
  const approx = true;
  for (const j of jobs) inTok += await estimateTokens(j.system, j.user);
  const outExpect = Math.round(maxTokens * 0.6) * jobs.length;
  const outMax = maxTokens * jobs.length;
  const expect = yenOf(s.model, inTok, outExpect, batch, s.yen);
  const worst = yenOf(s.model, inTok, outMax, batch, s.yen);
  const used = (await monthUsage()).yen;
  const over = s.apiKey && used + worst > s.cap;
  const practice = !s.apiKey;

  const ok = await confirmDialog({
    title: practice ? `${title}（練習モード：AIには送りません・0円）` : `${title} — 送る前に金額のご確認`,
    rows: [
      ['頼み方', batch ? 'やっといて（まとめて処理・半額・多くは1時間以内、最長24時間）' : '今すぐ'],
      ['AIのモデル', (MODELS[s.model] || {}).label || s.model],
      ['送る量', `${jobs.length}件・${inTok.toLocaleString()}トークン${approx ? '（概算）' : ''}`],
      ['かかる見込み', practice ? '0円（練習）' : `<b>${fmtYen(expect)}</b>`],
      ['多くても', practice ? '0円（練習）' : fmtYen(worst)],
      ['今月の合計', practice ? '—' : `${fmtYen(used)} → 送ると多くても ${fmtYen(used + worst)}（上限 ${s.cap.toLocaleString()}円）`],
    ],
    preview: jobs.map(j => `--- ${j.customId} ---\n${j.user}`).join('\n\n').slice(0, 6000),
    canSend: !over,
    warn: over ? '今月の上限額を超えてしまうため、送れません。設定で上限額を変えるか、来月までお待ちください。' : (practice ? 'APIキーが未設定のため、練習モードです。見本の答えを返します。' : ''),
    sendLabel: practice ? '練習で試す' : `${fmtYen(worst)}まで使って送る`,
  });
  if (!ok) return null;

  if (practice) return practiceAnswer(jobs, batch);
  return batch ? createBatch(s, jobs, maxTokens) : runNow(s, jobs, maxTokens);
}

async function runNow(s, jobs, maxTokens) {
  const results = [];
  for (const j of jobs) {
    assertNotReviewRoom();
    const r = await fetch(`${API_BASE}/v1/messages`, {
      method: 'POST', headers: headers(s.apiKey),
      body: JSON.stringify({ model: s.model, max_tokens: maxTokens, system: j.system, messages: [{ role: 'user', content: j.user }] }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.error?.message || `AIの呼び出しに失敗しました（${r.status}）`);
    await recordUsage(data.usage.input_tokens, data.usage.output_tokens, false, j.customId);
    await calibrate((j.system || '').length + j.user.length, data.usage.input_tokens);
    results.push({ customId: j.customId, text: data.content.map(c => c.text || '').join('') });
  }
  return { mode: 'now', results };
}

// ---- やっといて（まとめて処理）----
async function createBatch(s, jobs, maxTokens) {
  const r = await fetch(`${API_BASE}/v1/messages/batches`, {
    method: 'POST', headers: headers(s.apiKey),
    body: JSON.stringify({ requests: jobs.map(j => ({ custom_id: j.customId, params: { model: s.model, max_tokens: maxTokens, system: j.system, messages: [{ role: 'user', content: j.user }] } })) }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || `まとめて処理の受付に失敗しました（${r.status}）`);
  return { mode: 'batch', batchId: data.id };
}

// 終わったまとめて処理を受け取り、受け取ったらAnthropic側から消す
export async function collectBatch(batchId) {
  const s = await settings();
  if (!s.apiKey) return null;
  const st = await (await fetch(`${API_BASE}/v1/messages/batches/${batchId}`, { headers: headers(s.apiKey) })).json();
  if (st.processing_status !== 'ended') return { done: false, status: st.processing_status };
  const raw = await (await fetch(st.results_url, { headers: headers(s.apiKey) })).text();
  const results = [];
  for (const line of raw.split('\n').filter(Boolean)) {
    const row = JSON.parse(line);
    if (row.result?.type === 'succeeded') {
      const m = row.result.message;
      await recordUsage(m.usage.input_tokens, m.usage.output_tokens, true, row.custom_id);
      results.push({ customId: row.custom_id, text: m.content.map(c => c.text || '').join('') });
    } else results.push({ customId: row.custom_id, text: `（この部分は処理できませんでした：${row.result?.type}）` });
  }
  try { await fetch(`${API_BASE}/v1/messages/batches/${batchId}`, { method: 'DELETE', headers: headers(s.apiKey) }); } catch {}
  return { done: true, results };
}

function practiceAnswer(jobs, batch) {
  if (jobs[0]?.customId?.startsWith('kaken')) {
    const sec = h => `## ${h}\n- 骨組み：いまの課題 → まだ分かっていないこと → この研究で確かめること\n- 書き出しの例：「地域で暮らす人が、自分の力で暮らしを整えていくためには、」\n- 先生への問い：これまでの研究で、いちばん手ごたえがあった結果は何でしたか？\n- 根拠が要るところ：〔数字：未確認〕対象となる人の数／〔文献：未確認〕先行研究の到達点`;
    const heads = ['概要（冒頭に簡潔に）', '(1) 学術的背景・着想に至った経緯・核心をなす学術的「問い」', '(2) 目的、学術的独自性と創造性', '(3) 関連分野の研究動向と本研究の位置づけ', '(4) 何をどのように、どこまで明らかにするか', '(5) 目的を達成するための準備状況', '(6) 国際性', '2 研究遂行能力（これまでの研究活動）と研究環境', '3 人権の保護及び法令等の遵守への対応'];
    return { mode: 'now', results: [{ customId: jobs[0].customId, text: '【練習の見本です。本物のAIの答えではありません】\n\n' + heads.map(sec).join('\n\n') }] };
  }
  const results = jobs.map(j => ({
    customId: j.customId,
    text: `【練習の見本です。本物のAIの答えではありません】\n\n## よいところ\n- 問いと目的が、はじめにの最後で一文にまとまっています。\n\n## 気になる点（大事な順）\n1. 方法で使った尺度の信頼性・妥当性の説明が見当たりません。どこで確かめたかを書けそうでしょうか。\n2. 考察の2段落目は、結果で示していない内容に触れているように読めます。\n\n## 学生への問いかけ\n- この研究で「新しく分かったこと」を一文で言うと、何になりますか？\n\n## 確かめが必要なこと\n- 文中の「先行研究では7割」という数字 → 未確認（出典が書かれていません）`,
  }));
  return batch ? { mode: 'batch', batchId: 'practice-' + uid(), practice: results } : { mode: 'now', results };
}
