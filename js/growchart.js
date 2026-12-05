// 成長の図：同じ学生の稿を並べて、「自分で直せた数」（先生がカルテに書きとめた「できるようになったこと」）と
// 「残っている気づき」（機械チェック＋コメント下書きの気になる点）の2本の線、稿ごとの「手の入り方」の帯を描く。
// 図は端末の中だけで描く（外の部品は読み込まない・AIに送らない）。点数ではない。減点の線を主役にしない。
import { diffPapers } from './compare.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = d => `${new Date(d).getMonth() + 1}/${new Date(d).getDate()}`;

// 1本の論文の「気づき」の数（機械チェック＋コメント下書きの「気になる点」の行）
export function flagsOf(p) {
  let cm = 0;
  for (const [no, t] of Object.entries(p.comments || {})) {
    if (no === 'all') continue;
    const sec = String(t).split(/^##\s*/m).find(x => /^気になる点/.test(x)) || '';
    cm += sec.split('\n').slice(1).filter(l => /^\s*(\d+[\.．)]|[-・*])\s*\S/.test(l)).length;
  }
  return (p.mech || []).length + cm;
}
// 先生が書きとめた「できるようになったこと」の数（1行を1つと数える）
const grewOf = (p, karte) => karte.filter(k => k.paperId === p.id && (k.grew || '').trim() && k.who !== 'トモリ' && k.who !== 'クロちゃん')
  .reduce((n, k) => n + k.grew.split(/\n/).filter(x => x.trim()).length, 0);

// 前の稿との「手の入り方」。重い計算なので、ひらいている間は覚えておく（論文そのものには書きこまない）
const memo = new Map();
const size = p => (p.chapters || []).reduce((n, c) => n + (c.text || '').length, 0);
async function diffStat(prev, cur) {
  const sig = `${prev.id}:${size(prev)}>${cur.id}:${size(cur)}`;
  if (memo.has(sig)) return memo.get(sig);
  await new Promise(r => setTimeout(r, 0)); // 画面を止めないよう、1組ずつ間をあける
  const d = diffPapers(prev, cur);
  const st = { changed: d.changed, added: d.added, gone: d.gone };
  memo.set(sig, st);
  return st;
}

// 学生1人ぶんの点を作る（古い順）。累積の「直せた数」と、その稿の「残っている気づき」
export async function growthPoints(papers, karte) {
  const ps = [...papers].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  let sum = 0; const pts = [];
  for (let i = 0; i < ps.length; i++) {
    sum += grewOf(ps[i], karte);
    pts.push({ id: ps[i].id, label: `${i === 0 ? '初稿' : i === ps.length - 1 ? 'いま' : `${i + 1}稿`} ${md(ps[i].createdAt || Date.now())}`, fixed: sum, left: flagsOf(ps[i]), diff: i ? await diffStat(ps[i - 1], ps[i]) : null });
  }
  return pts;
}

