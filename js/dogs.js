import { feel } from './feel.js';
// レンとリツの「ちょいちょい」（v1.52）
// 点検会の結論：座っているだけでなく、横切る・上目づかいで振り向く・なでると目を細める。
// ただし、仕事のじゃまはしない（窓が開いているとき・書いているときは出ない、1日3回まで、15分あける）。
// 見どころは「結果」ではなく「過程」：先生が「できるようになったこと」を書きとめた瞬間に、いちばん大きく喜ぶ。
// 動きは html[data-fx=off]・reduced-motion で止める。ひかえめ（quiet）は、横切らず、ひょこっと顔を出すだけ。

const FILL = '#333331', LINE = '#A7AEA1', NOSE = '#B9B4A9';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (window.__TOMORI_FX || 'full') === 'off';
const fx = () => window.__TOMORI_FX || 'full';

// 横を歩く黒ラブ（右向き）。v1.52c：原画と同じ筆で、全部描き直し。
// 歩くときは横顔（行く先を見る）。立ち止まって振り向くと、原画と同じ正面の顔になる（look）。なでると目を細める（pet）。
// 首は体と一続きの輪郭で描き、頭と垂れ耳でつなぎ目を隠す。脚は2節（肩・ひじ／股・飛節）で、歩くと手首と足首が返る。
const LINE2 = '#8B9887', FILL2 = '#333332', FAR = '#3B3B39', KINARI = '#F6F1E7';
// レンはリツより胴が短く、鼻先も短い：同じ下絵を、座標ごとに少し縮めて使う
const warp = kind => kind === 'ren'
  ? (x, y) => [x < 150 ? 150 - (150 - x) * 0.88 : x > 204 ? 204 + (x - 204) * 0.78 : x, y < 120 ? y + (120 - y) * 0.04 : y]
  : (x, y) => [x, y];
