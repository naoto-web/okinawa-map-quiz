// home.js — ホーム（3つのクイズの入口）・苦手な順の一覧・成績の書き出しと読み込み
var Home = (function () {
  var SET_KEY = 'okimap_set';
  // machiLv＝町名当ての難易度（std＝標準：首里◯◯町→首里 のようにまとめる／hard＝難しい：細かく分けたまま）
  var set = { citySub: 'honto', roadSub: 'kokudo', machi: '47201', machiLv: 'std' };
  try {
    var saved = JSON.parse(localStorage.getItem(SET_KEY));
    if (saved) Object.keys(set).forEach(function (k) { if (saved[k]) set[k] = saved[k]; });
    if (['honto', 'shuhen', 'saki'].indexOf(set.citySub) < 0) set.citySub = 'honto';
    if (['std', 'hard'].indexOf(set.machiLv) < 0) set.machiLv = 'std';
  } catch (e) {
    // 前回の選択（本島／離島など）が読めないだけ＝初期の選択で始める
  }
  function saveSet() {
    try { localStorage.setItem(SET_KEY, JSON.stringify(set)); } catch (e) {
      // 選択を覚えられないだけで、成績（IndexedDB）には関係ない
    }
  }

  function seg(key, opts) {
    return '<div class="seg">' + opts.map(function (o) {
      return '<button type="button" data-set="' + key + '" data-v="' + o[0] + '"' + (set[key] === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>';
    }).join('') + '</div>';
  }

  function prog(c, total) {
    var pct = total ? Math.round(c.ok / total * 100) : 0;
    return '<div class="prog"><div class="bar"><i style="width:' + pct + '%"></i></div><span>覚えた ' + c.ok + '／' + total +
      (c.ng ? '・苦手 ' + c.ng : '') + '</span></div>';
  }

  function acts(mode, disabled) {
    var d = disabled ? ' disabled' : '';
    return '<div class="acts">' +
      '<button type="button" class="btn primary" data-go="ten" data-mode="' + mode + '"' + d + '>10問</button>' +
      '<button type="button" class="btn" data-go="all" data-mode="' + mode + '"' + d + '>通しで全部</button>' +
      '<button type="button" class="btn" data-go="study" data-mode="' + mode + '">地図で見る</button></div>';
  }

  function render() {
    var cities = Data.cityList();
    var cityKeys = Data.cityKeys(set.citySub), roadKeys = Data.roadKeys(set.roadSub);
    var mc = cities.filter(function (c) { return c.id === set.machi; })[0] || cities[0];
    var nKoku = Data.roadKeys('kokudo').length, nKen = Data.roadKeys('kendo').length;
    var html = '';

    html += '<section class="card"><h2>① 市町村当て</h2><p class="desc">「うるま市はどこ？」→ 地図を押す</p>' +
      seg('citySub', [['honto', '本島 ' + Data.cityKeys('honto').length], ['shuhen', 'まわりの島 ' + Data.cityKeys('shuhen').length],
        ['saki', '先島・大東 ' + Data.cityKeys('saki').length]]) +
      prog(Store.count(cityKeys), cityKeys.length) + acts('city') + '</section>';

    html += '<section class="card"><h2>② 道路当て</h2><p class="desc">光った道が、58号・329号・330号などのどれかを選ぶ</p>' +
      seg('roadSub', [['kokudo', '国道など ' + nKoku], ['kendo', '県道 ' + nKen], ['all', '両方 ' + (nKoku + nKen)]]) +
      prog(Store.count(roadKeys), roadKeys.length) + acts('road') + '</section>';

    var hard = set.machiLv === 'hard';
    var mcnt = Data.machiCount(mc.id, hard);
    html += '<section class="card"><h2>③ 町名当て</h2><p class="desc">市町村を選ぶ →「国場はどこ？」→ 地図を押す</p>' +
      '<select class="sel" id="selMachi">' + cities.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === mc.id ? ' selected' : '') + '>' + UI.esc(c.n) + '（' + Data.machiCount(c.id, hard).n + '）</option>';
      }).join('') + '</select>' +
      (Data.machiLevels(mc.id) ? seg('machiLv', [['std', '標準 ' + mc.ms], ['hard', '難しい ' + mc.m]]) +
        '<p class="desc">' + (hard ? '首里赤田町・石川伊波などを1つずつ分けて出します' : '首里◯◯町→首里、石川◯◯→石川 のようにまとめて出します') + '</p>' : '') +
      prog(Store.countPrefix('m:' + mc.id + ':', mcnt.skip), mcnt.n) +
      (mcnt.n < 4 ? '<p class="empty">町名が' + mcnt.n + '個しかないので、クイズにはなりません（地図では見られます）。</p>' : '') +
      acts('machi', mcnt.n < 4) + '</section>';

    html += '<div class="sub-acts">' +
      '<button type="button" class="btn" id="btnWeak">苦手な順の一覧</button>' +
      '<button type="button" class="btn" id="btnExport">成績を書き出す</button>' +
      '<button type="button" class="btn" id="btnImport">成績を読み込む</button></div>' +
      '<input type="file" id="fileImport" accept="application/json,.json" hidden>';

    html += '<p class="credit">成績はこのスマホの中だけに残ります（機種変更の前に「成績を書き出す」）。<br>' +
      '境界：令和2年国勢調査 町丁・字等別境界データ（<a href="https://geoshape.ex.nii.ac.jp/ka/" target="_blank" rel="noopener">Geoshapeリポジトリ・CODH作成</a>）。丁目は1つの町名にまとめています。<br>' +
      '道路：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors（有志が書く地図なので、線の抜け・古い道がありえます）。<br>' +
      '航空写真：<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>。話のタネ：沖縄県・市町村・国の公式ページで確かめたものだけ。<br>' +
      '町名の読みがな：日本郵便の郵便番号データ（合わなかった町名は空欄）。</p>';

    UI.$('home').innerHTML = html;
  }

  function subOf(mode) {
    if (mode === 'city') return set.citySub;
    if (mode === 'road') return set.roadSub;
    return set.machi + (set.machiLv === 'hard' && Data.machiLevels(set.machi) ? ':h' : '');
  }

  UI.$('home').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.set) {
      set[b.dataset.set] = b.dataset.v;
      saveSet();
      render();
    } else if (b.dataset.go === 'study') {
      Study.start(b.dataset.mode, subOf(b.dataset.mode));
    } else if (b.dataset.go) {
      Quiz.start(b.dataset.mode, subOf(b.dataset.mode), b.dataset.go);
    } else if (b.id === 'btnWeak') {
      renderWeak();
      UI.show('weak');
    } else if (b.id === 'btnExport') {
      exportData();
    } else if (b.id === 'btnImport') {
      UI.$('fileImport').click();
    }
  });
  UI.$('home').addEventListener('change', function (e) {
    if (e.target.id === 'selMachi') {
      set.machi = e.target.value;
      saveSet();
      render();
    } else if (e.target.id === 'fileImport' && e.target.files[0]) {
      importData(e.target.files[0]);
      // 同じファイルをもう1回選んでも反応するように、選択を空に戻す（やめた直後のやり直し用）
      e.target.value = '';
    }
  });
  UI.$('btnWeakBack').addEventListener('click', function () { render(); UI.show('home'); });

  // ---- 苦手な順の一覧（まちがえたことがあるものを、まちがいの割合が高い順に）----
  function nameOf(key) {
    var p = key.split(':');
    if (p[0] === 'c') return { g: '市町村', n: Data.cityName(p[1]), y: Data.cityYomi(p[1]) };
    if (p[0] === 'r') return Data.road(p[1]) ? { g: '道路', n: Data.roadLabel(p[1]), y: '' } : null;
    // 標準でまとめた町名のキーは「m:コード:std:首里」
    var nm = p.slice(2).join(':');
    if (nm.indexOf('std:') === 0) nm = nm.slice(4) + '（標準）';
    return { g: '町名', n: nm, y: Data.cityName(p[1]) };
  }

  function renderWeak() {
    var items = Store.all(), groups = { '市町村': [], '道路': [], '町名': [] };
    Object.keys(items).forEach(function (k) {
      var s = items[k], nm = nameOf(k);
      if (!nm || !s.ng) return;
      groups[nm.g].push({ nm: nm, s: s, rate: s.ng / (s.ok + s.ng) });
    });
    var html = '';
    Object.keys(groups).forEach(function (g) {
      var arr = groups[g].sort(function (a, b) { return b.rate - a.rate || b.s.ng - a.s.ng; });
      html += '<h3 class="sec">' + g + '</h3>';
      if (!arr.length) { html += '<p class="empty">まちがえた問題はまだありません。</p>'; return; }
      html += '<ul class="list">' + arr.map(function (x) {
        return '<li><span class="mk ' + (x.s.last === 'ok' ? 'ok' : 'ng') + '">' + (x.s.last === 'ok' ? '○' : '×') + '</span>' +
          '<span class="nm">' + UI.esc(x.nm.n) + (x.nm.y ? '<small>' + UI.esc(x.nm.y) + '</small>' : '') + '</span>' +
          '<span class="ct">○' + x.s.ok + ' ×' + x.s.ng + '</span></li>';
      }).join('') + '</ul>';
    });
    html += '<p class="credit">左の印は、最後に解いたときの結果です。ここに載った問題は、10問のクイズで先に出てきます。</p>';
    UI.$('weak').innerHTML = html;
  }

  // ---- 書き出し・読み込み ----
  function exportData() {
    var blob = new Blob([JSON.stringify({ app: 'okimap', v: 1, saved: Store.today(), data: Store.dump() })], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '沖縄地図クイズ_成績_' + Store.today() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  function importData(file) {
    var rd = new FileReader();
    rd.onload = function () {
      var obj;
      try { obj = JSON.parse(rd.result); } catch (e) { obj = null; }
      if (!obj || obj.app !== 'okimap' || !obj.data || !obj.data.items) {
        UI.toast('このアプリの成績ファイルではありません');
        return;
      }
      var n = Object.keys(obj.data.items).length;
      if (!window.confirm('いまの成績を消して、ファイルの成績（' + n + '問ぶん・' + (obj.saved || '日付なし') + '）に入れかえます。よいですか？')) return;
      Store.replace(obj.data);
      render();
      UI.toast('成績を読み込みました');
    };
    rd.onerror = function () { UI.toast('ファイルを読めませんでした'); };
    rd.readAsText(file);
  }

  return { render: render };
})();
