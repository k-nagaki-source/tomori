// 案内（ツアー）：トモリが、画面の大事なボタンを1つずつ照らして、その場所から吹き出しで説明する（v1.70）。
// ・机の案内は、はじめて机をひらいたときに1回だけ自動で出る。ほかの部屋は、はじめて入ったときに「案内しましょうか」と小さく聞くだけ。
// ・どの画面でも「⋯ → この画面の案内」と「ヘルプ」から、もう一度見られる。
// ・とばす（×・Escキー）はいつでも。最後まで見なくても、もう自動では出さない（しつこくしない）。
// ・動きを減らす設定と、演出「なし」では、照らしの移動をすっと切りかえる。
import * as db from './store.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 各ステップ：t＝見出し、x＝説明、el＝照らす場所（左から順に、画面に見えている最初のもの）。el がなければ真ん中に出す。
// need: 'el' のステップは、照らす場所が見つからないときは飛ばす。
const TOURS = {
  desk: { name: '机の案内', steps: [
    { face: 'smile', t: 'はじめまして、トモリです', x: 'この机のまわりを、2分ほどでご案内します。光っているところが、いま説明している場所です。いつでも「とばす」で終われます。' },
    { el: ['.nav a[href="#desk"]'], need: 'el', face: 'tilt', t: '机', x: 'いつもここに戻ってきます。今日やることと、預かっている論文が集まる場所です。' },
    { el: ['.next-step', '.first-try'], need: 'el', face: 'idea', t: '次の一手', x: 'いま先生の番になっていることを、1つだけ大きくお出しします。迷ったら、ここのボタンから始めてください。' },
    { el: ['.desk-add', '#input-card'], need: 'el', face: 'tilt', t: '論文を入れる', x: 'Word・貼り付け・写真から入れられます。本名は端末の中だけに置き、AIには「学生A」のような仮名に置きかえてから渡します。' },
    { el: ['.lanes', '.cards'], need: 'el', face: 'smile', t: '論文のカード', x: '「下書き待ち → 下書きあり → 仕上げ待ち → 済」と、進み具合ごとに並びます。カードを押すと、その論文の部屋に入ります。' },
    { el: ['.nav a[href="#room/growth"]'], need: 'el', face: 'smile', t: '学生', x: '学生ごとの成長ノートです。稿を重ねるごとに、何ができるようになったかを並べて見られます。' },
    { el: ['.nav a[href="#rooms"]'], need: 'el', face: 'idea', t: '道具', x: '文献や数字の出どころを確かめる窓、専門用語辞書、メモ帳、科研費や倫理審査の部屋などが入っています。' },
    { el: ['.nav a[href="#review"]'], need: 'el', face: 'tilt', t: '査読', x: '査読のための部屋です。預かった原稿は著者の秘密なので、この部屋で書いたものはAIにもインターネットにも一切渡しません。' },
    { el: ['#nav-ask'], need: 'el', face: 'smile', t: '聞く', x: 'わからないことや、やりたいことを、言葉や声で聞いてください。答えと、その場所をお見せします。この画面の案内と、使い方のこつも、ここにあります。' },
    { el: ['#usage-chip'], need: 'el', face: 'tilt', t: 'AIの代金', x: 'AIのつなぎ方と、今月AIに使った金額です。APIで聞くときは、送る前に必ず金額をお見せし、月の上限をこえそうならお知らせします。' },
    { el: ['#more-btn'], need: 'el', face: 'smile', t: 'そのほか', x: '控え（データの保存）・設定・ヘルプは、ここにまとめています。この案内も、ここの「この画面の案内」から、いつでももう一度見られます。' },
    { face: 'smile', t: 'ご案内は、ここまでです', x: '答えを代わりに書くのではなく、先生が見るところを照らすのが、わたしの仕事です。わからなくなったら、いつでも呼んでください。', end: true },
  ] },
  paper: { name: '論文の部屋の案内', steps: [
    { el: ['.paper-head h2', '.paper-head'], need: 'el', face: 'tilt', t: '論文の部屋', x: 'ひとつの論文を読む部屋です。名前は画面では本名で見えますが、AIへは仮名で渡ります。' },
    { el: ['#p-state'], need: 'el', face: 'tilt', t: '状態と締め切り', x: '「下書き待ち」などの状態、何稿めか、提出の締め切りをここで変えます。' },
    { el: ['.p-tabs'], need: 'el', face: 'idea', t: '部屋の中の切りかえ', x: '読む・下書き（トモリのコメント案）・調べ（文献と数字の確かめ）・カルテ（先生のメモ）・機械（誤字や表記の点検）を切りかえます。' },
    { el: ['#ask-top'], need: 'el', face: 'idea', t: 'トモリに頼む', x: 'コメントの下書きを頼みます。送る前に、名前を伏せた中身と金額をお見せします。下書きは、先生の目で確かめてから使ってください。' },
    { el: ['#p-karte'], need: 'el', face: 'smile', t: 'カルテ', x: '学生に伝えることを、先生の言葉で書きとめます。「次にやること」に書いたことは、次の稿のときに「前に書きとめた次の一手」として机に出てきます。' },
    { el: ['#radio3'], need: 'el', face: 'smile', t: 'ラジオ', x: '論文の要点を、約3分の声で読み上げます。移動中に耳で下読みしたいときに。' },
  ] },
  review: { name: '査読の部屋の案内', steps: [
    { el: ['.lock-banner'], need: 'el', face: 'worry', t: 'この部屋の約束', x: 'ここで書いたものは、AIにもインターネットにも渡しません。控えのファイルにも入れません。原稿の中身は、ここにも貼らないでください。' },
    { el: ['#rv-list', '.rv-tool'], need: 'el', face: 'tilt', t: '預かっている査読', x: '呼び名と締め切りを入れておくと、締め切りが近づいたら机でお知らせします。' },
    { el: ['details.rv-tool:has(#rv-checks) > summary', '#rv-checks'], need: 'el', face: 'idea', t: 'チェックで組み立てる', x: '観点ごとに〇・△・×を選んで一言メモすると、決まった言い回しで報告の下書きが並びます。判断は先生ご自身のものです。' },
  ] },
  rooms: { name: '道具の案内', steps: [
    { el: ['.room-grid'], need: 'el', face: 'idea', t: '道具', x: '調べものと書きものの道具が並んでいます。まだ使えないものは、いちばん下に分けてあります。' },
    { el: ['.room-card[href$="checkbook"]', '.room-card'], need: 'el', face: 'smile', t: '文献の記録', x: '一度確かめた文献と数字の出どころを1冊にまとめます。同じものを二度調べなくてすみます。' },
  ] },
  class: { name: '授業の部屋の案内', steps: [
    { el: ['.room-class h2'], need: 'el', face: 'smile', t: '授業の部屋', x: '大人数の授業の、名簿・出欠・レポートをまとめる部屋です。学生の名前と学籍番号は、AIに渡す前に自動で「受講生001」などに置きかわります。' },
    { el: ['.cls-tabs', '#cl-add'], need: 'el', face: 'tilt', t: 'はじめに名簿', x: '授業をつくったら、大学の名簿から学籍番号と氏名をコピーして貼ります。名簿はこの端末の中だけに置きます。' },
    { el: ['.cls-tabs [data-tab=att]', '.cls-list'], need: 'el', face: 'idea', t: '出欠とレポート', x: '出欠は、いま使っている記録（Googleフォームの回答など）を読みこむだけ。レポートは、トモリが観点ごとに印をつけ、点数は先生がつけます。' },
  ] },
  kobo: { name: 'Claudeへの頼み文の案内', steps: [
    { el: ['.kb-recipes'], need: 'el', face: 'smile', t: 'やりたいことを選ぶ', x: 'ご自分のClaudeに頼みたいことを選びます。レポートの印つけ、全体講評、論文への問いなど。' },
    { el: ['#kb-make'], need: 'el', face: 'idea', t: '依頼文をつくる', x: '材料を入れて押すと、名前と番号を伏せた依頼文ができます。本名が残っていたら、つくりません。' },
    { el: ['#kb-proj > summary'], need: 'el', face: 'tilt', t: 'Claudeのプロジェクト', x: 'ここを開くと、Claudeに方針を覚えておいてもらうための「指示」と手順があります。はじめに一度だけ。' },
  ] },
  senpai: { name: '厳しい質問をもらうの案内', steps: [
    { el: ['#sp-text'], need: 'el', face: 'smile', t: '研究を貼る', x: '研究テーマ・要旨・下書きを貼ります。名前は鍵帳で伏せます。査読で預かった原稿は貼らないでください。' },
    { el: ['#sp-try'], need: 'el', face: 'idea', t: 'まず練習で', x: '架空の要旨で、どんな問いが返ってくるかを見られます。料金はかかりません。' },
    { el: ['#sp-prompt', 'details:has(#sp-prompt) > summary'], need: 'el', face: 'tilt', t: 'ご自分のClaudeでも', x: '同じ考え方のプロンプトを、コピーしてご自分のClaudeで使えます。' },
  ] },
  growth: { name: '学生の案内', steps: [
    { el: ['.room-growth h2', '.room-growth'], need: 'el', face: 'smile', t: '学生の成長ノート', x: '学生ごとに、指摘と変化を稿の順に並べます。できるようになったことが、線になって見えてきます。学生には見せない、先生だけのノートです。' },
  ] },
};
const PAGE = h => /^#(desk)?$/.test(h || '#desk') ? 'desk' : h.startsWith('#paper/') ? 'paper' : h === '#review' ? 'review' : h === '#rooms' ? 'rooms' : h.startsWith('#room/growth') ? 'growth' : h === '#room/class' ? 'class' : h === '#room/kobo' ? 'kobo' : h === '#room/senpai' ? 'senpai' : '';
export const tourFor = h => PAGE(h || location.hash || '#desk');
export const tourName = k => TOURS[k]?.name || '机の案内';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.fx === 'off';
const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
const findEl = sels => { for (const s of sels || []) { for (const el of document.querySelectorAll(s)) if (visible(el)) return el; } return null; };

