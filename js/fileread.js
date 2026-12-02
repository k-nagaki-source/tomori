// 論文ファイルを端末の中で文字にする（外へは送らない）
// 対応：.txt / .md / .docx（Word）。PDF・写真の文字起こしは第二弾（端末内で動く読み取りを試してから）

export async function readPaperFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.docx')) return docxText(await file.arrayBuffer());
  if (/\.(txt|md|csv)$/.test(name) || file.type.startsWith('text/')) return file.text();
  throw new Error('この形式はまだ読めません（いまは Word(.docx) とテキストに対応。PDF・写真は次の段階で対応予定）');
}

// .docx は zip。中の word/document.xml を取り出して文字だけにする
async function docxText(buf) {
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Wordファイルとして読めませんでした');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const fname = dec.decode(new Uint8Array(buf, p + 46, nlen));
    if (fname === 'word/document.xml') {
      const lnlen = dv.getUint16(local + 26, true), lxlen = dv.getUint16(local + 28, true);
      const data = new Uint8Array(buf, local + 30 + lnlen + lxlen, csize);
      const xml = method === 0 ? dec.decode(data) : await inflate(data);
      return xmlToText(xml);
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('Wordファイルの本文が見つかりませんでした');
}

async function inflate(data) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Blob([data]).stream().pipeThrough(ds);
  return new Response(out).text();
}

function xmlToText(xml) {
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
