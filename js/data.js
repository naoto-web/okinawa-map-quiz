// data.js — 市町村・道路・町名のデータを、クイズで使う形にして渡す
// モード：city（sub＝honto／ritou）・road（sub＝kokudo／kendo／all）・machi（sub＝市町村コード）
var Data = (function () {
  var cities = OKI.cities.features;
  var cityById = {}, roadById = {};
  cities.forEach(function (f) { cityById[f.properties.id] = f; });
  OKI.roads.list.forEach(function (r) { roadById[r.id] = r; });
  var tane = OKI.tane || { city: {}, road: {} };
  // 道路の地図で名前を先に出す市町村（小さくても目印になる所）
  var LABEL_FIRST = { '47201': 3, '47209': 3, '47211': 2, '47213': 2, '47210': 2, '47301': 2 };

  // 市町村当ての3つの組：honto＝本島26／shuhen＝本島のまわりの島8／saki＝先島と大東7
  // 離島15を1枚に入れると、与那国から大東まで映すことになり島が点にしか見えない＝2つに分けた
  var SHUHEN = { '47315': 1, '47353': 1, '47354': 1, '47355': 1, '47356': 1, '47359': 1, '47360': 1, '47361': 1 };
  var CITY_SUBS = { honto: '本島の市町村', shuhen: '本島のまわりの島', saki: '先島と大東' };
  function groupOf(p) { return p.h === 1 ? 'honto' : (SHUHEN[p.id] ? 'shuhen' : 'saki'); }
  function citySub(sub) { return CITY_SUBS[sub] ? sub : 'honto'; }

  function fc(features) { return { type: 'FeatureCollection', features: features }; }

  function union(boxes) {
    var b = [180, 90, -180, -90];
    boxes.forEach(function (x) {
      b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]);
      b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]);
    });
    return b;
  }

  function cityName(id) { return cityById[id] ? cityById[id].properties.n : id; }
  function cityYomi(id) { return (tane.city[id] || {}).y || ''; }
  function cityTane(id) { return (tane.city[id] || {}).t || ''; }
  function cityList() { return cities.map(function (f) { return f.properties; }); }

  // 「沖縄県道82号那覇糸満線」→「那覇糸満線」
  function routeName(official) {
    var m = /号(.+)$/.exec(official || '');
    // 「沖縄県道24号線」のように番号だけの道は、路線名なし
    return m && m[1] !== '線' ? m[1] : '';
  }
  function roadInfo(id) { return tane.road[id] || {}; }
  // 選択肢に出す名前：通称が道の全体を指すならそれ（国際通り）、一部の区間だけの通称（海中道路など）なら路線名を先に使う
  function roadLabel(id) {
    var r = roadById[id], t = roadInfo(id);
    var a = t.a || '', part = a.indexOf('（') >= 0;
    var extra = (part ? routeName(t.o) : a) || routeName(t.o) || a.replace(/（.*$/, '');
    return r.n + (extra && extra !== r.n ? '（' + extra + '）' : '');
  }
  // 答えたあとの説明（正式な名前・通称・区間・話のタネ）
  function roadDetailHtml(id) {
    var r = roadById[id], t = roadInfo(id), html = '';
    if (t.o && t.o !== r.n) html += '<p class="info"><span class="k">正式な名前</span>' + UI.esc(t.o) + '</p>';
    if (t.a && t.a !== r.n) html += '<p class="info"><span class="k">通称</span>' + UI.esc(t.a) + '</p>';
    if (t.k) html += '<p class="info"><span class="k">区間</span>' + UI.esc(t.k) + '</p>';
    if (t.t) html += '<p class="tane">' + UI.esc(t.t) + '</p>';
    return html;
  }

  // 町名を答えたあとの説明：ここにあるもの（地図データから自動で拾った駅・名所・学校・店など）と人口
  function machiDetailHtml(it) {
    var html = '';
    if (it.f && it.f.length) html += '<p class="tane"><span class="k">ここにあるもの</span><br>' + it.f.map(UI.esc).join('／') + '</p>';
    if (it.p != null) html += '<p class="info"><span class="k">人口</span>' + UI.comma(it.p) + '人（2020年の国勢調査）</p>';
    return html;
  }

  function cityItem(f) {
    var p = f.properties;
    return { id: p.id, key: 'c:' + p.id, name: p.n, yomi: cityYomi(p.id), c: p.c };
  }
  function roadItem(r) { return { id: r.id, key: 'r:' + r.id, name: roadLabel(r.id), b: r.b }; }

  function cityLabels(feats) {
    return feats.map(function (f) {
      var p = f.properties, b = p.b;
      return { text: p.n, at: p.c, pri: (LABEL_FIRST[p.id] || 0) * 10 + (b[2] - b[0]) * (b[3] - b[1]) * 20 };
    });
  }

  var machiWait = {};
  function loadMachi(code) {
    if (OKI.machi && OKI.machi[code]) return Promise.resolve(OKI.machi[code]);
    if (machiWait[code]) return machiWait[code];
    machiWait[code] = new Promise(function (ok, ng) {
      var s = document.createElement('script');
      s.src = 'data/machi/' + code + '.js';
      s.onload = function () { ok(OKI.machi[code]); };
      s.onerror = function () {
        delete machiWait[code];
        ng(new Error('町名の地図を読み込めませんでした（ネットにつながっているか確かめてください）'));
      };
      document.head.appendChild(s);
    });
    return machiWait[code];
  }

  // クイズ・地図で見るための1セット：items（問題）・areas（押せる形）・ctx（まわりの形）・bounds（最初に映す範囲）・title
  function prepare(mode, sub) {
    if (mode === 'city') {
      sub = citySub(sub);
      var mine = cities.filter(function (f) { return groupOf(f.properties) === sub; });
      var rest = cities.filter(function (f) { return groupOf(f.properties) !== sub; });
      return Promise.resolve({
        mode: mode, sub: sub, title: CITY_SUBS[sub],
        items: mine.map(cityItem), areas: fc(mine), ctx: fc(rest),
        // まわりの島は範囲を手で決める（久米島町に入る硫黄鳥島がずっと北にあり、そのままだと地図が引きすぎになる）
        bounds: sub === 'shuhen' ? [126.7, 26.05, 128.1, 27.12] : union(mine.map(function (f) { return f.properties.b; })),
        roads: false, dots: sub !== 'honto'
      });
    }
    if (mode === 'road') {
      var list = OKI.roads.list.filter(function (r) { return sub === 'all' || r.g === sub; });
      var land = cities.filter(function (f) { return f.properties.h === 1; });
      return Promise.resolve({
        mode: mode, sub: sub, title: sub === 'kokudo' ? '国道など' : sub === 'kendo' ? '県道' : '国道と県道',
        items: list.map(roadItem), areas: fc([]), ctx: fc(land),
        bounds: union(land.map(function (f) { return f.properties.b; })), roads: true,
        ctxLabels: cityLabels(land)
      });
    }
    // 町名：sub＝「市町村コード」（標準）か「市町村コード:h」（難しい）
    var code = String(sub).split(':')[0], hard = machiLevels(code) && /:h$/.test(sub);
    return loadMachi(code).then(function (m) {
      var others = cities.filter(function (f) { return f.properties.id !== code; });
      var feats = machiFeatures(m, hard);
      var nbs = neighbors(feats);
      return {
        mode: mode, sub: sub, title: cityName(code) + 'の町名' + (machiLevels(code) ? (hard ? '（難しい）' : '（標準）') : ''),
        items: feats.map(function (f) {
          var p = f.properties;
          return { id: p.id, key: 'm:' + code + ':' + p.id, name: p.n, yomi: p.y || '', c: p.c, p: p.p, f: p.f, nb: nbs[p.id] || [] };
        }),
        areas: fc(feats), ctx: fc(others), bounds: cityById[code].properties.b, roads: true
      };
    });
  }

  // となりの町名：境界の点を2つ以上共有している形どうし（どれも同じ境界の線から作ったので、接している所は点がそろう）
  // → { 町名のid: [となりのid, ...] }
  function neighbors(feats) {
    var owners = {}, shared = {};
    feats.forEach(function (f) {
      var id = f.properties.id, seen = {};
      f.geometry.coordinates.forEach(function (poly) {
        poly.forEach(function (ring) {
          ring.forEach(function (pt) {
            var k = pt[0] + ',' + pt[1];
            if (seen[k]) return;
            seen[k] = true;
            (owners[k] = owners[k] || []).push(id);
          });
        });
      });
    });
    Object.keys(owners).forEach(function (k) {
      var o = owners[k];
      for (var i = 0; i < o.length; i++) {
        for (var j = 0; j < o.length; j++) {
          if (i === j) continue;
          var a = shared[o[i]] = shared[o[i]] || {};
          a[o[j]] = (a[o[j]] || 0) + 1;
        }
      }
    });
    var out = {};
    Object.keys(shared).forEach(function (id) {
      out[id] = Object.keys(shared[id]).filter(function (x) { return shared[id][x] >= 2; });
    });
    return out;
  }

  // 標準と難しいで町名がちがう市町村か（首里◯◯町→首里 など、まとめた町名がある所）
  function machiLevels(code) { return !!(cityById[code] && cityById[code].properties.ms); }
  // 標準＝まとめられた町名を外して、まとめた形を足す／難しい＝細かく分けたまま
  function machiFeatures(m, hard) {
    if (hard || !m.std) return m.features;
    return m.features.filter(function (f) { return !m.std.of[f.properties.id]; }).concat(m.std.features);
  }
  // ホームで数える：その難易度の町名の数と、成績を数えるときに外すキー
  function machiCount(code, hard) {
    var p = cityById[code].properties;
    if (!p.ms) return { n: p.m, skip: null };
    var skip = {};
    if (hard) skip.std = true;
    else (p.hx || []).forEach(function (n) { skip['m:' + code + ':' + n] = true; });
    return { n: hard ? p.m : p.ms, skip: skip };
  }

  function roadKeys(sub) {
    return OKI.roads.list.filter(function (r) { return sub === 'all' || r.g === sub; }).map(function (r) { return 'r:' + r.id; });
  }
  function cityKeys(sub) {
    sub = citySub(sub);
    return cities.filter(function (f) { return groupOf(f.properties) === sub; }).map(function (f) { return 'c:' + f.properties.id; });
  }

  return {
    prepare: prepare, loadMachi: loadMachi, machiLevels: machiLevels, machiCount: machiCount, cityName: cityName, cityYomi: cityYomi, cityTane: cityTane, cityList: cityList,
    roadLabel: roadLabel, roadInfo: roadInfo, roadDetailHtml: roadDetailHtml, machiDetailHtml: machiDetailHtml, roadKeys: roadKeys, cityKeys: cityKeys,
    road: function (id) { return roadById[id]; }
  };
})();