const W = (d, f) => d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, a, b) => f(+a, +b).map(v => Math.round(v * 10) / 10).join(' '));
export function dogSVG(kind) {
  const id = 'd' + Math.random().toString(36).slice(2, 7);
  const f = warp(kind), w = d => W(d, f), o = (x, y) => f(x, y).map(v => Math.round(v * 10) / 10 + 'px').join(' ');
  const ln = (wd = 3) => `fill="none" stroke="${LINE2}" stroke-width="${(wd * 0.86).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`;
  const fl = (c = FILL2) => `fill="${c}"`;
  // 脚：上の節（肩／股から）と下の節（手首／飛節から先）。塗りは閉じ、線は開いて描く（原画の線のように、つなぎ目は描かない）
  const front = (dx, cls, c) => {
    const p = s => w(s.replace(/X(-?\d+)/g, (_, n) => +n + dx));
    return `<g class="leg ${cls}" style="transform-origin:${o(172 + dx, 88)}">
      <g class="shin" style="transform-origin:${o(171 + dx, 134)}">
        <path ${fl(c)} d="${p('MX164 128 LX165 150 CX163 156 X166 161 X174 161 LX186 161 CX192 161 X193 155 X188 152 CX184 150 X180 149 X178 146 LX178 128 Z')}"/>
        <path ${ln(2.8)} d="${p('MX178 138 LX178 146 CX181 149 X187 150 X190 154 CX192 159 X189 161 X183 161 LX172 161 CX166 161 X163 157 X165 150 LX164 140')}"/>
        <path ${ln(1.8)} d="${p('MX182 157 LX182.6 160.6')}" opacity=".8"/>
      </g>
      <path ${fl(c)} d="${p('MX161 82 CX159 100 X162 118 X163 137 LX179 137 CX181 118 X185 100 X185 82 Z')}"/>
      <path ${ln(2.8)} d="${p('MX184.6 96 CX184 110 X180 122 X178.6 136 MX162.2 110 CX162.4 120 X163.4 128 X163.6 136')}"/>
    </g>`;
  };
  const hind = (dx, cls, c) => {
    const p = s => w(s.replace(/X(-?\d+)/g, (_, n) => +n + dx));
    return `<g class="leg ${cls}" style="transform-origin:${o(84 + dx, 90)}">
      <g class="shin" style="transform-origin:${o(77 + dx, 141)}">
        <path ${fl(c)} d="${p('MX70 136 LX71 152 CX69 157 X72 161 X80 161 LX90 161 CX96 161 X96 155 X92 153 CX88 151 X85 149 X84 146 LX84 136 Z')}"/>
        <path ${ln(2.8)} d="${p('MX84 140 LX84 146 CX86 149 X92 151 X94.5 154 CX97 159 X94 161 X88 161 LX78 161 CX72 161 X69 157 X71 152 LX70.4 142')}"/>
        <path ${ln(1.8)} d="${p('MX88 157 LX88.6 160.6')}" opacity=".8"/>
      </g>
      <path ${fl(c)} d="${p('MX62 84 CX58 100 X62 116 X68 126 CX71 132 X71 138 X70 144 LX85 144 CX85 136 X89 130 X95 124 CX104 116 X106 100 X100 84 Z')}"/>
      <path ${ln(2.8)} d="${p('MX101 92 CX105 104 X103 116 X96 123 CX90 129 X85.5 134 X84.6 142 MX63 104 CX63 114 X66 122 X69 128 CX71 134 X71 138 X70.4 142')}"/>
    </g>`;
  };
  const ren = kind === 'ren';
  // v1.52d 振り向いた顔は「4分の3」：頭ごとこちらへ回り、鼻先はまだ少し行く先を向く。
  // 目は白目も眉もない、小さな黒い粒（光がひとつ）。かわいさは、頭のかしげ・耳・鼻先の短さ・少しあいた口で出す。
  // 近い側の耳は原画どおり頭の角から垂れ、遠い側の耳はほおの向こうに少しだけ見える。レンは遠い耳が裏返っている。
  const eyesShut = ren
    ? `<path ${ln(2.6)} d="M174.6 40 C176.4 43.8 181.6 44 183.6 40.2 M197.4 40.2 C199 43.4 203 43.4 204.6 40"/>`
    : `<path ${ln(2.6)} d="M173.6 39.4 C175.6 43.6 181.4 43.8 183.6 39.6 M197.6 39.6 C199.4 43.2 203.6 43.2 205.4 39.4"/>`;
  const bead = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#121211" stroke="${LINE2}" stroke-width=".9" stroke-opacity=".6"/><circle cx="${x + r * .34}" cy="${y - r * .38}" r="${(r * .36).toFixed(2)}" fill="${KINARI}"/>`;
  const eyesUp = `<g class="eyes-up">${ren ? bead(179.4, 38.2, 4.1) + bead(201.2, 38.4, 3.5) : bead(178.8, 37.4, 4.1) + bead(201.6, 37.6, 3.5)}</g>`;
  const farEar = ren
    // レン：遠い耳が裏返って、頭の上にぴょこんとのる
    ? `<path ${fl()} d="M198 24 C200 14 207 6.6 215 6.4 C220 6.4 221.4 11 218 15.6 C214.6 20.4 209 24 203 26 Z"/><path ${ln(2.8)} d="M199.6 21 C202 13 208 6.8 215 6.4 C220 6.4 221.4 11 218 15.6 C215.4 19.4 211.4 22.4 207 24.6"/>`
    : `<path ${fl()} d="M206 24 C213 22.6 219 27 221 34 C222.4 39 221.6 44 219.2 47 C217 49.6 214.6 47 214 43 Z"/><path ${ln(3)} d="M215.6 27 C218.4 29 220.4 31.6 221 34 C222.4 39 221.6 44 219.2 47 C217.8 48.6 216.4 48.6 215.4 47.4"/>`;
  const nearEar = ren
    ? ['M174 23 C165.6 20.6 157 27 154.6 37.6 C152.8 46 154.6 54.6 159.6 59.4 C163.6 62.6 167.4 58 168.6 51.6 C169.6 44 170.4 37 171.4 30 Z', 'M174 23 C165.6 20.6 157 27 154.6 37.6 C152.8 46 154.6 54.6 159.6 59.4 C163.6 62.6 167.4 58 168.6 51.6 C169.2 46 169.8 41 170.4 36']
    : ['M174 21 C165 18.6 156 25.6 153.4 37 C151.6 46 153.6 57 159.2 62.6 C163.4 66 167.4 61 168.6 54 C169.6 46 170.4 37 171.4 29 Z', 'M174 21 C165 18.6 156 25.6 153.4 37 C151.6 46 153.6 57 159.2 62.6 C163.4 66 167.4 61 168.6 54 C169.4 47 170 41 170.6 35'];
  const tongue = (x, y) => `<path class="tongue" fill="#D9A3A0" stroke="${LINE2}" stroke-width="1.6" stroke-linejoin="round" d="M${x - 3.2} ${y} C${x - 3.4} ${y + 4.4} ${x - 1.4} ${y + 6.4} ${x + .4} ${y + 6.2} C${x + 2.4} ${y + 6} ${x + 3.6} ${y + 4} ${x + 3.2} ${y - .2} Z"/>`;
  const frontFace = ren
    ? `${farEar}
       <path ${fl()} d="M164.6 50 C163 32 173.6 20.4 189.6 20.4 C204 20.4 212.6 29 213.6 39.6 C217.6 43 220.4 47.4 219.6 53.4 C218.6 63 210.4 71.6 194.6 71.8 C178.6 72 166 63 164.6 50 Z"/>
       <path ${ln(3)} d="M168.6 31 C172.6 23.6 180.6 20.4 189.6 20.4 C200 20.4 208 25 211.6 33.4 C212.6 36 213.2 38 213.6 39.6 C217.6 43 220.4 47.4 219.6 53.4 C218.8 60 214.6 66 207.4 69.4" stroke-dasharray="58 4 200"/>
       <path ${fl()} d="${nearEar[0]}"/><path ${ln(3)} d="${nearEar[1]}"/>
       <path ${ln(2.6)} d="M169 53 C169.4 60.6 172.6 66 177.6 69.2"/>
       <g class="eyes-shut">${eyesShut}</g>${eyesUp}
       <path fill="${NOSE}" stroke="${LINE2}" stroke-width="2" stroke-linejoin="round" d="M200.4 47.4 C202.8 46.2 207.4 46.4 209.4 47.8 C210.4 49 208.2 53 204.8 54.8 C201.4 52.8 199.4 48.6 200.4 47.4 Z"/>
       <g class="mouth"><path ${ln(2.6)} d="M193 59.2 C196.6 59.4 201.6 58 204.8 55 C206.6 58.4 210.4 60 214 59 C215.4 58.4 216.4 57.2 216.8 56"/></g>
       <g class="mouth-o">${tongue(205, 59.6)}<path ${ln(2.6)} d="M193.6 58.4 C197.4 59.4 202 58.2 204.8 55 C206.8 58.8 211 60.6 215 59.2"/></g>`
    : `${farEar}
       <path ${fl()} d="M165.4 52 C163 33 173.4 17.6 190.4 17.6 C205 17.6 214 27.6 214.6 39.4 C219 43.4 222.4 48.4 221.6 55 C220.6 65 212 73.6 196 74 C180 74.4 167.4 65.6 165.4 52 Z"/>
       <path ${ln(3)} d="M169.6 28.6 C173.6 20.8 181.4 17.6 190.4 17.6 C199.6 17.6 207 21.4 211.4 29.4 C213.2 33 214.2 36 214.6 39.4 C219 43.4 222.4 48.4 221.6 55 C220.8 62.6 216 68.6 208.6 71.6" stroke-dasharray="40 5 200"/>
       <path ${fl()} d="${nearEar[0]}"/><path ${ln(3)} d="${nearEar[1]}"/>
       <path ${ln(2.6)} d="M170.4 56 C171 64 173.4 70 177.4 73"/>
       <g class="eyes-shut">${eyesShut}</g>${eyesUp}
       <path fill="${NOSE}" stroke="${LINE2}" stroke-width="2" stroke-linejoin="round" d="M200.4 47.2 C203 45.8 208 45.8 210.2 47.4 C211.2 48.6 209 53 205.2 55.2 C201.4 53 199.2 48.6 200.4 47.2 Z"/>
       <g class="mouth"><path ${ln(2.6)} d="M191.6 56.6 C191.8 60.2 193.4 62.8 196.8 62.8 C200.6 62.8 203.4 59.4 205.2 56.8 C206.6 59.6 208.8 62.4 211.8 62.4 C214.6 62.4 215.8 60 215.8 57 M201.6 67.4 C203.2 68.2 205.4 68.2 207 67.4"/></g>
       <g class="mouth-o">${tongue(205.2, 62.2)}<path ${ln(2.6)} d="M191.6 56.6 C191.8 60.2 193.4 62.8 196.8 62.8 C200.6 62.8 203.4 59.4 205.2 56.8 C206.6 59.6 208.8 62.4 211.8 62.4 C214.6 62.4 215.8 60 215.8 57"/></g>`;
  // 横顔（右向き）。原画の線で、額・ストップ・マズル・明るい鼻・笑った口・閉じた目・垂れ耳
  const sideHead = `
      <path ${fl()} d="${w('M166 46 C163 31 175 22 189 22 C198 22 204 26 207 32 C211 35 218 35 225 35.4 C230 35.6 232.4 39 232 44 C231.6 50 228 55 221 56.6 C214 58 207 62 196 65 C184 67 168 60 166 46 Z')}"/>
      <path ${ln(3)} d="${w('M168 34 C172 26 180 22 189 22 C198 22 204 26 207 32 C211 35 218 35 225 35.4 C230 35.6 232.4 39 232 44 C231.6 50 228 55 221 56.6 C214 58 207 62 196 65 C191 66 186 66 182 65.4')}" stroke-dasharray="70 4.5 200"/>
      <path fill="#B9B4A9" stroke="${LINE2}" stroke-width="2" stroke-linejoin="round" d="${w('M223.6 35.6 C228.6 34.2 233.4 36.6 232.8 41.8 C229.6 43.6 225 42.4 223.6 38.8 Z')}"/>
      <path ${ln(2.6)} d="${w('M231.4 47.6 C228 51.6 221.6 52.6 215.6 51 C213.2 53.4 210 53.8 207.6 52.6')}"/>
      <path ${ln(2.6)} d="${w('M195.2 35.8 C197 39.4 201.6 39.6 203.4 36.4')}"/>
      <path ${fl()} d="${w('M176 27 C186 23 193.6 30 193 43 C192.4 56 188 68 180 70.6 C172 72.6 167.6 64 168.6 52 C169.4 41 171 30 176 27 Z')}"/>
      <path ${ln(3)} d="${w('M174.4 28.4 C185 23 193.6 30 193 43 C192.4 56 188 68 180 70.6 C172 72.6 167.6 64 168.6 52 C169 46 169.6 40 170.8 35')}"/>`;
  return `<svg class="dw-svg" viewBox="0 -8 252 174" aria-hidden="true">
    <defs><filter id="${id}" x="-4%" y="-6%" width="108%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${ren ? 5 : 9}" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.11 -0.03" result="w"/>
      <feComposite in="w" in2="SourceAlpha" operator="in" result="wm"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="1" seed="${ren ? 2 : 4}" result="d"/>
      <feDisplacementMap in="SourceGraphic" in2="d" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="wob"/>
      <feMerge><feMergeNode in="wob"/><feMergeNode in="wm"/></feMerge></filter></defs>
    <g filter="url(#${id})">
    <g class="body">
    ${hind(12, 'b1', FAR)}${front(-14, 'f1', FAR)}
    <g class="tail" style="transform-origin:${o(64, 82)}">
      <path ${fl()} d="${w('M68 74 C54 72 41 78 31 90 C27 95 30 100 35 97 C43 89 53 86 66 88 Z')}"/>
      <path ${ln(2.8)} d="${w('M62 73.6 C51 73.6 40 79 31 90 C27 95 30 100 35 97 C43 89 52 86 61 86.4')}"/>
    </g>
    <path ${fl()} d="${w('M150 62 C130 62 104 68 84 68 C68 68 59 77 59 90 C59 102 65 110 77 111 C89 112 99 106 111 108 C129 112 146 122 165 122 C181 122 191 114 193 102 C195 90 199 79 203 67 L198 50 L170 36 C165 48 158 58 150 62 Z')}"/>
    <path ${ln(3)} d="${w('M167 44 C163 52 157 58 150 62 C130 62 104 68 84 68 C68 68 59 77 59 90 C59 102 65 110 77 111 C89 112 99 106 111 108 C129 112 146 122 165 122 C181 122 191 114 193 102 C195 90 198.6 80 201.6 71')}" stroke-dasharray="64 5 110 4 300"/>
    <path ${ln(2.4)} d="${w('M120 70 C116 78 116 86 119 92')}" opacity=".55"/>
    ${hind(0, 'b2')}${front(0, 'f2')}
    </g>
    <g class="head" style="transform-origin:${o(176, 70)}"><g transform="translate(${f(178, 70).join(' ')}) scale(${ren ? 1.3 : 1.26}) translate(-178 -70)">
      <g class="hs" style="transform-origin:${o(196, 46)}">${sideHead}</g>
      <g class="hf" style="transform-origin:188px 70px">${frontFace}${eyesUp}</g>
    </g></g>
    </g>
  </svg>`;
}