let cur = null, starting = false; // いま出ている案内・始めようとしているところ

export function endTour() { if (cur) cur.close(false); }

// 案内を始める。key を省くと、いまの画面のもの
export async function startTour(key = tourFor()) {
  if (!TOURS[key]) key = 'desk';
  document.querySelectorAll('.tour-ask, .owl-flyer, .dog-peek').forEach(x => x.remove()); // 吹き出しや犬と重ならないように
  endTour();
  starting = true; { const sn = await db.getKV('tourSeen', {}); sn[key] = true; await db.setKV('tourSeen', sn); } // 移る先で「案内しましょうか」と重ねて聞かないように
  try {
  if (PAGE(location.hash) !== key) { // ほかの画面から呼ばれたら、その画面へ移ってから
    let to = { desk: '#desk', review: '#review', rooms: '#rooms', growth: '#room/growth' }[key];
    if (key === 'paper') { const ps = (await db.all('papers')).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)); if (!ps.length) { (await import('./sheet.js')).sheetAlert('論文の部屋の案内は、論文を1本入れると見られます。練習用の論文でも大丈夫です。'); return; } to = '#paper/' + ps[0].id; }
    location.hash = to;
    const first = TOURS[key].steps.find(s => s.el);
    for (let k = 0; k < 40 && !(PAGE(location.hash) === key && (!first || findEl(first.el))); k++) await new Promise(r => setTimeout(r, 75));
    await new Promise(r => setTimeout(r, 250));
  }
  } finally { starting = false; }
  const steps = TOURS[key].steps.filter(s => s.need !== 'el' || findEl(s.el));
  if (!steps.length) return;

  const root = document.createElement('div');
  root.className = 'tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', TOURS[key].name);
  root.innerHTML = `<div class="tour-shade"></div><div class="tour-hole" aria-hidden="true"></div>
    <div class="tour-pop" tabindex="-1"><span class="tour-tip" aria-hidden="true"></span>
      <div class="tour-hd"><img class="tour-face" width="44" height="44" alt=""><div><small class="tour-count"></small><b class="tour-t"></b></div><button type="button" class="tour-x" aria-label="案内を終える">×</button></div>
      <p class="tour-x-text" aria-live="polite"></p>
      <div class="tour-btns"><button type="button" class="ghost small tour-skip">とばす</button><span class="tour-dots" aria-hidden="true"></span><button type="button" class="ghost tour-prev">もどる</button><button type="button" class="primary tour-next">次へ</button></div>
    </div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s);
  const pop = $('.tour-pop'), hole = $('.tour-hole'), tip = $('.tour-tip');
  if (calm()) root.classList.add('calm');
  let i = 0, target = null, raf = 0;

  const place = () => {
    const vw = innerWidth, vh = innerHeight, pad = 8, gap = 14;
    if (!target || !target.isConnected) { // 真ん中に
      root.classList.add('center'); hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
      pop.style.left = Math.max(12, (vw - pop.offsetWidth) / 2) + 'px'; pop.style.top = Math.max(12, (vh - pop.offsetHeight) / 2) + 'px'; tip.hidden = true; return;
    }
    root.classList.remove('center');
    const r = target.getBoundingClientRect();
    const hl = Math.max(4, r.left - pad), ht = Math.max(4, r.top - pad), hw = Math.min(vw - 8, r.width + pad * 2), hh = Math.min(vh - 8, r.height + pad * 2);
    hole.style.cssText = `left:${hl}px;top:${ht}px;width:${hw}px;height:${hh}px`;
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    const below = vh - (ht + hh) - gap, above = ht - gap;
    let top, up;
    if (below >= ph + 8 || below >= above) { top = Math.min(ht + hh + gap, vh - ph - 8); up = false; } else { top = Math.max(8, ht - gap - ph); up = true; }
    const cx = Math.min(Math.max(r.left + r.width / 2, 20), vw - 20);
    const left = Math.min(Math.max(12, cx - pw / 2), vw - pw - 12);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    tip.hidden = false; tip.className = 'tour-tip ' + (up ? 'down' : 'up'); tip.style.left = Math.min(Math.max(18, cx - left), pw - 18) + 'px';
  };
  const relayout = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };

  const show = async n => {
    i = Math.max(0, Math.min(steps.length - 1, n));
    const s = steps[i];
    document.querySelectorAll('.owl-flyer, .dog-peek').forEach(x => x.remove());
    target = s.el ? findEl(s.el) : null;
    $('.tour-face').src = `img/face-${s.face || 'tilt'}.png`;
    $('.tour-t').textContent = s.t; $('.tour-x-text').textContent = s.x;
    $('.tour-count').textContent = steps.length > 1 ? `${i + 1} / ${steps.length}` : '';
    $('.tour-dots').innerHTML = steps.length > 1 ? steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('') : '';
    $('.tour-prev').hidden = i === 0;
    $('.tour-next').textContent = i === steps.length - 1 ? (s.end ? 'はじめる' : 'おわり') : '次へ';
    $('.tour-skip').hidden = i === steps.length - 1;
    // 机の案内の最後：まだ論文がなければ、練習用の論文で1本ためすところまで背中を押す（v2.0）
    root.querySelector('.tour-try')?.remove();
    if (s.end && key === 'desk' && !(await db.all('papers')).length) {
      const tr = document.createElement('button'); tr.type = 'button'; tr.className = 'primary tour-try';
      tr.textContent = '練習用の論文で1本ためしてみる';
      tr.onclick = async () => { close(false); try { const P = await import('./practice2.js'); if (!(await P.loadPractice2())) { await P.removePractice2(); await P.loadPractice2(); } } catch (e) { (await import('./sheet.js')).sheetAlert('練習用の論文を入れられませんでした：' + e.message); return; }
        const ps = (await db.all('papers')).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
        if (ps[0]) location.hash = '#paper/' + ps[0].id; }; // 入った論文の部屋へ。そこで「案内しましょうか」と聞く
      $('.tour-x-text').after(tr);
      $('.tour-next').textContent = 'あとで'; $('.tour-next').className = 'ghost tour-next';
    } else $('.tour-next').className = 'primary tour-next';
    if (target) { // 画面の外なら、そこまで連れていく
      const r = target.getBoundingClientRect(), fixed = getComputedStyle(target).position === 'fixed' || target.closest('.top, .nav');
      if (!fixed && (r.top < 70 || r.bottom > innerHeight - 90)) { target.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' }); await new Promise(r2 => setTimeout(r2, calm() ? 30 : 380)); }
    }
    pop.classList.remove('in'); void pop.offsetWidth; pop.classList.add('in');
    place(); $('.tour-next').focus({ preventScroll: true });
  };

  const close = (done) => {
    if (!cur) return; cur = null;
    removeEventListener('resize', relayout); removeEventListener('scroll', relayout, true); removeEventListener('hashchange', onHash); document.removeEventListener('keydown', onKey, true);
    root.classList.add('out'); setTimeout(() => root.remove(), calm() ? 0 : 200);
    if (done) import('./owl.js').then(m => m.flyIn?.('いつでも「⋯ → この画面の案内」で、また出てきます')).catch(() => {});
  };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); i < steps.length - 1 ? show(i + 1) : close(true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    else if (e.key === 'Tab') { const f = [...root.querySelectorAll('button:not([hidden])')]; const k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  };
  const onHash = () => close(false); // 画面を移ったら、案内はそっと終える
  $('.tour-next').onclick = () => i < steps.length - 1 ? show(i + 1) : close(true);
  $('.tour-prev').onclick = () => show(i - 1);
  $('.tour-skip').onclick = () => close(false);
  $('.tour-x').onclick = () => close(false);
  $('.tour-shade').onclick = () => pop.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: calm() ? 0 : 240 }); // 外を押したら、吹き出しが小さくゆれて「ここですよ」と知らせる
  // 照らしている場所を押しても、案内の邪魔にならないよう、次へ進むだけにする（誤って画面が変わらないように）
  hole.onclick = () => $('.tour-next').click();
  addEventListener('resize', relayout); addEventListener('scroll', relayout, true); addEventListener('hashchange', onHash); document.addEventListener('keydown', onKey, true);
  cur = { close };
  await show(0);
}

// 画面を描いたあとに呼ぶ：はじめての画面なら、机は自動で案内、ほかの部屋は「案内しましょうか」と小さく聞く
export async function autoTour(h = location.hash) {
  watchNew().catch(() => {});
  const key = PAGE(h || '#desk'); if (!key || cur || starting) return;
  if (!(await db.getKV('setupDone', false))) return;
  if (window.__TOMORI_HOLD_TOUR) return; // 起動時のお知らせ（灯がともる日・新しい版）が済むまで待つ
  if (document.querySelector('dialog[open], .opening, .tour:not(.out)')) return;
  const seen = await db.getKV('tourSeen', {});
  if (seen[key] || seen.off) return;
  if (key === 'desk') { waitCalm().then(ok => { if (ok) startTour('desk').catch(() => {}); }); return; }
  ask(key, seen);
}
// 起動の演出（灯がともる日・手紙・3つの約束の窓など）が終わって、画面が静かになるまで待つ（最大2分）。机を離れたらやめる
let waiting = false;
async function waitCalm() {
  if (waiting) return false; waiting = true;
  try {
    let calmN = 0;
    for (let k = 0; k < 400; k++) {
      await new Promise(r => setTimeout(r, 300));
      if (PAGE(location.hash) !== 'desk' || cur) return false;
      const busy = !window.__TOMORI_BOOTED || window.__TOMORI_HOLD_TOUR || document.querySelector('dialog[open], .opening, .owl-flyer, .tour-ask, .tour');
      calmN = busy ? 0 : calmN + 1;
      if (calmN >= 4) return true;
    }
    return false;
  } finally { waiting = false; }
}

// 小さく聞く（画面の右下に、トモリの吹き出し。何もしなければ、そのまま消える）
function ask(key, seen) {
  document.querySelectorAll('.tour-ask').forEach(x => x.remove());
  const a = document.createElement('div'); a.className = 'tour-ask'; a.setAttribute('role', 'status');
  a.innerHTML = `<img src="img/face-tilt.png" width="40" height="40" alt=""><div><p>はじめての部屋ですね。案内しましょうか？</p><div class="row"><button type="button" class="primary small" data-y>案内を見る</button><button type="button" class="ghost small" data-n>だいじょうぶ</button></div></div>`;
  document.body.append(a);
  const done = async () => { a.remove(); seen[key] = true; await db.setKV('tourSeen', seen); };
  a.querySelector('[data-y]').onclick = () => { a.remove(); startTour(key); };
  a.querySelector('[data-n]').onclick = done;
  const gone = () => { a.remove(); removeEventListener('hashchange', gone); };
  addEventListener('hashchange', gone);
  setTimeout(() => { if (a.isConnected) done(); }, 15000); // 15秒で消え、もう聞かない
}

// 「もう一度、最初から案内してほしい」とき（ヘルプから）
export async function resetTours() { await db.setKV('tourSeen', {}); }

// ---------- NEW の灯（v2.0）：新しい版で増えたボタンに、小さな橙の印。1回押すか、30日たつと消える ----------
// 版を上げてボタンを足したら、ここに1行足す（sel＝そのボタン、in＝「⋯」の窓の中にあるときは 'more'）
const NEW_MARKS = [
  { id: 'tour',    v: '1.70', sel: '#more-tour',    in: 'more', t: '画面の案内' },
  { id: 'promise', v: '2.0',  sel: '#more-promise', in: 'more', t: '3つの約束' },
  { id: 'install', v: '2.0',  sel: '#more-install', in: 'more', t: 'アプリとして置く' },
  { id: 'kobo',    v: '2.2',  sel: '.room-card[href="#room/kobo"]', in: 'page', t: 'Claudeへの頼み文' },
  { id: 'senpai',  v: '2.2',  sel: '.room-card[href="#room/senpai"]', in: 'page', t: '厳しい質問をもらう' },
  { id: 'chizu',   v: '2.7',  sel: '.room-card[href="#room/chizu"]', in: 'page', t: '文献の地図' },
  { id: 'yomu',    v: '3.4',  sel: '.room-card[href="#room/yomu"]', in: 'page', t: '著名な文献と最新の研究' },
  { id: 'matome',  v: '3.3',  sel: '.room-card[href="#room/matome"]', in: 'page', t: '研究のまとめ方' },
  { id: 'kaken',   v: '2.6',  sel: '.room-card[href="#room/kaken"]', in: 'page', t: '申請書の部屋' },
  { id: 'class',   v: '2.1',  sel: '.room-card[href="#room/class"]', in: 'page', t: '授業の部屋' },
];
const NEW_DAYS = 30;
let newState = null, newWatching = false;
async function loadNew() {
  if (newState) return newState;
  newState = await db.getKV('newSeen', {}); // { id: true（押した） | 'ISO日時'（はじめて見た日） }
  let changed = false; const now = Date.now();
  for (const m of NEW_MARKS) if (!newState[m.id]) { newState[m.id] = new Date().toISOString(); changed = true; }
  for (const m of NEW_MARKS) if (typeof newState[m.id] === 'string' && now - new Date(newState[m.id]) > NEW_DAYS * 864e5) { newState[m.id] = true; changed = true; }
  if (changed) await db.setKV('newSeen', newState);
  return newState;
}
const isNew = m => newState && newState[m.id] !== true;
function paintNew() {
  if (!newState) return;
  for (const m of NEW_MARKS) document.querySelectorAll(m.sel).forEach(el => {
    const on = isNew(m), has = el.querySelector(':scope > .new-mark, :scope b > .new-mark');
    if (on && !has) {
      const mk = document.createElement('span'); mk.className = 'new-mark'; mk.textContent = 'NEW'; mk.setAttribute('aria-label', '新しく増えたところ');
      (el.querySelector('b') || el).append(mk);
      el.addEventListener('click', () => seeNew(m.id), { once: true });
    } else if (!on && has) has.remove();
  });
  // 「⋯」の中に、まだ押していない新しいものがあれば、⋯ のボタンにも小さな灯
  const mb = document.getElementById('more-btn');
  if (mb) mb.classList.toggle('has-new', NEW_MARKS.some(m => m.in === 'more' && isNew(m)));
  // 道具の部屋に新しいものがあれば、下（上）の「道具」タブにも小さな灯
  const roomNew = NEW_MARKS.some(m => m.in === 'page' && m.sel.includes('#room/') && isNew(m));
  document.querySelectorAll('.nav a[href="#rooms"]').forEach(a => a.classList.toggle('has-new', roomNew));
  badge(NEW_MARKS.filter(isNew).length);
}
// アプリのアイコンに小さな点（パソコンのChrome・Edgeで、アプリとして置いたとき）。
// 数字は出さない（急かさないため）。通知の許可は求めない：iPhoneは許可がないと出ないので、そのまま何もしない。
let badgeOn = null;
function badge(n) {
  const on = n > 0; if (on === badgeOn || !('setAppBadge' in navigator)) return; badgeOn = on;
  (on ? navigator.setAppBadge() : navigator.clearAppBadge()).catch(() => {});
}
async function seeNew(id) { await loadNew(); newState[id] = true; await db.setKV('newSeen', newState); paintNew(); }
export async function watchNew() {
  if (newWatching) return; newWatching = true;
  await loadNew(); paintNew();
  let t = 0; new MutationObserver(() => { clearTimeout(t); t = setTimeout(paintNew, 60); }).observe(document.body, { childList: true, subtree: true });
}
