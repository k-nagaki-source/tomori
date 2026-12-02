// 名前の鍵帳（本名⇔仮名の対応表）を、合言葉で鍵をかけて控えに入れる・開ける。
// 鍵かけ・鍵あけは端末の中だけ（ブラウザ標準の Web Crypto）。合言葉はどこにも保存しない。
// 方式：合言葉 → PBKDF2（SHA-256・31万回）で鍵を作る → AES-GCM（256bit）で暗号化。

const ITER = 310000;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function keyFrom(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lockBook(book, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), enc.encode(JSON.stringify(book)));
  return { v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(data) };
}

// 合言葉がちがうときは null を返す
export async function unlockBook(locked, pass) {
  try {
    const key = await keyFrom(pass, unb64(locked.salt));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(locked.iv) }, key, unb64(locked.data));
    return JSON.parse(dec.decode(plain));
  } catch { return null; }
}

// 合言葉を聞く小さな窓。やめたら null。
export function askPass({ title, note, twice = false, okLabel = 'OK', skipLabel = '' }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'name-dialog';
    d.innerHTML = `<h3>🔑 ${title}</h3><p class="note">${note}</p>
      <label>合言葉<input type="password" id="p1" autocomplete="off"></label>
      ${twice ? '<label>もう一度<input type="password" id="p2" autocomplete="off"></label>' : ''}
      <p class="warn" id="perr" hidden></p>
      <div class="row end">
        <button type="button" class="ghost" data-a="no">やめる</button>
        ${skipLabel ? `<button type="button" data-a="skip">${skipLabel}</button>` : ''}
        <button type="button" class="primary" data-a="ok">${okLabel}</button>
      </div>`;
    document.body.appendChild(d); d.showModal();
    const err = m => { const e = d.querySelector('#perr'); e.textContent = m; e.hidden = false; };
    d.onclick = e => {
      const a = e.target.dataset?.a; if (!a) return;
      if (a === 'no') { d.close(); d.remove(); return resolve(null); }
      if (a === 'skip') { d.close(); d.remove(); return resolve(''); }
      const p1 = d.querySelector('#p1').value;
      if (p1.length < 6) return err('合言葉は6文字以上にしてください');
      if (twice && p1 !== d.querySelector('#p2').value) return err('2回の合言葉がちがいます');
      d.close(); d.remove(); resolve(p1);
    };
    d.addEventListener('cancel', () => { d.remove(); resolve(null); });
  });
}