// v1.52d だだこね：あおむけ（右に頭、左にお尻）。おなかを見せ、前脚は胸でくるん、後ろ脚は宙をける。
// 頭は地面にあずけて、さかさまぎみにこちらを見る（耳は地面に広がる）。じたばたの線とほこりは、うすい緑の線で。
export function backSVG(kind) {
  const ren = kind === 'ren', id = 'b' + Math.random().toString(36).slice(2, 7);
  const f = warp(kind), w = d => W(d, f), o = (x, y) => f(x, y).map(v => Math.round(v * 10) / 10 + 'px').join(' ');
  const ln = (wd = 3) => `fill="none" stroke="${LINE2}" stroke-width="${(wd * 0.86).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`;
  const fl = (c = FILL2) => `fill="${c}"`;
  const P = (dx, dy) => s => w(s.replace(/X(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a, b) => (+a + dx) + ' ' + (+b + dy)));
  // 後ろ脚：股から膝へ上がり、すねは少し外へ、まるい足の裏が空を向く（かえる脚）
  const hind = (dx, dy, cls, c) => { const p = P(dx, dy); return `<g class="kick ${cls}" style="transform-origin:${o(90 + dx, 118 + dy)}">
      <g class="kshin" style="transform-origin:${o(92 + dx, 86 + dy)}">
        <path ${fl(c)} d="${p('MX85 90 CX85 80 X87 72 X89 66 CX86 62 X86 55 X91 52 CX96 49 X104 50 X106 55 CX108 60 X105 64 X101 65 CX100 72 X100 82 X100 90 Z')}"/>
        <path ${ln(2.8)} d="${p('MX85.4 86 CX85.6 78 X87 72 X89 66 CX86 62 X86 55 X91 52 CX96 49 X104 50 X106 55 CX108 60 X105 64 X101 65 CX100.4 70 X100 76 X100 82 MX94.6 51 LX95.4 54.4 MX100.4 51 LX100.6 54.6')}"/>
      </g>
      <path ${fl(c)} d="${p('MX76 124 CX72 108 X78 92 X88 84 CX94 80 X103 82 X104 90 CX105 100 X102 112 X101 126 Z')}"/>
      <path ${ln(2.8)} d="${p('MX76.4 114 CX76 104 X80 92 X88 84 CX94 80 X103 82 X104 90 CX104.6 96 X104 102 X103 108')}"/>
    </g>`; };
  // 前脚：肩から上へ、手首でくてっと折れて、まるい手が顔のほうへたれる
  const front = (dx, dy, cls, c) => { const p = P(dx, dy); return `<g class="kick ${cls}" style="transform-origin:${o(174 + dx, 118 + dy)}">
      <g class="kshin" style="transform-origin:${o(178 + dx, 92 + dy)}">
        <path ${fl(c)} d="${p('MX171 96 CX170 88 X171 80 X173 74 LX184 74 CX185 82 X186 90 X186 96 Z')}"/>
        <path ${fl(c)} d="${p('MX171 74 CX170 66 X177 61 X184 63 CX191 65 X195 71 X193 77 CX191 82 X185 82 X182 79 CX179 77 X172 79 X171 74 Z')}"/>
        <path ${ln(2.8)} d="${p('MX170.8 90 CX170.6 84 X171.4 78 X172.4 75 CX169.6 68 X176 61 X184 63 CX191 65 X195 71 X193 77 CX191 82 X185 82 X182 79 MX185.8 92 CX185.8 88 X185.4 84 X185 81 MX189.6 77.6 LX187.4 76.2')}"/>
      </g>
      <path ${fl(c)} d="${p('MX163 124 CX161 112 X165 102 X171 95 CX175 90 X186 91 X187 97 CX188 106 X187 114 X187 126 Z')}"/>
      <path ${ln(2.8)} d="${p('MX163.4 116 CX163 107 X166 100 X171 95 CX175 90.4 X186 91 X187 97 CX187.6 102 X187.4 107 X187.2 112')}"/>
    </g>`; };
  // 顔：体はあおむけでも、顔はこちらを向く（絵本のうそ）。原画の正面の顔を少しかしげ、耳は地面へ垂れる。
  // じたばた中は「><」の目と、へのじの口から舌先がちょろり（ぶー）。なでると原画の閉じた目と W の口に戻る。
  const EAR = ren
    ? ['M173 23 C164.6 20.6 156 27 153.6 37.6 C151.8 46 153.6 54.6 158.6 59.4 C162.6 62.6 166.4 58 167.6 51.6 C168.6 44 169.4 37 170.4 30 Z', 'M173 23 C164.6 20.6 156 27 153.6 37.6 C151.8 46 153.6 54.6 158.6 59.4 C162.6 62.6 166.4 58 167.6 51.6 C168.2 46 168.8 41 169.4 36']
    : ['M173 21 C164 18.6 155 25.6 152.4 37 C150.6 46 152.6 57 158.2 62.6 C162.4 66 166.4 61 167.6 54 C168.6 46 169.4 37 170.4 29 Z', 'M173 21 C164 18.6 155 25.6 152.4 37 C150.6 46 152.6 57 158.2 62.6 C162.4 66 166.4 61 167.6 54 C168.4 47 169 41 169.6 35'];
  const mir = d => W(d, (x, y) => [376 - x, y]);
  const head = ren
    ? 'M163 50 C161 32 172 19 188 19 C204 19 215 32 213 50 C212 62 204 72 188 72 C172 72 164 62 163 50 Z'
    : 'M164 52 C162 33 172 17 188 17 C204 17 214 33 212 52 C211 63 204 74 188 74 C172 74 165 63 164 52 Z';
  const top = ren ? 'M168 30 C172 22 180 19 188 19 C197 19 205 23 209 30' : 'M169 28 C173 20 180 17 188 17 C196 17 203 20 207 28';
  const cheek = ren ? 'M168 52 C168 60 171 66 176 69 M208 50 C208 59 205 65 200 69' : 'M169 56 C169.6 64 172 70 176 73 M207 56 C206.4 64 204 70 200 73';
  const hx = ren ? 198 : 208, hy = ren ? 120 : 116, hs = ren ? 1.16 : 1.18, rot = ren ? 16 : 18;
  const face = `<g class="bhead" style="transform-origin:${hx}px ${hy + 30}px"><g transform="translate(${hx} ${hy}) rotate(${rot}) scale(${hs}) translate(-188 -46)">
      <path ${fl()} d="${head}"/><path ${ln(3)} d="${top}" stroke-dasharray="34 5 60"/>
      <path ${fl()} d="${EAR[0]}"/><path ${ln(3)} d="${EAR[1]}"/><path ${fl()} d="${mir(EAR[0])}"/><path ${ln(3)} d="${mir(EAR[1])}"/>
      <path ${ln(2.6)} d="${cheek}"/>
      <g class="bt-mad">
        <path ${ln(2.6)} d="M173.4 36.2 L182.4 40.4 L173.4 44.6 M202.6 36.2 L193.6 40.4 L202.6 44.6"/>
        <path fill="#D9A3A0" stroke="${LINE2}" stroke-width="1.6" stroke-linejoin="round" d="M185.2 60 C185 64.4 186.6 66.6 188.6 66.6 C190.6 66.6 192 64.4 191.6 59.8 Z"/>
        <path ${ln(2.6)} d="M178.8 62.4 C181.6 59.4 185 57.8 188 57.4 C191 57.8 194.4 59.4 197.2 62.4"/>
      </g>
      <g class="bt-happy"><path ${ln(2.6)} d="M172.6 39.4 C174.6 43.6 180.6 43.8 183 39.6 M193 39.6 C195.4 43.8 201.4 43.6 203.4 39.4"/>
        <path fill="#D9A3A0" stroke="${LINE2}" stroke-width="1.6" stroke-linejoin="round" d="M185 62.4 C185 66.4 186.6 68.4 188.4 68.4 C190.4 68.4 191.6 66.2 191.2 62.2 C189.2 63.4 187 63.4 185 62.4 Z"/>
        <path ${ln(2.6)} d="M175.4 56.4 C175.6 60 177 62.6 180.4 62.6 C184 62.6 186.4 59.4 188 56.8 C189.6 59.4 192 62.6 195.6 62.6 C199 62.6 200.4 60 200.6 56.4"/></g>
      <path fill="${NOSE}" stroke="${LINE2}" stroke-width="2" stroke-linejoin="round" d="M183.2 47.4 C185.6 46 190.4 46 192.8 47.4 C194 48.4 192 53 188 55.2 C184 53 182 48.4 183.2 47.4 Z"/>
    </g></g>`;
  return `<svg class="dw-back" viewBox="0 -8 252 174" aria-hidden="true">
    <defs><filter id="${id}" x="-4%" y="-6%" width="108%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${ren ? 5 : 9}" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.11 -0.03" result="w"/>
      <feComposite in="w" in2="SourceAlpha" operator="in" result="wm"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="1" seed="${ren ? 2 : 4}" result="d"/>
      <feDisplacementMap in="SourceGraphic" in2="d" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="wob"/>
      <feMerge><feMergeNode in="wob"/><feMergeNode in="wm"/></feMerge></filter></defs>
    <g class="puff" ${ln(2)}>
      <path class="p1" d="M${f(52, 0)[0]} 156 c-6 0 -9 -6 -4 -9 c1 -5 9 -5 10 0 c4 1 3 8 -2 8" fill="${KINARI}"/>
      <path class="p2" d="M${f(214, 0)[0] + 18} 157 c-5 0 -8 -5 -3 -8 c1 -4 8 -4 9 0 c4 1 3 7 -2 7" fill="${KINARI}"/>
    </g>
    <g class="roll" style="transform-origin:${o(128, 160)}"><g filter="url(#${id})">
      ${hind(16, -4, 'k1', FAR)}${front(-30, -2, 'k2', FAR)}
      <g class="btail" style="transform-origin:${o(68, 146)}">
        <path ${fl()} d="${w('M70 146 C58 150 46 152 34 148 C29 146 30 140 35 141 C45 143 56 141 68 137 Z')}"/>
        <path ${ln(2.8)} d="${w('M64 148.6 C54 151.4 44 151.6 34 148 C29 146 30 140 35 141 C45 143 55 141 64 138.4')}"/>
      </g>
      <path ${fl()} d="${w('M66 146 C58 130 64 112 80 104 C98 95 124 93 146 97 C166 101 182 108 190 122 C196 134 194 148 182 155 C164 162 104 162 84 158 C74 156 69 152 66 146 Z')}"/>
      <path ${ln(3)} d="${w('M186 150 C180 156 170 159 150 160 C124 161 100 161 84 158 C74 156 69 152 66 146 C58 130 64 112 80 104 C98 95 124 93 146 97 C166 101 182 108 190 122')}" stroke-dasharray="150 5 70 4 300"/>
      <path ${ln(2.2)} d="${w('M112 106 C124 111 140 112 154 108')}" opacity=".5"/>
      ${hind(0, 0, 'k3')}${front(-17, 0, 'k4')}
      ${face}
    </g>
    <g class="jt" ${ln(2)}>
      <path d="${w('M80 44 L76 36 M92 40 L92 31 M104 44 L108 36')}"/>
      <path d="${w('M150 58 L144 51 M162 54 L162 45')}"/>
    </g></g>
  </svg>`;
}

