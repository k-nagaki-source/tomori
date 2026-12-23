// 季節の気配（v2.4）。机をひらいたとき、その季節のものがひとつだけ来て、カードのふちにとどまる。
// ・ここだけで動く。このファイルと css/season.css を外しても、アプリの本体はそのまま動く。
// ・季節の決め方は opening-lines.js の seasonOf() だけ。ここでは日付を見ない。
// ・出すのは机（#desk）と、設定の試し見だけ。論文・くらべる・査読・道具の部屋・印刷では何も出さない。
// ・文字を打ちはじめた・画面が隠れた・ほかの画面へ移ったときは、すぐ止める。
// ・覚えておくのは、この端末の localStorage 'tomoriSeason' だけ（論文・鍵帳・控えには触れない）。
import { seasonOf } from './opening-lines.js';

const KEY = 'tomoriSeason';
const GAP = 10 * 60000;          // 机に戻るたびには動かさない。10分たっていなければ、置いてあるだけ
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = o => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...o })); } catch {} };
export const seasonOn = () => load().on !== false;
// 強さ：full＝動く／quiet＝ふわっと出るだけ／still＝動きを減らす設定（はじめから置いてある）／off＝出さない
const level = () => { const fx = window.__TOMORI_FX || 'full'; return fx === 'off' ? 'off' : matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : fx; };

