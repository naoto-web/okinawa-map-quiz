// mapview.js — 地図（MapLibre）。背景の地図タイルは使わず、境界と道路だけを描く＝地名が写りこまない・電波がなくても動く
// 「写真」を押したときだけ、地理院の航空写真を下に敷く
var MapView = (function () {
  var map = null, loaded = false, waitFns = [];
  var labels = [], labelBox = null, tapFn = null, photoOn = false, homeBounds = null, roadTone = '#a3adb8', areaTone = '#7d8a98';
  var EMPTY = { type: 'FeatureCollection', features: [] };
  var STATE = ['coalesce', ['feature-state', 's'], ''];

  function init() {
    if (map) return;
    labelBox = UI.$('labels');
    map = new maplibregl.Map({
      container: 'map',
      style: {
        version: 8,
        sources: {
          photo: {
            type: 'raster', tileSize: 256, minzoom: 2, maxzoom: 18,
            tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg']
          },
          ctx: { type: 'geojson', data: EMPTY },
          area: { type: 'geojson', data: EMPTY, promoteId: 'id' },
          areaPt: { type: 'geojson', data: EMPTY, promoteId: 'id' },
          roadOther: { type: 'geojson', data: EMPTY },
          road: { type: 'geojson', data: EMPTY, promoteId: 'id' }
        },
        layers: [
          { id: 'sea', type: 'background', paint: { 'background-color': '#d7ebf7' } },
          { id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } },
          { id: 'ctx-fill', type: 'fill', source: 'ctx', paint: { 'fill-color': '#eceff2' } },
          { id: 'ctx-line', type: 'line', source: 'ctx', paint: { 'line-color': '#c0c8d1', 'line-width': 0.7 } },
          {
            id: 'area-fill', type: 'fill', source: 'area',
            paint: { 'fill-color': ['match', STATE, 'ok', '#5cc98a', 'ng', '#ee7d75', 'sel', '#7cc4e0', '#ffffff'] }
          },
          {
            id: 'area-line', type: 'line', source: 'area',
            paint: { 'line-color': '#7d8a98', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.7, 13, 1.6] }
          },
          {
            id: 'area-dot', type: 'circle', source: 'areaPt', maxzoom: 8.5,
            paint: {
              'circle-radius': 6,
              'circle-color': ['match', STATE, 'ok', '#35b46a', 'ng', '#e5584f', 'sel', '#0b7fab', '#ffffff'],
              'circle-stroke-color': '#5f6c7b', 'circle-stroke-width': 1.4
            }
          },
          {
            id: 'roadOther-line', type: 'line', source: 'roadOther', layout: { visibility: 'none', 'line-cap': 'round' },
            paint: { 'line-color': '#cfd5dc', 'line-width': 1 }
          },
          {
            id: 'road-line', type: 'line', source: 'road', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#a3adb8',
              'line-width': ['match', ['get', 'g'], 'kokudo', 2.2, 1.5]
            }
          },
          {
            id: 'road-hi-case', type: 'line', source: 'road', filter: ['==', ['get', 'id'], ''],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#ffffff', 'line-width': 9 }
          },
          {
            id: 'road-hi', type: 'line', source: 'road', filter: ['==', ['get', 'id'], ''],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#ff7a00', 'line-width': 5 }
          }
        ]
      },
      center: [127.95, 26.5], zoom: 8, minZoom: 4, maxZoom: 17,
      dragRotate: false, pitchWithRotate: false, attributionControl: false
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl({
      compact: true,
      customAttribution: '境界：国勢調査（Geoshape）／道路：© OpenStreetMap／写真：地理院タイル'
    }), 'bottom-left');
    // 出どころの表示は最初からたたんでおく（ⓘを押すと開く）＝地図をかくさない
    var attrib = document.querySelector('#map .maplibregl-ctrl-attrib');
    if (attrib) {
      attrib.classList.remove('maplibregl-compact-show');
      attrib.removeAttribute('open');
    }
    map.on('load', function () {
      loaded = true;
      map.getSource('road').setData(OKI.roads.geo);
      map.getSource('roadOther').setData(OKI.roads.other);
      waitFns.splice(0).forEach(function (f) { f(); });
    });
    map.on('move', drawLabels);
    map.on('click', function (e) {
      if (!tapFn) return;
      tapFn({ area: hitArea(e.point), road: hitRoad(e.point) });
    });
    map.on('error', function (e) {
      // 航空写真のタイルが取れないだけなら黙って続ける（電波がない所で「写真」を押したとき）
      if (e && e.sourceId === 'photo') return;
      if (e && e.error) console.warn(e.error);
    });
  }

  function whenLoaded(f) { if (loaded) f(); else waitFns.push(f); }

  function hitArea(pt) {
    var f = map.queryRenderedFeatures(pt, { layers: ['area-fill'] });
    if (f.length) return f[0].properties.id;
    // 小さい島は指で押しにくい＝まわり16pxにある形のうち、いちばん近いものを取る
    var r = 16;
    f = map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers: ['area-fill', 'area-dot'] });
    var best = null, bd = 1e9, seen = {};
    f.forEach(function (x) {
      var id = x.properties.id;
      if (seen[id]) return;
      seen[id] = true;
      var c = x.properties.c;
      if (typeof c === 'string') c = JSON.parse(c);
      var p = map.project(c), d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < bd) { bd = d; best = id; }
    });
    return best;
  }

  function hitRoad(pt) {
    if (map.getLayoutProperty('road-line', 'visibility') === 'none') return null;
    var r = 12;
    var f = map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers: ['road-line'] });
    return f.length ? f[0].properties.id : null;
  }

  // 1セット（Data.prepare の結果）を地図に出す
  function show(set) {
    init();
    setLabels([]);
    whenLoaded(function () {
      map.resize();
      map.removeFeatureState({ source: 'area' });
      map.removeFeatureState({ source: 'areaPt' });
      map.getSource('area').setData(set.areas);
      // 離島は引いた地図だと小さすぎて見えない＝島の位置に丸印を出す（寄ると消えて島の形だけになる）
      map.getSource('areaPt').setData(set.dots ? {
        type: 'FeatureCollection',
        features: set.items.map(function (it) {
          return { type: 'Feature', properties: { id: it.id, c: it.c }, geometry: { type: 'Point', coordinates: it.c } };
        })
      } : EMPTY);
      map.getSource('ctx').setData(set.ctx);
      var vis = set.roads ? 'visible' : 'none';
      map.setLayoutProperty('road-line', 'visibility', vis);
      // 出題しない細かい県道は、町名当てのときだけ出す（道路当てでは線が多すぎて見にくい）
      map.setLayoutProperty('roadOther-line', 'visibility', set.mode === 'machi' ? 'visible' : 'none');
      // 道路当てでは陸地を白く、町名当てではまわりの市町村を灰色に
      map.setPaintProperty('ctx-fill', 'fill-color', set.mode === 'road' ? '#ffffff' : '#eceff2');
      // 町名当てでは道はうすく細く（町の形のほうを目立たせる）
      roadTone = set.mode === 'machi' ? '#c9d0d8' : '#a3adb8';
      // 町名当ての区切り線は太く濃く（細いと道と見分けにくい＝12/14 Naoto）
      map.setPaintProperty('area-line', 'line-width', set.mode === 'machi'
        ? ['interpolate', ['linear'], ['zoom'], 9, 1.4, 12, 2.4, 15, 3.4]
        : ['interpolate', ['linear'], ['zoom'], 8, 0.7, 13, 1.6]);
      areaTone = set.mode === 'machi' ? '#4f5d6e' : '#7d8a98';
      map.setPaintProperty('road-line', 'line-width', set.mode === 'machi' ? ['match', ['get', 'g'], 'kokudo', 1.6, 1] : ['match', ['get', 'g'], 'kokudo', 2.2, 1.5]);
      highlightRoad(null);
      homeBounds = set.bounds;
      applyPhoto();
      fit(set.bounds, 0);
    });
  }

  function fit(b, ms) {
    if (!map || !b) return;
    // 地図の準備が終わる前に呼ばれても、準備のあとに順番どおり動かす
    whenLoaded(function () {
      map.resize();
      map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 28, duration: ms == null ? 450 : ms, maxZoom: 15 });
    });
  }
  function fitHome(ms) { fit(homeBounds, ms); }

  // 道路を映す：道の長さに合わせて寄るが、島のどのへんか分かるように寄りすぎない
  function fitRoad(b, ms) {
    var dx = Math.max(b[2] - b[0], 0.12), dy = Math.max(b[3] - b[1], 0.12);
    var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    fit([cx - dx * 0.65, cy - dy * 0.65, cx + dx * 0.65, cy + dy * 0.65], ms);
  }

  function mark(id, state) {
    whenLoaded(function () {
      map.setFeatureState({ source: 'area', id: id }, { s: state });
      map.setFeatureState({ source: 'areaPt', id: id }, { s: state });
    });
  }
  function clearMarks() {
    whenLoaded(function () {
      map.removeFeatureState({ source: 'area' });
      map.removeFeatureState({ source: 'areaPt' });
    });
  }

  function highlightRoad(id) {
    whenLoaded(function () {
      var f = ['==', ['get', 'id'], id || ''];
      map.setFilter('road-hi-case', f);
      map.setFilter('road-hi', f);
    });
  }

  // 中心が画面の外なら、そこへ動かす
  function reveal(at) {
    whenLoaded(function () {
      var p = map.project(at), el = map.getContainer();
      var m = 40;
      if (p.x < m || p.y < m || p.x > el.clientWidth - m || p.y > el.clientHeight - m) map.easeTo({ center: at, duration: 400 });
    });
  }

  // ---- 名前のラベル（文字のデータを外から取らずに済むよう、HTMLで重ねる）----
  // 1件＝{ text, at:[経度,緯度], pri:大きいほど先に置く, cls:'ok'|'ng'|'sel'（付けると必ず出す） }
  function setLabels(list) {
    labels = list.map(function (l) {
      var el = document.createElement('div');
      // cls＝必ず出す印（ok・ng・sel）／look＝見た目だけ変える（nb＝となりの町名・重なったら出さない）
      el.className = 'lb' + (l.cls ? ' ' + l.cls : '') + (l.look ? ' ' + l.look : '');
      el.textContent = l.text;
      return { l: l, el: el };
    });
    labelBox.textContent = '';
    labels.forEach(function (x) { labelBox.appendChild(x.el); });
    labels.sort(function (a, b) { return (b.l.cls ? 1e6 : b.l.pri || 0) - (a.l.cls ? 1e6 : a.l.pri || 0); });
    whenLoaded(drawLabels);
  }

  function drawLabels() {
    if (!labels.length || !map) return;
    var W = labelBox.clientWidth, H = labelBox.clientHeight, placed = [];
    labels.forEach(function (x) {
      var p = map.project(x.l.at);
      var big = !!x.l.cls;
      var w = x.l.text.length * (big ? 15 : 12.5) + (big ? 18 : 4), h = big ? 24 : 16;
      // 答えの名前（ok・ng）は少し上にずらして出しているので、重なりを調べる枠も上にずらす
      var dy = x.l.cls === 'ok' || x.l.cls === 'ng' ? -h * 0.85 : 0;
      var box = [p.x - w / 2, p.y - h / 2 + dy, p.x + w / 2, p.y + h / 2 + dy];
      var out = box[2] < 0 || box[3] < 0 || box[0] > W || box[1] > H;
      var hit = !big && placed.some(function (q) { return box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]; });
      if (out || hit) { x.el.style.display = 'none'; return; }
      placed.push(box);
      x.el.style.display = '';
      x.el.style.left = p.x + 'px';
      x.el.style.top = p.y + 'px';
    });
  }

  function applyPhoto() {
    map.setLayoutProperty('photo', 'visibility', photoOn ? 'visible' : 'none');
    var op = ['case', ['==', STATE, ''], photoOn ? 0.08 : 1, photoOn ? 0.55 : 1];
    map.setPaintProperty('area-fill', 'fill-opacity', op);
    map.setPaintProperty('ctx-fill', 'fill-opacity', photoOn ? 0.08 : 1);
    map.setPaintProperty('area-line', 'line-color', photoOn ? '#ffffff' : areaTone);
    map.setPaintProperty('ctx-line', 'line-color', photoOn ? '#ffffff' : '#c0c8d1');
    map.setPaintProperty('road-line', 'line-color', photoOn ? '#ffe9a8' : roadTone);
  }
  function togglePhoto() {
    photoOn = !photoOn;
    whenLoaded(applyPhoto);
    return photoOn;
  }

  function onTap(f) { tapFn = f; }
  function resize() { if (map) map.resize(); }

  return {
    show: show, fit: fit, fitHome: fitHome, fitRoad: fitRoad, mark: mark, clearMarks: clearMarks, highlightRoad: highlightRoad,
    reveal: reveal, setLabels: setLabels, togglePhoto: togglePhoto, isPhoto: function () { return photoOn; },
    onTap: onTap, resize: resize
  };
})();