function make(cls, label) {
  const d = document.createElement('div');
  d.className = 'dw ' + cls;
  d.setAttribute('aria-label', label);
  d.innerHTML = dogSVG(cls) + '<i class="dw-heart" aria-hidden="true">♥</i>';
  return d;
}

// なでる：歩いている犬を押すと、立ち止まって目を細める。
// 5回目ごと：しっぽが止まらなくなり、♥が3つふわっと上がる。10回目ごと：その場でころんと、うれしそうにお腹を見せる（v1.57）
let pets = 0;
function hearts(d) {
  for (let i = 0; i < 3; i++) { const h = document.createElement('i'); h.className = 'dw-heart3'; h.setAttribute('aria-hidden', 'true'); h.textContent = '♥'; h.style.setProperty('--dx', `${(i - 1) * 16}px`); h.style.animationDelay = `${i * 0.16}s`; d.append(h); setTimeout(() => h.remove(), 1900); }
}
function pettable(d, anims) {
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (d.classList.contains('pet')) return;
    anims.forEach(a => a.pause());
    const was = d.className;
    d.classList.add('look', 'pet'); feel('pet');
    pets++;
    const big = pets % 10 === 0, mid = !big && pets % 5 === 0;
    if (big) {
      if (!d.querySelector('.dw-back')) d.insertAdjacentHTML('afterbegin', backSVG(d.classList.contains('ren') ? 'ren' : 'ritsu'));
      d.classList.add('tt', 'flop', 'joy'); hearts(d);
      setTimeout(() => { d.classList.remove('flop', 'joy'); d.classList.add('unflop'); }, 2600);
      setTimeout(() => { d.className = was; anims.forEach(a => a.play()); }, 3050);
      return;
    }
    if (mid) { d.classList.add('wagwag'); hearts(d); }
    setTimeout(() => { d.className = was; anims.forEach(a => a.play()); }, mid ? 2000 : 1300);
  });
}

