// 自動で届く文献（v3.5）：1日1回、アプリが OpenAlex（公開の論文データベース・0円）で論文をさがし、「著名な文献と最新の研究」の理論の中へ足す
// ・外へ送るのは、下の SAGASU の決まった言葉だけ。先生の研究・メモ・名前は送らない。査読の部屋にいるあいだは動かない
// ・1日にさがすのは、最新の研究3つの理論＋多く引用された文献1つ＋日本語の論文1つ（鍵なしの1日の上限の、20分の1ほど。1秒に1回まで）。1週間で21の理論をひと回り
// ・日本語の要約は ask() だけを通す。要旨に無い数字が入った要約は載せない。要約はAIのもので、専門家の確認ではない
// ・置き場は KV `todoki`：{ on, ai, cap, last, did, items, no }。did はさがし終えた日（いちばん前のものから順に回る）、no は「この文献は要らない」にした番号
import * as db from './store.js';
import { RIRON, REF } from './riron.js';
import { fromIndex } from './chizu.js';

const PSY = '"mental illness" OR schizophrenia OR "mental disorders" OR psychiatric';
// 理論 → [題名の言葉, 題名か要旨にも入っていてほしい言葉]。1回の「AND・OR」は5つまで（多いと断られる）
export const SAGASU = {
  freud: ['psychodynamic OR psychoanalytic', 'therapy OR psychotherapy OR psychiatric'], lorig: ['"self-management"', PSY], selfstigma: ['"self-stigma" OR "internalized stigma"', ''],
  leamy: ['"personal recovery" OR "recovery-oriented"', '"mental health" OR psychiatric'], bandura: ['"self-efficacy"', PSY], shinjiru: ['"epistemic injustice"', 'health OR psychiatry OR illness'],
  support: ['"social support" OR "peer support"', PSY], omoiyari: ['"self-compassion"', ''], link: ['stigma', PSY],
  kleinman: ['"illness narratives" OR "explanatory models" OR "lived experience"', PSY], sdt: ['"self-determination theory"', '"mental health" OR psychiatric'], keyes: ['flourishing OR "positive mental health"', '"mental health"'],
  bowlby: ['"attachment style" OR "adult attachment" OR "attachment theory"', ''], bronfen: ['"social determinants"', PSY], perma: ['"positive psychology"', '"mental health" OR psychiatric'],
  ukeru: ['countertransference OR "compassion fatigue"', ''], antonovsky: ['"sense of coherence" OR salutogenic', '"mental health" OR psychiatric'], hataraku: ['"decent work" OR "supported employment" OR "psychology of working"', ''],
  ttm: ['"transtheoretical model" OR "stages of change"', ''], jiyu: ['"capability approach"', 'health'], engel: ['biopsychosocial', PSY],
};
export const NIHONGO = [['leamy', 'リカバリー AND 精神'], ['lorig', 'セルフマネジメント'], ['selfstigma', 'スティグマ AND 精神'], ['support', 'ピアサポート AND 精神']];
const THS = Object.keys(SAGASU), PER_DAY = 3, KEEP = 6, KEEP_M = 4;
// はじめから入っているもの（2026-12-23 に、この仕組みでさがして届いた実在の論文。要約は要旨から）
export const HAJIME = [
  {"id":"W7250365833","doi":"10.3389/fpsyg.2026.2032569","th":"lorig","k":"i","title":"Effectiveness of self-management interventions for individuals with schizophrenia: a systematic review and meta-analysis","au":"Ting-Ting Huang, Xiao-Ting Zhao, Tingna Liang ほか","date":"2026-12-11","src":"Frontiers in Psychology","cited":0,"at":"2026-12-23","sum":{"t":"統合失調症のある人のセルフマネジメント支援","s":"16の実験、1,996人をまとめました。セルフマネジメントの支援を受けた人では、症状の重さと入院の長さが減り、病気の理解と暮らしの働きが良くなる傾向でした。","c":"研究ごとのばらつきが大きく、根拠の確かさは「とても低い」から「中くらい」です。","at":"2026-12-23"}},
  {"id":"W7171554638","doi":"10.1007/s10597-026-01676-9","th":"leamy","k":"i","title":"Perceptions and Experiences of Personal Recovery for Ethnic Minority People with Severe Mental Illness: A UK-informed Qualitative Systematic Review","au":"Shaquilla Linton, Sheri Oduola, Bonnie Teague","date":"2026-07-28","src":"Community Mental Health Journal","cited":0,"at":"2026-12-23","sum":{"t":"少数派の民族の人にとっての「リカバリー」","s":"重い精神疾患のある、少数派の民族の人の体験を調べた20の研究をまとめました。見えてきたのは3つです。家族は支えにも妨げにもなること、信仰が希望の土台になること、自分で動くことと人との関わりの中で自分らしさを見つけることです。","c":"イギリスを念頭に置いた、語りなどの質的な研究のまとめです。","at":"2026-12-23"}},
  {"id":"W4413124270","doi":"10.1037/sah0000735","th":"selfstigma","k":"i","title":"Stigma is stigma: A systematic review and meta-analysis of the internalized stigma of mental illness across mental health disorders.","au":"Öznur Baştürk, Linnea Hoheisel, Betül Horozoğlu ほか","date":"2026-12-14","src":"Stigma and Health","cited":0,"at":"2026-12-23","sum":{"t":"自分に向く偏見は、診断によってちがうのか","s":"162の研究、24,483人をまとめました。精神病、うつ、双極症のどの診断でも、自分に向く偏見の強さに、はっきりした差は見つかりませんでした。年齢や性別、症状の重さによる差も見つかっていません。","c":"参加した人の多く（19,350人）は精神病のある人です。","at":"2026-12-23"}},
  {"id":"W7201960659","doi":"10.1057/s41599-026-08647-1","th":"hataraku","k":"i","title":"Vocational peer support for people with serious mental illness: a scoping review on mechanisms, structures, lived experience and perceived impacts","au":"Franziska Günther, Lena Hünefeld","date":"2026-08-08","src":"Humanities and Social Sciences Communications","cited":0,"at":"2026-12-23","sum":{"t":"働くことを支える、同じ経験をもつ仲間","s":"重い精神疾患のある人の就労を、同じ経験をもつ仲間が支える取り組みについて、11の研究を整理しました。利用した人は、力づけられた、認められたと感じていました。自分で動く力や、仕事への見通しにもつながっていました。","c":"仕事が続くかどうかへの効果は、結果が分かれています。","at":"2026-12-23"}},
  {"id":"W7250375043","doi":"10.3389/fpubh.2026.1972242","th":"perma","k":"i","title":"Efficacy of positive psychology interventions on mental health among nurses: a meta-analysis of randomized controlled trials","au":"Xu-Hua Zhou, Wei-wei Yang, Hai-Yang Zhang ほか","date":"2026-12-11","src":"Frontiers in Public Health","cited":0,"at":"2026-12-23","sum":{"t":"看護師の心の健康と、ポジティブ心理学の働きかけ","s":"16の実験、1,279人の看護師をまとめました。働きかけを受けた人では、回復する力（SMD＝0.94）と良く生きている感じ（SMD＝1.72）が高く、燃えつき（SMD＝−2.38）とストレス（SMD＝−1.06）が低いという結果でした。","c":"数字は大きいものの、根拠の確かさはどれも「とても低い」とされています。","at":"2026-12-23"}},
  {"id":"W7160836844","doi":"10.1007/s12671-026-02832-8","th":"omoiyari","k":"i","title":"Self-compassion as a Transdiagnostic Construct: A Multilevel Meta-analysis of Associations with Psychopathology at Overall, Dimensional, and Component Levels","au":"Ivana Burić, Marleen J. ter Avest, Petra Helmond ほか","date":"2026-05-11","src":"Mindfulness","cited":5,"at":"2026-12-23","sum":{"t":"自分への思いやりと、心の不調のつながり","s":"256の研究、107,304人をまとめました。自分への思いやりが高い人ほど、心の不調は少ない関係でした（r＝−0.50）。自分を責めるなどの「思いやりのなさ」のほうが、不調とより強く結びついていました（r＝0.49）。","c":"関係の強さを調べたもので、どちらが原因かは分かりません。","at":"2026-12-23"}}
];
const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const KANA = /[ぁ-んァ-ヶ]/;
export const isJa = x => KANA.test(x.abs || '');
export async function todoki() {
  const s = { on: true, ai: false, cap: 30, last: '', did: {}, items: [], no: [], ...(await db.getKV('todoki', {})) };
  const have = new Set(s.items.map(x => x.id));
  s.all = [...s.items, ...HAJIME.filter(x => !have.has(x.id))].filter(x => !s.no.includes(x.id) && RIRON[x.th]).sort((a, b) => b.at.localeCompare(a.at) || b.date.localeCompare(a.date));
  return s;
}
// 書きかえは、いつも読み直してから（さがしている間に、先生が別のボタンを押しても消えないように）
export async function change(f) { const s = { items: [], no: [], ...(await db.getKV('todoki', {})) }; f(s); await db.setKV('todoki', s); }
// データベースの1行を、アプリの形に。足りないものがあれば載せない
export function toItem(w, th, k, today = ymd()) {
  const doi = String(w?.doi || '').replace(/^https:\/\/doi\.org\//, ''), abs = clean(fromIndex(w?.abstract_inverted_index)).slice(0, 5000), title = clean(w?.title);
  if (!/^10\.\d{4,9}\/\S+$/.test(doi) || !title || abs.length < 150 || w.is_retracted || !/^\d{4}-\d\d-\d\d$/.test(w.publication_date || '')) return null;
  const a = (w.authorships || []).map(x => clean(x.author?.display_name)).filter(Boolean);
  return { id: String(w.id).split('/').pop(), doi, th, k, title, au: k === 'j' ? '' : a.slice(0, 3).join(', ') + (a.length > 3 ? ' ほか' : ''), date: w.publication_date, src: clean(w.primary_location?.source?.display_name), cited: Number(w.cited_by_count) || 0, abs, at: today };
}
const SEL = 'id,doi,title,publication_date,cited_by_count,is_retracted,authorships,primary_location,abstract_inverted_index';
let lastReq = 0, tries = 0; // tries＝混んでいるときに待てる残りの回数
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function search(filter, sort) {
  const wait = 1100 - (Date.now() - lastReq); if (wait > 0) await sleep(wait); lastReq = Date.now();
  const r = await fetch(`https://api.openalex.org/works?filter=${encodeURIComponent(filter)}&sort=${sort}&per-page=8&select=${SEL}`, { signal: AbortSignal.timeout?.(20000) });
  if (r.status === 429 && tries > 0) { tries--; await sleep(Math.min(45, (Number(r.headers.get('retry-after')) || 30) + 1) * 1000); return search(filter, sort); } // 混んでいるときは、言われた秒数だけ待つ（よくある。30秒ほど）
  if (!r.ok) throw new Error('OpenAlex ' + r.status);
  return (await r.json()).results || [];
}
const BASE = 'primary_topic.field.id:32|29|27|33|36,is_retracted:false,has_abstract:true,has_doi:true';
const JOURNAL = 'language:en,primary_location.source.type:journal,primary_location.source.is_core:true';
const words = th => { const [t, w] = SAGASU[th]; return `title.search:${t}${w ? `,title_and_abstract.search:${w}` : ''}`; };
let running = null;
// さがして足す。返すのは { n: 足した数, fail: 一度もつながらなかった }
export function sagasu({ force = false } = {}) {
  if (running) return running;
  const go = async () => {
    if (window.__TOMORI_ROOM === 'review') return { n: 0, skip: true };
    const s = await todoki(), today = ymd();
    if (!force && (!s.on || s.last === today || Date.now() - new Date(s.tryAt || 0) < 36e5)) return { n: 0, skip: true }; // 途中でつまずいた日は、1時間あければ続きから
    if (!navigator.onLine) return { n: 0, fail: true };
    const seen = new Set([...Object.values(REF).map(r => r[1]), ...s.all.map(x => x.doi), ...s.items.map(x => x.doi)].map(d => d.toLowerCase())), titles = new Set(s.all.map(x => x.title.toLowerCase())); let add = [], got = 0, ng = 0;
    await change(z => { z.tryAt = new Date().toISOString(); });
    const take = (rows, th, k, ok = () => true) => { for (const w of rows) { const x = toItem(w, th, k, today); if (!x || seen.has(x.doi.toLowerCase()) || titles.has(x.title.toLowerCase()) || s.no.includes(x.id) || !ok(x, w)) continue; seen.add(x.doi.toLowerCase()); titles.add(x.title.toLowerCase()); add.push(x); return true; } return false; };
    const from = ymd(new Date(Date.now() - 365 * 864e5)), did = {}; tries = force ? 2 : 8;
    const old = (ks, n) => [...ks].sort((a, b) => (s.did[a] || '').localeCompare(s.did[b] || '')).slice(0, n); // いちばん長くさがしていないものから。つまずいたものは印がつかないので、次にまた選ばれる
    // 1つさがすたびに書きとめる（途中で閉じても、届いたぶんは残る）
    const one = async (key, f) => { if (window.__TOMORI_ROOM === 'review' || (ng && tries <= 0)) { ng++; return; } add = []; // 待てる回数を使いきったら、続きは次に
      try { await f(); } catch (e) { ng++; console.warn('文献さがし', e.message); return; }
      did[key] = new Date().toISOString(); got += add.length;
      await change(z => { z.did = { ...(z.did || {}), [key]: did[key] };
        const ids = new Set(z.items.map(x => x.id)); z.items = [...add.filter(x => !ids.has(x.id)), ...z.items];
        const cnt = {}; z.items = z.items.filter(x => { if (x.sum || x.k === 'm') return true; const k = x.th + (x.k === 'j' ? 'j' : ''); return (cnt[k] = (cnt[k] || 0) + 1) <= KEEP; }); }); }; // 要約したものは消さない。まだ読まれていない古いものだけ、入れかわる
    for (const th of old(THS, PER_DAY)) { const q = `${words(th)},from_publication_date:${from},to_publication_date:${today},${BASE},${JOURNAL}`;
      await one(th, async () => { if (!take(await search(q + ',type:review', 'publication_date:desc'), th, 'i')) take(await search(q, 'cited_by_count:desc'), th, 'i'); }); // まずは、たくさんの研究をまとめた論文から。なければ、よく引用されている新しい論文
      if (!Object.keys(did).length) return { n: 0, fail: true }; // 1つめでつながらなければ、次に開いたときに
    }
    for (const k of old(THS.filter(th => s.all.filter(x => x.th === th && x.k === 'm').length < KEEP_M).map(th => 'm:' + th), 1)) { const th = k.slice(2);
      await one(k, async () => take(await search(`${words(th)},to_publication_date:${new Date().getFullYear() - 5}-12-31,${BASE},${JOURNAL}`, 'cited_by_count:desc'), th, 'm')); }
    for (const k of old(NIHONGO.map((_, i) => 'j:' + i), 1)) { const [th, w] = NIHONGO[k.slice(2)];
      await one(k, async () => take(await search(`title.search:${w},language:ja,from_publication_date:${ymd(new Date(Date.now() - 3 * 365 * 864e5))},to_publication_date:${today},${BASE.replace(/^[^,]+,/, '')}`, 'publication_date:desc'), th, 'j', (x, y) => y.primary_location?.source?.type === 'journal' || /IRDB|リポジトリ/.test(x.src))); }
    if (!ng) await change(z => { z.last = today; });
    return { n: got };
  };
  const lock = () => navigator.locks?.request ? navigator.locks.request('tomori-todoki', { ifAvailable: true }, l => l ? go() : { n: 0, skip: true }) : go();
  running = lock().finally(() => { running = null; });
  return running;
}

// ---------- 日本語の要約 ----------
export function sumSystem() {
  return `あなたは「Tomori」。研究者が、海外の論文のだいたいをつかむのを手伝います。渡された要旨だけを読み、日本語の短い要約を書いてください。
厳守：
- 要旨に書かれていることだけを書く。ほかの知識・解釈・おすすめを足さない。
- 数字は、要旨にある数字を、算用数字のまま写す（「約3万」のように丸めない・計算しない・桁を言いかえない）。効果の数字は多くて2つまで。
- 結論を強めない。関係を調べた研究を、原因が分かったように書かない。根拠の弱さや限界が要旨にあれば、必ず「気をつけること」に書く。
- やさしい言葉で書く。専門用語は、短く言いかえる。病名で人をひとまとめに呼ばず「〜のある人」と書く。
- 読む人の研究への当てはめや、感想は書かない。
出力（この3行だけ。前置きは書かない）：
題：（30字以内。何についての論文かが分かる日本語）
要約：（80〜180字）
気をつけること：（60字以内）`;
}
export const sumUser = x => `【題名】${x.title}\n【発表】${x.date.slice(0, 4)}年\n【要旨】\n${(x.abs || '').replace(/https?:\/\/\S+/g, '').replace(/\b[A-Z]*\d{7,}\b/g, '').slice(0, 3500)}`;
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, first: 1, second: 2, third: 3, both: 2, single: 1 };
const digits = t => (String(t).normalize('NFKC').replace(/(\d)[,\u2009](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
function numsOf(src) {
  const n = new Set(digits(String(src).replace(/(^|[^\d])\.(\d)/g, '$10.$2'))), t = String(src).toLowerCase();
  for (const m of t.matchAll(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[-\s](one|two|three|four|five|six|seven|eight|nine)\b/g)) n.add(NUM[m[1]] + NUM[m[2]]);
  for (const m of t.matchAll(/\b[a-z]+\b/g)) if (NUM[m[0]] !== undefined) n.add(NUM[m[0]]);
  return n;
}
// 答えを読み取り、要旨に無い数字があれば止める。{ sum } か { why }
export function parseSum(answer, x) {
  const g = k => (String(answer || '').replace(/\*\*/g, '').match(new RegExp(`^[ \\t]*(?:[-・#]+[ \\t]*)?${k}[ \\t]*[：:][ \\t]*(.+)$`, 'm')) || [])[1]?.trim() || '';
  const t = g('題'), s = g('要約'), c = g('気をつけること');
  if (!t || s.length < 20 || !c) return { why: '答えの形が読み取れませんでした' };
  if (t.length > 60 || s.length > 420 || c.length > 200) return { why: '要約が長すぎました' };
  const ok = numsOf(`${x.title} ${x.abs} ${x.date.slice(0, 4)}`), bad = digits(`${t} ${s} ${c}`).filter(n => !ok.has(n));
  if (bad.length) return { why: `要旨に見あたらない数字（${[...new Set(bad)].join('、')}）がありました` };
  return { sum: { t, s, c, at: ymd() } };
}
export const mada = s => s.all.filter(x => !x.sum && x.abs && !isJa(x)); // まだ日本語でないもの
export const MATOME = 5; // 1回に要約する数
export async function youyaku(list, { silent = false, cap = 0 } = {}) {
  const { ask } = await import('./ai.js');
  const book = await db.getKV('nameBook', { entries: [] });
  const res = await ask(list.map(x => ({ customId: 'todoki-' + x.id, system: sumSystem(), user: sumUser(x) })), { title: `届いた${list.length}本を、日本語の要約にする`, maxTokens: 700, book, silent, silentCapYen: cap });
  if (!res || res.skipped || !res.results) return { n: 0, stop: true, why: res?.why || '' };
  if (res.results.some(r => /練習の見本/.test(r.text))) return { n: 0, why: '練習モードなので、要約は入れていません。「Claudeで聞く」なら0円で頼めます' };
  const sums = {}, why = [];
  for (const r of res.results) { const x = list.find(y => 'todoki-' + y.id === r.customId); if (!x) continue; const p = parseSum(r.text, x); if (p.sum) sums[x.id] = p.sum; else why.push(p.why); }
  if (Object.keys(sums).length) await change(z => { z.items = z.items.map(x => sums[x.id] ? { ...x, sum: sums[x.id] } : x); });
  return { n: Object.keys(sums).length, why: [...new Set(why)].join('。') };
}
// アプリを開いたときに、裏でさがす（閉じている間は動かない）
export async function todokiStart() {
  const r = await sagasu(); if (window.__TOMORI_ROOM === 'review') return;
  const s = await todoki();
  if (s.on && s.ai && s.aiAt !== ymd() && await db.getKV('apiKey', '') && mada(s).length) { await change(z => { z.aiAt = ymd(); }); await youyaku(mada(s).slice(0, MATOME), { silent: true, cap: Number(s.cap) || 0 }); } // 先に印をつける（つまずいても、同じ日に二度は使わない）
  if (r.n) document.dispatchEvent(new CustomEvent('tomori:todoki'));
}
