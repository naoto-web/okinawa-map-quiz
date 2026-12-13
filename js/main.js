// main.js — 起動・地図画面の共通ボタン・インストールボタン・オフライン用の先読み
(function () {
  Store.ready(function () { Home.render(); });

  UI.$('btnQuit').addEventListener('click', function () {
    if (Quiz.active()) Quiz.quit();
    else Study.quit();
  });
  UI.$('btnFit').addEventListener('click', function () { MapView.fitHome(); });
  UI.$('btnPhoto').addEventListener('click', function () {
    UI.$('btnPhoto').classList.toggle('on', MapView.togglePhoto());
  });

  // ---- アプリとしてインストール（Pixel の Chrome は「ホーム画面に追加」だと誤判定するので、ページ内にボタンを置く）----
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    UI.$('btnInstall').hidden = false;
  });
  UI.$('btnInstall').addEventListener('click', function () {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.then(function () {
      deferred = null;
      UI.$('btnInstall').hidden = true;
    });
  });
  window.addEventListener('appinstalled', function () { UI.$('btnInstall').hidden = true; });

  // ---- オフライン：sw.js が見たファイルの写しを取る。町名の地図（41市町村）は使う前に先読みしておく＝電波のない道でも町名当てができる ----
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      setTimeout(function () {
        var ids = Data.cityList().map(function (c) { return c.id; });
        (function step() {
          var id = ids.shift();
          if (!id || !navigator.onLine) return;
          fetch('data/machi/' + id + '.js').then(step, step);
        })();
      }, 6000);
    }).catch(function (e) { console.warn('sw', e); });
  }
})();
