// study.js — 「地図で見る」：名前を全部出した地図。押すと読みがな・話のタネ・自分の成績が出る（クイズの前の予習用）
var Study = (function () {
  var S = null;

  function start(mode, sub) {
    Data.prepare(mode, sub).then(function (set) {
      S = { set: set, sel: null };
      UI.show('map');
      UI.$('qMain').textContent = '地図で見る';
      UI.$('qSub').textContent = set.title + '（押すと説明が出ます）';
      UI.$('qCount').textContent = '';
      MapView.show(set);
      MapView.onTap(onTap);
      if (set.mode === 'road') {
        MapView.setLabels(set.ctxLabels || []);
        renderRoad(null);
      } else {
        labels(null);
        sheet('');
      }
    }).catch(function (e) { UI.toast(e.message || String(e)); });
  }

  function sheet(html) {
    var el = UI.$('sheet');
    el.hidden = !html;
    el.innerHTML = html;
    MapView.resize();
  }

  function labels(selId) {
    MapView.setLabels(S.set.items.map(function (it) {
      return { text: it.name, at: it.c, pri: it.p || 0, cls: it.id === selId ? 'sel' : '' };
    }));
  }

  function statLine(key) {
    var s = Store.get(key);
    return '<div class="stat">' + (s ? '自分の成績：○' + s.ok + '　×' + s.ng + '（最後は' + (s.last === 'ok' ? '○' : '×') + '）' : 'まだ出題されていません') + '</div>';
  }

  function onTap(hit) {
    if (!S) return;
    if (S.set.mode === 'road') {
      if (hit.road && S.set.items.some(function (x) { return x.id === hit.road; })) renderRoad(hit.road);
      return;
    }
    if (!hit.area) return;
    var it = S.set.items.filter(function (x) { return x.id === hit.area; })[0];
    if (!it) return;
    MapView.clearMarks();
    MapView.mark(it.id, 'sel');
    labels(it.id);
    var html = '<div class="ans">' + UI.esc(it.name) + (it.yomi ? '<small>' + UI.esc(it.yomi) + '</small>' : '') + '</div>';
    if (S.set.mode === 'city') {
      var t = Data.cityTane(it.id);
      if (t) html += '<p class="tane">' + UI.esc(t) + '</p>';
    } else if (it.p != null) {
      html += '<p class="info"><span class="k">人口</span>' + UI.comma(it.p) + '人（2020年の国勢調査）</p>';
    }
    sheet(html + statLine(it.key));
  }

  function renderRoad(id) {
    var html = '<div class="rchips">' + S.set.items.map(function (it) {
      return '<button type="button" class="chip' + (it.id === id ? ' on' : '') + '" data-road="' + UI.esc(it.id) + '">' + UI.esc(Data.road(it.id).n) + '</button>';
    }).join('') + '</div>';
    if (id) {
      var it = S.set.items.filter(function (x) { return x.id === id; })[0];
      html += '<div class="ans">' + UI.esc(it.name) + '</div>' + Data.roadDetailHtml(id) + statLine(it.key);
      MapView.highlightRoad(id);
      MapView.fitRoad(it.b);
    } else {
      html += '<p class="info">道の名前を押すと、その道が光ります。地図の道を直接押してもOK。</p>';
    }
    sheet(html);
    var on = UI.$('sheet').querySelector('.chip.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function quit() {
    S = null;
    MapView.onTap(null);
    Home.render();
    UI.show('home');
  }

  UI.$('sheet').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b && S && b.dataset.road) renderRoad(b.dataset.road);
  });

  return { start: start, quit: quit, active: function () { return !!S; } };
})();
