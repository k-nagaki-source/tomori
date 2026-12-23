// 絵文字を、一筆書きの線のアイコンに置きかえる（端末や機種で絵柄が変わらないように・生成りと緑の落ち着きを守るため）
// 先生や学生が書いた文・AIの下書き・論文の本文には手をふれない（.md / .paper-text / .karte / 入力欄など）。
const P = {
  '🦉': '<path d="M6 9.5c0-3 2.7-5 6-5s6 2 6 5V14c0 3.5-2.7 6-6 6s-6-2.5-6-6z"/><path d="M6.5 5.5 8.5 8M17.5 5.5 15.5 8"/><circle cx="9.6" cy="10.8" r="1.5"/><circle cx="14.4" cy="10.8" r="1.5"/><path d="M11.3 13.6l.7 1 .7-1"/>',
  '✍': '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  '📅': '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
  '📲': '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/><path d="M12 7v6M9.5 10.5 12 13l2.5-2.5"/>',
  '🔁': '<path d="M5 11V9.5a3 3 0 0 1 3-3h11M16 3.5l3 3-3 3M19 13v1.5a3 3 0 0 1-3 3H5M8 20.5l-3-3 3-3"/>',
  '🎒': '<path d="M7 8h10a2 2 0 0 1 2 2v9.5H5V10a2 2 0 0 1 2-2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8M9 13h6"/>',
  '🎙': '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5"/>',
  '📋': '<rect x="5.5" y="5" width="13" height="15.5" rx="2"/><path d="M9 5V3.8h6V5M9 11h6M9 15h4"/>',
  '📖': '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/>',
  '🔔': '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  '🔑': '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M13.8 9.2l2 2"/>',
  '👀': '<path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>',
  '💡': '<path d="M9 17h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.4.3.5.8.5 1.3V17h6v-1.3c0-.5.2-1 .5-1.3A6 6 0 0 0 12 3.5z"/>',
  '🌱': '<path d="M12 21v-8"/><path d="M12 13c-.5-3-3-4.5-6-4.5.2 3 2.6 4.8 6 4.5z"/><path d="M12 15c.4-2.6 2.6-4 5.2-3.8-.3 2.6-2.4 4-5.2 3.8z"/>',
  '🚪': '<path d="M6 20.5v-16h10v16M4 20.5h16M13 12.5h.01"/>',
  '💌': '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M4 7l8 6 8-6"/>',
  '📌': '<path d="M9 4h6l-1 5 3 3H7l3-3zM12 12v8.5"/>',
  '🔧': '<path d="M15 4a5 5 0 0 0-4.6 6.9L4 17.3V20h2.7l6.4-6.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z"/>',
  '📚': '<path d="M5 4.5h3v15H5zM10 4.5h3v15h-3zM15.4 5.3l2.9-.8 3.2 14.5-2.9.7z"/>',
  '📈': '<path d="M4 4v16h16M7 15l4-4 3 3 5-6"/>',
  '📒': '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5v17M12 8h4M12 11.5h4"/>',
  '📄': '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>',
  '📝': '<path d="M5 4h9l3 3v4M5 4v16h7"/><path d="M8 9h6M8 12.5h4M14 20l.6-2.6 4.8-4.8 2 2-4.8 4.8z"/>',
  '🔎': '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  '🔢': '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
  '🔗': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  '🔒': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  '🧩': '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M11 6.5h9M11 12.5h9M11 18.5h9"/>',
  '💬': '<path d="M4 5.5h16v10H10l-4 4v-4H4z"/>',
  '🌐': '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  '📏': '<path d="M3.5 16.5l13-13 4 4-13 13z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  '🤝': '<path d="M3 11l4-4 4 2 3-2 4 1 3 3M7 13l3.5 3.5a2 2 0 0 0 2.8 0L18 12"/>',
  '🗺': '<path d="M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  '🕯': '<path d="M9 10h6v10.5H9zM12 10V7.5"/><path d="M12 3c1.5 1.4 1.5 3 0 4-1.5-1-1.5-2.6 0-4z"/>',
  '🕸': '<circle cx="6" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="17.5" r="2"/><path d="M8 7l8-.8M7 8.8l4 7M17 7.8l-4 7.8"/>',
};
P['🛠'] = P['🔧']; P['📮'] = P['💌']; P['📬'] = P['💌'];
const RE = new RegExp(`(${Object.keys(P).join('|')})\\uFE0F?\\s?`, 'gu');
const SKIP = 'textarea,input,select,option,script,style,svg,code,pre,.md,.paper-text,.karte,.cmp-text,.cmp-asks span,[contenteditable],[data-noicon]';
export const iconSvg = e => `<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[e] || ''}</svg>`;
export function iconize(root) {
  if (!root || root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && root.closest(SKIP)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 ? (n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : (RE.test(n.data) ? (RE.lastIndex = 0, NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_SKIP) });
  const hits = []; while (w.nextNode()) hits.push(w.currentNode);
  for (const t of hits) {
    const span = document.createElement('span');
    span.innerHTML = t.data.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(RE, (m, e) => iconSvg(e) + (m.length > e.length + (m.includes('️') ? 1 : 0) ? ' ' : ''));
    t.replaceWith(...span.childNodes);
  }
}
// 画面が書きかわるたびに、新しく出たところだけ置きかえる
export function watchIcons(root = document.body) {
  iconize(root);
  let queue = new Set(), on = false;
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) queue.add(n.nodeType === 3 ? n.parentElement : n);
    if (on) return; on = true;
    queueMicrotask(() => { on = false; const q = [...queue]; queue = new Set(); for (const n of q) if (n?.isConnected) iconize(n); });
  }).observe(root, { childList: true, subtree: true });
}
