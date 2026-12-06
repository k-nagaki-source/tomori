// 写真から文字を読む（v1.65）：端末の中だけで読む（Tesseract.js・日本語）。画像も文字も、どこにも送らない。
// 読むための部品（約6MB）は、はじめて使うときだけ、このアプリの中から読み込む（外のサイトには取りに行かない）。
let worker = null, loading = null;
const BASE = new URL('../vendor/ocr/', import.meta.url).href;

async function getWorker(onStep) {
  if (worker) return worker;
  if (!loading) loading = (async () => {
    const mod = await import('../vendor/ocr/tesseract.esm.min.js');
    const T = mod.default || mod;
    worker = await T.createWorker('jpn', 1, { workerPath: BASE + 'worker.min.js', corePath: BASE, langPath: BASE, workerBlobURL: false, logger: m => loading.step?.(m) });
    await worker.setParameters({ preserve_interword_spaces: '1' });
    return worker;
  })();
  loading.step = onStep;
  try { return await loading; } catch (e) { loading = null; throw e; }
}

// 写真を読みやすく：長い辺を2000pxまでにして、白黒にし、濃さをそろえる
export async function prepImage(file, rects = []) {
  const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  const s = Math.min(1, 2000 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const d = ctx.getImageData(0, 0, cv.width, cv.height), a = d.data; let lo = 255, hi = 0;
  for (let i = 0; i < a.length; i += 4) { const g = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; a[i] = g; if (g < lo) lo = g; if (g > hi) hi = g; }
  const k = 255 / Math.max(40, hi - lo);
  for (let i = 0; i < a.length; i += 4) { const g = Math.max(0, Math.min(255, (a[i] - lo) * k)); a[i] = a[i + 1] = a[i + 2] = g; }
  ctx.putImageData(d, 0, 0);
  URL.revokeObjectURL(img.src);
  return cv;
}

// 日本語の字と字のあいだに入る、よけいな空白をとる
export function tidy(t) {
  const J = '[\\u3000-\\u30ff\\u3400-\\u9fff\\uff00-\\uffef、。「」（）・ー]';
  let x = String(t || '').replace(new RegExp(`(${J}) +(?=${J})`, 'g'), '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // 紙の折り返しでできた改行をつなぐ（文が「。」などで終わっていない行は、次の行と同じ段落）。見出しらしい短い行はつながない
  x = x.replace(/([^。．！？」』）):：\n])\n(?!\n)/g, (m, c, off, all) => { const ls = all.lastIndexOf('\n', off) + 1; return off - ls >= 20 ? c : c + '\n'; });
  x = x.replace(/([^。．！？」』）):：\n])\n\n(?=[ーっゃゅょ、。」）])/g, '$1');
  return x;
}

export async function readPages(files, { onStep } = {}) {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    onStep?.({ page: i + 1, of: files.length, status: 'prep' });
    const cv = await prepImage(files[i]);
    const w = await getWorker(m => onStep?.({ page: i + 1, of: files.length, status: m.status, progress: m.progress }));
    const r = await w.recognize(cv);
    out.push({ text: tidy(r.data.text), conf: Math.round(r.data.confidence || 0) });
  }
  return out;
}

export async function stopOcr() { if (worker) { await worker.terminate().catch(() => {}); worker = null; loading = null; } }