const svg = (w, h, inner) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${inner}</svg>`;
const PETAL = svg(17, 13, '<path d="M1.5 9.5C1.8 4.5 7 1 13 1.2L12.6 3.6L15.6 3.4C16 8 11.500 12.500 6 12.300C3.500 12.200 1.500 11.300 1.500 9.500Z" fill="#EBC4B9" stroke="#CF9A8C" stroke-width=".9" stroke-linejoin="round"/>');
const LEAF = svg(22, 15, '<path d="M4 12.500C4 6 10 1.500 19.500 1.500C19.500 9 13 14.500 6.500 13.200Z" fill="#D99A5B" stroke="#B87532" stroke-width=".9" stroke-linejoin="round"/><path d="M1 14.300L15 5" fill="none" stroke="#B87532" stroke-width="1" stroke-linecap="round"/>');
const SPROUT = svg(22, 20, '<path d="M11 20V10" fill="none" stroke="#7A8B6F" stroke-width="1.600" stroke-linecap="round"/><path d="M11 11C4.500 11.500 1.500 8 1.200 3C7 2.800 10.800 5.500 11 11Z" fill="#B6C79A" stroke="#7A8B6F" stroke-width=".9"/><path d="M11 10C11.200 4.800 14.500 1.500 20.500 1.200C20.800 6.500 17 10 11 10Z" fill="#9CB07E" stroke="#7A8B6F" stroke-width=".9"/>');
const DROP = svg(30, 12, '<ellipse class="sn-ring" cx="15" cy="10.500" rx="13" ry="2.600" fill="none" stroke="#8CA39E" stroke-width="1"/><ellipse class="sn-ring" cx="15" cy="10.500" rx="13" ry="2.600" fill="none" stroke="#8CA39E" stroke-width="1"/><path class="sn-bead" d="M15 1.500C17.600 5 19.300 6.800 19.300 8.800A4.300 3.200 0 0 1 10.700 8.800C10.700 6.800 12.400 5 15 1.500Z" fill="#C6D5D1" stroke="#8CA39E" stroke-width=".9"/>');
const WAVE = svg(58, 13, '<path d="M1 13C6 13 8 3 15 3C20 3 20.500 8 17 8.500C21 13 24 5 31 5C35.500 5 36 9 33 9.500C37 13 40 7.500 46 7.500C51 7.500 53 13 57 13Z" fill="#DCE5DE" stroke="#8FA99C" stroke-width="1" stroke-linejoin="round"/>');
const GLOW = svg(34, 34, '<circle cx="17" cy="17" r="16" fill="#F2B56B" opacity=".14"/><circle cx="17" cy="17" r="10" fill="#F2B56B" opacity=".26"/><circle cx="17" cy="17" r="5" fill="#F2B56B" opacity=".6"/><circle cx="17" cy="17" r="2.600" fill="#E08A3C"/>');
const SNOW = svg(44, 11, '<path d="M1 11C5 11 6 6.500 12 6C15 1.500 24 .800 28 4.500C34 3.800 37 11 43 11Z" fill="#FFFFFF" stroke="#B4BCB0" stroke-width="1" stroke-linejoin="round"/>');

// 舞い落ちる：ゆれながら降りて、ふちにとまる
const drift = (y, s = 1) => [[
  { transform: `translate(${-46 * s}px, ${y}px) rotate(-150deg)`, opacity: 0 },
  { transform: `translate(${20 * s}px, ${y * 0.72}px) rotate(-60deg)`, opacity: 1, offset: 0.24 },
  { transform: `translate(${-16 * s}px, ${y * 0.42}px) rotate(-105deg)`, offset: 0.5 },
  { transform: `translate(${10 * s}px, ${y * 0.15}px) rotate(-22deg)`, offset: 0.78 },
  { transform: 'none', opacity: 1 }], { duration: 3600, easing: 'ease-in-out' }];

// 季節ごとに：気配は1つ、トモリ・レン・リツのしぐさも1つずつ。
// on＝その犬の上に小さく置くもの（足もとの真ん中が来る場所。絵の中の割合）。動きの名前は下の MOVES。
const LOOK = {
  sakura:    { name: '桜',         text: '花びらが1枚', mark: PETAL,  come: y => drift(y), owl: ['tilt', 'peek'], ren: { move: 'still', on: [PETAL, 84, 28] }, ritsu: { move: 'lean' } },
  shinryoku: { name: '若葉',       text: '芽がひとつ',  mark: SPROUT, origin: '50% 100%', come: () => [[{ transform: 'scale(.2, 0)', opacity: 0 }, { transform: 'scale(.7, .8)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.06, 1.08)', offset: 0.82 }, { transform: 'none', opacity: 1 }], { duration: 2400, easing: 'ease-out' }], owl: ['smile', 'stretch'], ren: { move: 'stretch' }, ritsu: { move: 'breathe' } },
  rain:      { name: '雨',         text: 'しずくがひとつ', mark: DROP, come: y => [[{ transform: `translateY(${y}px)`, opacity: 0 }, { transform: `translateY(${y * 0.8}px)`, opacity: 1, offset: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.5,0,.9,.6)' }], ring: 850, owl: ['sleepy', 'listen'], ren: { move: 'shake' }, ritsu: { move: 'lean' } },
  summer:    { name: '夏（昼）',   text: '波がひとつ', mark: WAVE, come: () => [[{ transform: 'translateX(-70px) scaleY(.5)', opacity: 0 }, { transform: 'translateX(16px) scaleY(1.1)', opacity: 1, offset: 0.45 }, { transform: 'translateX(-9px) scaleY(.85)', offset: 0.72 }, { transform: 'none', opacity: 1 }], { duration: 3200, easing: 'ease-in-out' }], origin: '50% 100%', owl: ['smile', 'sway'], ren: { move: 'hop' }, ritsu: { pose: 'belly', move: 'roll' } },
  firefly:   { name: '夏（夜）',   text: 'ほたるの灯がひとつ', mark: GLOW, lift: 4, come: () => [[{ transform: 'translate(120px, -54px)', opacity: 0 }, { transform: 'translate(86px, -30px)', opacity: 1, offset: 0.25 }, { transform: 'translate(40px, -46px)', opacity: 0.25, offset: 0.5 }, { transform: 'translate(12px, -16px)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], { duration: 4200, easing: 'ease-in-out' }], owl: ['idea', 'peek'], ren: { move: 'lean' }, ritsu: { pose: 'belly', move: 'roll' } },
  leaf:      { name: '紅葉',       text: '葉が1枚', mark: LEAF, come: y => drift(y, 1.25), owl: ['tilt', 'sway'], ren: { move: 'hop' }, ritsu: { move: 'still', on: [LEAF, 76, 9] } },
  snow:      { name: '雪',         text: '窓辺に、雪がすこし', mark: SNOW, origin: '50% 100%', come: y => [[{ transform: `translate(-14px, ${y}px) scale(.35)`, opacity: 0 }, { transform: `translate(8px, ${y * 0.6}px) scale(.35)`, opacity: 1, offset: 0.3 }, { transform: 'translate(0, -2px) scale(.35)', offset: 0.72 }, { transform: 'none', opacity: 1 }], { duration: 3800, easing: 'ease-in-out' }], owl: ['sleepy', 'puff'], ren: { move: 'snug', on: [SNOW, 77, 7] }, ritsu: { move: 'snugL' } },
};
const kf = (...t) => t.map(x => ({ transform: x }));
const MOVES = {
  still:   [kf('none', 'none'), { duration: 300 }],
  peek:    [kf('none', 'rotate(7deg) translateY(-1px)', 'rotate(7deg) translateY(-1px)', 'none'), { duration: 2400, easing: 'ease-in-out' }],
  listen:  [kf('none', 'rotate(-6deg)', 'rotate(-6deg)', 'none'), { duration: 2600, easing: 'ease-in-out' }],
  sway:    [kf('none', 'rotate(-5deg)', 'rotate(5deg)', 'rotate(-3deg)', 'none'), { duration: 2600, easing: 'ease-in-out' }],
  puff:    [kf('none', 'scale(1.1, 1.04)', 'scale(1.1, 1.04)', 'none'), { duration: 2600, easing: 'ease-in-out' }],
  stretch: [kf('none', 'scale(1.07, .92)', 'scale(.96, 1.08)', 'scale(.96, 1.08)', 'none'), { duration: 2400, easing: 'ease-in-out' }],
  breathe: [kf('none', 'scale(1.03, 1.04)', 'none', 'scale(1.03, 1.04)', 'none'), { duration: 2800, easing: 'ease-in-out' }],
  lean:    [kf('none', 'rotate(-5deg)', 'rotate(-5deg)', 'none'), { duration: 2600, easing: 'ease-in-out' }],
  shake:   [kf('none', 'rotate(3deg)', 'rotate(-3deg)', 'rotate(3deg)', 'rotate(-3deg)', 'rotate(2deg)', 'rotate(-2deg)', 'none'), { duration: 900, easing: 'linear' }],
  hop:     [kf('none', 'translateY(-12px)', 'none', 'translateY(-8px)', 'none'), { duration: 1300, easing: 'ease-in-out' }],
  roll:    [kf('none', 'rotate(4deg)', 'rotate(-4deg)', 'rotate(3deg)', 'none'), { duration: 2400, easing: 'ease-in-out' }],
  snug:    [kf('none', 'translateX(9px) rotate(3deg)', 'translateX(9px) rotate(3deg)', 'none'), { duration: 3000, easing: 'ease-in-out' }],
  snugL:   [kf('none', 'translateX(-9px) rotate(-3deg)', 'translateX(-9px) rotate(-3deg)', 'none'), { duration: 3000, easing: 'ease-in-out' }],
};

// いまの季節の見せ方。夏の夜（オープニングでほたるが出る時間）だけ、波のかわりにほたる
const lookNow = () => { const s = seasonOf(), h = new Date().getHours(); return LOOK[s === 'summer' && (h >= 22 || h < 5) ? 'firefly' : s]; };

// ひとつの場所（机、または試し見の小さな舞台）に出して動かす。止める関数 stop() を持つ
function scene() {
  let anims = [], timers = [], dogs = null, undoOwl = null;
  const run = (el, [k, o]) => { const a = el.animate(k, { fill: 'backwards', ...o }); anims.push(a); return a; };
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const stop = () => {
    timers.forEach(clearTimeout); timers = [];
    anims.forEach(a => a.cancel()); anims = [];   // どの動きも、終わりの形が「ふつうの置き場所」なので、取り消せばそこに収まる
    dogs?.remove(); dogs = null; undoOwl?.(); undoOwl = null;
  };
  function put(ledge, look, how) {
    ledge.querySelector(':scope > .sn-layer')?.remove();
    ledge.classList.add('sn-ledge');
    const l = document.createElement('span');
    l.className = 'sn-layer' + (how === 'quiet' ? ' sn-still-fade' : ''); l.setAttribute('aria-hidden', 'true');
    l.innerHTML = `<span class="sn-mark">${look.mark}</span>`;
    const m = l.firstChild; if (look.origin) m.style.transformOrigin = look.origin; if (look.lift) m.style.bottom = `${look.lift}px`;
    ledge.append(l); return m;
  }
  function play(ledge, owl, look, { from = -140, withDogs = null } = {}) {
    stop();
    const [frames, opt] = look.come(from), m = put(ledge, look, 'full');
    run(m, [frames, opt]);
    if (look.ring) m.querySelectorAll('.sn-ring').forEach((r, i) => run(r, [[{ transform: 'scale(.2)', opacity: 0.9 }, { transform: 'scale(1.25)', opacity: 0 }], { duration: 1500, delay: look.ring + i * 380, easing: 'ease-out', fill: 'none' }]));
    const landed = opt.duration * 0.86;
    if (owl) later(landed, () => {
      const was = owl.getAttribute('src'), now = `img/face-${look.owl[0]}.png`;
      owl.src = now; owl.style.transformOrigin = '50% 90%';
      undoOwl = () => { owl.style.transformOrigin = ''; if (owl.getAttribute('src') === now) owl.src = was; };
      run(owl, MOVES[look.owl[1]]).finished.then(() => later(700, () => { undoOwl?.(); undoOwl = null; })).catch(() => {});
    });
    if (withDogs) later(landed + 500, () => { if (withDogs.ok && !withDogs.ok()) return; bringDogs(withDogs.into, look); withDogs.then?.(); });
  }
  function bringDogs(into, look) {
    const d = dogs = document.createElement('div');
    d.className = 'sn-dogs'; d.setAttribute('aria-hidden', 'true');
    for (const who of ['ren', 'ritsu']) {
      const c = look[who], e = document.createElement('span');
      e.className = `sn-dog ${who}`;
      e.innerHTML = `<img src="img/dogs/${who}-${c.pose || 'look'}.webp" alt="" draggable="false">${c.on ? `<span class="sn-on" style="left:${c.on[1]}%;top:${c.on[2]}%">${c.on[0]}</span>` : ''}`;
      d.append(e);
      later(900, () => run(e, MOVES[c.move]));
    }
    into.append(d);
    run(d, [[{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' }]);
    later(4600, () => { run(d, [[{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 600, easing: 'ease-in', fill: 'both' }]).finished.then(() => { d.remove(); if (dogs === d) dogs = null; }).catch(() => {}); });
  }
  return { put, play, stop };
}

// ---------- 机 ----------
const desk = scene();
let arrived = true, first = true, doneNow = false, waiting = 0;
const isDesk = () => /^#?(desk)?$/.test(location.hash);
const shown = el => !!el && el.getClientRects().length > 0;
// とまる場所：トモリの吹き出し。スマホで吹き出しが隠れているときは「次の一手」のカード
const spot = () => { const g = document.querySelector('#view .greet p'); if (shown(g)) return [g, document.querySelector('#view .greet img')]; const n = document.querySelector('#view .next-step'); return shown(n) ? [n, n.querySelector('img')] : [null, null]; };
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
const talking = () => document.querySelector('dialog[open], .opening, .tour-pop, .navi-running, .carry') || window.speechSynthesis?.speaking;
const clear = () => { clearTimeout(waiting); waiting = 0; desk.stop(); document.querySelectorAll('#view .sn-layer').forEach(x => x.remove()); };

function rest() { const [ledge] = spot(); if (ledge && seasonOn() && level() !== 'off') desk.put(ledge, lookNow(), ''); }

function onDesk() {
  clearTimeout(waiting); waiting = 0; desk.stop();
  const lv = level(), [ledge, owl] = spot();
  if (!isDesk() || !ledge || !seasonOn() || lv === 'off') return clear();
  const st = load(), now = Date.now(), turned = st.last !== seasonOf();   // turned＝季節が変わって、はじめての机
  if (!arrived || typing() || !(first || doneNow || turned || now - (st.at || 0) > GAP)) { arrived = false; return rest(); }
  if (document.hidden || talking()) { waiting = setTimeout(onDesk, 1500); return; }   // お知らせの窓や案内が済むまで待つ
  const look = lookNow(), big = turned || doneNow;
  if (lv !== 'full') { desk.put(ledge, look, lv); save({ at: now, last: seasonOf() }); }
  else {
    // 起動してすぐは、オープニングの続きのように画面の上から。戻ってきたときは、すぐ上から
    desk.play(ledge, owl, look, { from: first ? -(ledge.getBoundingClientRect().top + 30) : -140,
      withDogs: big && { into: document.body, ok: () => !document.querySelector('.dog-walk, .dog-peek, .dog-pop') && !talking(), then: () => save({ last: seasonOf() }) } });
    save({ at: now });
  }
  arrived = first = doneNow = false;
}
// 途中で止めて、置いてある形にする（文字を打ちはじめた・画面が隠れた・印刷する）
const settle = () => { if (waiting) { clearTimeout(waiting); waiting = 0; arrived = false; rest(); } desk.stop(); };

export function startSeason() {
  if (!document.querySelector('link[href="css/season.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/season.css'; document.head.append(l); }
  addEventListener('hashchange', () => { desk.stop(); clearTimeout(waiting); waiting = 0; if (isDesk()) arrived = true; });
  new MutationObserver(() => { if (isDesk() && spot()[0] && !spot()[0].querySelector(':scope > .sn-layer')) onDesk(); }).observe(document.getElementById('view'), { childList: true });   // 机が描き直されたら、置き直す
  document.addEventListener('focusin', () => { if (typing()) settle(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) desk.stop(); });
  addEventListener('beforeprint', settle);
  document.addEventListener('change', e => { if (e.target.id === 'st' && e.target.value === 'done') doneNow = true; });   // 論文を「済」にした。次に机へ戻ったとき、ひと息
  matchMedia('(max-width: 820px)').addEventListener('change', () => { if (isDesk()) { clear(); rest(); } });
  setTimeout(onDesk, 300);
}

// ---------- 設定：入／切と試し見 ----------
export function seasonSettings(box) {
  if (!box) return;
  box.className = 'sn-set';
  box.innerHTML = `<h3>季節の演出</h3>
    <label class="row"><input type="checkbox" id="s-season" ${seasonOn() ? 'checked' : ''}> 机に、季節の気配をひとつ置く</label>
    <p class="note">机をひらいたときに、花びらや雪がひとつだけ来て、そこにとどまります。論文・査読・道具の部屋では動きません。押すとすぐ切りかわります。</p>
    <div class="sn-stage"><div class="sn-say"><img src="img/owl.png" alt=""><p id="sn-word" role="status">季節を選んでください</p></div></div>
    <div class="sn-try" role="group" aria-label="季節の試し見">${Object.entries(LOOK).map(([k, v]) => `<button type="button" class="ghost small" data-sn="${k}" aria-pressed="false">${v.name}</button>`).join('')}</div>
    <p class="note" id="sn-note"></p>`;
  const s = scene(), stage = box.querySelector('.sn-stage'), word = box.querySelector('#sn-word'), owl = stage.querySelector('img');
  box.querySelector('#s-season').onchange = e => save({ on: e.target.checked });
  box.querySelectorAll('[data-sn]').forEach(b => b.onclick = () => {
    const look = LOOK[b.dataset.sn], lv = level();
    box.querySelectorAll('[data-sn]').forEach(x => x.setAttribute('aria-pressed', x === b));
    s.stop(); word.textContent = look.text;
    box.querySelector('#sn-note').textContent = lv === 'full' ? '' : lv === 'quiet' ? '演出が「ひかえめ」なので、気配だけがふわっと出ます。' : lv === 'still' ? '端末の「動きを減らす」設定に合わせて、止まった絵で出しています。' : '演出が「なし」なので、机には出ません。ここでは止まった絵をお見せしています。';
    if (lv === 'full') s.play(word, owl, look, { from: -90, withDogs: { into: stage } }); else s.put(word, look, lv);
  });
  const end = () => s.stop();
  addEventListener('hashchange', end, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(); });
}
