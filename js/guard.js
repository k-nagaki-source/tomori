// 起動の見張り：アプリ本体が起動の途中で止まったら、非常口（rescue.html）への案内を出す。
// アプリ本体（app.js）とは別のファイルにしてある（本体が壊れていても、これは動くように）。
(function () {
  var shown = false;
  function show(why) {
    if (shown || window.__TOMORI_BOOTED) return;
    var view = document.getElementById('view');
    if (view && view.children.length) return; // 画面が出ていれば、案内しない
    shown = true;
    var d = document.createElement('div');
    d.className = 'card rescue-banner'; d.setAttribute('role', 'alert');
    d.innerHTML = '<b>Tomori がうまく開けませんでした</b><p class="note">アプリが開かなくても、データは消えていません。「非常口」から、データの書き出しと修理ができます。</p><p><a href="rescue.html">🚪 非常口を開く</a></p>';
    (view || document.body).appendChild(d);
    if (why) console.warn('起動の見張り：', why);
  }
  function later(why) { setTimeout(function () { show(why); }, 4000); }
  window.addEventListener('error', function (e) { if (!window.__TOMORI_BOOTED) later(e.message); });
  window.addEventListener('unhandledrejection', function (e) { if (!window.__TOMORI_BOOTED) later(e.reason && e.reason.message); });
  setTimeout(function () { show('時間切れ'); }, 40000); // はじめてのオープニング（約10秒）より十分長く待つ
})();
