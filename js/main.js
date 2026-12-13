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
  // 画面本体のファイル。初めて開いた回は sw.js が動きだす前に読み終わっていて写しが残らないので、あとからもう1回取りにいく
  var SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'css/style.css',
    'lib/maplibre-gl.css', 'lib/maplibre-gl.js', 'data/cities.js', 'data/roads.js', 'data/tane.js',
    'js/ui.js', 'js/store.js', 'js/data.js', 'js/mapview.js', 'js/quiz.js', 'js/study.js', 'js/home.js', 'js/main.js'];
  var isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || isLocal)) {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      setTimeout(function () {
        var urls = SHELL.concat(Data.cityList().map(function (c) { return 'data/machi/' + c.id + '.js'; }));
        (function step() {
          var u = urls.shift();
          if (!u || !navigator.onLine) return;
          fetch(u).then(step, step);
        })();
      }, 3000);
    }).catch(function (e) { console.warn('sw', e); });
  }
})();
