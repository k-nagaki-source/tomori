// 声の入力と読み上げ。どちらも「端末の中だけで動くとき」だけ使う。
// Chrome の標準の音声入力は、そのままだと音声が外のサーバーへ送られる（MDN公式）。
// そのため processLocally（端末の中で聞き取る）が使える端末でだけ、マイクのボタンを出す。

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export async function voiceStatus() {
  if (!SR) return { ok: false, why: 'この端末・ブラウザには音声入力の仕組みがありません' };
  if (!('processLocally' in SR.prototype)) return { ok: false, why: 'この端末では「音声を外に送らずに聞き取る」機能が使えないため、音声入力はお休みしています' };
  if (typeof SR.available === 'function') {
    try {
      const st = await SR.available({ langs: ['ja-JP'], processLocally: true });
      if (st === 'available') return { ok: true };
      if (st === 'downloadable' || st === 'downloading') return { ok: false, canInstall: true, why: '日本語の聞き取りデータ（約60MB）を端末に入れると使えます' };
      return { ok: false, why: '日本語を端末の中で聞き取る準備ができていません' };
    } catch { /* 下へ */ }
  }
  return { ok: true, unsure: true };
}

export async function installVoice() {
  if (typeof SR?.install === 'function') return SR.install({ langs: ['ja-JP'], processLocally: true });
  return false;
}

// 声で入力して、textarea に足していく
export function listen(textarea, onState) {
  const r = new SR();
  r.lang = 'ja-JP';
  r.processLocally = true;      // 端末の中で聞き取る（外に送らない）
  r.interimResults = false;
  r.continuous = true;
  r.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) textarea.value += e.results[i][0].transcript + '\n';
    textarea.dispatchEvent(new Event('input'));
  };
  r.onerror = e => onState?.('error', e.error);
  r.onend = () => onState?.('end');
  r.start(); onState?.('start');
  return () => r.stop();
}

// 読み上げ：端末の中の声（localService）だけを使う
export function localVoices() {
  return speechSynthesis.getVoices().filter(v => v.lang.startsWith('ja') && v.localService);
}

export function speak(text, onEnd) {
  speechSynthesis.cancel();
  const vs = localVoices();
  if (!vs.length) { alert('この端末には、外に送らずに読み上げる日本語の声がありません。'); return false; }
  const u = new SpeechSynthesisUtterance(text.replace(/[#*>\-]/g, ''));
  u.voice = vs[0]; u.lang = 'ja-JP'; u.rate = 1.05;
  u.onend = onEnd;
  speechSynthesis.speak(u);
  return true;
}
export const stopSpeak = () => speechSynthesis.cancel();