// 図（SVG）。点を押すと、その稿の論文へ（data-go は app.js が受けて移動する）
export function growthSvg(pts, narrow = matchMedia('(max-width: 600px)').matches) {
  if (pts.length < 2) return '';
  const FS = narrow ? 14 : 12, W = narrow ? 360 : 640, H = 210, L = 46, R = 24, T = 24, B = 40;
  const max = Math.max(4, ...pts.map(p => Math.max(p.fixed, p.left)));
  const x = i => L + (W - L - R) * (pts.length === 1 ? .5 : i / (pts.length - 1));
  const y = v => T + (H - T - B) * (1 - v / max);
  const line = k => pts.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  const len = (W - L - R) * 1.6;
  const ticks = [0, Math.round(max / 2), max];
  const lineSvg = `<svg class="gc" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="稿ごとの、自分で直せた数（緑）と残っている気づき（灰）">
    <g stroke="#E2DACB">${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" ${t ? 'stroke-dasharray="3 4"' : ''}/>`).join('')}</g>
    <g font-size="${FS}" fill="#665f56">${ticks.map(t => `<text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
      ${pts.map((p, i) => `<text x="${x(i)}" y="${H - 14}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${esc(narrow && pts.length > 3 && i && i < pts.length - 1 ? p.label.split(' ')[0] : p.label)}</text>`).join('')}</g>
    <polyline class="gc-draw gc-dash" style="--len:${len}" points="${line('left')}" fill="none" stroke="#c9c1b3" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 6"/>
    <polyline class="gc-draw" style="--len:${len}" points="${line('fixed')}" fill="none" stroke="#7A8B6F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    ${pts.map((p, i) => `<g class="gc-pt" data-go="#paper/${esc(p.id)}" tabindex="0" role="link" aria-label="${esc(p.label)}：自分で直せた${p.fixed}・残っている気づき${p.left}。押すとこの稿をひらきます" style="animation-delay:${(.25 + i * .15).toFixed(2)}s">
      <circle cx="${x(i)}" cy="${y(p.fixed)}" r="${i === pts.length - 1 ? 9 : 6}" fill="${i === pts.length - 1 ? '#E08A3C' : '#4F5D47'}"/>
      <text x="${x(i)}" y="${y(p.fixed) - 13}" text-anchor="middle" font-size="${FS}" fill="#2E2B28">${p.fixed}</text><title>${esc(p.label)}：自分で直せた ${p.fixed}／残っている気づき ${p.left}</title></g>`).join('')}
  </svg>`;
  const ds = pts.filter(p => p.diff);
  const dmax = Math.max(1, ...ds.map(p => p.diff.changed + p.diff.added + p.diff.gone));
  const LX = narrow ? 52 : 120, bw = W - LX - (narrow ? 70 : 90), rowH = 30;
  const bars = ds.length ? `<svg class="gc" viewBox="0 0 ${W} ${ds.length * rowH + 8}" width="100%" role="img" aria-label="稿ごとの手の入り方">
    ${ds.map((p, i) => { const s = bw / dmax, a = p.diff.changed * s, b = p.diff.added * s, c = p.diff.gone * s, yy = 4 + i * rowH;
      return `<text x="${LX - 8}" y="${yy + 15}" text-anchor="end" font-size="${FS}" fill="#665f56">${esc(p.label.split(' ')[0])}</text>
      <g class="gc-grow" style="animation-delay:${(.2 + i * .15).toFixed(2)}s"><rect x="${LX}" y="${yy}" width="${a}" height="20" fill="#7A8B6F"/><rect x="${LX + a}" y="${yy}" width="${b}" height="20" fill="#cfd8c4"/><rect x="${LX + a + b}" y="${yy}" width="${c}" height="20" fill="#f2c9a0"/>
      <title>書き直した ${p.diff.changed}・新しく書いた ${p.diff.added}・削った/まとめた ${p.diff.gone}</title></g>
      <text x="${LX + 6 + a + b + c}" y="${yy + 15}" font-size="11" fill="#665f56">${p.diff.changed}・${p.diff.added}・${p.diff.gone}</text>`; }).join('')}
  </svg>` : '';
  return `<div class="gchart">${lineSvg}
    <div class="gc-legend"><span><i style="background:#7A8B6F"></i>自分で直せた（先生がカルテに書きとめた「できるようになったこと」の合計）</span><span><i class="dash"></i>残っている気づき（機械チェック＋コメント下書きの気になる点）</span></div>
    ${bars ? `<p class="gc-sub">手の入り方（前の稿から）</p>${bars}<div class="gc-legend"><span><i style="background:#7A8B6F"></i>書き直した</span><span><i style="background:#cfd8c4"></i>新しく書いた</span><span><i style="background:#f2c9a0"></i>削った・まとめた</span></div>` : ''}
    <p class="note gc-note">点数ではありません。点を押すと、その稿がひらきます。</p></div>`;
}

// ---------- ゼミのつながり図：学生と「よく出る気づき」を点と線で ----------
// 学生ごとに「いちばん新しい稿」の機械チェックと、先生のカルテの指摘から、気づきの種類を集める。
// たくさんの学生に出ている気づき（大きな橙の点）＝ゼミで1回まとめて話すと効くところ。点数ではない。
const TOPIC = [
  [/一文が\d+字/, '一文が長い'], [/「、」と「，」|「。」と「．」/, '句読点が混ざる'], [/全角と半角/, '全角と半角が混ざる'],
  [/です・ます調|である調/, '文体が混ざる'], [/本文にあるのに文献リスト/, '文献リストにない引用'], [/文献リストにあるのに本文/, '本文で使っていない文献'],
  [/番号で引用する書式/, null], [/見出しが見つかりません/, '文献リストの見出しがない'],
];
const topicOf = hint => { for (const [re, t] of TOPIC) if (re.test(hint)) return t; return String(hint).split(/[（(。]/)[0].replace(/\d+/g, '').slice(0, 18) || null; };

export function seminarData(groups, karte) {
  // groups: [{ key, label, papers }]
  const students = [], topics = new Map();
  const add = (t, si) => { if (!t) return; if (!topics.has(t)) topics.set(t, new Set()); topics.get(t).add(si); };
  groups.forEach((g, si) => {
    students.push({ key: g.key, label: g.label });
    const last = [...g.papers].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
    for (const m of last?.mech || []) add(topicOf(m.hint), si);
    const ids = new Set(g.papers.map(p => p.id));
    for (const k of karte) if (ids.has(k.paperId) && k.who !== 'トモリ' && k.who !== 'クロちゃん')
      for (const line of (k.what || '').split(/\n|。/)) { const t = line.trim().replace(/[。．]$/, ''); if (t.length >= 4 && t.length <= 24) add(t, si); }
  });
  // カルテの言葉は、2人以上に出ているものだけ残す（1人だけのものは成長ノートのカードで見る）。多すぎるときは多い順に14まで
  const ts = [...topics].map(([n, set]) => ({ n, who: [...set] }))
    .filter(t => t.who.length >= 2 || TOPIC.some(([, x]) => x === t.n))
    .sort((a, b) => b.who.length - a.who.length).slice(0, 14);
  return { students, topics: ts };
}

const netSize = () => matchMedia('(max-width: 600px)').matches ? [360, 440] : [640, 340];
export function seminarSvg(d) {
  const [W, H] = netSize();
  return `<div class="gchart snet"><svg class="gc snet-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="学生と、よく出る気づきのつながり"></svg>
    <p class="note snet-tip" aria-live="polite">点を押すと、つながりが出ます。点は指やマウスで動かせます。大きい橙の点ほど、たくさんの学生に出ている気づき＝ゼミで1回まとめて話すと効くところです。</p>
    <ul class="snet-list">${d.topics.map(t => `<li><b>${t.who.length}人</b>　${esc(t.n)}<small class="note">（${t.who.map(i => esc(d.students[i].label)).join('・')}）</small></li>`).join('')}</ul></div>`;
}

export function wireSeminar(root, d, onStudent) {
  const svg = root.querySelector('.snet-svg'), tip = root.querySelector('.snet-tip'), ns = 'http://www.w3.org/2000/svg';
  if (!svg) return;
  const [W, H] = netSize(), FS = W < 400 ? 15 : 12, S = d.students.length, many = Math.max(2, S);
  const N = [...d.students.map((s, i) => ({ k: 's', i, n: s.label, x: W * .25 + (i % 3) * 20, y: 40 + (i * (H - 80) / many) })),
    ...d.topics.map((t, i) => ({ k: 't', n: t.n, w: t.who.length, who: t.who, x: W * .7 + (i % 2) * 30, y: 30 + (i * (H - 60) / Math.max(1, d.topics.length)) }))];
  const E = []; d.topics.forEach((t, ti) => t.who.forEach(si => E.push([N[si], N[S + ti]])));
  const lines = E.map(() => { const l = document.createElementNS(ns, 'line'); l.setAttribute('stroke', '#d8d0c1'); l.setAttribute('stroke-width', '1.5'); svg.appendChild(l); return l; });
  const big = Math.max(2, Math.ceil(S / 2));
  for (const nd of N) {
    const g = document.createElementNS(ns, 'g'), c = document.createElementNS(ns, 'circle'), t = document.createElementNS(ns, 'text');
    const r = nd.k === 's' ? 9 : 5 + Math.min(nd.w, 6) * 2.5;
    c.setAttribute('r', r); c.setAttribute('fill', nd.k === 's' ? '#4F5D47' : nd.w >= big ? '#E08A3C' : '#f2c9a0');
    t.textContent = nd.n.length > 12 ? nd.n.slice(0, 12) + '…' : nd.n; t.setAttribute('font-size', FS); t.setAttribute('fill', '#2E2B28'); if (nd.k === 's') { t.setAttribute('text-anchor', 'middle'); t.setAttribute('dy', -(r + 5)); } else { t.setAttribute('x', r + 5); t.setAttribute('dy', 4); } // 気づきの名前は点の右に
    g.append(c, t); g.setAttribute('class', 'snet-node'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
    g.setAttribute('aria-label', nd.k === 's' ? `${nd.n}：つながっている気づきを見る` : `「${nd.n}」：${nd.w}人に出ています`);
    svg.appendChild(g); nd.el = g;
  }
  const step = () => {
    for (const a of N) for (const b of N) { if (a === b) continue; const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + .01, f = 6000 / d2; a.vx = (a.vx || 0) + dx * f / 30; a.vy = (a.vy || 0) + dy * f / 30; if (Math.abs(dy) < 22 && Math.abs(dx) < 150) a.vy += (dy > 0 || (dy === 0 && a.x < b.x) ? 1 : -1) * 2.5; } // 名前の文字が重ならないよう、近い点は上下にずらす
    for (const [a, b] of E) { const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy) || 1, f = (dd - 150) * .0008 * dd; a.vx += dx / dd * f; a.vy += dy / dd * f; b.vx -= dx / dd * f; b.vy -= dy / dd * f; }
    for (const nd of N) { if (nd === drag) continue; nd.vx += ((nd.k === 's' ? W * .25 : W * .58) - nd.x) * .03; nd.vy += (H / 2 - nd.y) * (nd.k === 's' ? .003 : .012); nd.x = Math.max(W < 400 ? 40 : 60, Math.min(nd.k === 's' ? W - 60 : W - (W < 400 ? 150 : 200), nd.x + nd.vx * .5)); nd.y = Math.max(28, Math.min(H - 16, nd.y + nd.vy * .5)); nd.vx *= .6; nd.vy *= .6; }
  };
  const draw = () => { E.forEach(([a, b], i) => { lines[i].setAttribute('x1', a.x); lines[i].setAttribute('y1', a.y); lines[i].setAttribute('x2', b.x); lines[i].setAttribute('y2', b.y); }); N.forEach(nd => nd.el.setAttribute('transform', `translate(${nd.x.toFixed(1)},${nd.y.toFixed(1)})`)); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.fx === 'off';
  let drag = null, ticks = 0, running = false;
  const loop = () => { if (!svg.isConnected) return; step(); draw(); if (++ticks < 300 || drag) requestAnimationFrame(loop); else running = false; };
  const kick = () => { if (still) { for (let i = 0; i < 300; i++) step(); draw(); return; } ticks = Math.min(ticks, 220); if (!running) { running = true; requestAnimationFrame(loop); } };
  if (still) kick(); else { running = true; requestAnimationFrame(loop); }
  const hi = nd => {
    const on = new Set([nd]); E.forEach(([a, b]) => { if (a === nd) on.add(b); if (b === nd) on.add(a); });
    N.forEach(x => x.el.style.opacity = on.has(x) ? 1 : .3); E.forEach(([a, b], i) => lines[i].setAttribute('stroke', (a === nd || b === nd) ? '#7A8B6F' : '#ece6da'));
    tip.textContent = nd.k === 's' ? `${nd.n}：${E.filter(([a]) => a === nd).map(([, b]) => b.n).join('・') || '（よく出る気づきとのつながりはありません）'}` : `「${nd.n}」：${nd.w}人（${nd.who.map(i => d.students[i].label).join('・')}）`;
  };
  const pt = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  let moved = false;
  N.forEach(nd => {
    nd.el.addEventListener('pointerdown', e => { drag = nd; moved = false; svg.setPointerCapture(e.pointerId); hi(nd); kick(); });
    nd.el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hi(nd); if (nd.k === 's' && onStudent) onStudent(d.students[nd.i].key); } });
    nd.el.addEventListener('dblclick', () => { if (nd.k === 's' && onStudent) onStudent(d.students[nd.i].key); });
  });
  svg.addEventListener('pointermove', e => { if (!drag) return; const p = pt(e); drag.x = p.x; drag.y = p.y; moved = true; if (still) draw(); });
  svg.addEventListener('pointerup', () => { drag = null; if (!still) kick(); });
}