function busy() {
  return document.querySelector('dialog[open], .sheet.open, .sheet-wrap, .dog-walk, .dog-peek, .carry')
    || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.visibilityState !== 'visible';
}

// 横切る：レンが先を歩き、リツがあとから。リツが途中で立ち止まって、上目づかいで振り向いてから、また歩いていく。
export function walkBy({ message = '', force = false } = {}) {
  if (fx() === 'off') return false;
  if (calm() || fx() === 'quiet') { if (message) { happyPop(message); return true; } return false; }
  if (!force && busy()) return false;
  document.querySelectorAll('.dog-walk').forEach(x => x.remove());
  const w = document.createElement('div');
  w.className = 'dog-walk';
  w.setAttribute('role', 'status');
  const ren = make('ren', 'レン'), ritsu = make('ritsu', 'リツ');
  w.append(ren, ritsu);
  if (message) { const p = document.createElement('p'); p.className = 'dog-say walk-say'; p.textContent = message; w.append(p); }
  document.body.appendChild(w);
  const W = innerWidth, T = message ? 9000 : 7600;
  const stop = Math.min(W * 0.42, W - 240);
  const a1 = ren.animate([{ transform: 'translateX(-130px)' }, { transform: `translateX(${stop + 120}px)`, offset: 0.36 }, { transform: `translateX(${stop + 120}px)`, offset: 0.58 }, { transform: `translateX(${W + 40}px)` }], { duration: T, easing: 'linear', fill: 'both' });
  const a2 = ritsu.animate([{ transform: 'translateX(-260px)' }, { transform: `translateX(${stop}px)`, offset: 0.36 }, { transform: `translateX(${stop}px)`, offset: 0.62 }, { transform: `translateX(${W + 20}px)` }], { duration: T, easing: 'linear', fill: 'both' });
  const anims = [a1, a2];
  pettable(ren, anims); pettable(ritsu, anims);
  const at = (f, fn) => setTimeout(fn, T * f);
  at(0.36, () => { ren.classList.add('wait'); ritsu.classList.add('wait'); });
  at(0.39, () => { ritsu.classList.add('look'); w.querySelector('.walk-say')?.classList.add('on'); });   // 振り向いて、見上げる
  at(0.47, () => ren.classList.add('look'));                                       // レンもつられて振り向く
  at(0.56, () => { ren.classList.remove('look', 'wait'); });
  at(0.60, () => { ritsu.classList.remove('look', 'wait'); w.querySelector('.walk-say')?.classList.remove('on'); });
  a2.finished.then(() => w.remove()).catch(() => w.remove());
  setTimeout(() => w.remove(), T + 4000);
  return true;
}

