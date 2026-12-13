// quiz.js — クイズの進行。1回＝10問（苦手を多めに）か、通しで全部
// 出す順：まだ出ていないもの → 前にまちがえたもの → 正解済み（まちがいの多い順・古い順）
// まちがえた問題は「通しで全部」のときだけ、その回の最後にもう1回出す（もう1回の分は成績に数えない）。10問は10問で終わり
var Quiz = (function () {
  var S = null;

  function pick(items, n) {
    var arr = items.map(function (it) {
      var s = Store.get(it.key);
      return {
        it: it, r: Math.random(), d: s ? s.d : '',
        tier: !s ? 0 : (s.last === 'ng' ? 1 : 2),
        rate: s ? s.ng / (s.ok + s.ng) : 0
      };
    });
    arr.sort(function (a, b) {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier === 2) {
        if (a.rate !== b.rate) return b.rate - a.rate;
        if (a.d !== b.d) return a.d < b.d ? -1 : 1;
      }
      return a.r - b.r;
    });
    return UI.shuffle(arr.slice(0, n).map(function (x) { return x.it; }));
  }

  // kind＝'ten'（10問）／'all'（通しで全部）
  function start(mode, sub, kind) {
    Data.prepare(mode, sub).then(function (set) {
      var list = kind === 'all' ? UI.shuffle(set.items) : pick(set.items, 10);
      S = {
        set: set, kind: kind, total: list.length, pos: 0, results: [], waiting: false,
        queue: list.map(function (it) { return { it: it, again: false }; })
      };
      UI.show('map');
      UI.$('btnFit').hidden = false;
      MapView.show(set);
      MapView.onTap(onTap);
      if (set.ctxLabels) MapView.setLabels(set.ctxLabels);
      ask();
    }).catch(function (e) { UI.toast(e.message || String(e)); });
  }

  function cur() { return S.queue[S.pos]; }

  function ask() {
    var q = cur(), it = q.it, set = S.set;
    var n = Math.min(S.pos + 1, S.total);
    UI.$('qCount').innerHTML = q.again ? '<span class="again">もう1回</span>' + (S.pos - S.total + 1) + ' / ' + (S.queue.length - S.total)
      : n + ' / ' + S.total;
    MapView.clearMarks();
    S.waiting = true;
    if (set.mode === 'road') {
      UI.$('qMain').textContent = '光っている道はどれ？';
      UI.$('qSub').textContent = set.title;
      MapView.highlightRoad(it.id);
      var others = UI.shuffle(set.items.filter(function (x) { return x.id !== it.id; })).slice(0, 3);
      q.choices = UI.shuffle(others.concat([it]));
      renderChoices(null);
      MapView.fitRoad(it.b);
    } else {
      UI.$('qMain').innerHTML = '<b>' + UI.esc(it.name) + '</b> はどこ？';
      UI.$('qSub').textContent = it.yomi || '地図を押して答える';
      MapView.setLabels([]);
      sheet(passButton());
      MapView.fitHome();
    }
  }

  function sheet(html) {
    var el = UI.$('sheet');
    el.hidden = !html;
    el.innerHTML = html;
    el.scrollTop = 0;
    MapView.resize();
  }

  function renderChoices(picked) {
    var q = cur(), it = q.it;
    var html = '<div class="choices">' + q.choices.map(function (c) {
      var cls = '';
      if (picked) cls = c.id === it.id ? ' ok' : (c.id === picked ? ' ng' : '');
      return '<button type="button" class="btn' + cls + '" data-pick="' + UI.esc(c.id) + '"' + (picked ? ' disabled' : '') + '>' + UI.esc(c.name) + '</button>';
    }).join('') + '</div>';
    if (picked) html += roadDetail(it.id, picked === it.id) + nextButton();
    else html += passButton();
    sheet(html);
  }

  // わからないときのパス＝まちがえたのと同じあつかい（正解を見せて、その回の最後にもう1回出す・苦手にも載る）
  function passButton() {
    return '<button type="button" class="btn wide pass" id="btnPass">わからない（パス）</button>';
  }

  function nextButton() {
    var last = S.pos === S.queue.length - 1;
    return '<button type="button" class="btn primary wide" id="btnNext">' + (last ? '結果を見る' : '次へ') + '</button>';
  }

  function roadDetail(id, ok) {
    return '<div class="res ' + (ok ? 'ok' : 'ng') + '" style="margin-top:10px">' + (ok ? '○ 正解' : (S.passed ? 'パス　' : '× ') + '正解は ' + UI.esc(Data.roadLabel(id))) + '</div>' +
      Data.roadDetailHtml(id);
  }

  function areaDetail(it, ok, pickedName) {
    var set = S.set;
    var html = '<div class="res ' + (ok ? 'ok' : 'ng') + '">' + (ok ? '○ 正解' : S.passed ? 'パス　正解はここ' : '× 押したのは「' + UI.esc(pickedName) + '」') + '</div>';
    html += '<div class="ans">' + UI.esc(it.name) + (it.yomi ? '<small>' + UI.esc(it.yomi) + '</small>' : '') + '</div>';
    if (set.mode === 'city') {
      var t = Data.cityTane(it.id);
      if (t) html += '<p class="tane">' + UI.esc(t) + '</p>';
    } else {
      var nb = neighborItems(it);
      if (nb.length) html += '<p class="info"><span class="k">となり</span>' + nb.map(function (x) { return UI.esc(x.name); }).join('・') + '</p>';
      html += Data.machiDetailHtml(it);
    }
    return html;
  }

  function finish(ok, passed) {
    var q = cur();
    S.waiting = false;
    S.passed = !!passed;
    if (!q.again) {
      Store.record(q.it.key, ok);
      S.results.push({ it: q.it, ok: ok });
      // まちがえた問題のもう1回は「通しで全部」だけ。10問は10問で終わる（12/14 Naoto）
      if (!ok && S.kind === 'all') S.queue.push({ it: q.it, again: true });
    }
  }

  function onTap(hit) {
    if (!S || !S.waiting || S.set.mode === 'road' || !hit.area) return;
    var ok = hit.area === cur().it.id;
    var picked = S.set.items.filter(function (x) { return x.id === hit.area; })[0];
    finish(ok);
    revealArea(ok, picked);
  }

  function onPass() {
    if (!S || !S.waiting) return;
    finish(false, true);
    if (S.set.mode === 'road') renderChoices('-');
    else revealArea(false, null);
  }

  // 地図で答える問題の正解発表（押した所がまちがいなら、そこも赤で出す）
  function revealArea(ok, picked) {
    var it = cur().it;
    MapView.mark(it.id, 'ok');
    var lbs = [{ text: it.name, at: it.c, cls: 'ok' }];
    if (!ok && picked) {
      MapView.mark(picked.id, 'ng');
      lbs.push({ text: picked.name, at: picked.c, cls: 'ng' });
    }
    // 町名当てでは、となりの町名も地図に出す（どこにあるか、まわりとの位置で覚えられるように・12/14 Naoto）
    var nbs = S.set.mode === 'machi' ? neighborItems(it) : [];
    nbs.forEach(function (x) {
      if (picked && x.id === picked.id) return;
      lbs.push({ text: x.name, at: x.c, pri: 1000 + (x.p || 0), look: 'nb' });
    });
    MapView.setLabels(lbs);
    sheet(areaDetail(it, ok, picked ? picked.name : '') + nextButton());
    if (S.set.mode === 'machi') {
      // 町は小さいので、正解（とまちがえて押した所）のまわり約1kmに寄って形を見せる。
      // となりの町の名前も入るように広げるが、名前の位置が約3kmより遠いもの（大きい町）は広げる目安にしない
      var near = nbs.filter(function (x) { return Math.abs(x.c[0] - it.c[0]) < 0.03 && Math.abs(x.c[1] - it.c[1]) < 0.03; });
      var pts = [it.c].concat(!ok && picked ? [picked.c] : []).concat(near.map(function (x) { return x.c; }));
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
      var m = near.length ? 0.004 : 0.011;
      MapView.fit([Math.min.apply(null, xs) - m, Math.min.apply(null, ys) - m, Math.max.apply(null, xs) + m, Math.max.apply(null, ys) + m]);
    } else {
      MapView.reveal(it.c);
    }
  }

  function neighborItems(it) {
    var byId = {};
    S.set.items.forEach(function (x) { byId[x.id] = x; });
    return (it.nb || []).map(function (id) { return byId[id]; }).filter(Boolean);
  }

  function onPick(id) {
    if (!S || !S.waiting || S.set.mode !== 'road') return;
    finish(id === cur().it.id);
    renderChoices(id);
  }

  function next() {
    if (!S || S.waiting) return;
    S.pos++;
    if (S.pos >= S.queue.length) return result();
    ask();
  }

  function result() {
    var okN = S.results.filter(function (r) { return r.ok; }).length;
    var set = S.set;
    var html = '<div class="score">' + okN + '<small> / ' + S.results.length + ' 問正解</small></div>' +
      '<div class="score-note">' + UI.esc(set.title) + (S.kind === 'all' ? '・通し' : '') + '</div>' +
      '<ul class="list">' + S.results.map(function (r) {
        return '<li><span class="mk ' + (r.ok ? 'ok' : 'ng') + '">' + (r.ok ? '○' : '×') + '</span><span class="nm">' + UI.esc(r.it.name) +
          (r.it.yomi ? '<small>' + UI.esc(r.it.yomi) + '</small>' : '') + '</span></li>';
      }).join('') + '</ul>' +
      '<div class="two"><button type="button" class="btn primary" id="btnAgain">' + (S.kind === 'all' ? 'もう1回通しで' : '次の10問') + '</button>' +
      '<button type="button" class="btn" id="btnHome">ホームへ</button></div>';
    UI.$('result').innerHTML = html;
    UI.show('result');
  }

  function quit() {
    S = null;
    MapView.onTap(null);
    Home.render();
    UI.show('home');
  }

  UI.$('sheet').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || !S) return;
    if (b.id === 'btnNext') next();
    else if (b.id === 'btnPass') onPass();
    else if (b.dataset.pick) onPick(b.dataset.pick);
  });
  UI.$('result').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btnAgain' && S) start(S.set.mode, S.set.sub, S.kind);
    if (b.id === 'btnHome') quit();
  });

  return { start: start, quit: quit, active: function () { return !!S; } };
})();
