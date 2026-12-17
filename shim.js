/* MyBudget data layer.
 * Gives the dashboard code the same small `dash` API it had as a Claude artifact,
 * but reads and writes the Google Sheet through your own Apps Script web app.
 * Last data is kept on this phone, so the app draws at once and refreshes in the background. */
(function () {
  'use strict';
  var CFG_KEY = 'mb.cfg.v1';
  var DATA_KEY = 'mb.data.v1';
  var loaders = {}, calcs = {}, draws = {}, onDataFns = [];
  var raw = null, savedAt = 0, fetchError = '', inflight = null, refreshing = false;
  var memo = {}, params = {};
  var frame = 0;

  var readJSON = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var cfg = readJSON(CFG_KEY);
  /* One-tap connect: the sheet's "Connect phone" QR opens this page with #u=<web app>&k=<key>.
     The part after # never leaves the phone; it is saved here, then wiped from the address bar. */
  /* Reads a "Connect phone" link (…#u=<web app>&k=<key>) and returns {url, key}, or null. */
  var parseConnectLink = function (text) {
    var s = String(text || '').trim();
    var at = s.indexOf('#');
    var h = at >= 0 ? s.slice(at + 1) : s;
    if (h.indexOf('u=') < 0 || h.indexOf('k=') < 0) return null;
    var q = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) { try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* ignore */ } } });
    if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(q.u || '') && /^[a-f0-9]{24,80}$/i.test(q.k || '')) return {url: q.u, key: q.k};
    return null;
  };
  (function () {
    if (location.hash.indexOf('u=') < 0) return;
    var c = parseConnectLink(location.hash);
    if (c) { cfg = c; localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); localStorage.removeItem(DATA_KEY); }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
  })();
  var cached = readJSON(DATA_KEY);
  if (cached && cached.data) { raw = cached.data; savedAt = cached.savedAt || 0; }

  var configured = function () { return !!(cfg && cfg.url && cfg.key); };

  /* ---------- Sources ---------- */
  var sourceData = function (id) {
    if (!raw) {
      if (fetchError) return {status: 'error', data: [], message: fetchError, refreshing: false};
      return {status: 'loading', data: [], refreshing: false};
    }
    if (memo[id]) return memo[id];
    var out;
    try {
      var res = loaders[id]({answer: {values: raw[id] || []}});
      var rows = res && Array.isArray(res.rows) ? res.rows : [];
      rows.columns = res && res.columns;
      out = {status: 'ok', data: rows, refreshing: refreshing};
    } catch (e) {
      out = {status: 'error', data: [], message: String(e && e.message || e), refreshing: refreshing};
    }
    memo[id] = out;
    return out;
  };
  var calcData = function (id) {
    if (memo[id]) return memo[id];
    var spec = calcs[id];
    var ins = spec.inputs.map(function (i) { return dash.data(i); });
    var bad = ins.find(function (d) { return d.status !== 'ok'; });
    if (bad) return {status: bad.status, data: null, message: bad.message, refreshing: refreshing};
    var out;
    try { out = {status: 'ok', data: spec.fn.apply(null, ins.map(function (d) { return d.data; })), refreshing: refreshing}; }
    catch (e) { console.error(id, e); out = {status: 'error', data: null, message: String(e && e.message || e), refreshing: refreshing}; }
    memo[id] = out;
    return out;
  };

  /* ---------- Drawing ---------- */
  var runDraw = function (name) {
    var fn = draws[name];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach(function (e) {
      try { fn(e); } catch (err) { console.error('draw ' + name, err); }
    });
  };
  var renderAll = function () {
    frame = 0;
    Object.keys(draws).forEach(runDraw);
    onDataFns.forEach(function (fn) { try { fn(); } catch (err) { console.error(err); } });
    syncNote();
  };
  var schedule = function () { if (!frame) frame = requestAnimationFrame(renderAll); };
  var invalidate = function () { memo = {}; schedule(); };

  /* ---------- Network ---------- */
  var ago = function (t) {
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 45) return 'just now';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' h ago';
    return Math.round(h / 24) + ' d ago';
  };
  var syncNote = function () {
    var e = document.getElementById('sync-note');
    if (!e) return;
    e.classList.toggle('is-bad', !!fetchError);
    if (!configured()) { e.textContent = 'Not connected to your sheet yet'; return; }
    if (refreshing && !raw) { e.textContent = 'Loading from your sheet…'; return; }
    var t = savedAt ? 'Updated ' + ago(savedAt) : '';
    if (fetchError) e.textContent = (t ? t + ' · ' : '') + fetchError;
    else e.textContent = refreshing ? (t ? t + ' · refreshing…' : 'Refreshing…') : t;
  };
  var accept = function (data) {
    raw = data;
    savedAt = Date.now();
    fetchError = '';
    try { localStorage.setItem(DATA_KEY, JSON.stringify({data: data, savedAt: savedAt})); } catch (e) { /* storage full: keep going */ }
    invalidate();
  };
  var explain = function (code) {
    if (code === 'bad_key') return 'The access key was refused';
    if (code === 'busy') return 'The sheet is busy, try again';
    return code || 'Something went wrong';
  };
  var fetchAll = function () {
    if (!configured()) return Promise.resolve();
    if (inflight) return inflight;
    refreshing = true; invalidate();
    var url = cfg.url + (cfg.url.indexOf('?') >= 0 ? '&' : '?') + 'token=' + encodeURIComponent(cfg.key) + '&t=' + Date.now();
    inflight = fetch(url, {method: 'GET', redirect: 'follow', cache: 'no-store'})
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) { var er = new Error(explain(j && j.error)); er.mine = true; throw er; }
        accept(j.data);
      })
      .catch(function (e) {
        fetchError = navigator.onLine === false ? 'Offline' : e && e.mine ? e.message : e instanceof SyntaxError ? 'Your sheet\'s web app isn\'t open to the app yet' : 'Couldn\'t reach your sheet';
      })
      .then(function () { refreshing = false; inflight = null; invalidate(); });
    return inflight;
  };
  var write = function (action, payload) {
    if (!configured()) return Promise.reject(new Error('Connect your sheet first.'));
    var body = Object.assign({token: cfg.key, action: action, requestId: (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now())}, payload);
    var send = function () {
      return fetch(cfg.url, {method: 'POST', redirect: 'follow', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(body)})
        .then(function (r) { return r.json(); });
    };
    return send().catch(function () { return send(); }).then(function (j) {
      if (!j || !j.ok) throw new Error(explain(j && j.error));
      if (j.data) accept(j.data);
      return j.result || {};
    }, function (e) {
      if (navigator.onLine === false) throw new Error('You\'re offline. Nothing was saved.');
      throw new Error('Couldn\'t reach your sheet. Check the Activity tab before trying again.');
    });
  };

  /* ---------- Public API ---------- */
  window.dash = {
    colors: ['#0284C7', '#F59E0B', '#0D9488', '#DC2626', '#22C55E', '#EC4899', '#FACC15', '#57534E'],
    loader: function (id, spec) { loaders[id] = spec.fn; },
    calc: function (id, spec) { calcs[id] = spec; },
    data: function (id) {
      if (loaders[id]) return sourceData(id);
      if (calcs[id]) return calcData(id);
      return {status: 'missing', data: [], refreshing: false};
    },
    draw: function (name, fn) { if (fn) draws[name] = fn; runDraw(name); },
    onData: function (fn) { onDataFns.push(fn); try { fn(); } catch (e) { console.error(e); } },
    refresh: function () { fetchAll(); },
    params: function () { return params; },
    setParams: function (p) { Object.assign(params, p); invalidate(); },
    resetParams: function () { params = {}; invalidate(); },
    setLink: function (name) { try { history.replaceState(null, '', name && name !== 'overview' ? '#' + name : location.pathname + location.search); } catch (e) { /* ignore */ } },
    _start: function () {
      renderAll();
      if (!configured()) { if (window.MB && MB.showSetup) MB.showSetup(); return; }
      fetchAll();
    }
  };

  window.MB = {
    api: {configured: configured, write: write, refresh: fetchAll, raw: function () { return raw; }},
    getConfig: function () { return cfg ? {url: cfg.url, key: cfg.key} : null; },
    setConfig: function (c) { cfg = c; localStorage.setItem(CFG_KEY, JSON.stringify(c)); localStorage.removeItem(DATA_KEY); raw = null; fetchError = ''; invalidate(); return fetchAll(); },
    parseConnectLink: parseConnectLink,
    lastError: function () { return fetchError; },
    hasData: function () { return !!raw; }
  };

  var lastResize = 0;
  window.addEventListener('resize', function () { var w = window.innerWidth; if (w !== lastResize) { lastResize = w; schedule(); } });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && configured() && Date.now() - savedAt > 30000) fetchAll();
  });
  window.addEventListener('online', function () { if (configured()) fetchAll(); });
  setInterval(syncNote, 30000);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    var reg = null;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(function (r) { reg = r; r.update().catch(function () { /* offline */ }); }).catch(function () { /* ignore */ });
    });
    /* Look for a new version every time the app comes back on screen, not only when it is opened fresh. */
    document.addEventListener('visibilitychange', function () { if (!document.hidden && reg) reg.update().catch(function () { /* offline */ }); });
    /* When a new version takes over, reload once so it shows straight away, but never in the middle of logging. */
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    var inUse = function () {
      var t = document.getElementById('talk-sheet'), f = document.getElementById('log-sheet');
      return (t && !t.hidden) || (f && !f.hidden);
    };
    var reloadWhenFree = function () {
      if (reloaded) return;
      if (inUse()) { setTimeout(reloadWhenFree, 1500); return; }
      reloaded = true; location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadController) reloadWhenFree(); });
  }
})();