// ひょこっ：大事なボタンを押し終えたとき、画面の下から顔だけ出して、しっぽならぬ耳がぴょこ。言葉は短く。
export function happyPop(message = '') {
  if (fx() === 'off') return;
  document.querySelectorAll('.dog-pop').forEach(x => x.remove());
  const d = document.createElement('div');
  d.className = 'dog-pop' + (calm() ? ' still' : '');
  d.setAttribute('role', 'status');
  // v1.59：レンとリツ、2匹で顔を出す（レンが少しおくれて、となりから）
  d.innerHTML = `${message ? `<p class="dog-say"></p>` : ''}<div class="dw ritsu look">${dogSVG('ritsu').replace('viewBox="0 -8 252 174"', 'viewBox="133 -9 110 84"')}<i class="dw-heart" aria-hidden="true">♥</i></div><div class="dw ren look pop2">${dogSVG('ren').replace('viewBox="0 -8 252 174"', 'viewBox="131 -5 105 82"')}<i class="dw-heart" aria-hidden="true">♥</i></div>`;
  if (message) d.querySelector('.dog-say').textContent = message;
  document.body.appendChild(d);
  requestAnimationFrame(() => d.classList.add('show'));
  setTimeout(() => d.querySelector('.dw.ritsu')?.classList.add('pet'), 700);
  setTimeout(() => d.querySelector('.dw.ren')?.classList.add('pet'), 1050);
  setTimeout(() => d.classList.remove('show'), message ? 3600 : 2200);
  setTimeout(() => d.remove(), message ? 4400 : 3000);
}

