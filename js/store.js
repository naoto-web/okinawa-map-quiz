// store.js — 成績をスマホの中（IndexedDB）に残す。localStorage は使わない（自作アプリ全部で分け合っていて満杯のため）
// 形：{ items: { キー: { ok:正解の回数, ng:まちがいの回数, last:'ok'|'ng', d:'最後に解いた日' } }, days: { '2026-12-13': [解いた数, 正解数] } }
// キー：c:市町村コード／r:道路のid／m:市町村コード:町名
var Store = (function () {
  var data = { items: {}, days: {} };
  var isReady = false, readyFns = [];

  function norm() {
    data = data || {};
    data.items = data.items || {};
    data.days = data.days || {};
  }

  function db() {
    return new Promise(function (ok, ng) {
      var rq = indexedDB.open('okimap', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { ng(rq.error); };
    });
  }

  function setReady() {
    isReady = true;
    readyFns.splice(0).forEach(function (f) { f(); });
  }

  db().then(function (d) {
    var rq = d.transaction('kv').objectStore('kv').get('stats');
    rq.onsuccess = function () {
      if (rq.result) { data = rq.result; norm(); }
      setReady();
    };
    rq.onerror = function () {
      UI.toast('成績が読めません：' + rq.error);
      setReady();
    };
  }).catch(function (e) {
    UI.toast('成績が読めません：' + e);
    setReady();
  });

  function save() {
    db().then(function (d) {
      var tx = d.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(JSON.parse(JSON.stringify(data)), 'stats');
      tx.onerror = function () { UI.toast('成績を保存できません：' + tx.error); };
    }).catch(function (e) { UI.toast('成績を保存できません：' + e); });
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function get(key) { return data.items[key] || null; }

  function record(key, ok) {
    var it = data.items[key] = data.items[key] || { ok: 0, ng: 0, last: '', d: '' };
    if (ok) it.ok++; else it.ng++;
    it.last = ok ? 'ok' : 'ng';
    it.d = today();
    var day = data.days[today()] = data.days[today()] || [0, 0];
    day[0]++;
    if (ok) day[1]++;
    save();
  }

  // キーの一覧について「覚えた（最後が正解）」「苦手（最後がまちがい）」の数
  function count(keys) {
    var r = { ok: 0, ng: 0 };
    keys.forEach(function (k) {
      var it = data.items[k];
      if (it && it.last === 'ok') r.ok++;
      if (it && it.last === 'ng') r.ng++;
    });
    return r;
  }

  // 頭が prefix のキーを数える（町名は地図を読み込む前でも数えられるように）
  // skip：数えないキー（{ キー: true }）。skip.std が true なら、標準でまとめた町名（m:コード:std:名前）も数えない
  function countPrefix(prefix, skip) {
    var r = { ok: 0, ng: 0 };
    Object.keys(data.items).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) return;
      if (skip && (skip[k] || (skip.std && k.indexOf(prefix + 'std:') === 0))) return;
      if (data.items[k].last === 'ok') r.ok++;
      if (data.items[k].last === 'ng') r.ng++;
    });
    return r;
  }

  function all() { return data.items; }
  function dump() { return JSON.parse(JSON.stringify(data)); }
  function replace(obj) { data = obj; norm(); save(); }
  function ready(f) { if (isReady) f(); else readyFns.push(f); }

  return { ready: ready, get: get, record: record, count: count, countPrefix: countPrefix, all: all, dump: dump, replace: replace, today: today };
})();
