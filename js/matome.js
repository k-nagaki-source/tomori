// 研究のまとめ方（v3.3）：「自分の研究」のまとめ方が、だれのどんな考えをもとにしているかを、先生がゆっくり読める1ページ。
// 書くのは出典で確かめられることだけ。大学の公認・世界初とは書かない。先生の研究への当てはめ（どの理論が土台か）は推測になるので書かない。データは読まない・残さない・送らない
import { LAYER, REF, RIRON, MOTO, whoOf, rironFrom } from './riron.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const src = k => `<li>${whoOf(k) ? `<b class="jb-who">${whoOf(k)}</b>` : ''}<small>${esc(REF[k][0])}</small> <a href="https://doi.org/${encodeURI(REF[k][1])}" target="_blank" rel="noopener">原典のページ</a></li>`;
export const byline = r => `${r.n}（${r.by}）`;
// もとになった考え1つ分。「自分の研究」の窓と、このページの両方で使う（文章が2つに分かれないように）
export const motoCard = (k, refs) => { const x = MOTO[k]; return `<section class="jb-mo"><h4>${x.n}</h4><b class="jb-who">${x.w}</b><p>${x.x}</p><p><b>トモリでは：</b>${x.t}</p>${refs(x.r)}${x.u ? `<p><a href="${x.u[0]}" target="_blank" rel="noopener">${x.u[1]}</a></p>` : ''}</section>`; };

const STEPS = [
  ['先生が、1文で書く', '「いま言えること」を1文だけ。先に先生が書きます。ここでは、まだだれも口をはさみません。', 'tsugi'],
  ['文献と結ぶ', '支える文献、食いちがう文献、まだ分からないこと。確かめた文献の中から選びます。', 'tsunagu'],
  ['トモリが、問う', '「この文は、まだ言えますか」。指示でも、答えでもなく、問いを返します。新しい考えは、よい問いから湧くと信じているからです。', 'toi'],
  ['言い直した日が残る', '前の言い方は消えません。考えが育った道すじが、そのまま論文の考察や発表の下地になります。', 'ikiru'],
];
const HOKA = [
  ['数字と語りを、1枚に並べる', 'ミシガン大学の研究者ら', 'アンケートの点数と、本人の言葉を左右に並べ、合う所とずれる所を見る表です。数字だけ、語りだけでは見えなかったことに気づく助けになります。', 'guetterman'],
  ['結果を見る前に、考えを書いておく', 'アメリカの非営利団体 Center for Open Science の研究者ら', '計画の段階で査読を受ける論文の形があります。353人の研究者が読みくらべたところ、方法の厳密さなどで、ふつうの論文より高い評価でした。比べたのは29本で、まだ多くはありません。', 'soderberg'],
  ['当事者が、写真で語る', 'ボストン大学の研究者ら', '精神疾患のある人たちが、写真と言葉で偏見について語る、当事者が進めるプログラムです。82人の研究で、自分に向ける偏見が減りました。', 'russinova'],
];

export async function renderMatome(el) {
  const count = Object.keys(RIRON).length;
  el.innerHTML = `
    <section class="card mt-lead"><img src="img/owl.png" width="72" height="72" alt=""><div>
      <p class="mt-big">論文は、書き終わった日から、少しずつ古くなります。</p>
      <p>それなら、まとめのほうを、育つものにできないか。「自分の研究」のまとめ方は、そこから生まれました。</p>
      <p>もとになったのは、海外の大学の研究者たちが、それぞれの場所で考えてきたことです。ひとつひとつは、もう世界にあります。それを組み合わせて、ひとりの研究者が毎日使える大きさにした、新しい挑戦です。</p></div></section>

    <h3 class="kq-h">まとめ方は、4つの歩み</h3>
    <ol class="mt-steps">${STEPS.map(([t, x, k]) => `<li><b>${t}</b><p>${x}</p><small class="jb-src">${MOTO[k].b}</small></li>`).join('')}</ol>
    <figure class="card mt-ex"><figcaption>たとえば、こうなります（文も文献も、作りものです）</figcaption>
      <p class="mt-say">強みに目を向けると、働き続けやすくなる</p>
      <dl><div><dt>支える</dt><dd>先生の聞き取り調査</dd></div><div><dt>食いちがう</dt><dd>差が見つからなかった、というまとめ研究</dd></div><div><dt>まだ分からない</dt><dd>何か月たっても、同じことが言えるか</dd></div></dl>
      <p class="mt-ask"><img src="img/owl.png" width="34" height="34" alt="">食いちがう文献があります。この文は、まだ言えますか。どちらも正しいとしたら、何がちがう場面を見ているのでしょう</p></figure>
    <p><a class="mt-go" href="#room/kenkyu">「自分の研究」で、1文書いてみる</a></p>

    <h3 class="kq-h">もとになった、6つの考え</h3>
    <div class="card">${['tsugi', 'tsunagu', 'ikiru', 'saki', 'toi', 'tsuyoi'].map(k => motoCard(k, r => r.length ? `<details class="mt-src"><summary>出典を見る（${r.length}）</summary><ul>${r.map(src).join('')}</ul></details>` : '')).join('')}</div>

    <h3 class="kq-h">問いを出す、${count}の理論</h3>
    <p class="note">「確かな理論から考える」で、先生の研究に問いかける理論です。どれが合うかは、先生がいちばんよくご存じです。反対の意見があるものは、その論文も並べました。<a href="#room/yomu">もとの文献と最新の研究を、要約で読む</a></p>
    <div class="card">${LAYER.map(([id, n]) => { const L = Object.entries(RIRON).filter(([, r]) => r.l === id); return `<details class="mt-layer"><summary>${n}（${L.length}）</summary>${L.map(([k, r]) => `<section class="jb-mo"><h4>${byline(r)}</h4><small class="jb-src">${rironFrom(k)}</small><p>${r.x}</p><p><b>気をつけること：</b>${r.care}</p><ul class="mt-refs">${r.r.map(src).join('')}</ul></section>`).join('')}</details>`; }).join('')}</div>

    <h3 class="kq-h">ほかにも、こんなまとめ方があります</h3>
    <p class="note">まだトモリの中にはありません。世界の研究者の工夫として、置いておきます。</p>
    <div class="card">${HOKA.map(([n, w, x, k]) => `<section class="jb-mo"><h4>${n}</h4><b class="jb-who">${w}</b><p>${x}</p><details class="mt-src"><summary>出典を見る（1）</summary><ul>${src(k)}</ul></details></section>`).join('')}</div>

    <h3 class="kq-h">正直に、書いておきます</h3>
    <div class="card"><ul class="mt-true">
      <li>大学や研究者が、トモリを認めたり薦めたりしているものではありません。考えをお借りして、トモリの作り手が組み合わせました。</li>
      <li>言えることと文献を結ぶ道具や、先に自分で書いてもらう道具は、ほかにもあります。この4つの歩みがすべてそろったものは、短く探した範囲では見つかりませんでしたが、無いと言い切ることはできません。</li>
      <li>論文は、実在することと、撤回の印がないことを、2026年12月に確かめました。中身は主に要旨（まとめの文）までの確認です。引用する前に、原典を読んでください。</li>
      <li>理論の説明は、トモリが短くまとめたものです。先生の目で「ここは違う」と思われたら、そちらが正しいことがあります。「⋯」の「ひとこと残す」に書いてください。</li>
      <li>大学名は、論文が出たときの所属です。</li></ul></div>`;
}