// ちょいちょい：画面が変わったとき、ときどき横切る。1日3回まで・前から15分あける・久しぶりに開いた日は最初に一度。
// だだこね：1匹がとことこ来て、ころんとあおむけになり、じたばた（約3秒）。起き上がって、ぶるぶるっとして、去っていく。
// じたばたの最中になでると、ぴたっと止まって目を細める（♥）。
export function tantrum({ message = '', force = false } = {}) {
  if (fx() === 'off') return false;
  if (calm() || fx() === 'quiet') { if (message) { happyPop(message); return true; } return false; }
  if (!force && busy()) return false;
  document.querySelectorAll('.dog-walk').forEach(x => x.remove());
  const kind = Math.random() < 0.5 ? 'ren' : 'ritsu';
  const w = document.createElement('div');
  w.className = 'dog-walk dog-tantrum';
  w.setAttribute('role', 'status');
  const d = make(kind, kind === 'ren' ? 'レン' : 'リツ');
  d.classList.add('tt');
  d.insertAdjacentHTML('afterbegin', backSVG(kind));
  // v1.59：もう1匹もついてきて、となりで「またやってる」と見守る（なでられる）
  const pk = kind === 'ren' ? 'ritsu' : 'ren', pal = make(pk, pk === 'ren' ? 'レン' : 'リツ');
  w.append(pal, d);
  if (message) { const p = document.createElement('p'); p.className = 'dog-say walk-say'; p.textContent = message; w.append(p); }
  document.body.appendChild(w);
  const Wd = innerWidth, stop = Math.max(10, Math.min(Wd * 0.5 - 60, Wd - 200));
  const walkIn = 1900, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const mv = d.animate([{ transform: 'translateX(-150px)' }, { transform: `translateX(${stop}px)` }], { duration: walkIn, easing: 'cubic-bezier(.3,.4,.5,1)', fill: 'forwards' });
  const pStop = Math.max(-40, stop - 150);
  const pm = pal.animate([{ transform: 'translateX(-300px)' }, { transform: `translateX(${pStop}px)` }], { duration: walkIn + 500, easing: 'cubic-bezier(.3,.4,.5,1)', fill: 'forwards' });
  pm.finished.then(() => { pal.classList.add('wait'); later(300, () => pal.classList.add('look')); }).catch(() => {});
  pal.addEventListener('pointerdown', e => { e.preventDefault(); if (pal.classList.contains('pet')) return; pets++; pal.classList.add('look', 'pet'); feel('pet'); if (pets % 5 === 0) hearts(pal); later(1300, () => pal.classList.remove('pet')); });
  let phase = 'in';
  const leave = () => {
    phase = 'out';
    d.classList.remove('wait', 'look', 'pet', 'shake');
    pal.classList.remove('wait', 'look', 'pet');
    pal.animate([{ transform: `translateX(${pStop}px)` }, { transform: `translateX(${Wd + 40}px)` }], { duration: Math.max(1700, (Wd - pStop) * 4.4), delay: 250, easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
    const run = d.animate([{ transform: `translateX(${stop}px)` }, { transform: `translateX(${Wd + 40}px)` }], { duration: Math.max(1500, (Wd - stop) * 4.2), easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
    run.finished.then(() => w.remove()).catch(() => w.remove());
  };
  const getUp = () => {
    if (phase !== 'flop') return;
    phase = 'up';
    d.classList.remove('flop', 'wiggle', 'pet');
    d.classList.add('wait', 'unflop');
    later(420, () => { d.classList.remove('unflop'); d.classList.add('shake'); });
    later(1050, leave);
  };
  mv.finished.then(() => {   // 着いたら、ころん（とちゅうでなでられて止まっても、着いてから）
    if (phase !== 'in') return;
    phase = 'flop'; d.classList.add('wait', 'flop'); w.querySelector('.walk-say')?.classList.add('on');
    later(420, () => { if (phase === 'flop' && !d.classList.contains('pet')) d.classList.add('wiggle'); });
    later(420 + 2800, () => { if (!d.classList.contains('pet')) getUp(); });
  }).catch(() => {});
  d.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (d.classList.contains('pet')) return;
    pets++;
    if (phase === 'flop') {   // おなかをなでる：じたばたが止まって、目を細める
      d.classList.remove('wiggle'); d.classList.add('pet'); feel('pet');
      later(1500, () => { d.classList.remove('pet'); getUp(); });
    } else if (phase === 'in' || phase === 'out') {
      const a = d.getAnimations().filter(x => x.effect?.target === d);
      a.forEach(x => x.pause());
      d.classList.add('look', 'pet'); feel('pet');
      later(1300, () => { d.classList.remove('look', 'pet'); a.forEach(x => x.play()); });
    }
  });
  setTimeout(() => { timers.forEach(clearTimeout); w.remove(); }, 14000);
  return true;
}

export function maybeWander() {
  if (calm() || fx() !== 'full') return;
  const today = new Date().toDateString();
  let st = {}; try { st = JSON.parse(localStorage.getItem('tomoriWalk') || '{}'); } catch {}
  if (st.day !== today) st = { day: today, n: 0, at: 0, last: st.at || 0 };
  const now = Date.now();
  const longAway = st.n === 0 && st.last && now - st.last > 2 * 86400000; // 2日ぶり以上
  if (st.n >= 3 || now - st.at < 15 * 60000) return;
  if (!longAway && Math.random() > 0.22) return;
  setTimeout(() => { if (!/^#(desk|rooms|room\/growth)?$/.test(location.hash)) return; /* 1.4秒のあいだに論文・査読へ移ったら出ない */ if ((Math.random() < 0.25 ? tantrum : walkBy)()) { st.n++; st.at = Date.now(); localStorage.setItem('tomoriWalk', JSON.stringify(st)); } }, 1400);
}
