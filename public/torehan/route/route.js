/*
 * route.js — とれはんっ！ 地図ルート（ウェブ版・Rev844）の画面
 *
 * 2026-11-08 ユーザー指示（逐語）:
 *   「3については許可するのであなたで実装して」「挙動は参考に渡したサイトを解析して真似して」
 *   「あとで私の経験則によるルートの重み付けなどを行います」→ 重みは route-weights.js の 1 か所だけ
 *   「一応言うけどマップのルート作成の方も同じようにウェブ版だけログインして保存できるようにしてね」〔OK-63〕
 *   「アプリに取り込むときは今ある書き込みを上書きする形で、その場合は必ず警告を出して欲しい」〔OK-66〕
 *   「一時保存は1週間にしよう、これは利用者が見逃さないように注記わかりやすくしておいて」〔OK-67〕
 *
 * 作り:
 *   ・地図＝maps/*.json（アプリの地図と同じ座標）。書き込みはアプリのペンと同じ形（t:p/r/a/x）。
 *   ・保存＝ログインなし: この端末の localStorage／Google ログイン: web_route_plans（本人だけ）。
 *   ・アプリへ＝create_route_share（7 日の一時保存）→ 合言葉（QR／スマホはアプリを直接開く）。
 *   ・サーバーから来た文字は textContent でだけ入れる（innerHTML に入れない）。
 */
(function () {
  'use strict';

  var W = window.ROUTE_WEIGHTS, RC = window.RouteCore;
  var SB = 'https://vuazrgebojcnyjcnhpuq.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_pin4V9zyMx6el2Z_fswzUA_dXlom2jf'; /* 公開用のキー（publishable）＝ページに載せてよい物 */
  var SBJS_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.108.2/dist/umd/supabase.js';
  var SBJS_SRI = 'sha384-nD3dwv4+ZqdYnmZKe/249ImlV04om7xTCcsoSeQYI+RO+XlKPoqAWaJR1M5SJH9p';
  var PAGE_URL = 'https://rurifukuro.github.io/torehan/route/'; /* QR は常に本番の中継 URL */
  var AUTH_KEY = 'torehan.route.auth';
  var PLAN_PREFIX = 'torehan.route.plan.v1:';
  var VIEW_KEY = 'torehan.route.view.v1';
  var APP_LINK = 'torehan://routemap?share='; // Rev844: code= はグループ招待（ListScreen の parseJoinCode）が経路を見ずに拾う＝share= にする
  var PLAN_MAX_BYTES = 1000000; /* web_route_plans は 1 MB まで */

  /* 2026-12-06：重要度 4 段（ふつう・銅・銀・金）をやめて、アプリと同じ★（お気に入り）1 つにした。
     登録したマスの塗りは 1 色（Claude 案＝白い文字が読める濃さ）。マスには★を描かない
     （アプリ Rev446 と同じ＝小さいマスの見た目が崩れるため）。 */
  var REG_FILL = '#0A84FF';
  var FAV_ADD = 'お気に入りに追加', FAV_REMOVE = 'お気に入りから外す'; /* アプリの favorite_add／favorite_remove と同じ文 */
  /* 前の保存（重要度 tier）の読み替え：銅・銀・金 → ★／ふつう・無し → ★なし。新しい保存には tier を書かない */
  function starOf(c) {
    if (typeof c.star === 'boolean') return c.star;
    return c.tier === 'bronze' || c.tier === 'silver' || c.tier === 'gold';
  }
  /* ★のボタンの見た目をそろえる。label＝true ならアプリと同じく読み上げ名を「追加／外す」で切り替える。
     false なら見える文字が名前で、押されているかを aria-pressed で伝える（貼り付けの欄） */
  function setFav(b, on, label) {
    b.classList.toggle('on', !!on);
    var ic = b.querySelector('.ic');
    if (ic) ic.textContent = on ? '★' : '☆';
    if (label) b.setAttribute('aria-label', on ? FAV_REMOVE : FAV_ADD);
    else b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  var TOOLS = [['move', '移動'], ['pen', 'ペン'], ['rect', '四角'], ['arrow', '矢印'], ['text', '文字'], ['erase', '消しゴム']];
  var WIDTH_NAMES = ['細', '中', '太'];
  var SIZE_NAMES = ['小', '中', '大'];
  var WEEK = ['日', '月', '火', '水', '木', '金', '土'];

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 何もしない */ } }
  function r1(v) { return Math.round(v * 10) / 10; }
  var params = new URLSearchParams(location.search);

  function isMobile() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; /* iPadOS はデスクトップを名乗る */
  }
  var toastTimer = 0;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  /* ダイアログ: × と外側タップで閉じる（UI-DISMISS）・Esc でも閉じる */
  var openOv = null;
  function showOv(id) { hideOv(); openOv = $(id); openOv.hidden = false; }
  function hideOv() { if (openOv) { openOv.hidden = true; openOv = null; } }
  Array.prototype.forEach.call(document.querySelectorAll('.ov'), function (ov) {
    ov.addEventListener('click', function (e) {
      if (e.target === ov || (e.target.closest && e.target.closest('[data-close]'))) hideOv();
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideOv(); });

  /* App Store のキャンペーン計測（R61）＝ct=routemap。analytics.js は ct 済みのリンクを触らない。
   * Rev848: ページ URL に ?src= があればそれを優先する（X 広告・LP など送客元ごとに分けて数える＝analytics.js の defaultCt と同じ考え）。
   *   値は英数字・_・- の 40 字までに削る（ct はそのまま App Store Connect に載る）。 */
  function tagStoreLinks() {
    var ct = 'routemap';
    try {
      var s = (new URLSearchParams(location.search).get('src') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (s) ct = s;
    } catch (e) { /* 読めなければ既定のまま */ }
    var links = document.querySelectorAll('a[href*="apps.apple.com"]');
    for (var i = 0; i < links.length; i++) {
      var u;
      try { u = new URL(links[i].href); } catch (e) { continue; }
      if (u.searchParams.has('ct')) continue;
      u.searchParams.set('pt', '128997588');
      u.searchParams.set('ct', ct);
      u.searchParams.set('mt', '8');
      links[i].href = u.toString();
    }
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var hh = ('0' + d.getHours()).slice(-2), mm = ('0' + d.getMinutes()).slice(-2);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日(' + WEEK[d.getDay()] + ') ' + hh + ':' + mm;
  }
  function fmtCode(c) { return String(c || '').slice(0, 4) + ' ' + String(c || '').slice(4); }
  function grpLabel(key) { return String(key || '').split('|').join('・'); }
  function shortDate(s) { var p = String(s || '').split('-'); return p.length === 3 ? (+p[1]) + '/' + (+p[2]) : ''; }

  /* 二度押しで実行する（消す系）。4 秒で元に戻る。 */
  function armed(btn, label, sure, action) {
    var timer = 0;
    btn.addEventListener('click', function () {
      if (!btn.classList.contains('armed')) {
        btn.classList.add('armed'); btn.textContent = sure;
        clearTimeout(timer);
        timer = setTimeout(function () { btn.classList.remove('armed'); btn.textContent = label; }, 4000);
        return;
      }
      clearTimeout(timer);
      btn.classList.remove('armed'); btn.textContent = label;
      action();
    });
  }

  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone, function () { toast('コピーできませんでした'); });
      return;
    }
    var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); onDone(); } catch (e) { toast('コピーできませんでした'); }
    document.body.removeChild(ta);
  }

  /* アプリを開く（本人のタップの中で呼ぶ）。1.6 秒たってもページが前面ならストアを案内する */
  function openApp(url) {
    var t0 = Date.now();
    var timer = setTimeout(function () {
      if (!document.hidden && Date.now() - t0 < 4000) showOv('openOv');
    }, 1600);
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearTimeout(timer); }, { once: true });
    window.addEventListener('pagehide', function () { clearTimeout(timer); }, { once: true });
    location.href = url;
  }

  /* 公開 RPC（ログイン不要の 2 本）は fetch で直接呼ぶ＝supabase-js を読まずに済む */
  function rpc(name, body) {
    return fetch(SB + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) throw new Error((j && j.message) || ('http_' + r.status));
        return j;
      });
    });
  }

  var qrLoaded = null;
  function loadQr() {
    if (window.QRCore) return Promise.resolve();
    if (qrLoaded) return qrLoaded;
    qrLoaded = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = '/torehan/circle-db/qrcore.js'; s.onload = function () { res(); }; s.onerror = function () { qrLoaded = null; rej(new Error('qr')); };
      document.head.appendChild(s);
    });
    return qrLoaded;
  }
  function drawQr(text) {
    var svg = $('qrSvg');
    var q = window.QRCore.create(text, { errorCorrectionLevel: 'L' });
    var size = q.modules.size, m = 4, path = '';
    for (var r = 0; r < size; r++) for (var c = 0; c < size; c++) {
      if (q.modules.get(r, c)) path += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    }
    var full = size + m * 2;
    svg.setAttribute('viewBox', '0 0 ' + full + ' ' + full);
    svg.innerHTML = '<rect width="' + full + '" height="' + full + '" fill="#fff"/><path fill="#0c1a38" d="' + path + '"/>';
  }

  var IDX = null; /* maps/index.json */
  function loadIndex() {
    if (IDX) return Promise.resolve(IDX);
    return fetch('maps/index.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('index');
      return r.json();
    }).then(function (j) { IDX = j; return j; });
  }
  function evName(e) { return e ? (e.type + ' ' + e.label) : ''; }

  // ════════════════════════════════════════════════════════════════════════
  //  中継（?share=CODE）＝スマホで QR を読んだ人が着くページ
  // ════════════════════════════════════════════════════════════════════════
  if (params.has('share')) {
    $('plan').hidden = true; $('bar').hidden = true; $('relay').hidden = false;
    document.body.style.paddingBottom = '0';
    tagStoreLinks();
    var shareCode = String(params.get('share') || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    var showNg = function (msg) {
      $('r_lead').textContent = msg;
      $('r_ok').hidden = true; $('r_ng').hidden = false;
      $('r_code').value = shareCode;
    };
    $('r_retry').addEventListener('click', function () {
      var c = String($('r_code').value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
      if (c.length !== 8) { toast('合言葉は 8 文字です'); return; }
      location.href = '?share=' + encodeURIComponent(c);
    });
    $('r_code').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('r_retry').click(); });
    if (shareCode.length !== 8) {
      showNg('合言葉が正しくありません。8 文字の合言葉を入れてください。');
      return;
    }
    Promise.all([rpc('get_route_share', { p_code: shareCode }), loadIndex().catch(function () { return null; })]).then(function (a) {
      var s = a[0];
      if (!s || typeof s !== 'object' || !Array.isArray(s.marks)) {
        showNg('この合言葉は見つからないか、期限（作ってから 7 日）が切れています。ウェブでもう一度「とれはんっ！に送る」を押して、新しい合言葉を作ってください。');
        return;
      }
      var e = null;
      (IDX && IDX.events || []).forEach(function (x) { if (x.id === s.event_id) e = x; });
      var where = (e ? evName(e) : String(s.event_id)) + ' ' + s.day + '日目 ' + grpLabel(s.mega_key);
      $('r_lead').textContent = where + ' のルート（書き込み ' + s.marks.length + ' 本）を、とれはんっ！の地図に取り込めます。';
      $('r_where').textContent = where;
      $('r_exp').textContent = fmtDate(s.expires_at);
      var link = APP_LINK + encodeURIComponent(shareCode);
      $('r_open').href = link;
      $('r_open').addEventListener('click', function (ev) {
        ev.preventDefault();
        if (!isMobile()) { toast('スマホのとれはんっ！で開いてください（このページをスマホで開く）'); return; }
        openApp(link);
      });
      $('r_ok').hidden = false;
    }).catch(function () {
      showNg('読み込めませんでした。通信状態を確かめて、もう一度開いてください。');
    });
    return;
  }

  // ════════════════════════════════════════════════════════════════════════
  //  ルート作り
  // ════════════════════════════════════════════════════════════════════════
  tagStoreLinks();
  var cv = $('cv'), ctx = cv.getContext('2d');
  var S = {
    ev: null, day: 1, gk: '',
    tool: 'move', color: RC.MARK_COLORS[0], widthIdx: 1,
    picking: false, busy: false
  };
  var maps = {};     /* file → 地図 */
  var mapLoads = {}; /* file → Promise */
  var grids = {};    /* file → buildGrid の結果 */
  var cellKeys = {}; /* file → Map('hall|col|spot' → ci) */
  var idxCache = {}; /* 'ev|day' → buildSpaceIndex */
  var plan = null;
  var undo = [];

  function dayObj() {
    if (!S.ev) return null;
    var d = null;
    S.ev.days.forEach(function (x) { if (x.day === S.day) d = x; });
    return d;
  }
  function grpObj(day, gk) {
    var d = null;
    (S.ev ? S.ev.days : []).forEach(function (x) { if (x.day === day) d = x; });
    if (!d) return null;
    var g = null;
    d.groups.forEach(function (x) { if (x.key === gk) g = x; });
    return g;
  }
  function curKey() { return S.day + '|' + S.gk; }
  function curMap() { var g = grpObj(S.day, S.gk); return g ? maps[g.file] || null : null; }
  function curFile() { var g = grpObj(S.day, S.gk); return g ? g.file : ''; }
  function whereText() { return evName(S.ev) + ' ' + S.day + '日目 ' + grpLabel(S.gk); }

  function loadMap(file) {
    if (maps[file]) return Promise.resolve(maps[file]);
    if (mapLoads[file]) return mapLoads[file];
    mapLoads[file] = fetch('maps/' + file).then(function (r) {
      if (!r.ok) throw new Error('map');
      return r.json();
    }).then(function (m) { maps[file] = m; return m; }).catch(function (e) { delete mapLoads[file]; throw e; });
    return mapLoads[file];
  }
  function ensureEventMaps(e) {
    var files = [];
    e.days.forEach(function (d) { d.groups.forEach(function (g) { if (files.indexOf(g.file) < 0) files.push(g.file); }); });
    return Promise.all(files.map(loadMap));
  }
  function cellIndex(file) {
    if (cellKeys[file]) return cellKeys[file];
    var m = maps[file], ix = new Map();
    if (!m) return ix;
    m.cells.forEach(function (c, ci) { ix.set((m.halls[c[4]] || '') + '|' + c[5] + '|' + c[6], ci); });
    cellKeys[file] = ix;
    return ix;
  }
  function circleCi(c) {
    var g = grpObj(c.day, c.gk);
    if (!g || !maps[g.file]) return -1;
    var ci = cellIndex(g.file).get(c.hall + '|' + c.col + '|' + c.spot);
    return ci == null ? -1 : ci;
  }
  function spaceIndexFor(day) {
    var k = S.ev.id + '|' + day;
    if (idxCache[k]) return idxCache[k];
    var d = null;
    S.ev.days.forEach(function (x) { if (x.day === day) d = x; });
    if (!d) return null;
    for (var i = 0; i < d.groups.length; i++) if (!maps[d.groups[i].file]) return null;
    idxCache[k] = RC.buildSpaceIndex(d.groups.map(function (g) { return { key: g.key, map: maps[g.file] }; }));
    return idxCache[k];
  }
  function parseCtx() {
    return {
      dates: S.ev.days.map(function (d) { return d.date; }),
      defaultDay: S.day,
      indexForDay: spaceIndexFor,
      ignoreWords: [S.ev.id, S.ev.label]
    };
  }
  function itemGk(it) {
    var d = null;
    S.ev.days.forEach(function (x) { if (x.day === it.day) d = x; });
    return d && d.groups[it.gi] ? d.groups[it.gi].key : '';
  }

  // ── 保存（この端末＋ログイン時はアカウント） ──────────────────────────────
  var sb = null, user = null, authPending = false, authReady = false, authChain = Promise.resolve(), quietSignOut = false;
  function emptyPlan() { return { v: 1, circles: [], start: {}, back: false, pens: {}, routes: {}, updated: 0 }; }
  function normPlan(p) {
    var q = emptyPlan();
    if (!p || typeof p !== 'object') return q;
    if (Array.isArray(p.circles)) q.circles = p.circles.filter(function (c) {
      return c && typeof c === 'object' && typeof c.id === 'string' && typeof c.col === 'string' && typeof c.spot === 'number';
    }).map(function (c) {
      return {
        id: c.id, day: +c.day || 1, gk: String(c.gk || ''), hall: String(c.hall || ''), col: c.col, spot: c.spot,
        ab: c.ab === 'a' || c.ab === 'b' || c.ab === 'ab' ? c.ab : '',
        name: String(c.name || '').slice(0, 40), star: starOf(c),
        visited: !!c.visited, notes: String(c.notes || '').slice(0, 500)
      };
    });
    if (p.start && typeof p.start === 'object') q.start = p.start;
    q.back = !!p.back;
    if (p.pens && typeof p.pens === 'object') Object.keys(p.pens).forEach(function (k) { q.pens[k] = RC.sanitizeMarks(p.pens[k]); });
    if (p.routes && typeof p.routes === 'object') Object.keys(p.routes).forEach(function (k) {
      var r = p.routes[k];
      if (r && Array.isArray(r.marks) && Array.isArray(r.legs)) q.routes[k] = r;
    });
    q.updated = +p.updated || 0;
    return q;
  }
  function planKey(evId) { return PLAN_PREFIX + (user ? 'u_' + user.id + ':' : '') + evId; }
  function anonKey(evId) { return PLAN_PREFIX + evId; }
  function readLocal(k) { try { var s = lsGet(k); return s ? normPlan(JSON.parse(s)) : null; } catch (e) { return null; } }
  function hasContent(p) {
    return !!p && (p.circles.length > 0 || Object.keys(p.pens).some(function (k) { return p.pens[k].length > 0; }) || Object.keys(p.routes).length > 0);
  }

  var cloudTimer = 0, cloudBusy = null, saveState = '';
  function save() {
    if (!plan || !S.ev) return;
    plan.updated = Date.now();
    var s = JSON.stringify(plan);
    if (!lsSet(planKey(S.ev.id), s)) toast('この端末に保存できませんでした（ブラウザの保存領域がいっぱいです）');
    if (user && sb) {
      clearTimeout(cloudTimer);
      saveState = 'wait'; renderSaveWhere();
      cloudTimer = setTimeout(cloudSave, 1500);
    }
  }
  function cloudSave() {
    cloudTimer = 0;
    if (!user || !sb || !plan || !S.ev) return Promise.resolve();
    var s = JSON.stringify(plan);
    if (new Blob([s]).size > PLAN_MAX_BYTES) {
      saveState = 'big'; renderSaveWhere();
      toast('保存できる大きさ（1MB）を超えました。ペンの書き込みを減らしてください。');
      return Promise.resolve();
    }
    var evId = S.ev.id, uid = user.id;
    saveState = 'saving'; renderSaveWhere();
    cloudBusy = sb.from('web_route_plans').upsert({ user_id: uid, event_id: evId, plan: JSON.parse(s) }, { onConflict: 'user_id,event_id' })
      .then(function (res) {
        if (res.error) throw res.error;
        saveState = 'ok';
      }).catch(function (e) {
        saveState = 'err';
        var msg = String((e && e.message) || '');
        toast(msg.indexOf('web_route_plans_full') >= 0 ? '保存できるイベントは 50 件までです' : 'アカウントに保存できませんでした（この端末には保存してあります）');
      }).then(function () { cloudBusy = null; renderSaveWhere(); });
    return cloudBusy;
  }
  function flushCloud() {
    if (cloudTimer) { clearTimeout(cloudTimer); return cloudSave(); }
    return cloudBusy || Promise.resolve();
  }
  /* 2 つの計画を合わせる（同じスペースは base を残す・base に無い地図のペン／ルート／出発地点は add から） */
  function mergePlans(base, add) {
    var keyOf = function (c) { return [c.day, c.gk, c.hall, c.col, c.spot, c.ab].join('|'); };
    var have = {}, n = 0;
    base.circles.forEach(function (c) { have[keyOf(c)] = 1; });
    add.circles.forEach(function (c) { if (!have[keyOf(c)]) { base.circles.push(c); have[keyOf(c)] = 1; n++; } });
    Object.keys(add.pens).forEach(function (k) { if (!(base.pens[k] && base.pens[k].length) && add.pens[k].length) { base.pens[k] = add.pens[k]; n++; } });
    Object.keys(add.routes).forEach(function (k) { if (!base.routes[k]) base.routes[k] = add.routes[k]; });
    Object.keys(add.start).forEach(function (k) { if (!base.start[k]) base.start[k] = add.start[k]; });
    return n;
  }
  var loadToken = 0;
  function loadPlan() {
    var evId = S.ev.id, token = ++loadToken;
    plan = readLocal(planKey(evId)) || emptyPlan();
    undo = [];
    if (!user || !sb) { saveState = ''; return Promise.resolve(); }
    saveState = 'loading'; renderSaveWhere();
    return sb.from('web_route_plans').select('plan,updated_at').eq('event_id', evId).maybeSingle().then(function (res) {
      if (res.error) throw res.error;
      if (token !== loadToken) return;
      var cloud = res.data && res.data.plan ? normPlan(res.data.plan) : null;
      var changed = false;
      if (cloud && cloud.updated >= plan.updated) plan = cloud;
      else if (hasContent(plan)) changed = true; /* この端末の方が新しい＝上げる */
      var anon = readLocal(anonKey(evId));
      if (hasContent(anon)) {
        var n = mergePlans(plan, anon);
        lsDel(anonKey(evId));
        if (n > 0) { toast('この端末で作った登録を、アカウントに移しました'); changed = true; }
      }
      lsSet(planKey(evId), JSON.stringify(plan));
      saveState = 'ok';
      if (changed) save();
    }).catch(function () {
      if (token === loadToken) { saveState = 'err'; toast('アカウントから読み込めませんでした（この端末の内容を表示しています）'); }
    }).then(function () { if (token === loadToken) renderAll(); });
  }

  // ── Google ログイン（supabase-js は使う時だけ読み込む） ─────────────────
  var sbLoading = null;
  function loadSbJs() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    if (sbLoading) return sbLoading;
    sbLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = SBJS_URL; s.integrity = SBJS_SRI; s.crossOrigin = 'anonymous';
      s.onload = function () { res(); };
      s.onerror = function () { sbLoading = null; rej(new Error('sbjs')); };
      document.head.appendChild(s);
    });
    return sbLoading;
  }
  function onAuth(session) {
    var u = session && session.user && !session.user.is_anonymous ? session.user : null;
    var oldId = user ? user.id : null;
    if ((u ? u.id : null) === oldId && authReady) return Promise.resolve();
    user = u ? { id: u.id, email: u.email || '' } : null;
    authPending = true; renderAcct();
    if (!user) {
      if (oldId && !quietSignOut) toast('ログアウトしました');
      quietSignOut = false;
    }
    var p = S.ev ? loadPlan() : Promise.resolve();
    return p.then(function () { authPending = false; authReady = true; renderAll(); });
  }
  function initAuth() {
    if (sb) return Promise.resolve();
    return loadSbJs().then(function () {
      if (sb) return;
      sb = window.supabase.createClient(SB, SUPABASE_KEY, { auth: {
        flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY } });
      return new Promise(function (resolve) {
        var first = true;
        sb.auth.onAuthStateChange(function (ev, session) {
          /* コールバックの中で supabase を呼ぶと詰まるので、外に出して順番に処理する */
          setTimeout(function () {
            authChain = authChain.then(function () { return onAuth(session); }).then(function () {
              if (first) { first = false; resolve(); }
            });
          }, 0);
        });
      });
    }).then(function () {
      if (params.has('error')) toast('ログインできませんでした');
      if (params.has('code') || params.has('error')) {
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* 何もしない */ }
      }
    });
  }
  $('loginBtn').addEventListener('click', function () {
    var b = $('loginBtn');
    b.disabled = true;
    initAuth().then(function () {
      /* 戻り先は常に本番のこのページ（Supabase の許可リストに入れる URL） */
      return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: PAGE_URL } });
    }).then(function (res) {
      if (res && res.error) throw res.error;
    }).catch(function () { b.disabled = false; toast('ログインできませんでした'); });
  });
  function forgetUserCache(uid) {
    try {
      var pre = PLAN_PREFIX + 'u_' + uid + ':', del = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) del.push(k); }
      del.forEach(lsDel);
    } catch (e) { /* 何もしない */ }
  }
  $('logoutBtn').addEventListener('click', function () {
    if (!sb || !user) return;
    var uid = user.id;
    flushCloud().then(function () {
      forgetUserCache(uid); /* 共用の端末に残さない（アカウントには保存済み） */
      return sb.auth.signOut({ scope: 'local' }).catch(function () { /* 失敗してもこの端末のセッションは消える */ });
    });
  });
  var accArmed = false;
  $('delAccBtn').addEventListener('click', function () {
    accArmed = false; $('accGo').textContent = '削除する'; $('accGo').disabled = false; showOv('accOv');
  });
  $('accGo').addEventListener('click', function () {
    var b = $('accGo');
    if (!accArmed) { accArmed = true; b.textContent = '本当に削除する'; return; }
    if (!sb || !user) { hideOv(); return; }
    var uid = user.id;
    b.disabled = true;
    clearTimeout(cloudTimer); cloudTimer = 0;
    sb.rpc('delete_my_web_account').then(function (res) {
      if (res.error) throw res.error;
      var kind = res.data;
      hideOv();
      forgetUserCache(uid);
      // Rev850（R3 Z-2）: サークルDBの「ログインしていない時のリスト」は消さない＝この端末だけにある物で、
      //   サーバーの分は delete_my_web_account が消している。消すと戻せず、説明文・プラポリにも書いていなかった。
      quietSignOut = true;
      return sb.auth.signOut({ scope: 'local' }).catch(function () { /* アカウントごと消えた後は失敗してよい */ }).then(function () {
        lsDel(AUTH_KEY);
        // Rev849（R2 V-8）: 同じ端末のサークルDB側のログインも、消したアカウントのものなら消す（サークルDB側の削除と対称）。
        try {
          var o = JSON.parse(localStorage.getItem('torehan.circledb.auth') || 'null');
          var u = o && (o.user || (o.currentSession && o.currentSession.user));
          if (u && String(u.id) === String(uid)) localStorage.removeItem('torehan.circledb.auth');
        } catch (e) { /* 読めなければ触らない */ }
        toast(kind === 'list_only' ? '保存したルートとリストを削除しました（ゲームのアカウントは残っています）' : 'アカウントを削除しました');
      });
    }).catch(function () { toast('削除できませんでした。もう一度お試しください。'); }).then(function () {
      b.disabled = false; accArmed = false; b.textContent = '削除する';
    });
  });
  function renderAcct() {
    var t = $('acctText');
    if (authPending && sb) {
      t.textContent = 'ログインを確かめています…';
    } else if (user) {
      t.textContent = (user.email || 'Google アカウント') + ' でログイン中。登録・ルート・ペンはアカウントに自動で保存され、別の端末やブラウザでも開けます。';
    } else {
      t.textContent = 'いまの登録は、この端末のこのブラウザにだけ保存されます。Google でログインすると、別の端末やブラウザでも同じ登録・ルートを開けます（ログインはウェブ版だけで使います）。';
    }
    $('loginBtn').hidden = !!user || (authPending && !!sb);
    $('loginBtn').disabled = false;
    $('logoutBtn').hidden = !user;
    $('delAccBtn').hidden = !user;
  }
  function renderSaveWhere() {
    var t = $('saveWhere');
    if (!user) { t.textContent = 'この端末のこのブラウザに自動で保存しています。'; return; }
    var m = { wait: '保存を待っています…', saving: 'アカウントに保存しています…', ok: 'アカウントに保存しました。', err: 'アカウントに保存できませんでした（この端末には保存してあります）。', big: '大きすぎてアカウントに保存できません（1MB まで）。', loading: 'アカウントから読み込んでいます…' };
    t.textContent = m[saveState] || 'アカウントに自動で保存しています。';
  }

  // ── 表示の切り替え（イベント・日・ホール群） ─────────────────────────────
  function saveView() { lsSet(VIEW_KEY, JSON.stringify({ ev: S.ev ? S.ev.id : '', day: S.day, gk: S.gk })); }
  function pickDefaultEvent() {
    var v = null;
    try { v = JSON.parse(lsGet(VIEW_KEY) || 'null'); } catch (e) { v = null; }
    var evs = IDX.events;
    if (v && v.ev) for (var i = 0; i < evs.length; i++) if (evs[i].id === v.ev) return { ev: evs[i], view: v };
    /* 前に見たイベントが無ければ、これから先でいちばん近い回（無ければ最後の回） */
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var best = null, bestT = Infinity;
    evs.forEach(function (e) {
      var last = new Date(e.days[e.days.length - 1].date + 'T23:59:59');
      var first = new Date(e.days[0].date + 'T00:00:00').getTime();
      if (last >= today && first < bestT) { bestT = first; best = e; }
    });
    return { ev: best || evs[evs.length - 1], view: null };
  }
  function setEvent(e, view) {
    S.ev = e;
    var d = e.days[0];
    if (view && view.day) e.days.forEach(function (x) { if (x.day === view.day) d = x; });
    S.day = d.day;
    S.gk = d.groups[0].key;
    if (view && view.gk) d.groups.forEach(function (g) { if (g.key === view.gk) S.gk = g.key; });
    S.picking = false;
    $('evSel').value = e.id;
    saveView();
    var p = loadPlan();
    renderAll();
    return Promise.all([p, showMap()]).then(function () {
      ensureEventMaps(e).then(function () { renderSide(); }).catch(function () { /* 個別の地図で読み直す */ });
    });
  }
  function setDay(day) {
    var d = null;
    S.ev.days.forEach(function (x) { if (x.day === day) d = x; });
    if (!d) return;
    S.day = day; S.gk = d.groups[0].key; S.picking = false;
    saveView(); undo = [];
    renderAll(); showMap();
  }
  function setGroup(gk) {
    S.gk = gk; S.picking = false; undo = [];
    saveView();
    renderAll(); showMap();
  }
  function showMap() {
    var g = grpObj(S.day, S.gk);
    if (!g) return Promise.resolve();
    var want = curKey();
    if (maps[g.file]) { fitView(); renderAll(); return Promise.resolve(); }
    draw();
    return loadMap(g.file).then(function () {
      if (want !== curKey()) return;
      fitView(); renderAll();
    }).catch(function () { toast('地図を読み込めませんでした。ページを開き直してください。'); });
  }
  function renderTabs() {
    var sel = $('evSel');
    if (!sel.options.length) {
      IDX.events.forEach(function (e) {
        var ds = e.days.map(function (d) { return shortDate(d.date); });
        var o = el('option', '', evName(e) + '（' + ds[0] + (ds.length > 1 ? '〜' + ds[ds.length - 1] : '') + '）');
        o.value = e.id;
        sel.appendChild(o);
      });
    }
    sel.value = S.ev.id;
    var dt = $('dayTabs'); dt.textContent = '';
    S.ev.days.forEach(function (d) {
      var b = el('button', 'tab' + (d.day === S.day ? ' on' : ''), d.day + '日目（' + shortDate(d.date) + '）');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', d.day === S.day ? 'true' : 'false');
      b.addEventListener('click', function () { if (d.day !== S.day) setDay(d.day); });
      dt.appendChild(b);
    });
    var gt = $('grpTabs'); gt.textContent = '';
    var d0 = dayObj();
    (d0 ? d0.groups : []).forEach(function (g) {
      var n = plan ? plan.circles.filter(function (c) { return c.day === S.day && c.gk === g.key; }).length : 0;
      var b = el('button', 'tab' + (g.key === S.gk ? ' on' : ''), grpLabel(g.key) + (n ? '（' + n + '）' : ''));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', g.key === S.gk ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (g.key !== S.gk) setGroup(g.key);
        else { fitView(); draw(); } /* 同じタブの再タップ＝全体表示に戻す（UI-TABRESET） */
      });
      gt.appendChild(b);
    });
  }
  $('evSel').addEventListener('change', function () {
    var id = $('evSel').value, e = null;
    IDX.events.forEach(function (x) { if (x.id === id) e = x; });
    if (!e) return;
    flushCloud();
    setEvent(e, null);
  });

  // ── 地図を描く ──────────────────────────────────────────────────────────
  var view = { s: 1, tx: 0, ty: 0, fit: 1 };
  var dpr = 1, cw = 0, ch = 0, hl = null, raf = 0, draft = null;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    var r = cv.getBoundingClientRect();
    var nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    var first = !cw;
    if (!first && (nw !== cw || nh !== ch)) {
      /* 真ん中を保ったまま大きさだけ変える */
      var mx = (cw / 2 - view.tx) / view.s, my = (ch / 2 - view.ty) / view.s;
      view.tx = nw / 2 - mx * view.s; view.ty = nh / 2 - my * view.s;
    }
    cw = nw; ch = nh;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    if (first) fitView();
    draw();
  }
  function fitView() {
    var m = curMap();
    if (!m || !cw) return;
    var s = Math.min(cw / m.w, ch / m.h) * 0.95;
    view.s = s; view.fit = s;
    view.tx = (cw - m.w * s) / 2; view.ty = (ch - m.h * s) / 2;
  }
  function clampScale(s) { return Math.max(view.fit * 0.6, Math.min(view.fit * 16, s)); }
  function zoomAt(sx, sy, f) {
    var ns = clampScale(view.s * f);
    var mx = (sx - view.tx) / view.s, my = (sy - view.ty) / view.s;
    view.s = ns; view.tx = sx - mx * ns; view.ty = sy - my * ns;
    draw();
  }
  function centerOn(x, y, minS) {
    if (minS && view.s < minS) view.s = clampScale(minS);
    view.tx = cw / 2 - x * view.s; view.ty = ch / 2 - y * view.s;
    draw();
  }
  function draw() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; paint(); });
  }
  function cellStates(m) {
    /* ci → { allDone, n }（この地図に登録したサークル） */
    var st = {};
    if (!plan) return st;
    plan.circles.forEach(function (c) {
      if (c.day !== S.day || c.gk !== S.gk) return;
      var ci = circleCi(c);
      if (ci < 0) return;
      var s = st[ci] || (st[ci] = { allDone: true, n: 0 });
      s.n++;
      if (!c.visited) s.allDone = false;
    });
    void m;
    return st;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  /* 地図の本体（マス・列の文字・施設）。scale＝画面 1px あたりの地図 px の逆数。
     pal＝紙に描く時の色（白い紙では列の文字を濃い色に。省略＝画面の色） */
  function paintMap(g, m, scale, pal) {
    var st = cellStates(m);
    var showNum = false;
    var cells = m.cells, i, c;
    var minSide = Infinity;
    for (i = 0; i < Math.min(cells.length, 50); i++) minSide = Math.min(minSide, cells[i][2], cells[i][3]);
    showNum = minSide * scale >= 13;
    // 施設（出入口以外）
    (m.fac || []).forEach(function (f) {
      if (f[4] === 'entrance') return;
      var x0 = Math.min(f[0], f[2]), y0 = Math.min(f[1], f[3]), w = Math.abs(f[2] - f[0]), h = Math.abs(f[3] - f[1]);
      g.fillStyle = '#F3F4F6'; g.fillRect(x0, y0, w, h);
      g.strokeStyle = '#9CA3AF'; g.lineWidth = 1; g.setLineDash([]); g.strokeRect(x0, y0, w, h);
      if (f[5]) {
        g.fillStyle = '#374151'; g.font = 'bold 7px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(f[5]), x0 + w / 2, y0 + h / 2);
      }
    });
    // マス
    for (i = 0; i < cells.length; i++) {
      c = cells[i];
      var s = st[i], wall = !!c[7];
      var fill = '#FFFFFF', stroke = '#CBD5E1', dash = null, txt = '#475569', mark = '';
      if (wall) { fill = '#FFF7ED'; stroke = '#FCD34D'; dash = [3, 2]; txt = '#D97706'; }
      if (s) {
        if (s.allDone) { fill = '#FFFFFF'; stroke = '#9CA3AF'; dash = [3, 2]; txt = '#9CA3AF'; mark = '✓'; }
        else { fill = REG_FILL; stroke = 'rgba(0,0,0,.35)'; dash = null; txt = '#FFFFFF'; }
      }
      g.fillStyle = fill; g.fillRect(c[0], c[1], c[2], c[3]);
      g.strokeStyle = stroke; g.lineWidth = s ? 1.4 : 0.8; g.setLineDash(dash || []);
      g.strokeRect(c[0], c[1], c[2], c[3]);
      if (showNum || mark) {
        var fs = Math.min(c[2], c[3]) * (mark ? 0.7 : 0.48);
        g.fillStyle = txt; g.font = (s ? 'bold ' : '500 ') + fs + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(mark || String(c[6]), c[0] + c[2] / 2, c[1] + c[3] / 2);
      }
    }
    g.setLineDash([]);
    // 列の文字
    g.fillStyle = (pal && pal.label) || '#FFFFFF'; g.font = '800 27px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    (m.labels || []).forEach(function (l) { g.fillText(String(l[3]), (l[0] + l[1]) / 2, l[2] + 16); });
    // 出入口
    (m.fac || []).forEach(function (f) {
      if (f[4] !== 'entrance' || !f[5]) return;
      g.fillStyle = '#EF4444'; g.font = 'bold 140px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(f[5]), (f[0] + f[2]) / 2, (f[1] + f[3]) / 2);
    });
  }
  function wrapText(v) {
    var lines = [], cur = '', em = 0;
    Array.from(v).forEach(function (ch) {
      var e = (ch.codePointAt(0) || 0) >= 0x2e80 ? 1 : 0.6;
      if (em + e > 20 && cur) { lines.push(cur); cur = ''; em = 0; }
      cur += ch; em += e;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function drawMark(g, m) {
    var d = m.d, w = m.w;
    g.strokeStyle = m.c; g.fillStyle = m.c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    if (m.t === 'p') {
      if (d.length < 4) { g.beginPath(); g.arc(d[0], d[1], w / 2, 0, Math.PI * 2); g.fill(); return; }
      g.beginPath(); g.moveTo(d[0], d[1]);
      for (var i = 2; i + 1 < d.length; i += 2) g.lineTo(d[i], d[i + 1]);
      g.stroke();
    } else if (m.t === 'r') {
      g.strokeRect(d[0], d[1], d[2], d[3]);
    } else if (m.t === 'a') {
      var h = RC.arrowHeadPoints(d[0], d[1], d[2], d[3], w);
      g.beginPath(); g.moveTo(d[0], d[1]); g.lineTo(d[2], d[3]);
      g.moveTo(h[0], h[1]); g.lineTo(d[2], d[3]); g.lineTo(h[2], h[3]);
      g.stroke();
    } else if (m.t === 'x') {
      var b = RC.markBounds(m), lines = wrapText(m.v);
      g.fillStyle = RC.markTextBackground(m.c);
      roundRect(g, b[0], b[1], b[2], b[3], w * 0.25); g.fill();
      g.fillStyle = m.c; g.font = 'bold ' + w + 'px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
      lines.forEach(function (ln, k) { g.fillText(ln, d[0] + w * 0.3, d[1] + w * 0.12 + k * w * 1.25 + w * 0.125); });
    }
  }
  function curRoute() { return plan && plan.routes[curKey()] || null; }
  function curPens() { return plan && plan.pens[curKey()] || []; }
  function paint() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a1430'; ctx.fillRect(0, 0, cv.width, cv.height);
    var m = curMap();
    if (!m) {
      ctx.fillStyle = '#9fb0d4'; ctx.font = (14 * dpr) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('地図を読み込んでいます…', cv.width / 2, cv.height / 2);
      return;
    }
    ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.tx, dpr * view.ty);
    paintMap(ctx, m, view.s);
    var r = curRoute();
    if (r) r.marks.forEach(function (mk) { drawMark(ctx, mk); });
    curPens().forEach(function (mk) { drawMark(ctx, mk); });
    if (draft) drawMark(ctx, draft);
    var st = plan && effectiveStart(m);
    if (st && !r) {
      var p = startXY(m);
      if (p) { ctx.fillStyle = W.routeColor; ctx.beginPath(); ctx.arc(p.x, p.y, 8 / view.s + 4, 0, Math.PI * 2); ctx.fill(); }
    }
    if (hl && Date.now() - hl.t0 < 1600 && m.cells[hl.ci]) {
      var c = m.cells[hl.ci], k = 6 / view.s;
      ctx.strokeStyle = '#F5821F'; ctx.lineWidth = 3 / view.s;
      ctx.strokeRect(c[0] - k, c[1] - k, c[2] + 2 * k, c[3] + 2 * k);
      draw();
    } else hl = null;
  }
  function flashCell(ci) {
    var m = curMap();
    if (!m || !m.cells[ci]) return;
    var c = m.cells[ci];
    hl = { ci: ci, t0: Date.now() };
    centerOn(c[0] + c[2] / 2, c[1] + c[3] / 2, view.fit * 3);
  }

  // ── ペン ───────────────────────────────────────────────────────────────
  function penWidth() { return r1(RC.SCREEN_WIDTHS[S.widthIdx] / view.s); }
  function textSize() { return r1(RC.SCREEN_TEXT_SIZES[S.widthIdx] / view.s); }
  function buildToolbar() {
    var tg = $('toolGrp'); tg.textContent = '';
    TOOLS.forEach(function (t) {
      var b = el('button', S.tool === t[0] ? 'on' : '', t[1]);
      b.type = 'button';
      b.addEventListener('click', function () { S.tool = t[0]; buildToolbar(); });
      tg.appendChild(b);
    });
    var draws = S.tool === 'pen' || S.tool === 'rect' || S.tool === 'arrow' || S.tool === 'text';
    var cg = $('colorGrp'); cg.textContent = ''; cg.hidden = !draws;
    RC.MARK_COLORS.forEach(function (c, i) {
      var b = el('button', 'sw' + (S.color === c ? ' on' : ''));
      b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', RC.MARK_COLOR_NAMES[i]);
      b.addEventListener('click', function () { S.color = c; buildToolbar(); });
      cg.appendChild(b);
    });
    var wg = $('widthGrp'); wg.textContent = ''; wg.hidden = !draws;
    (S.tool === 'text' ? SIZE_NAMES : WIDTH_NAMES).forEach(function (n, i) {
      var b = el('button', S.widthIdx === i ? 'on' : '', n);
      b.type = 'button';
      b.addEventListener('click', function () { S.widthIdx = i; buildToolbar(); });
      wg.appendChild(b);
    });
    $('editGrp').hidden = S.tool === 'move';
    $('penUndo').disabled = !undo.length;
    cv.classList.toggle('draw', S.tool !== 'move' || S.picking);
  }
  function pushUndo() {
    undo.push(JSON.stringify(curPens()));
    if (undo.length > 30) undo.shift();
  }
  function setPens(arr) {
    plan.pens[curKey()] = arr;
    save(); buildToolbar(); renderBar(); draw();
  }
  function canAdd(mk) {
    var r = curRoute(), pens = curPens();
    var all = (r ? r.marks : []).concat(pens, [mk]);
    if (all.length > RC.MAX_MARKS) { toast('書き込みは 1 つの地図に ' + RC.MAX_MARKS + ' 本までです（ルートの線と番号も数えます）'); return false; }
    if (RC.segmentCount(all) > RC.MAX_SEGMENTS) { toast('書き込みが多すぎます。いくつか消してから書いてください'); return false; }
    return true;
  }
  function addPen(mk) {
    var clean = RC.sanitizeMarks([mk]);
    if (!clean.length || !canAdd(clean[0])) return;
    pushUndo();
    setPens(curPens().concat(clean));
  }
  $('penUndo').addEventListener('click', function () {
    if (!undo.length) return;
    var prev = undo.pop();
    try { setPens(JSON.parse(prev)); } catch (e) { /* 何もしない */ }
  });
  armed($('penClr'), 'ペンを全部消す', 'もう一度押すと消えます', function () {
    if (!curPens().length) return;
    pushUndo(); setPens([]);
    toast('この地図のペンを消しました（「元に戻す」で戻せます）');
  });
  var textAt = null;
  $('tGo').addEventListener('click', function () {
    var v = RC.sanitizeMarkText($('tText').value);
    if (!v || !textAt) { hideOv(); return; }
    addPen({ t: 'x', c: S.color, w: textSize(), d: [r1(textAt.x), r1(textAt.y)], v: v });
    hideOv();
  });
  $('tText').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) $('tGo').click(); });

  // ── 指・マウス ─────────────────────────────────────────────────────────
  var pts = new Map(), gest = null;
  function local(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function toMap(p) { return { x: (p.x - view.tx) / view.s, y: (p.y - view.ty) / view.s }; }
  cv.addEventListener('pointerdown', function (e) {
    if (!curMap()) return;
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 何もしない */ }
    var p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      draft = null;
      var a = Array.from(pts.values());
      gest = { type: 'pinch', d0: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, s0: view.s,
        mp: toMap({ x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }) };
      draw();
      return;
    }
    if (pts.size > 2) return;
    var mp = toMap(p);
    var tool = S.picking ? 'move' : S.tool;
    if (tool === 'move' || tool === 'text') {
      gest = { type: 'pan', sx: p.x, sy: p.y, tx: view.tx, ty: view.ty, moved: false, tool: tool };
    } else if (tool === 'pen') {
      gest = { type: 'draw' };
      draft = { t: 'p', c: S.color, w: penWidth(), d: [mp.x, mp.y] };
    } else if (tool === 'rect' || tool === 'arrow') {
      gest = { type: 'draw', x0: mp.x, y0: mp.y };
      draft = null;
    } else if (tool === 'erase') {
      gest = { type: 'erase', pushed: false };
      eraseAt(mp, gest);
    }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId) || !gest) return;
    var p = local(e);
    pts.set(e.pointerId, p);
    if (gest.type === 'pinch') {
      if (pts.size < 2) return;
      var a = Array.from(pts.values());
      var d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      var mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
      view.s = clampScale(gest.s0 * d / gest.d0);
      view.tx = mx - gest.mp.x * view.s; view.ty = my - gest.mp.y * view.s;
      draw();
      return;
    }
    var mp = toMap(p);
    if (gest.type === 'pan') {
      if (Math.hypot(p.x - gest.sx, p.y - gest.sy) > 6) gest.moved = true;
      if (gest.moved) { view.tx = gest.tx + p.x - gest.sx; view.ty = gest.ty + p.y - gest.sy; draw(); }
    } else if (gest.type === 'draw') {
      if (S.tool === 'pen' && draft) {
        var n = draft.d.length;
        if (Math.hypot(mp.x - draft.d[n - 2], mp.y - draft.d[n - 1]) * view.s >= 2 && n < 6000) draft.d.push(mp.x, mp.y);
      } else if (S.tool === 'rect') {
        draft = { t: 'r', c: S.color, w: penWidth(), d: [Math.min(gest.x0, mp.x), Math.min(gest.y0, mp.y), Math.abs(mp.x - gest.x0), Math.abs(mp.y - gest.y0)] };
      } else if (S.tool === 'arrow') {
        draft = { t: 'a', c: S.color, w: penWidth(), d: [gest.x0, gest.y0, mp.x, mp.y] };
      }
      draw();
    } else if (gest.type === 'erase') {
      eraseAt(mp, gest);
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    var p = local(e);
    pts.delete(e.pointerId);
    if (!gest) return;
    if (gest.type === 'pinch') { if (pts.size === 0) gest = null; return; }
    var g = gest; gest = null;
    if (e.type === 'pointercancel') { draft = null; draw(); return; }
    var mp = toMap(p);
    if (g.type === 'pan' && !g.moved) {
      if (S.picking) { setStartPoint(mp); return; }
      if (g.tool === 'text') { textAt = mp; $('tText').value = ''; showOv('tOv'); setTimeout(function () { $('tText').focus(); }, 30); return; }
      tapCell(mp);
    } else if (g.type === 'draw') {
      var d = draft; draft = null;
      if (d && d.t === 'p') {
        d.d = d.d.length <= 2 ? [r1(d.d[0]), r1(d.d[1])] : RC.simplifyStroke(d.d, 0.6 / view.s, RC.MAX_POINTS);
        addPen(d);
      } else if (d && d.t === 'r') {
        if (d.d[2] * view.s >= 4 && d.d[3] * view.s >= 4) { d.d = d.d.map(r1); addPen(d); }
      } else if (d && d.t === 'a') {
        if (Math.hypot(d.d[2] - d.d[0], d.d[3] - d.d[1]) * view.s >= 8) { d.d = d.d.map(r1); addPen(d); }
      }
      draw();
    }
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('wheel', function (e) {
    if (!curMap()) return;
    e.preventDefault();
    var p = local(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  function eraseAt(mp, g) {
    var pens = curPens();
    var i = RC.hitTestMarks(pens, mp.x, mp.y, 8 / view.s);
    if (i < 0) return;
    if (!g.pushed) { pushUndo(); g.pushed = true; }
    var next = pens.slice(); next.splice(i, 1);
    setPens(next);
  }
  $('zIn').addEventListener('click', function () { zoomAt(cw / 2, ch / 2, 1.5); });
  $('zOut').addEventListener('click', function () { zoomAt(cw / 2, ch / 2, 1 / 1.5); });
  $('zFit').addEventListener('click', function () { fitView(); draw(); });
  function cellAt(mp) {
    var m = curMap();
    if (!m) return -1;
    for (var i = 0; i < m.cells.length; i++) {
      var c = m.cells[i];
      if (mp.x >= c[0] && mp.x <= c[0] + c[2] && mp.y >= c[1] && mp.y <= c[1] + c[3]) return i;
    }
    return -1;
  }
  function tapCell(mp) {
    var ci = cellAt(mp);
    if (ci < 0) return;
    openCircleDialog({ ci: ci });
  }

  // ── サークルの登録・編集 ───────────────────────────────────────────────
  var dlg = { id: null, ci: -1, star: false, parsed: null };
  function circlesAt(ci) {
    return plan.circles.filter(function (c) { return c.day === S.day && c.gk === S.gk && circleCi(c) === ci; });
  }
  function labelOf(c) { return RC.spaceLabel(c.hall, c.col, c.spot, c.ab); }
  function newId() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  $('cStar').addEventListener('click', function () { dlg.star = !dlg.star; setFav($('cStar'), dlg.star, true); });
  function fillCircleForm(c, ci) {
    dlg.id = c ? c.id : null;
    dlg.star = c ? c.star : lastStar;
    var m = curMap();
    if (c) $('cSpace').value = labelOf(c);
    else if (ci >= 0 && m) {
      var cell = m.cells[ci];
      $('cSpace').value = RC.spaceLabel(m.halls[cell[4]] || '', String(cell[5]), +cell[6], '');
    } else $('cSpace').value = '';
    $('cName').value = c ? c.name : '';
    $('cDone').checked = c ? c.visited : false;
    $('cNotes').value = c ? c.notes : '';
    $('cTitle').textContent = c ? 'サークルを編集' : 'サークルを登録';
    $('cDel').hidden = !c;
    $('cDel').classList.remove('armed'); $('cDel').textContent = 'この登録を消す';
    setFav($('cStar'), dlg.star, true);
    checkSpace();
  }
  function openCircleDialog(o) {
    if (!S.ev) return;
    ensureEventMaps(S.ev).then(function () {
      var list = o.ci != null && o.ci >= 0 ? circlesAt(o.ci) : [];
      dlg.ci = o.ci != null ? o.ci : -1;
      var pick = $('cPick'); pick.textContent = '';
      $('cPickF').hidden = !list.length;
      var target = o.id ? plan.circles.filter(function (c) { return c.id === o.id; })[0] : (list.length ? list[0] : null);
      var drawPick = function (selId) {
        pick.textContent = '';
        list.forEach(function (c) {
          var b = el('button', 'chip' + (selId === c.id ? ' on' : ''), labelOf(c) + (c.name ? ' ' + c.name : ''));
          b.type = 'button';
          b.addEventListener('click', function () { fillCircleForm(c, dlg.ci); drawPick(c.id); });
          pick.appendChild(b);
        });
        var add = el('button', 'chip plus' + (selId == null ? ' on' : ''), '＋追加');
        add.type = 'button';
        add.addEventListener('click', function () { fillCircleForm(null, dlg.ci); drawPick(null); });
        pick.appendChild(add);
      };
      drawPick(target ? target.id : null);
      fillCircleForm(target, dlg.ci);
      showOv('cOv');
    }).catch(function () { toast('地図を読み込めませんでした'); });
  }
  function parseOne(text) {
    var r = RC.parseSpaces(text, parseCtx());
    if (r.items.length === 1) return { item: r.items[0] };
    if (r.items.length > 1) return { err: 'スペースは 1 つだけ書いてください' };
    return { err: r.failed.length ? r.failed[0].reason : 'スペース番号を入れてください' };
  }
  function checkSpace() {
    var v = $('cSpace').value.trim();
    var h = $('cSpaceH'), er = $('cSpaceE');
    dlg.parsed = null;
    if (!v) { h.textContent = '例）東7 A-01a ／ 西2 れ-12b'; h.className = 'fh'; er.hidden = true; return; }
    var r = parseOne(v);
    if (r.err) { h.textContent = ''; er.textContent = r.err; er.hidden = false; return; }
    dlg.parsed = r.item;
    er.hidden = true;
    h.textContent = '→ ' + r.item.day + '日目 ' + grpLabel(itemGk(r.item)) + ' ' + RC.spaceLabel(r.item.hall, r.item.col, r.item.spot, r.item.ab);
    h.className = 'fh ok';
  }
  $('cSpace').addEventListener('input', checkSpace);
  $('cSave').addEventListener('click', function () {
    checkSpace();
    var it = dlg.parsed;
    if (!it) { if ($('cSpaceE').hidden) { $('cSpaceE').textContent = 'スペース番号を入れてください'; $('cSpaceE').hidden = false; } return; }
    var gk = itemGk(it);
    var dup = plan.circles.filter(function (c) {
      return c.id !== dlg.id && c.day === it.day && c.gk === gk && c.hall === it.hall && c.col === it.col && c.spot === it.spot && c.ab === it.ab;
    });
    if (dup.length) { $('cSpaceE').textContent = 'このスペースはもう登録されています'; $('cSpaceE').hidden = false; return; }
    var name = RC.sanitizeMarkText($('cName').value);
    var rec = {
      id: dlg.id || newId(), day: it.day, gk: gk, hall: it.hall, col: it.col, spot: it.spot, ab: it.ab,
      name: name || it.name || '', star: dlg.star, visited: $('cDone').checked, notes: String($('cNotes').value || '').slice(0, 500)
    };
    var at = -1;
    plan.circles.forEach(function (c, i) { if (c.id === rec.id) at = i; });
    if (at >= 0) plan.circles[at] = rec; else plan.circles.push(rec);
    lastStar = dlg.star;
    save(); hideOv();
    if (rec.day !== S.day || rec.gk !== S.gk) toast(rec.day + '日目 ' + grpLabel(rec.gk) + ' に登録しました');
    renderAll();
  });
  armed($('cDel'), 'この登録を消す', 'もう一度押すと消えます', function () {
    if (!dlg.id) return;
    plan.circles = plan.circles.filter(function (c) { return c.id !== dlg.id; });
    save(); hideOv(); renderAll();
  });
  $('addOne').addEventListener('click', function () { openCircleDialog({ ci: -1 }); });

  // ── 貼り付けて登録 ────────────────────────────────────────────────────
  var lastStar = false;
  function renderPasteStar() { setFav($('pasteStar'), lastStar, false); }
  $('pasteStar').addEventListener('click', function () { lastStar = !lastStar; renderPasteStar(); });
  $('pasteGo').addEventListener('click', function () {
    var text = $('paste').value;
    if (!text.trim()) { toast('スペース番号を貼り付けてください'); return; }
    var b = $('pasteGo'); b.disabled = true;
    var star = lastStar;
    ensureEventMaps(S.ev).then(function () {
      var r = RC.parseSpaces(text, parseCtx());
      var keyOf = function (c) { return [c.day, c.gk, c.hall, c.col, c.spot, c.ab].join('|'); };
      var have = {};
      plan.circles.forEach(function (c) { have[keyOf(c)] = 1; });
      var added = 0, dup = 0, firstOther = null;
      r.items.forEach(function (it) {
        var rec = { id: newId(), day: it.day, gk: itemGk(it), hall: it.hall, col: it.col, spot: it.spot, ab: it.ab, name: RC.sanitizeMarkText(it.name), star: star, visited: false, notes: '' };
        if (have[keyOf(rec)]) { dup++; return; }
        have[keyOf(rec)] = 1;
        plan.circles.push(rec); added++;
        if (!firstOther && (rec.day !== S.day || rec.gk !== S.gk)) firstOther = rec;
      });
      if (added) save();
      var msg = added + ' 件を登録しました' + (star && added ? '（★ お気に入り）' : '') + '。';
      if (dup) msg += ' すでに登録済みの ' + dup + ' 件は飛ばしました。';
      if (r.failed.length) msg += ' 読み取れなかった行が ' + r.failed.length + ' 行あります。';
      if (firstOther) msg += ' 別の日・ホールのサークルは、上のタブを切り替えると見られます。';
      $('pBody').textContent = msg;
      var ul = $('pFailed'); ul.textContent = ''; ul.hidden = !r.failed.length;
      r.failed.slice(0, 50).forEach(function (f) {
        var li = el('li', '', f.line);
        li.appendChild(el('small', '', f.reason));
        ul.appendChild(li);
      });
      if (!r.failed.length && added) $('paste').value = '';
      showOv('pOv');
      renderAll();
    }).catch(function () { toast('地図を読み込めませんでした'); }).then(function () { b.disabled = false; });
  });

  // ── 登録の一覧 ─────────────────────────────────────────────────────────
  function grpOrder(gk) {
    var d = dayObj(), i = -1;
    if (d) d.groups.forEach(function (g, k) { if (g.key === gk) i = k; });
    return i;
  }
  function sortCircles(list) {
    return list.slice().sort(function (a, b) {
      return (grpOrder(a.gk) - grpOrder(b.gk)) || a.hall.localeCompare(b.hall, 'ja') || a.col.localeCompare(b.col, 'ja') || (a.spot - b.spot) || a.ab.localeCompare(b.ab);
    });
  }
  function dayCircles() { return plan ? plan.circles.filter(function (c) { return c.day === S.day; }) : []; }
  function renderList() {
    var list = sortCircles(dayCircles());
    $('listTitle').textContent = '登録したサークル（' + S.day + '日目・' + list.length + ' 件）';
    var lg = $('legend'); lg.textContent = '';
    var ns = list.filter(function (c) { return c.star && !c.visited; }).length;
    var s0 = el('span'); s0.appendChild(el('span', 'lgstar', '★'));
    s0.appendChild(document.createTextNode('お気に入り ' + ns)); lg.appendChild(s0);
    var nd = list.filter(function (c) { return c.visited; }).length;
    var sd = el('span'); var dd = el('span', 'dot'); dd.style.background = '#fff';
    sd.appendChild(dd); sd.appendChild(document.createTextNode('回った ' + nd)); lg.appendChild(sd);
    var ul = $('clist'); ul.textContent = '';
    $('listEmpty').hidden = !!list.length;
    $('listEmpty').textContent = 'この日にはまだ登録がありません。';
    list.forEach(function (c) {
      var li = el('li', c.visited ? 'done' : '');
      var dot = el('span', 'dot'); dot.style.background = c.visited ? '#fff' : REG_FILL;
      li.appendChild(dot);
      li.appendChild(el('span', 'sp', labelOf(c)));
      li.appendChild(el('span', 'nm', (c.name || '') + (c.gk !== S.gk ? '（' + grpLabel(c.gk) + '）' : '') + (c.notes ? ' 📝' : '')));
      var fb = el('button', 'fav'); fb.type = 'button'; fb.setAttribute('data-id', c.id);
      var fic = el('span', 'ic'); fic.setAttribute('aria-hidden', 'true'); fb.appendChild(fic);
      setFav(fb, c.star, true);
      fb.addEventListener('click', function (e) {
        e.stopPropagation(); /* 行を押した時の「編集を開く」は動かさない */
        c.star = !c.star; save(); renderAll();
        var nb = $('clist').querySelector('button.fav[data-id="' + c.id + '"]');
        if (nb) nb.focus();
      });
      li.appendChild(fb);
      li.addEventListener('click', function () {
        var go = function () { var ci = circleCi(c); if (ci >= 0) flashCell(ci); openCircleDialog({ ci: ci, id: c.id }); };
        if (c.gk !== S.gk) {
          // Rev850（R3 Z-5）: 地図データを作り直してホール群が無くなったときは、例外で黙らずに知らせる。
          var g = grpObj(c.day, c.gk);
          if (!g) { toast('この地図は更新されました。サークルを登録し直してください'); return; }
          setGroup(c.gk); loadMap(g.file).then(go);
        } else go();
      });
      ul.appendChild(li);
    });
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; /* 表計算ソフトで式として動かない */
    return '"' + s.replace(/"/g, '""') + '"';
  }
  $('csvBtn').addEventListener('click', function () {
    if (!plan || !plan.circles.length) { toast('まだ登録がありません'); return; }
    var rows = [['日', 'ホール', 'スペース', 'サークル名', 'お気に入り', '回った', 'メモ']];
    plan.circles.slice().sort(function (a, b) { return (a.day - b.day) || a.gk.localeCompare(b.gk, 'ja') || a.col.localeCompare(b.col, 'ja') || (a.spot - b.spot); })
      .forEach(function (c) { rows.push([c.day + '日目', grpLabel(c.gk), labelOf(c), c.name, c.star ? '★' : '', c.visited ? '○' : '', c.notes]); });
    var csv = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = S.ev.id + '_回るサークル.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  });
  $('copyBtn').addEventListener('click', function () {
    var list = sortCircles(dayCircles());
    if (!list.length) { toast('この日にはまだ登録がありません'); return; }
    var r = curRoute(), lines = [whereText().replace(' ' + grpLabel(S.gk), '')];
    if (r && Array.isArray(r.order)) {
      /* ルートがある地図はルートの順番、残りはスペース順 */
      var byId = {}; list.forEach(function (c) { byId[c.id] = c; });
      var used = {};
      r.order.forEach(function (ids) {
        (Array.isArray(ids) ? ids : [ids]).forEach(function (id) {
          var c = byId[id]; if (!c || used[id]) return; used[id] = 1;
          lines.push((c.visited ? '☑ ' : '□ ') + labelOf(c) + (c.name ? ' ' + c.name : ''));
        });
      });
      list.forEach(function (c) { if (!used[c.id]) lines.push((c.visited ? '☑ ' : '□ ') + labelOf(c) + (c.name ? ' ' + c.name : '')); });
    } else {
      list.forEach(function (c) { lines.push((c.visited ? '☑ ' : '□ ') + labelOf(c) + (c.name ? ' ' + c.name : '')); });
    }
    copyText(lines.join('\n'), function () { toast('チェックリストをコピーしました'); });
  });
  armed($('armClr'), 'この日の登録を全部消す', 'もう一度押すと全部消えます', function () {
    var n = dayCircles().length;
    if (!n) return;
    plan.circles = plan.circles.filter(function (c) { return c.day !== S.day; });
    Object.keys(plan.routes).forEach(function (k) { if (k.split('|')[0] === String(S.day)) delete plan.routes[k]; });
    save(); renderAll();
    toast(S.day + '日目の登録 ' + n + ' 件を消しました');
  });

  // ── ルート ────────────────────────────────────────────────────────────
  function entrances(m) {
    var out = [];
    // 出入口の矢印（entrance）に加えて、「入場口」と書かれた施設も出発地点に選べる
    (m.fac || []).forEach(function (f, i) {
      if (f[4] === 'entrance' || (f[4] === 'facility' && /入場|入口/.test(f[5] || ''))) out.push({ i: i, f: f });
    });
    return out;
  }
  function startCircles() { return sortCircles(dayCircles().filter(function (c) { return c.gk === S.gk; })); }
  /** 今使う出発地点。保存が無い・消えたサークルを指している時は、選択欄の先頭と同じ物（表示と計算をずらさない）。 */
  function effectiveStart(m) {
    var st = plan.start[curKey()];
    if (st) {
      if (st.type === 'pt' && isFinite(st.x) && isFinite(st.y)) return st;
      if (st.type === 'fac' && m.fac && m.fac[st.i] && entrances(m).some(function (e) { return e.i === st.i; })) return st;
      if (st.type === 'circle' && startCircles().some(function (c) { return c.id === st.id && circleCi(c) >= 0; })) return st;
    }
    var en = entrances(m);
    if (en.length) return { type: 'fac', i: en[0].i };
    var cs = startCircles().filter(function (c) { return circleCi(c) >= 0; });
    if (cs.length) return { type: 'circle', id: cs[0].id };
    return null;
  }
  function startXY(m) {
    var st = effectiveStart(m);
    if (!st) return { x: m.w / 2, y: m.h - 10 };
    if (st.type === 'pt') return { x: st.x, y: st.y };
    if (st.type === 'fac') { var f = m.fac[st.i]; return { x: (f[0] + f[2]) / 2, y: (f[1] + f[3]) / 2 }; }
    var c = plan.circles.filter(function (x) { return x.id === st.id; })[0];
    var cell = m.cells[circleCi(c)];
    return { x: cell[0] + cell[2] / 2, y: cell[1] + cell[3] / 2 };
  }
  function renderStartSel() {
    var sel = $('startSel'), m = curMap();
    sel.textContent = '';
    if (!m) return;
    var st = effectiveStart(m);
    var add = function (v, t) { var o = el('option', '', t); o.value = v; sel.appendChild(o); };
    entrances(m).forEach(function (e, k) {
      var lb = e.f[5] || '';
      add('fac:' + e.i, /入場|入口/.test(lb) ? lb : '出入口' + (k + 1) + (lb ? '（' + lb + '）' : ''));
    });
    startCircles().filter(function (c) { return circleCi(c) >= 0; }).forEach(function (c) {
      add('circle:' + c.id, 'サークル: ' + labelOf(c) + (c.name ? ' ' + c.name : ''));
    });
    if (st && st.type === 'pt') add('pt', '地図で選んだ地点');
    if (!st) add('', '地図の下のはし（仮）');
    add('tap', '地図をタップして選ぶ…');
    sel.value = st ? (st.type === 'fac' ? 'fac:' + st.i : st.type === 'circle' ? 'circle:' + st.id : 'pt') : '';
  }
  $('startSel').addEventListener('change', function () {
    var v = $('startSel').value;
    if (v === 'tap') {
      S.picking = true; buildToolbar();
      $('modeMsg').textContent = '出発地点にしたい場所を地図でタップしてください';
      $('modeMsg').hidden = false;
      if (window.innerWidth <= 900) $('mapbox').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    var p = v.split(':');
    if (p[0] === 'fac') plan.start[curKey()] = { type: 'fac', i: +p[1] };
    else if (p[0] === 'circle') plan.start[curKey()] = { type: 'circle', id: p.slice(1).join(':') };
    save(); renderSide(); draw();
  });
  function setStartPoint(mp) {
    S.picking = false; $('modeMsg').hidden = true; buildToolbar();
    plan.start[curKey()] = { type: 'pt', x: r1(mp.x), y: r1(mp.y) };
    save(); renderSide(); draw();
    toast('出発地点を決めました');
  }
  $('backChk').addEventListener('change', function () { plan.back = $('backChk').checked; save(); renderSide(); });

  function currentStops() {
    var m = curMap(), by = {}, list = [];
    dayCircles().forEach(function (c) {
      if (c.gk !== S.gk || c.visited) return;
      var ci = circleCi(c);
      if (ci < 0) return;
      var s = by[ci];
      if (!s) { s = by[ci] = { ci: ci, star: false, ids: [] }; list.push(s); }
      if (c.star) s.star = true; /* 同じ机に 2 つ登録して片方だけ★でも、机は★として回る */
      s.ids.push(c.id);
    });
    void m;
    var cut = 0;
    if (list.length > W.maxStops) {
      /* 上限を超えた時は★のサークルを先に残す（★どうし・★なしどうしは登録の順のまま） */
      var keep = list.filter(function (x) { return x.star; }).concat(list.filter(function (x) { return !x.star; })).slice(0, W.maxStops);
      cut = list.length - keep.length;
      list = list.filter(function (s) { return keep.indexOf(s) >= 0; });
    }
    return { stops: list, cut: cut };
  }
  function sigOf(stops, start, back) {
    var s = JSON.stringify([stops.map(function (x) { return [x.ci, x.star ? 1 : 0]; }), [Math.round(start.x), Math.round(start.y)], !!back, W]);
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }
  function setProg(done, total) { $('progBar').style.width = Math.round(100 * done / Math.max(1, total)) + '%'; }
  $('routeBtn').addEventListener('click', function () {
    var m = curMap();
    if (!m || S.busy) return;
    var cs = currentStops();
    if (!cs.stops.length) { toast('この地図にまだ回るサークルがありません（回ったサークルは外れます）'); return; }
    var file = curFile(), key = curKey(), start = startXY(m), back = plan.back;
    S.busy = true;
    $('routeBtn').disabled = true; $('prog').hidden = false; setProg(0, 1);
    setTimeout(function () {
      var G = grids[file] || (grids[file] = RC.buildGrid(m, W));
      RC.planRoute(G, m, cs.stops.map(function (s) { return { ci: s.ci, star: s.star }; }), start, back, W, setProg).then(function (res) {
        var legs = res.legs.map(function (l) { return { ids: l.to >= 0 ? cs.stops[l.to].ids : null, m: Math.round(l.m) }; });
        plan.routes[key] = {
          marks: RC.sanitizeMarks(res.marks), legs: legs, totalM: Math.round(res.totalM),
          order: res.order.map(function (i) { return cs.stops[i].ids; }),
          unreachable: res.unreachable.map(function (i) { return cs.stops[i].ids; }),
          sig: sigOf(cs.stops, start, back), at: Date.now()
        };
        save();
        if (cs.cut) toast('回るサークルが多いので、★のサークルを先に残して ' + W.maxStops + ' か所で引きました（' + cs.cut + ' か所は外れています）');
        var total = plan.routes[key].marks.length + curPens().length;
        if (total > RC.MAX_MARKS) toast('ペンと合わせて ' + RC.MAX_MARKS + ' 本を超えています。アプリへ送る前にペンを減らしてください');
      }).catch(function (e) {
        toast((e && e.message) || 'ルートを引けませんでした');
      }).then(function () {
        S.busy = false; $('routeBtn').disabled = false; $('prog').hidden = true;
        if (key === curKey()) { renderAll(); }
      });
    }, 30);
  });
  armed($('routeDel'), 'ルートを消す', 'もう一度押すと消えます', function () {
    delete plan.routes[curKey()];
    save(); renderAll();
  });
  /* 机 1 つの札（アプリの spaceGroups と同じ決め方）：ab があれば ab・組（a／b／字なし）が 1 つならその字・2 つ以上なら字なし（机の名前）。
     同じ机のサークルだけが来る（currentStops は机ごとにまとめる）。違う机が混ざった時は前のとおり並べる。 */
  function stopLabel(cs) {
    var c0 = cs[0];
    var same = cs.every(function (c) { return c.hall === c0.hall && c.col === c0.col && c.spot === c0.spot; });
    if (!same) return cs.map(labelOf).join('・');
    var abs = cs.map(function (c) { return c.ab; });
    var suf = abs.indexOf('ab') >= 0 ? 'ab' : (abs.every(function (x) { return x === abs[0]; }) ? abs[0] : '');
    return RC.spaceLabel(c0.hall, c0.col, c0.spot, suf);
  }
  function idsLabel(ids) {
    var cs = (ids || []).map(function (id) { return plan.circles.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
    if (!cs.length) return { sp: '（消した登録）', nm: '', c: null };
    return {
      sp: stopLabel(cs),
      nm: cs.map(function (c) { return c.name; }).filter(Boolean).join('・'),
      c: cs[0]
    };
  }
  function renderRoute() {
    var m = curMap(), r = curRoute();
    $('backChk').checked = !!plan.back;
    $('routeDel').hidden = !r;
    var ol = $('legs'); ol.textContent = '';
    var sum = $('routeSum');
    if (!r || !m) { sum.hidden = true; $('stale').hidden = true; return; }
    var cs = currentStops();
    $('stale').hidden = sigOf(cs.stops, startXY(m), plan.back) === r.sig;
    var nStop = r.legs.filter(function (l) { return l.ids; }).length;
    var txt = nStop + ' か所を回る・合計 約 ' + r.totalM + 'm（机 1 つ＝' + W.spaceMeters + 'm で換算した目安）';
    if (r.unreachable && r.unreachable.length) txt += ' ／ 通路から届かなかった所: ' + r.unreachable.map(function (ids) { return idsLabel(ids).sp; }).join('、');
    sum.textContent = txt; sum.hidden = false;
    var no = 0;
    r.legs.forEach(function (l) {
      var li = el('li');
      if (l.ids) {
        no++;
        var lb = idsLabel(l.ids);
        li.appendChild(el('span', 'no', String(no)));
        var t = el('span', '', lb.sp + (lb.nm ? ' ' + lb.nm : ''));
        li.appendChild(t);
        li.addEventListener('click', function () { if (lb.c) { var ci = circleCi(lb.c); if (ci >= 0) flashCell(ci); } });
      } else {
        li.appendChild(el('span', 'no', '↩'));
        li.appendChild(el('span', '', '出発地点へ戻る'));
      }
      li.appendChild(el('span', 'm', '約 ' + l.m + 'm'));
      ol.appendChild(li);
    });
  }

  // ── 画像で保存 ────────────────────────────────────────────────────────
  $('pngBtn').addEventListener('click', function () {
    var m = curMap();
    if (!m) return;
    var sc = Math.min(3, 4000 / Math.max(m.w, m.h));
    var c = document.createElement('canvas');
    c.width = Math.round(m.w * sc); c.height = Math.round(m.h * sc);
    var g = c.getContext('2d');
    g.fillStyle = '#0a1430'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(sc, 0, 0, sc, 0, 0);
    paintMap(g, m, sc);
    var r = curRoute();
    if (r) r.marks.forEach(function (mk) { drawMark(g, mk); });
    curPens().forEach(function (mk) { drawMark(g, mk); });
    c.toBlob(function (blob) {
      if (!blob) { toast('画像を作れませんでした'); return; }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = S.ev.id + '_' + S.day + '日目_' + grpLabel(S.gk) + '.png';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    }, 'image/png');
  });

  // ── 印刷する（PDF）・コンビニで印刷（2026-12-06・設計書 §6/§7） ─────────────
  /* PDF_READY＝「PDF を作る」ボタン（jsPDF と日本語フォント。作り方は下の makePdf）を出すか。
     検査と見本（帯付き PNG）で確かめてから true にする。ブラウザの印刷（@page で A4／A3 の横 1 枚）はずっと残す。紙は白地なので、列の文字だけ濃い色で描く。
     紙に入れる物：題・イベントと日とホール・合計の距離・「あくまで参考」・地図（ルートと★の番号）・回る順番・作成日時・地図の出どころ。
     QR／「アプリで開く」は段階 2 なので入れない。 */
  var PDF_READY = true;
  var PAPER_KEY = 'torehan.route.paper.v1';
  var paper = lsGet(PAPER_KEY) === 'A3' ? 'A3' : 'A4';
  function renderPaper() {
    var bs = document.querySelectorAll('#paperSeg button');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-paper') === paper;
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  $('paperSeg').addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button[data-paper]') : null;
    if (!b) return;
    paper = b.getAttribute('data-paper') === 'A3' ? 'A3' : 'A4';
    lsSet(PAPER_KEY, paper);
    renderPaper();
  });
  $('pdfRow').hidden = !PDF_READY;
  $('printLnk').textContent = PDF_READY ? 'PDF が作れない時は、ブラウザの印刷で出す' : 'ブラウザの印刷で出す（印刷の画面で「PDF に保存」も選べます）';
  renderPaper();

  /* box＝地図のうち描く範囲（地図の px・無ければ全体）。ホールごとのルート図は同じ地図・同じ線を、そのホールの所だけ切り出す */
  function mapImageForPaper(m, r, longPx, type, quality, box) {
    var b = box || { x0: 0, y0: 0, x1: m.w, y1: m.h }, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    var sc = Math.min(3, longPx / Math.max(bw, bh));
    var c = document.createElement('canvas');
    c.width = Math.round(bw * sc); c.height = Math.round(bh * sc);
    var g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(sc, 0, 0, sc, -b.x0 * sc, -b.y0 * sc);
    paintMap(g, m, sc, { label: '#1b2438' });
    if (r) r.marks.forEach(function (mk) { drawMark(g, mk); });
    curPens().forEach(function (mk) { drawMark(g, mk); });
    return c.toDataURL(type || 'image/png', quality); // PDF は JPEG（白地なので透明は要らない）
  }
  function stamp(d) {
    var p = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function buildSheet(m, r, pdf) {
    var sh = el('div', 'sh' + (paper === 'A3' ? ' a3' : '') + (pdf ? ' pdf' : ''));
    var hd = el('div', 'hd1'), l = el('div');
    l.appendChild(el('h1', '', '会場内ルート（参考）'));
    l.appendChild(el('div', 'sub', whereText() + '　｜　とれはんっ！ Web 版で作成'));
    hd.appendChild(l);
    if (r) {
      var tot = el('div', 'tot');
      tot.appendChild(el('b', '', '約 ' + r.totalM + ' m'));
      tot.appendChild(el('small', '', '地図上の線の長さ（机 1 つ＝' + W.spaceMeters + 'm で換算した目安）'));
      hd.appendChild(tot);
    }
    sh.appendChild(hd);
    var wn = el('div', 'wn');
    wn.appendChild(el('b', '', 'このルートはあくまで参考です。当日の混雑・通行止め・スタッフの誘導によって変わります。'));
    wn.appendChild(el('small', '', '会場では必ずスタッフ・掲示の案内に従ってください。'));
    if (r && !$('stale').hidden) wn.appendChild(el('small', '', '※ 登録・出発地点を変えた後、まだ引き直していないルートです。'));
    sh.appendChild(wn);

    var bd = el('div', 'bd');
    var mp = el('div', 'mp'), img = el('img');
    img.alt = '地図';
    mp.appendChild(img); bd.appendChild(mp);
    var rt = el('div', 'rt');
    var so = $('startSel'), opt = so && so.options[so.selectedIndex];
    var b1 = el('div', 'bx');
    b1.appendChild(el('p', '', '出発：' + (opt ? opt.textContent : '') + (r && plan.back ? '（最後に出発地点へ戻る）' : '')));
    rt.appendChild(b1);
    var b2 = el('div', 'bx lg');
    if (r) {
      var nStop = r.legs.filter(function (x) { return x.ids; }).length;
      b2.appendChild(el('h2', '', '回る順番（' + nStop + ' か所）'));
      var ol = el('ol'), no = 0;
      r.legs.forEach(function (x) {
        if (x.ids) no++;
        var li = el('li');
        if (x.ids) li.setAttribute('data-stop', '1');
        if (x.ids) {
          var lb = idsLabel(x.ids);
          li.appendChild(el('span', 'n', String(no)));
          li.appendChild(el('span', 't', lb.sp + (lb.nm ? ' ' + lb.nm : '')));
        } else {
          li.appendChild(el('span', 'n', '↩'));
          li.appendChild(el('span', 't', '出発地点へ戻る'));
        }
        li.appendChild(el('span', 'm', '約 ' + x.m + 'm'));
        ol.appendChild(li);
      });
      b2.appendChild(ol);
    } else {
      b2.appendChild(el('h2', '', 'ルート'));
      b2.appendChild(el('p', '', 'まだ引いていません。地図と登録したサークルだけを印刷しています。'));
    }
    rt.appendChild(b2);
    var b3 = el('div', 'bx');
    b3.appendChild(el('h2', '', '見かた'));
    b3.appendChild(el('p', '', '赤い線＝ルート／S＝出発地点／番号＝回る順（黄色の番号は★のサークル）'));
    b3.appendChild(el('p', '', '青いマス＝登録したサークル／✓＝回り終えたサークル'));
    b3.appendChild(el('p', '', '距離は地図上の線の長さです。列・混雑・階段の上り下りは入れていません。'));
    rt.appendChild(b3);
    bd.appendChild(rt);
    sh.appendChild(bd);

    var ft = el('div', 'ft');
    ft.appendChild(el('span', '', '作成 ' + stamp(new Date())));
    ft.appendChild(el('span', '', '地図：とれはんっ！アプリと同じ配置図（主催・会場の公式の図ではありません）'));
    ft.appendChild(el('span', 'pz', paper + ' 横・1 枚'));
    sh.appendChild(ft);
    return { node: sh, img: img };
  }
  /* 回る順番が紙に収まるか、紙の上で実際に測る：1 列 → 2 列 → 3 列（字を少し小さく）。
     3 列でも収まらない分は後ろから外して「ほか N か所」にする（番号は地図の上にある）。行数を決め打ちしない */
  function fitList(sh) {
    var rt = sh.querySelector('.rt'), b2 = sh.querySelector('.lg'), ol = b2 && b2.querySelector('ol');
    if (!ol) return;
    var over = function () { return b2.scrollHeight > b2.clientHeight + 1; };
    var cls = ['rt', 'rt w2', 'rt w3'];
    for (var i = 0; i < cls.length; i++) { rt.className = cls[i]; if (!over()) return; }
    var more = b2.appendChild(el('p', 'more', '')), hid = 0;
    while (over() && ol.children.length > 1) {
      if (ol.lastChild.getAttribute('data-stop')) hid++;
      ol.removeChild(ol.lastChild);
      more.textContent = 'ほか ' + hid + ' か所（番号は地図の上にあります）';
    }
  }
  /* 並び イ（地図を紙の幅いっぱい・回る順番は地図の下）にする。地図の高さは紙の中身の欄の MAP_MAX_FRAC まで
     （残りを回る順番に使う）。さらに、地図の下の欄（右の細い欄の「出発」「見かた」）が紙の中身の欄（.bd）の下へ
     はみ出す時は、出た分だけ地図を低くする（2026-12-06・§12-4 案 1。右の欄の幅は変えないので、折り返しの行数は
     地図の高さで変わらない）。地図の縮み方（紙の上の 1 mm あたりの地図の px）を返す */
  var MAP_MAX_FRAC = 0.62;
  function rtOverflow(sh) { /* 地図の下の欄の中身の下の端 − 紙の中身の欄の下の端（px・0 以下なら収まっている） */
    var bd = sh.querySelector('.bd'), rt = sh.querySelector('.rt'), bot = -Infinity;
    for (var i = 0; i < rt.children.length; i++) bot = Math.max(bot, rt.children[i].getBoundingClientRect().bottom);
    return bot - bd.getBoundingClientRect().bottom;
  }
  function fitMap(sh, m) {
    var bd = sh.querySelector('.bd'), mp = sh.querySelector('.mp');
    bd.classList.add('i');
    var bh = mp.offsetHeight - mp.clientHeight;
    var h = Math.min(mp.clientWidth * m.h / m.w, bd.clientHeight * MAP_MAX_FRAC);
    mp.style.height = (h + bh) + 'px';
    for (var i = 0; i < 4; i++) {
      var ov = rtOverflow(sh);
      if (ov <= 0) break;
      h = Math.max(0, h - Math.ceil(ov));
      mp.style.height = (h + bh) + 'px';
    }
    return mapScale(sh, m);
  }
  function mapScale(sh, m) {
    var mp = sh.querySelector('.mp'), cs = getComputedStyle(mp);
    var w = mp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var h = mp.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    return Math.min(w / m.w, h / m.h);
  }
  /* 紙を組む：イ と ア を両方組んで、地図が大きく載る方を使う（横長の地図は イ、縦長の地図は ア のまま）。
     opt.pdf＝PDF の字で組む（.sh.pdf）／opt.san＝組む前に字を置き換える（戻り値＝置き換えた字の数を .miss に） */
  function layoutSheet(m, r, host, opt) {
    opt = opt || {};
    var a = buildSheet(m, r, opt.pdf);
    if (opt.san) a.miss = opt.san(a.node);
    host.textContent = ''; host.appendChild(a.node);
    fitList(a.node);
    var sA = mapScale(a.node, m);
    var b = buildSheet(m, r, opt.pdf);
    if (opt.san) b.miss = opt.san(b.node);
    host.textContent = ''; host.appendChild(b.node);
    var sI = fitMap(b.node, m);
    fitList(b.node);
    if (sI >= sA) return b;
    host.textContent = ''; host.appendChild(a.node);
    return a;
  }

  /* ── PDF の 2 枚目から：ホールごとの「ルート図」と「サークル一覧」（2026-12-06・とれはんっ！10 の修正指示） ──
     1 枚目＝全体（いままでの紙そのまま）。2 枚目から、ルートで入るホールの順に「そのホールのルート図 → そのホールのサークル一覧」。
     ホールのルート図は 1 枚目と同じ地図・同じ線を、そのホールの所だけ切り出したもの（別の地図は作らない）。
     Claude 案（まだ決まっていない・報告 §16）：
       ・同じホールに 2 回入る時は、最初に入った所に 1 回だけ置く。番号は回る順の通し番号のまま（飛ぶ）
         （PDF_SPLIT_VISITS＝true にすると、入るたびに分ける）
       ・一覧の欄＝番号・配置・サークル名・★・回ったかの□（回り終えたものは ✓）（PDF_LIST_MEMO＝true でメモの欄も）
       ・ホールが 1 つだけの地図では、ホールのルート図は 1 枚目と同じ図になるので省く
       ・一覧が 1 枚に入らない時は、次の紙へ続ける（行を捨てない）
     ルートをまだ引いていない時は、この地図に登録したサークルをホールの順に（番号無し）。登録者数は出さない。 */
  var PDF_SPLIT_VISITS = false;
  var PDF_LIST_MEMO = false;
  function hallSections(m, r) {
    var secs = [], byHall = {}, prev = null;
    function add(hall, row) {
      var s = PDF_SPLIT_VISITS ? (prev === hall ? secs[secs.length - 1] : null) : byHall[hall];
      if (!s) {
        s = { hall: hall, hi: m.halls.indexOf(hall), rows: [], runs: 0 };
        secs.push(s);
        if (!PDF_SPLIT_VISITS) byHall[hall] = s;
      }
      if (prev !== hall) s.runs++;
      prev = hall;
      s.rows.push(row);
    }
    function rowOf(cs, no) {
      return {
        no: no,
        sp: stopLabel(cs),
        nm: cs.map(function (c) { return c.name; }).filter(Boolean).join('・'),
        star: cs.some(function (c) { return c.star; }),
        done: cs.every(function (c) { return c.visited; }),
        memo: cs.map(function (c) { return c.notes; }).filter(Boolean).join('／')
      };
    }
    if (r) {
      var no = 0;
      r.legs.forEach(function (x) {
        if (!x.ids) return;
        no++;
        var cs = x.ids.map(function (id) { return plan.circles.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
        if (cs.length) add(cs[0].hall, rowOf(cs, no)); // 消した登録は 1 枚目にだけ出る
      });
    } else {
      m.halls.forEach(function (h) {
        plan.circles.forEach(function (c) {
          if (c.day === S.day && c.gk === S.gk && c.hall === h) add(h, rowOf([c], null));
        });
      });
    }
    return secs;
  }
  function hallBox(m, hi) { /* そのホールのマスを囲む範囲（地図の px）＋列の名札の分の余白 */
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    m.cells.forEach(function (c) {
      if (c[4] !== hi) return;
      x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0] + c[2]); y1 = Math.max(y1, c[1] + c[3]);
    });
    if (!isFinite(x0)) return null;
    var pad = 48;
    return { x0: Math.max(0, x0 - pad), y0: Math.max(0, y0 - pad), x1: Math.min(m.w, x1 + pad), y1: Math.min(m.h, y1 + pad) };
  }
  function noRanges(rows) { /* 番号を「1〜4・9〜10」の形に */
    var out = [], a = null, b = null;
    rows.forEach(function (x) {
      if (x.no == null) return;
      if (b !== null && x.no === b + 1) { b = x.no; return; }
      if (a !== null) out.push(a === b ? String(a) : a + '〜' + b);
      a = b = x.no;
    });
    if (a !== null) out.push(a === b ? String(a) : a + '〜' + b);
    return out.join('・');
  }
  function secSub(s) {
    var t = whereText() + '　｜　このホールで回る所 ' + s.rows.length + ' か所';
    var rg = noRanges(s.rows);
    if (rg) t += '（番号 ' + rg + '）';
    if (s.runs > 1) t += '・このホールには ' + s.runs + ' 回入ります';
    return t;
  }
  function pdfPage(title, sub) {
    var sh = el('div', 'sh pdf' + (paper === 'A3' ? ' a3' : ''));
    var hd = el('div', 'hd1'), l = el('div');
    l.appendChild(el('h1', '', title));
    l.appendChild(el('div', 'sub', sub));
    hd.appendChild(l); sh.appendChild(hd);
    var bd = el('div', 'bd'); sh.appendChild(bd);
    var ft = el('div', 'ft');
    ft.appendChild(el('span', '', '作成 ' + stamp(new Date())));
    ft.appendChild(el('span', '', '地図：とれはんっ！アプリと同じ配置図（主催・会場の公式の図ではありません）'));
    ft.appendChild(el('span', 'pz', ''));
    sh.appendChild(ft);
    return { node: sh, bd: bd, ft: ft };
  }
  function buildHallMap(s) {
    var p = pdfPage(s.hall + ' のルート', secSub(s));
    p.bd.className = 'bd hm';
    var mp = el('div', 'mp'), img = el('img');
    img.alt = '地図';
    mp.appendChild(img); p.bd.appendChild(mp);
    p.ft.insertBefore(el('span', '', '赤い線＝ルート／番号＝回る順（黄色の番号は★）'), p.ft.lastChild);
    p.img = img;
    return p;
  }
  function listRow(x, head) {
    var li = el('div', 'lr' + (head ? ' hd' : ''));
    li.appendChild(el('span', 'n', head ? '順' : (x.no == null ? '' : String(x.no))));
    li.appendChild(el('span', 'sp', head ? '配置' : x.sp));
    li.appendChild(el('span', 't', head ? 'サークル名' : (x.nm || '')));
    li.appendChild(el('span', 's', head ? '★' : (x.star ? '★' : '')));
    if (PDF_LIST_MEMO) li.appendChild(el('span', 'o', head ? 'メモ' : (x.memo || '')));
    li.appendChild(el('span', head ? 'k' : 'k bx1', head ? '済み' : (x.done ? '✓' : '')));
    if (!head) li.setAttribute('data-no', x.no == null ? '' : String(x.no));
    return li;
  }
  /* 一覧を紙に流し込む：左の欄 → 右の欄 → 次の紙。入るかは組んだ紙の上で測る（行数を決め打ちしない） */
  function buildListPages(s, host, san) {
    var rows = s.rows.slice(), pages = [], miss = 0;
    for (var part = 1; rows.length; part++) {
      var p = pdfPage(s.hall + ' のサークル一覧' + (part > 1 ? '（つづき ' + part + '）' : ''), secSub(s));
      p.bd.className = 'bd ls' + (PDF_LIST_MEMO ? ' memo' : '');
      var cols = [el('div', 'lc'), el('div', 'lc')];
      cols.forEach(function (c) { c.appendChild(listRow(null, true)); p.bd.appendChild(c); });
      if (san) miss += san(p.node);
      host.appendChild(p.node);
      var placed = 0;
      for (var ci = 0; ci < cols.length && rows.length; ci++) {
        var col = cols[ci];
        while (rows.length) {
          var li = listRow(rows[0]);
          if (san) miss += san(li);
          col.appendChild(li);
          if (col.scrollHeight > col.clientHeight + 1 && placed) { col.removeChild(li); break; }
          rows.shift(); placed++;
        }
      }
      pages.push(p.node);
    }
    return { pages: pages, miss: miss };
  }
  var pageStyle = null;
  function clearPrinting() { document.body.classList.remove('printing'); $('sheet').textContent = ''; }
  window.addEventListener('afterprint', clearPrinting);
  /* 紙を全部組む（PDF とブラウザの印刷で同じ順＝2026-12-07 16-4 の 4）：
     1 枚目＝会場全体のルート → ルートで入るホールの順に「そのホールのルート図 → そのホールのサークル一覧」。
     ホールが 1 つの地図ではホールの図を省く（1 枚目と同じ図になるため）。opt は layoutSheet と同じ（pdf／san）。 */
  function buildPages(m, r, host, opt) {
    opt = opt || {};
    var san = opt.san || null;
    var s = layoutSheet(m, r, host, opt);
    var pages = [{ node: s.node, img: s.img, box: null }], miss = s.miss || 0, multi = m.halls.length > 1;
    hallSections(m, r).forEach(function (sec) {
      var box = multi && sec.hi >= 0 ? hallBox(m, sec.hi) : null;
      if (box) {
        var hm = buildHallMap(sec);
        if (san) miss += san(hm.node);
        host.appendChild(hm.node);
        pages.push({ node: hm.node, img: hm.img, box: box });
      }
      var lp = buildListPages(sec, host, san);
      miss += lp.miss;
      lp.pages.forEach(function (n) { pages.push({ node: n, img: null, box: null }); });
    });
    pages.forEach(function (p, i) {
      var pz = p.node.querySelector('.ft .pz');
      if (pz) pz.textContent = paper + ' 横・' + (i + 1) + '／' + pages.length + ' 枚';
    });
    return { pages: pages, miss: miss };
  }
  function printSheet() {
    var m = curMap();
    if (!m) { toast('地図を読み込んでから印刷してください'); return; }
    var r = curRoute();
    var pages = buildPages(m, r, $('sheet')).pages;
    if (!pageStyle) { pageStyle = document.createElement('style'); document.head.appendChild(pageStyle); }
    pageStyle.textContent = '@page{size:' + paper + ' landscape;margin:0}';
    var px = paper === 'A3' ? 3600 : 2600;
    Promise.all(pages.filter(function (p) { return p.img; }).map(function (p) {
      return new Promise(function (ok, ng) {
        p.img.onload = function () { ok(); };
        p.img.onerror = function () { ng(new Error('map')); };
        p.img.src = mapImageForPaper(m, r, px, null, null, p.box);
      });
    })).then(function () {
      document.body.classList.add('printing');
      setTimeout(function () { window.print(); }, 30);
    }, function () { clearPrinting(); toast('地図の画像を作れませんでした'); });
  }
  $('printLnk').addEventListener('click', function (e) { e.preventDefault(); printSheet(); });
  // ── PDF を作る（2026-12-06・jsPDF 4.2.1 と Noto Sans JP の部分集合。どちらも初めて押した時に読み込む） ──
  /* 紙は「ブラウザの印刷」と同じ #sheet に、同じ layoutSheet で組む。組み上がった紙の箱（背景・枠）と字の位置を
     そのまま PDF に写す（字は 1 字ずつ・地図は JPEG）。組む時の字は PDF に埋め込む字と同じにする（.sh.pdf）ので、
     組みと PDF の字の位置がずれない。PDF の字に無い字は組む前に「?」へ（↩ は ←）。
     コンビニの登録は 10 MB まで（シャープ・富士フイルム・京セラ）。超えたら地図の画像を軽くして作り直す。 */
  var PDF_MAX_BYTES = 10 * 1024 * 1024;
  var PDF_LIB_URL = 'vendor/jspdf-4.2.1.umd.min.js', PDF_FONT_URL = 'fonts/NotoSansJP-sub.ttf', PDF_FONT_FACE = 'TorehanPdfJP';
  var PX_MM = 25.4 / 96;
  var PDF_ASC = 1160 / 1448; // Noto Sans JP の字の上端から基準線まで（ascender 1160・descender 288。hhea と OS/2 win が同じ値）
  var pdfLib = null, pdfBusy = false;
  function binStr(buf) {
    var u = new Uint8Array(buf), s = '', CH = 0x8000;
    for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH));
    return s;
  }
  function loadPdfLib() {
    if (pdfLib) return pdfLib;
    var lib = new Promise(function (ok, ng) {
      if (window.jspdf && window.jspdf.jsPDF) { ok(window.jspdf.jsPDF); return; }
      var s = document.createElement('script');
      s.src = PDF_LIB_URL; s.async = true;
      s.onload = function () { if (window.jspdf && window.jspdf.jsPDF) ok(window.jspdf.jsPDF); else ng(new Error('jsPDF')); };
      s.onerror = function () { ng(new Error('jsPDF')); };
      document.head.appendChild(s);
    });
    var font = fetch(PDF_FONT_URL).then(function (res) {
      if (!res.ok) throw new Error('font ' + res.status);
      return res.arrayBuffer();
    }).then(function (buf) {
      var bin = binStr(buf), ff = new FontFace(PDF_FONT_FACE, buf);
      document.fonts.add(ff);
      return ff.load().then(function () { return bin; });
    });
    pdfLib = Promise.all([lib, font]).then(function (a) { return { jsPDF: a[0], font: a[1] }; });
    pdfLib.catch(function () { pdfLib = null; }); // 読み込めなかったら、次に押した時に取り直す
    return pdfLib;
  }
  function pdfDoc(L, A3) {
    var d = new L.jsPDF({ orientation: 'landscape', unit: 'mm', format: A3 ? 'a3' : 'a4', compress: true, putOnlyUsedFonts: true }); // 使った字（Noto）だけを載せる＝使わない標準フォントの名前を残さない
    d.addFileToVFS('NotoSansJP-sub.ttf', L.font);
    d.addFont('NotoSansJP-sub.ttf', 'NotoSansJP', 'normal');
    d.setFont('NotoSansJP', 'normal');
    d.setProperties({ title: '会場内ルート（参考）', creator: 'とれはんっ！ Web 版' });
    return d;
  }
  /* PDF の字に無い字を組む前に置き換える。数えるのは「?」にした字だけ（↩ → ← と、絵文字の付け足し記号を消すのは数えない） */
  function pdfSanitize(node, has) {
    var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), t, n = 0;
    while ((t = w.nextNode())) {
      var s = t.nodeValue, out = '';
      for (var i = 0; i < s.length; i++) {
        var cp = s.codePointAt(i), ch = String.fromCodePoint(cp);
        if (cp > 0xffff) i++;
        if (ch === '↩') ch = '←';
        else if ((cp >= 0xfe00 && cp <= 0xfe0f) || cp === 0x200d || cp === 0xfeff) ch = '';
        else if (!/\s/.test(ch) && !has(cp)) { ch = '?'; n++; }
        out += ch;
      }
      if (out !== s) t.nodeValue = out;
    }
    return n;
  }
  function pdfRgb(c) {
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,\/]\s*([\d.]+)(%?))?/.exec(c || '');
    if (!m) return null;
    if (m[4] !== undefined && +m[4] === 0) return null; // 透明
    return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])];
  }
  /* 組み上がった紙（sh）を PDF に写す。ox, oy＝紙の左上を PDF のどこに置くか（mm） */
  function pdfDraw(doc, sh, ox, oy, alias) {
    var base = sh.getBoundingClientRect();
    var X = function (px) { return ox + (px - base.left) * PX_MM; };
    var Y = function (px) { return oy + (px - base.top) * PX_MM; };
    var clipCache = new Map();
    function clipOf(e) { // はみ出しを隠す箱（overflow が visible でない祖先）を重ねた範囲
      if (clipCache.has(e)) return clipCache.get(e);
      var c = e === sh || !e.parentElement ? null : clipOf(e.parentElement);
      var cs = getComputedStyle(e);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        var r = e.getBoundingClientRect();
        c = c ? { l: Math.max(c.l, r.left), t: Math.max(c.t, r.top), r: Math.min(c.r, r.right), b: Math.min(c.b, r.bottom) }
              : { l: r.left, t: r.top, r: r.right, b: r.bottom };
      }
      clipCache.set(e, c);
      return c;
    }
    var els = [sh].concat(Array.prototype.slice.call(sh.querySelectorAll('*')));
    // 1) 箱：背景と枠
    els.forEach(function (e) {
      var r = e.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var cl = clipOf(e.parentElement && e !== sh ? e.parentElement : e);
      if (cl && (r.right <= cl.l || r.left >= cl.r || r.bottom <= cl.t || r.top >= cl.b)) return;
      var cs = getComputedStyle(e);
      var x = X(r.left), y = Y(r.top), w = r.width * PX_MM, h = r.height * PX_MM;
      var rr = Math.min((parseFloat(cs.borderTopLeftRadius) || 0) * PX_MM, w / 2, h / 2);
      var bg = pdfRgb(cs.backgroundColor);
      if (bg) {
        doc.setFillColor(bg[0], bg[1], bg[2]);
        if (rr) doc.roundedRect(x, y, w, h, rr, rr, 'F'); else doc.rect(x, y, w, h, 'F');
      }
      var S4 = ['Top', 'Right', 'Bottom', 'Left'];
      var bw = S4.map(function (s) { return cs['border' + s + 'Style'] === 'none' ? 0 : (parseFloat(cs['border' + s + 'Width']) || 0) * PX_MM; });
      var bc = S4.map(function (s) { return cs['border' + s + 'Color']; });
      if (!(bw[0] || bw[1] || bw[2] || bw[3])) return;
      if (bw[0] === bw[1] && bw[0] === bw[2] && bw[0] === bw[3] && bc[0] === bc[1] && bc[0] === bc[2] && bc[0] === bc[3]) {
        var c = pdfRgb(bc[0]), t = bw[0];
        if (!c) return;
        doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(t);
        var r2 = Math.max(0, rr - t / 2);
        if (r2) doc.roundedRect(x + t / 2, y + t / 2, w - t, h - t, r2, r2, 'S'); else doc.rect(x + t / 2, y + t / 2, w - t, h - t, 'S');
        return;
      }
      var sideRect = [[x, y, w, bw[0]], [x + w - bw[1], y, bw[1], h], [x, y + h - bw[2], w, bw[2]], [x, y, bw[3], h]];
      for (var i = 0; i < 4; i++) {
        var ci = bw[i] && pdfRgb(bc[i]);
        if (!ci) continue;
        doc.setFillColor(ci[0], ci[1], ci[2]);
        doc.rect(sideRect[i][0], sideRect[i][1], sideRect[i][2], sideRect[i][3], 'F');
      }
    });
    // 2) 地図（img の箱の中に object-fit: contain で収める）
    var img = sh.querySelector('.mp img');
    if (img && img.naturalWidth) {
      var ir = img.getBoundingClientRect(), k = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
      var dw = img.naturalWidth * k, dh = img.naturalHeight * k;
      doc.addImage(img.src, 'JPEG', X(ir.left + (ir.width - dw) / 2), Y(ir.top + (ir.height - dh) / 2), dw * PX_MM, dh * PX_MM, alias || 'map', 'NONE'); // 紙ごとに別の名前（同じ名前だと 1 枚目の地図が使い回される）
    }
    // 3) 字：1 字ずつ、組みの位置に置く。太字（600 以上）は同じ色の細い縁を足して太らせる
    var rg = document.createRange(), tw = document.createTreeWalker(sh, NodeFilter.SHOW_TEXT), tn;
    while ((tn = tw.nextNode())) {
      var pe = tn.parentElement, cs = getComputedStyle(pe), s = tn.nodeValue;
      var col = pdfRgb(cs.color) || [17, 17, 17], fpx = parseFloat(cs.fontSize);
      var bold = (parseInt(cs.fontWeight, 10) || 400) >= 600, mode = bold ? 'fillThenStroke' : 'fill';
      var cl = clipOf(pe);
      doc.setFontSize(fpx * 0.75);
      doc.setTextColor(col[0], col[1], col[2]);
      if (bold) { doc.setDrawColor(col[0], col[1], col[2]); doc.setLineWidth(fpx * PX_MM * 0.035); }
      var lim = null; // 「…」で切る所（text-overflow: ellipsis で、はみ出している時だけ）
      if (cs.textOverflow === 'ellipsis' && pe.scrollWidth > pe.clientWidth + 0.5) {
        lim = pe.getBoundingClientRect().right - doc.getStringUnitWidth('…') * fpx;
      }
      var last = null, cut = false;
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        if (/\s/.test(ch)) continue;
        rg.setStart(tn, i); rg.setEnd(tn, i + 1);
        var r = rg.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        if (lim !== null && r.right > lim + 0.01) { cut = true; break; }
        var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        if (cl && (cx < cl.l || cx > cl.r || cy < cl.t || cy > cl.b)) continue;
        doc.text(ch, X(r.left), Y(r.top + r.height * PDF_ASC), { renderingMode: mode });
        last = r;
      }
      if (cut && last) doc.text('…', X(last.right), Y(last.top + last.height * PDF_ASC), { renderingMode: mode });
    }
  }
  function makePdf() {
    if (pdfBusy) return;
    var m = curMap();
    if (!m) { toast('地図を読み込んでから PDF を作ってください'); return; }
    var r = curRoute(), A3 = paper === 'A3', btn = $('pdfBtn');
    pdfBusy = true; btn.disabled = true;
    if (!pdfLib) toast('PDF を準備しています（初回だけ 約 1.5〜2.6 MB を読み込みます）');
    var name = S.ev.id + '_' + S.day + '日目_' + grpLabel(S.gk) + '_' + paper + '.pdf';
    loadPdfLib().then(function (L) {
      var doc = pdfDoc(L, A3), meta = doc.getFont().metadata;
      var has = function (cp) { return meta.characterToGlyph(cp) !== 0; };
      var san = function (n) { return pdfSanitize(n, has); }, host = $('sheet');
      var all = buildPages(m, r, host, { pdf: true, san: san });
      var pages = all.pages, miss = all.miss;
      var imgs = pages.filter(function (p) { return p.img; });
      // 地図の画像：長い辺の px と JPEG の質。10 MB を超えたら次の段へ（全部の紙の地図を作り直す）
      var tries = A3 ? [[3600, 0.92], [2800, 0.85], [2000, 0.8]] : [[2600, 0.92], [2000, 0.85], [1400, 0.8]];
      var loadImg = function (p, k) {
        return new Promise(function (ok, ng) {
          p.img.onload = function () { ok(); };
          p.img.onerror = function () { ng(new Error('map')); };
          p.img.src = mapImageForPaper(m, r, tries[k][0], 'image/jpeg', tries[k][1], p.box);
        });
      };
      var attempt = function (k) {
        return Promise.all(imgs.map(function (p) { return loadImg(p, k); })).then(function () {
          var d = k === 0 ? doc : pdfDoc(L, A3);
          var pw = A3 ? 420 : 297, ph = A3 ? 297 : 210;
          pages.forEach(function (p, i) {
            if (i) d.addPage();
            var shr = p.node.getBoundingClientRect();
            pdfDraw(d, p.node, (pw - shr.width * PX_MM) / 2, (ph - shr.height * PX_MM) / 2, 'map' + i);
          });
          var blob = d.output('blob');
          if (blob.size > PDF_MAX_BYTES && k + 1 < tries.length) return attempt(k + 1);
          return { blob: blob, miss: miss, n: pages.length };
        });
      };
      return attempt(0);
    }).then(function (res) {
      var mb = (res.blob.size / 1048576).toFixed(1);
      if (res.blob.size > PDF_MAX_BYTES) {
        toast('PDF が 10 MB を超えました（' + mb + ' MB）。コンビニに登録できないので「ブラウザの印刷で出す」を使ってください');
        return;
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(res.blob);
      a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      toast('PDF を作りました（' + paper + ' 横 ' + res.n + ' 枚・' + mb + ' MB）' +
        (res.miss ? '。PDF の字に無い文字 ' + res.miss + ' 字を「?」にしました。元の字のまま出す時は「ブラウザの印刷で出す」を使ってください' : ''));
    }).catch(function () {
      toast('PDF を作れませんでした。「ブラウザの印刷で出す」を使ってください');
    }).then(function () {
      $('sheet').textContent = '';
      pdfBusy = false; btn.disabled = false;
    });
  }
  $('pdfBtn').addEventListener('click', makePdf);

  // ── とれはんっ！に送る ────────────────────────────────────────────────
  var relayUrl = '', sendMarks = null;
  function sendErr(msg) { $('sErr').textContent = msg; $('sErr').hidden = false; }
  $('sendBtn').addEventListener('click', function () {
    if (!curMap()) return;
    var r = curRoute(), pens = curPens();
    var raw = (r ? r.marks : []).concat(pens);
    if (!raw.length) { toast('送る線がありません。先に「ルートを引く」か、ペンで書いてください'); return; }
    sendMarks = RC.sanitizeMarks(raw);
    var nR = r ? r.marks.length : 0;
    $('sWhat').textContent = whereText() + ' の地図に、' + (nR ? 'ルートの線と番号（' + nR + ' 本）' : '') + (nR && pens.length ? 'と' : '') + (pens.length ? 'ペンの書き込み（' + pens.length + ' 本）' : '') + 'を送ります。';
    $('sWhere').textContent = whereText();
    $('sWhere2').textContent = whereText();
    $('sExpGuess').textContent = fmtDate(new Date(Date.now() + 7 * 864e5).toISOString());
    $('sErr').hidden = true;
    $('sAsk').hidden = false; $('sDone').hidden = true;
    $('sGo').disabled = false;
    // Rev848: 判定は実際に送る中身（sanitize 後）で数える＝サーバー（0161）が数えるのも送った配列。
    if (!sendMarks.length) { sendErr('送れる書き込みがありません。'); $('sGo').disabled = true; }
    // Rev849（R2 V-1）: sanitizeMarks は MAX_MARKS 本で切り詰める＝切った後の本数では超過を検出できず、
    //   201 本目以降のペンが黙って落ちていた。超過は切る前の raw で数える。
    else if (raw.length > RC.MAX_MARKS) { sendErr('書き込みが ' + raw.length + ' 本あります。アプリへ送れるのは 1 つの地図に ' + RC.MAX_MARKS + ' 本までです。ペンを減らしてください。'); $('sGo').disabled = true; }
    else if (RC.segmentCount(sendMarks) > RC.MAX_SEGMENTS) { sendErr('書き込みが多すぎてアプリへ送れません。ペンを減らしてください。'); $('sGo').disabled = true; }
    showOv('sOv');
  });
  var SHARE_ERR = {
    route_share_busy: 'いま混み合っています。少し時間をおいてもう一度お試しください。',
    route_share_too_large: '書き込みが大きすぎます。ペンを減らしてからもう一度お試しください。',
    route_share_bad_marks: '送れる書き込みがありません（1〜200 本まで）。',
    route_share_bad_event: 'このイベントは送れません。ページを開き直してください。',
    route_share_bad_day: 'この日は送れません。ページを開き直してください。',
    route_share_bad_group: 'このホールは送れません。ページを開き直してください。'
  };
  $('sGo').addEventListener('click', function () {
    if (!sendMarks || !sendMarks.length) return;
    var b = $('sGo'); b.disabled = true; b.textContent = '作っています…';
    $('sErr').hidden = true;
    rpc('create_route_share', { p_event_id: S.ev.id, p_day: S.day, p_mega_key: S.gk, p_marks: sendMarks }).then(function (res) {
      if (!res || !res.code) throw new Error('no_code');
      var code = String(res.code);
      relayUrl = PAGE_URL + '?share=' + encodeURIComponent(code);
      $('sCode').textContent = fmtCode(code);
      $('sExp').textContent = fmtDate(res.expires_at);
      var mob = isMobile();
      $('sPc').hidden = mob; $('sMobile').hidden = !mob;
      $('sOpen').href = APP_LINK + encodeURIComponent(code);
      $('sAsk').hidden = true; $('sDone').hidden = false;
      $('sCopy').textContent = 'リンクをコピー';
      if (!mob) {
        $('qrSvg').innerHTML = '';
        loadQr().then(function () { drawQr(relayUrl); }).catch(function () { /* QR が出せなくてもリンクのコピーと合言葉は使える */ });
      }
    }).catch(function (e) {
      var msg = String((e && e.message) || ''), hit = '';
      Object.keys(SHARE_ERR).forEach(function (k) { if (msg.indexOf(k) >= 0) hit = SHARE_ERR[k]; });
      sendErr(hit || '合言葉を作れませんでした。通信状態を確かめて、もう一度お試しください。');
    }).then(function () { b.disabled = false; b.textContent = '合言葉を作る'; });
  });
  $('sOpen').addEventListener('click', function (e) { e.preventDefault(); openApp($('sOpen').href); });
  $('sCopy').addEventListener('click', function () {
    if (!relayUrl) return;
    copyText(relayUrl, function () { $('sCopy').textContent = 'コピーしました'; setTimeout(function () { $('sCopy').textContent = 'リンクをコピー'; }, 1600); });
  });

  // ── まとめて描き直す ───────────────────────────────────────────────────
  function renderBar() {
    if (!S.ev || !plan) { $('barHint').textContent = ''; return; }
    var r = curRoute(), pens = curPens();
    $('barHint').textContent = whereText() + '：' + (r ? 'ルート ' + r.legs.filter(function (l) { return l.ids; }).length + ' か所' : 'ルートなし') + '・ペン ' + pens.length + ' 本';
  }
  function renderSide() {
    if (!plan || !S.ev) return;
    renderList(); renderStartSel(); renderRoute(); renderBar(); renderSaveWhere();
  }
  function renderAll() {
    if (!S.ev || !plan) return;
    renderTabs(); renderSide(); renderAcct(); buildToolbar();
    $('modeMsg').hidden = !S.picking;
    draw();
  }

  // ── 起動 ──────────────────────────────────────────────────────────────
  renderAcct();
  renderPasteStar();
  buildToolbar();
  if (window.ResizeObserver) new ResizeObserver(function () { resize(); }).observe($('mapbox'));
  else window.addEventListener('resize', resize);
  resize();
  var wantAuth = !!lsGet(AUTH_KEY) || params.has('code') || params.has('error');
  loadIndex().then(function () {
    var d = pickDefaultEvent();
    return setEvent(d.ev, d.view);
  }).catch(function () {
    toast('地図の一覧を読み込めませんでした。ページを開き直してください。');
  }).then(function () {
    if (wantAuth) {
      authPending = true; renderAcct();
      initAuth().catch(function () { authPending = false; renderAcct(); toast('ログインの準備ができませんでした'); });
    }
  });
  window.addEventListener('beforeunload', function () { if (cloudTimer) cloudSave(); });
})();
