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
    /* 紹介ページ（/torehan/）への案内リンクにも同じ送客元の印を付ける（静的な href は既定値＝JS が動かなくても付く） */
    var intro = document.querySelectorAll('a[data-intro]');
    for (var j = 0; j < intro.length; j++) intro[j].href = '/torehan/?src=' + ct;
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
    }).then(function (j) {
      /* §27（12-09）：ホールのタブは東→西→南・番号順（タブ・紙・登録の見分けが同じ並びを使う）。選んでいるタブは key で残る */
      (j.events || []).forEach(function (e) { (e.days || []).forEach(function (d) { d.groups = RouteCore.hallGroupOrder(d.groups); }); });
      IDX = j; return j;
    });
  }
  function evName(e) { return e ? (e.type + ' ' + e.label) : ''; }
  /* SOURCE.json＝どのアプリの版から写したか（gen:route-data が書き、check:route-data がアプリと同じかを数える）。
     紙の下の「出どころ」はこの記録から書く＝記録が読めない時は「アプリと同じ」と言わない（B-7） */
  var SRC = null;
  function loadSource() {
    if (SRC) return Promise.resolve(SRC);
    return fetch('SOURCE.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.maps) SRC = j; return SRC; }).catch(function () { return null; });
  }
  function sourceLine() {
    var d = SRC && /^(\d{4})-(\d{2})-(\d{2})/.exec(String(SRC.app_commit_date || ''));
    if (!d) return '地図：とれはんっ！の会場の図・配置図（主催・会場の公式の図ではありません）';
    return '地図：とれはんっ！アプリと同じ会場の図・配置図（アプリの ' + d[1] + '-' + d[2] + '-' + d[3] + ' の版の写し・主催・会場の公式の図ではありません）';
  }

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
    /* §27（12-09）：選べるのは、データの中で一番新しいコミケ 1 回だけ（テイトさん「最初から最新のコミケだけ選べるようにする」）。
       前に見た回（保存・URL）が古い回・コミケ以外の回なら、前の日・ホールは使わず、最新のコミケの初めから。 */
    var e = RouteCore.latestComiket(IDX.events);
    if (!e) throw new Error('no comiket');
    return { ev: e, view: v && v.ev === e.id ? v : null };
  }
  function setEvent(e, view) {
    S.ev = e;
    var d = e.days[0];
    if (view && view.day) e.days.forEach(function (x) { if (x.day === view.day) d = x; });
    S.day = d.day;
    S.gk = d.groups[0].key;
    if (view && view.gk) d.groups.forEach(function (g) { if (g.key === view.gk) S.gk = g.key; });
    S.picking = false;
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
    /* §27（12-09）：今見ているホールはそのまま（同じタブ → 今のホールを含むタブ → 先頭）。
       同じタブのままなら、拡大と位置もそのまま（地図の大きさが同じ時）。ホールが替わったら全体を出す。 */
    var prevKey = S.gk, prevMap = curMap();
    var gk = RouteCore.pickDayGroup(prevKey, d.groups);
    S.day = day; S.gk = gk; S.picking = false;
    saveView(); undo = [];
    renderAll(); showMap(gk === prevKey && prevMap ? { w: prevMap.w, h: prevMap.h } : null);
  }
  function setGroup(gk) {
    S.gk = gk; S.picking = false; undo = [];
    saveView();
    renderAll(); showMap();
  }
  /** keep＝前の地図の大きさ { w, h }。今の地図が同じ大きさなら拡大と位置をそのまま（日を替えて同じホールの時）。 */
  function showMap(keep) {
    var g = grpObj(S.day, S.gk);
    if (!g) return Promise.resolve();
    var want = curKey();
    var refit = function () { var m = curMap(); if (!(keep && m && m.w === keep.w && m.h === keep.h)) fitView(); };
    if (maps[g.file]) { refit(); renderAll(); return Promise.resolve(); }
    draw();
    return loadMap(g.file).then(function () {
      if (want !== curKey()) return;
      refit(); renderAll();
    }).catch(function () { toast('地図を読み込めませんでした。ページを開き直してください。'); });
  }
  function renderTabs() {
    /* §27（12-09）：回は選ばせない（最新のコミケ 1 回だけ）＝回の名前と日付を見出しで出す */
    var ds = S.ev.days.map(function (d) { return shortDate(d.date); });
    $('evHead').textContent = evName(S.ev) + '（' + ds[0] + (ds.length > 1 ? '〜' + ds[ds.length - 1] : '') + '）';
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
  /* 自動ルートの進む向きの矢印（sheet-venue.js が読めるまでは線だけ。読めたら描き直す） */
  function routeArrows(g, marks, px, pins) {
    if (window.SheetVenue) window.SheetVenue.markArrows(g, marks, px, pins);
  }
  window.addEventListener('sheetvenue', function () { draw(); }, { once: true });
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
  /* 番号の印（アプリの RoutePlanModal と同じ＝塗った丸に白い番号・★は #D97706・机の前の辺）。
     書き込みのデータ（アプリへ渡す文字の印）はそのまま。描く所だけ丸にする。
     丸の大きさはアプリの u(7)・字は u(9)＝画面（紙）の px で決める＝px(n) で地図の px に直す。 */
  var PIN_INK = '#1A1A2E', PIN_STAR = '#D97706';
  var PIN_FONT = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif';
  var pinCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function isNumMark(mk) { return mk.t === 'x' && /^[0-9]+$/.test(String(mk.v)); }
  function routePins(m, r) {
    var hit = pinCache && pinCache.get(r);
    if (hit && hit.m === m && hit.n === r.marks.length) return hit.pins;
    var segs = [];
    r.marks.forEach(function (mk) {
      if (mk.t !== 'p' || mk.d.length < 4) return;
      for (var i = 0; i + 3 < mk.d.length; i += 2) segs.push([mk.d[i], mk.d[i + 1], mk.d[i + 2], mk.d[i + 3]]);
    });
    var starC = String(W.starColor || '').toUpperCase();
    var pins = [];
    r.marks.forEach(function (mk) {
      if (!isNumMark(mk)) return;
      var w = mk.w, em = RC.textEm(String(mk.v));
      var cx = mk.d[0] + w * (em + 0.6) / 2, cy = mk.d[1] + w * 1.49 / 2;
      var x = cx, y = cy, best = null, bd = 2.25, i;
      // 番号を置いた机（マスの中心と同じ所）
      for (i = 0; i < m.cells.length; i++) {
        var c = m.cells[i], ddx = c[0] + c[2] / 2 - cx, ddy = c[1] + c[3] / 2 - cy, d2 = ddx * ddx + ddy * ddy;
        if (d2 < bd) { bd = d2; best = c; }
      }
      if (best && segs.length) {
        // 線のいちばん近い所（その机へ寄った通路の点）の向きの辺へ寄せる
        var ax = cx, ay = cy, ad = Infinity;
        for (i = 0; i < segs.length; i++) {
          var s0 = segs[i], vx = s0[2] - s0[0], vy = s0[3] - s0[1], L = vx * vx + vy * vy;
          var t = L ? Math.max(0, Math.min(1, ((cx - s0[0]) * vx + (cy - s0[1]) * vy) / L)) : 0;
          var px0 = s0[0] + vx * t, py0 = s0[1] + vy * t, e = (px0 - cx) * (px0 - cx) + (py0 - cy) * (py0 - cy);
          if (e < ad) { ad = e; ax = px0; ay = py0; }
        }
        var fx = (ax - cx) / (best[2] / 2), fy = (ay - cy) / (best[3] / 2);
        if (fx || fy) {
          if (Math.abs(fx) >= Math.abs(fy)) x = cx + (fx > 0 ? 1 : -1) * best[2] / 2;
          else y = cy + (fy > 0 ? 1 : -1) * best[3] / 2;
        }
      }
      pins.push({ x: x, y: y, n: String(mk.v), star: String(mk.c).toUpperCase() === starC });
    });
    if (pinCache) pinCache.set(r, { m: m, n: r.marks.length, pins: pins });
    return pins;
  }
  function numPin(g, p, px) {
    var rr = px(7), fs = px(9);
    g.beginPath(); g.arc(p.x, p.y, rr, 0, Math.PI * 2);
    g.fillStyle = p.star ? PIN_STAR : PIN_INK; g.fill();
    g.fillStyle = '#FFFFFF'; g.font = 'bold ' + fs + 'px ' + PIN_FONT;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(p.n, p.x, p.y + fs * 0.39);
  }
  /* 2026-12-09（§19-6-4）：隣の机の丸が重なる時は、重なる丸だけを離す（重ならない丸は動かさない）。
     丸の半径 rr は描く大きさ（画面なら拡大で変わる）＝拡大して重ならなくなれば元の所に戻る。 */
  function spreadPins(pins, rr) {
    var out = pins.map(function (p) { return { x: p.x, y: p.y, n: p.n, star: p.star }; }), D = rr * 2, mv = {}, i, j, k;
    for (i = 0; i < out.length; i++) for (j = i + 1; j < out.length; j++) {
      if (Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) < D) { mv[i] = 1; mv[j] = 1; }
    }
    for (k = 0; k < 12; k++) {
      var moved = false;
      for (i = 0; i < out.length; i++) for (j = i + 1; j < out.length; j++) {
        if (!mv[i] && !mv[j]) continue;
        var a = out[i], b = out[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= D) continue;
        if (!d) { dx = 1; dy = 0; d = 1; } else { dx /= d; dy /= d; }
        var need = D - Math.hypot(b.x - a.x, b.y - a.y) + rr * 0.02, fa = mv[i] ? (mv[j] ? 0.5 : 1) : 0, fb = 1 - fa;
        a.x -= dx * need * fa; a.y -= dy * need * fa; b.x += dx * need * fb; b.y += dy * need * fb;
        moved = true;
      }
      if (!moved) break;
    }
    return out;
  }
  /* 自動ルート（線・出発の S・進む向きの矢印・番号の丸）。画面・紙・保存画像で同じ物を使う。 */
  function drawRoute(g, m, r, px) {
    var raw = routePins(m, r), pins = spreadPins(raw, px(7));
    if (g.canvas) g.canvas.__pins = { r: px(7), raw: raw, pins: pins }; // check:route-sheet ⑫ が画面の丸を数える
    r.marks.forEach(function (mk) { if (!isNumMark(mk)) drawMark(g, mk); });
    routeArrows(g, r.marks, px, pins);
    g.save(); g.setLineDash([]);
    pins.forEach(function (p) { numPin(g, p, px); });
    g.restore();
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
    if (r) drawRoute(ctx, m, r, function (n) { return n / view.s; });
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
    paintMapRow();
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
    if (S.mark) {
      var at = circlesAt(ci);
      if (!at.length) { toast('登録したサークルの机を押してください'); return; }
      var k = S.mark, to = !at[0][k];
      at.forEach(function (c) { c[k] = to; });
      save(); renderAll();
      toast(labelOf(at[0]) + (k === 'star' ? (to ? ' に★を付けました' : ' の★を外しました') : (to ? ' を回ったにしました' : ' を回ったから戻しました')));
      return;
    }
    openCircleDialog({ ci: ci });
  }
  /* まとめたタブ（12-09・s27_28）：地図の下の 1 行（ペン・★・回った・最後に出発地点へ戻る） */
  function paintMapRow() {
    var pen = S.tool !== 'move';
    $('mPen').setAttribute('aria-pressed', String(pen));
    $('mStar').setAttribute('aria-pressed', String(S.mark === 'star'));
    $('mVisit').setAttribute('aria-pressed', String(S.mark === 'visited'));
    $('penBar').classList.toggle('off', !pen);
  }
  $('mPen').addEventListener('click', function () { S.mark = null; S.tool = S.tool === 'move' ? 'pen' : 'move'; buildToolbar(); });
  $('mStar').addEventListener('click', function () { S.mark = S.mark === 'star' ? null : 'star'; S.tool = 'move'; buildToolbar(); });
  $('mVisit').addEventListener('click', function () { S.mark = S.mark === 'visited' ? null : 'visited'; S.tool = 'move'; buildToolbar(); });
  (function () { var ck = $('backChk'), lb = ck && ck.closest('label'), fld = lb && lb.parentNode; if (lb) { $('mBackSlot').appendChild(lb); if (fld && !fld.children.length) fld.hidden = true; } })();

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

  // ── チップで足す（まとめたタブ 12-09）：アプリの追加と同じ順＝ホール → ブロック → 番号 → a/b ──────────
  var CH = { key: '', hall: '', col: '', spot: 0, ab: '' };
  function chHallRank(h) {
    var m = /^(\D*?)(\d+)?$/.exec(String(h || '')) || [], a = ['東', '西', '南'].indexOf(m[1] || '');
    return [a < 0 ? 3 : a, m[2] ? +m[2] : 1e6];
  }
  function chChip(label, on, fn) {
    var b = el('button', 'chip' + (on ? ' on' : ''), label);
    b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.addEventListener('click', fn);
    return b;
  }
  function renderChips() {
    if (!S.ev || !plan) return;
    var idx = spaceIndexFor(S.day);
    var box = { h: $('chHall'), c: $('chCol'), n: $('chNum'), a: $('chAb') };
    if (!idx) { ensureEventMaps(S.ev).then(function () { if (spaceIndexFor(S.day)) renderChips(); }).catch(function () {}); return; }
    var k = S.ev.id + '|' + S.day;
    if (CH.key !== k) CH = { key: k, hall: '', col: '', spot: 0, ab: '' };
    var hits = [];
    idx.exact.forEach(function (arr) { arr.forEach(function (x) { if (x.hall) hits.push(x); }); });
    var halls = [];
    hits.forEach(function (x) { if (halls.indexOf(x.hall) < 0) halls.push(x.hall); });
    halls.sort(function (a, b) { var p = chHallRank(a), q = chHallRank(b); return p[0] - q[0] || p[1] - q[1] || (a < b ? -1 : a > b ? 1 : 0); });
    var cols = [], nums = [];
    hits.forEach(function (x) { if (x.hall === CH.hall && cols.indexOf(x.col) < 0) cols.push(x.col); });
    cols.sort(function (a, b) { return a.localeCompare(b, 'ja'); });
    hits.forEach(function (x) { if (x.hall === CH.hall && x.col === CH.col && nums.indexOf(x.spot) < 0) nums.push(x.spot); });
    nums.sort(function (a, b) { return a - b; });
    function fill(node, items, label, isOn, pick) {
      node.textContent = '';
      items.forEach(function (v) { node.appendChild(chChip(label(v), isOn(v), function () { pick(v); renderChips(); })); });
    }
    fill(box.h, halls, String, function (v) { return v === CH.hall; }, function (v) { CH.hall = v; CH.col = ''; CH.spot = 0; CH.ab = ''; });
    fill(box.c, CH.hall ? cols : [], String, function (v) { return v === CH.col; }, function (v) { CH.col = v; CH.spot = 0; CH.ab = ''; });
    fill(box.n, CH.col ? nums : [], function (v) { return String(v).padStart(2, '0'); }, function (v) { return v === CH.spot; }, function (v) { CH.spot = v; CH.ab = CH.ab || 'a'; });
    fill(box.a, CH.spot ? ['a', 'b', 'ab'] : [], String, function (v) { return v === CH.ab; }, function (v) { CH.ab = v; });
    var go = $('chGo'), ready = !!(CH.hall && CH.col && CH.spot && CH.ab);
    go.disabled = !ready;
    go.textContent = ready ? CH.hall + ' ' + CH.col + '-' + String(CH.spot).padStart(2, '0') + CH.ab + ' を入れる'
      : !CH.hall ? 'ホールから選んでください' : !CH.col ? 'ブロックを選んでください' : '番号を選んでください';
  }
  $('chGo').addEventListener('click', function () {
    var idx = spaceIndexFor(S.day);
    if (!idx || !CH.spot || !CH.ab) return;
    var hit = null;
    (idx.exact.get(CH.col + '|' + CH.spot) || []).forEach(function (x) { if (!hit && x.hall === CH.hall) hit = x; });
    if (!hit) return;
    var d = dayObj();
    var rec = { id: newId(), day: S.day, gk: d && d.groups[hit.gi] ? d.groups[hit.gi].key : '', hall: CH.hall, col: CH.col, spot: CH.spot, ab: CH.ab, name: '', star: false, visited: false, notes: '' };
    var dup = plan.circles.some(function (c) { return c.day === rec.day && c.gk === rec.gk && c.hall === rec.hall && c.col === rec.col && c.spot === rec.spot && c.ab === rec.ab; });
    if (dup) { toast('このスペースはもう登録されています'); return; }
    plan.circles.push(rec);
    save();
    toast(rec.hall + ' ' + rec.col + '-' + String(rec.spot).padStart(2, '0') + rec.ab + ' を入れました');
    CH.spot = 0; CH.ab = '';
    if (rec.gk !== S.gk) toast(rec.day + '日目 ' + grpLabel(rec.gk) + ' に登録しました');
    renderAll();
  });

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
  /* §37（2026-12-13）：出発の選び方をアプリにそろえる。見出しと並び＝アプリの StartPicker（pick_sec_*）：
     おまかせで選ぶ → 待機列から選ぶ（注記 route_start_queue_note）→ ホールから選ぶ → 場所を指定して選ぶ → 登録サークルから選ぶ。
     待機列・ほかの地図のホールの点は start-kinds.js（tour-engine の道の終わりを館の変換で地図へ移した点）。🔴 新しい道は作らない。
     文言はアプリの map.json の ja（tour-engine/strings.js と同じ）。 */
  var START_TXT = {
    secAuto: 'おまかせで選ぶ', secQueue: '待機列から選ぶ', secHall: 'ホールから選ぶ', secPlace: '場所を指定して選ぶ', secReg: '登録サークルから選ぶ',
    auto: 'おまかせ', queueNote: '待機場所は回によって変わることがあります。違うときは、始点のサークルを選んでください。',
    eastQueue: '東の待機列から入場', westSouthEarly: '西南のアーリー入場から', westSouthGeneral: '西南の午前・午後入場から'
  };
  var START_QUEUES = ['eastQueue', 'westSouthEarly', 'westSouthGeneral'];
  var SK = { key: '', pts: null };
  function dayHallList() {
    var out = [];
    (S.ev ? S.ev.days : []).forEach(function (d) {
      if (d.day !== S.day) return;
      d.groups.forEach(function (g) { g.halls.forEach(function (h) { if (out.indexOf(h) < 0) out.push(h); }); });
    });
    return out;
  }
  /** 待機列・ホールの点（start-kinds.js が出す）。まだ無い時は null（出たら選択欄と地図を描き直す）。 */
  function startKinds(m) {
    if (!S.ev || !m) return null;
    var k = S.ev.id + '|' + curKey();
    if (SK.key === k) return SK.pts;
    if (!window.RouteStartKinds) return null;
    SK.key = k; SK.pts = null;
    window.RouteStartKinds.startPoints(S.ev.id, dayHallList(), m).then(function (r) {
      if (SK.key !== k) return;
      SK.pts = r;
      if (curMap() === m) { renderSide(); draw(); }
    }, function () {});
    return null;
  }
  window.addEventListener('routestartkinds', function () { SK.key = ''; var m = curMap(); if (m && plan) { startKinds(m); } });
  function kindPt(st, m) {
    var P = startKinds(m);
    if (!P) return null;
    if (st.type === 'queue') return P.queue[st.q] || null;
    if (st.type === 'hall') return P.hall[st.h] || null;
    return null;
  }
  /** おまかせ＝今までの既定（先頭の出入口・無ければ先頭のサークル）。 */
  function autoStart(m) {
    var en = entrances(m);
    if (en.length) return { type: 'fac', i: en[0].i };
    var cs = startCircles().filter(function (c) { return circleCi(c) >= 0; });
    if (cs.length) return { type: 'circle', id: cs[0].id };
    return null;
  }
  /** 今使う出発地点。保存が無い・消えたサークルを指している時は、おまかせ（表示と計算をずらさない）。
   *  待機列・ホールは点がまだ出ていない間も選んだままにする（点が出るまでの計算はおまかせの点）。 */
  function effectiveStart(m) {
    var st = plan.start[curKey()];
    if (st) {
      if (st.type === 'pt' && isFinite(st.x) && isFinite(st.y)) return st;
      if (st.type === 'fac' && m.fac && m.fac[st.i] && entrances(m).some(function (e) { return e.i === st.i; })) return st;
      if (st.type === 'circle' && startCircles().some(function (c) { return c.id === st.id && circleCi(c) >= 0; })) return st;
      if (st.type === 'queue' || st.type === 'hall') {
        var P = startKinds(m);
        if (!P || kindPt(st, m)) return st;
      }
    }
    return autoStart(m);
  }
  function startXY(m) {
    var st = effectiveStart(m);
    if (st && (st.type === 'queue' || st.type === 'hall')) {
      var kp = kindPt(st, m);
      if (kp) return { x: kp.x, y: kp.y };
      st = autoStart(m);
    }
    if (!st) return { x: m.w / 2, y: m.h - 10 };
    if (st.type === 'pt') return { x: st.x, y: st.y };
    if (st.type === 'fac') { var f = m.fac[st.i]; return { x: (f[0] + f[2]) / 2, y: (f[1] + f[3]) / 2 }; }
    var c = plan.circles.filter(function (x) { return x.id === st.id; })[0];
    var cell = m.cells[circleCi(c)];
    return { x: cell[0] + cell[2] / 2, y: cell[1] + cell[3] / 2 };
  }
  // 検査用（読むだけ）：今の地図で使う出発の点（地図の px）
  window.__routeStartXY = function () { var m = curMap(); return m && plan ? startXY(m) : null; };
  function renderStartSel() {
    var sel = $('startSel'), m = curMap(), note = $('startNote');
    sel.textContent = '';
    if (note) note.hidden = true;
    if (!m) return;
    var saved = plan.start[curKey()];
    var st = saved ? effectiveStart(m) : null;
    if (st && st !== saved) st = null;
    var P = startKinds(m);
    var grp = function (label) { var g = document.createElement('optgroup'); g.label = label; sel.appendChild(g); return g; };
    var add = function (g, v, t) { var o = el('option', '', t); o.value = v; g.appendChild(o); };
    add(grp(START_TXT.secAuto), 'auto', START_TXT.auto);
    var qs = START_QUEUES.filter(function (q) { return P && P.queue[q]; });
    if (!P && st && st.type === 'queue') qs = [st.q];
    if (qs.length) {
      var gq = grp(START_TXT.secQueue);
      qs.forEach(function (q) { add(gq, 'queue:' + q, START_TXT[q]); });
      if (note) { note.textContent = START_TXT.queueNote; note.hidden = false; }
    }
    var hs = dayHallList().filter(function (h) { return P && P.hall[h]; });
    if (!P && st && st.type === 'hall') hs = [st.h];
    if (hs.length) {
      var gh = grp(START_TXT.secHall);
      hs.forEach(function (h) { add(gh, 'hall:' + h, h); });
    }
    var gp = grp(START_TXT.secPlace);
    entrances(m).forEach(function (e, k) {
      var lb = e.f[5] || '';
      add(gp, 'fac:' + e.i, /入場|入口/.test(lb) ? lb : '出入口' + (k + 1) + (lb ? '（' + lb + '）' : ''));
    });
    if (st && st.type === 'pt') add(gp, 'pt', '地図で選んだ地点');
    add(gp, 'tap', '地図をタップして選ぶ…');
    var cs = startCircles().filter(function (c) { return circleCi(c) >= 0; });
    if (cs.length) {
      var gr = grp(START_TXT.secReg);
      cs.forEach(function (c) { add(gr, 'circle:' + c.id, 'サークル: ' + labelOf(c) + (c.name ? ' ' + c.name : '')); });
    }
    sel.value = !st ? 'auto' : st.type === 'fac' ? 'fac:' + st.i : st.type === 'circle' ? 'circle:' + st.id
      : st.type === 'queue' ? 'queue:' + st.q : st.type === 'hall' ? 'hall:' + st.h : 'pt';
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
    if (p[0] === 'auto') delete plan.start[curKey()];
    else if (p[0] === 'fac') plan.start[curKey()] = { type: 'fac', i: +p[1] };
    else if (p[0] === 'circle') plan.start[curKey()] = { type: 'circle', id: p.slice(1).join(':') };
    else if (p[0] === 'queue') plan.start[curKey()] = { type: 'queue', q: p[1] };
    else if (p[0] === 'hall') plan.start[curKey()] = { type: 'hall', h: p.slice(1).join(':') };
    save(); renderSide(); draw();
  });
  function setStartPoint(mp) {
    S.picking = false; $('modeMsg').hidden = true; buildToolbar();
    plan.start[curKey()] = { type: 'pt', x: r1(mp.x), y: r1(mp.y) };
    save(); renderSide(); draw();
    toast('出発地点を決めました');
  }
  $('backChk').addEventListener('change', function () { plan.back = $('backChk').checked; save(); renderSide(); });
  /* §27（D-5・C-10）：回る順の選び方（アプリと同じ・既定は 欲張り・全部まとめて）。plan.order に覚える */
  window.addEventListener('torehan:order', function (e) { if (!plan) return; plan.order = e.detail; save(); renderAll(); });
  var paintOrder = RouteOrderUI.bind($('mOrder'), function () { return plan.order; }, function (v) { plan.order = v; save(); renderSide(); });
  function howOf(stops) { return RouteOrderUI.eff(plan.order, stops.some(function (s) { return s.star; })); }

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
    var s = JSON.stringify([stops.map(function (x) { return [x.ci, x.star ? 1 : 0]; }), [Math.round(start.x), Math.round(start.y)], !!back, W, howOf(stops)]);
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
      RC.planRoute(G, m, cs.stops.map(function (s) { return { ci: s.ci, star: s.star }; }), start, back, W, setProg, howOf(cs.stops)).then(function (res) {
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
    if (paintOrder) paintOrder((m ? currentStops().stops : []).some(function (s) { return s.star; }));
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
    // 画面と同じ（線・矢印・番号の丸）。大きさは紙と同じ＝長い辺 756 px に見せた時の px
    if (r) drawRoute(g, m, r, function (n) { return n * Math.max(m.w, m.h) / 756; });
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

  /* ── 紙（2026-12-07・とれはんっ！10 の修正指示 f4c93bd2 と追補） ──
     1 枚目＝会場全体のルート図（アプリのルート案内の地図と同じ物を sheet-venue.js で描く）＋短いまとめ（回る塊の順・か所・歩く距離）。
     2 枚目から＝塊（東1・2・3 など＝コミケの公式の配置図の単位＝この Web の配置図 1 枚）ごとに 1 枚：上にその塊のルート図、下にその塊のサークル一覧。
       一覧が入りきらない分は次の紙へ「東1・2・3 の続き（NN〜）」。塊が 1 つだけでも 2 枚（1 枚目＋塊の紙）。
     紙に入れるのは、その日に登録した全部の塊のサークル。線・番号・距離はアプリと同じ計算（tour-engine）。
     Claude 案（報告 §19・まだ決まっていない）：
       ・回る順はアプリの既定（'all'＝★を先にしない）。出発地点は使わない（アプリと同じ）。回り終えた（✓）サークルは回る所に入れない（Web の地図ルートと同じ）
       ・塊を行き来する時も、塊ごとに 1 回だけ置く（番号は通しのまま・飛ぶ）。行き来の順は 1 枚目のまとめに書く
       ・塊の並び＝最初に入る順（回る所の無い塊は、その後に Web の塊の順）
     アプリの計算が無い催し（会場全体の通路の図が無い）は、1 枚目に今開いている配置図と Web の線を出し、塊の紙も Web の線と番号（塊ごと）にする。
     登録者数は出さない。 */
  var BLOCK_MAP_FRAC = 0.56; // 塊の紙で地図に使う高さの上限（紙の中身の欄に対して）。残りを一覧に使う
  function mapImageForPaper(m, r, pens, longPx, type, quality) {
    var sc = Math.min(3, longPx / Math.max(m.w, m.h));
    var c = document.createElement('canvas');
    c.width = Math.round(m.w * sc); c.height = Math.round(m.h * sc);
    var g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(sc, 0, 0, sc, 0, 0);
    paintMap(g, m, sc, { label: '#1b2438' });
    if (r) drawRoute(g, m, r, function (n) { return n * Math.max(m.w, m.h) / 756; });
    (pens || []).forEach(function (mk) { drawMark(g, mk); });
    return c.toDataURL(type || 'image/png', quality); // PDF は JPEG（白地なので透明は要らない）
  }
  function stamp(d) {
    var p = function (n) { return ('0' + n).slice(-2); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  var PDF_LIST_MEMO = false;
  function circleById(id) { return plan.circles.filter(function (c) { return c.id === id; })[0]; }
  function rowOf(cs, no, key) {
    return {
      no: no, key: key || '', hall: cs[0].hall,
      sp: stopLabel(cs),
      nm: cs.map(function (c) { return c.name; }).filter(Boolean).join('・'),
      star: cs.some(function (c) { return c.star; }),
      done: cs.every(function (c) { return c.visited; }),
      memo: cs.map(function (c) { return c.notes; }).filter(Boolean).join('／')
    };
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
  function fmtMin(v) {
    v = Math.round(v);
    return v >= 60 ? Math.floor(v / 60) + ' 時間' + (v % 60 ? ' ' + (v % 60) + ' 分' : '') : v + ' 分';
  }
  function dayHasRoute() {
    var p = S.day + '|';
    return Object.keys(plan.routes).some(function (k) { return k.indexOf(p) === 0; });
  }
  function svReady() { /* sheet-venue.js（module）が読み込まれるのを待つ。読めない時は null（Web の配置図で出す） */
    if (window.SheetVenue) return Promise.resolve(window.SheetVenue);
    return new Promise(function (ok) {
      var t = setTimeout(function () { ok(window.SheetVenue || null); }, 5000);
      window.addEventListener('sheetvenue', function () { clearTimeout(t); ok(window.SheetVenue); }, { once: true });
    });
  }
  /* 紙の中身を決める（どの紙に何を描くか）。返す物＝{ engine, sum, aspect, venueDraw, blocks:[{gk, label, m, rows, runs, off, first, draw}] } */
  function paperModel() {
    return Promise.all([ensureEventMaps(S.ev).then(svReady), loadSource()]).then(function (a) {
      var SV = a[0], d = dayObj(), gks = d ? d.groups.map(function (g) { return g.key; }) : [];
      var withRoute = dayHasRoute();
      var circles = sortCircles(dayCircles().filter(function (c) { return gks.indexOf(c.gk) >= 0; }));
      if (SV && SV.hasEvent(S.ev.id)) return engineModel(SV, gks, circles, withRoute);
      return webModel(gks, circles, withRoute);
    });
  }
  function engineModel(SV, gks, circles, withRoute) {
    var desks = [], byKey = {};
    circles.forEach(function (c) { /* 同じ机（a／b・ab）は 1 か所にまとめる */
      var k = c.hall + '|' + c.col + '|' + Number(c.spot), x = byKey[k];
      if (!x) { x = byKey[k] = { key: k, hall: c.hall, col: c.col, spot: Number(c.spot), gk: c.gk, cs: [] }; desks.push(x); }
      x.cs.push(c);
    });
    var entries = [];
    desks.forEach(function (x) {
      var live = withRoute ? x.cs.filter(function (c) { return !c.visited; }) : x.cs;
      if (live.length) entries.push({ key: x.key, hall: x.hall, col: x.col, spot: x.spot, star: live.some(function (c) { return c.star; }), groups: live.length });
    });
    return SV.dayRoute(S.ev.id, S.day, entries, withRoute, howOf(entries)).then(function (R) {
      if (!R) return webModel(gks, circles, withRoute);
      var blocks = {}, list = [], unp = {};
      R.unplacedKeys.forEach(function (k) { unp[k] = 1; });
      desks.forEach(function (x) {
        var b = blocks[x.gk];
        if (!b) {
          var g = grpObj(S.day, x.gk);
          b = blocks[x.gk] = { gk: x.gk, label: grpLabel(x.gk), m: g ? maps[g.file] : null, rows: [] };
          list.push(b);
        }
        var no = R.numByKey.get(x.key);
        b.rows.push(rowOf(x.cs, no == null ? null : no, x.key));
      });
      var runs = [];
      R.order.forEach(function (i, k) {
        var gk = byKey[R.keyOf(R.P.stops[i])].gk, t = runs[runs.length - 1];
        if (t && t.gk === gk) t.b = k + 1; else runs.push({ gk: gk, a: k + 1, b: k + 1 });
      });
      list = list.filter(function (b) { return b.m; });
      list.forEach(function (b) {
        b.rows.sort(function (p, q) { return ((p.no == null) - (q.no == null)) || ((p.no || 0) - (q.no || 0)); }); // 番号の無い行は登録の並びのまま後ろへ
        b.first = b.rows[0].no != null ? b.rows[0].no : Infinity;
        b.runs = runs.filter(function (x) { return x.gk === b.gk; });
        var ok = SV.drawableHalls(R.net, b.m);
        b.off = b.rows.filter(function (x) { return ok.indexOf(x.hall) < 0 || unp[x.key] || (withRoute && x.done); });
        b.draw = function (px, type, q, box) { return SV.drawBlock(R, b.m, paintMap, { px: px, cssW: box.w, cssH: box.h }).canvas.toDataURL(type || 'image/png', q); };
      });
      list.sort(function (p, q) { return (p.first - q.first) || (gks.indexOf(p.gk) - gks.indexOf(q.gk)); });
      var vb = SV.venueBox(R.net);
      return {
        engine: true, blocks: list, aspect: vb.w / vb.h, pinSmall: SV.venuePinStyle(R.P.stops.length).small,
        sum: { route: withRoute && R.order.length > 0, stops: R.order.length, meters: Math.round(R.meters), time: R.time, runs: runs,
          unplaced: R.unplacedKeys.map(function (k) { var x = byKey[k]; return x ? stopLabel(x.cs) : k; }) },
        venueDraw: function (px, type, q, box) { return SV.drawVenue(R, { px: px, cssW: box.w, cssH: box.h }).toDataURL(type || 'image/png', q); }
      };
    });
  }
  function webModel(gks, circles, withRoute) {
    var list = [];
    gks.forEach(function (gk) {
      var cs = circles.filter(function (c) { return c.gk === gk; });
      var g = grpObj(S.day, gk), m = g ? maps[g.file] : null;
      if (!cs.length || !m) return;
      var key = S.day + '|' + gk, r = plan.routes[key] || null, rows = [], seen = {}, no = 0;
      if (r) r.legs.forEach(function (x) {
        if (!x.ids) return;
        no++;
        var cc = x.ids.map(circleById).filter(Boolean);
        cc.forEach(function (c) { seen[c.id] = 1; });
        if (cc.length) rows.push(rowOf(cc, no));
      });
      cs.forEach(function (c) { if (!seen[c.id]) rows.push(rowOf([c], null)); });
      list.push({ gk: gk, label: grpLabel(gk), m: m, rows: rows, runs: [], off: [], first: 0, r: r,
        draw: function (px, type, q) { return mapImageForPaper(m, r, plan.pens[key] || [], px, type, q); } });
    });
    var cur = list.filter(function (b) { return b.gk === S.gk; })[0] || list[0] || null;
    var cm = cur ? cur.m : curMap(), cr = cur ? cur.r : null, ck = S.day + '|' + (cur ? cur.gk : S.gk);
    var meters = 0;
    list.forEach(function (b) { if (b.r) meters += b.r.totalM; });
    return {
      engine: false, blocks: list, aspect: cm.w / cm.h, curLabel: cur ? cur.label : grpLabel(S.gk),
      sum: { route: withRoute && meters > 0, stops: list.reduce(function (a, b) { return a + b.rows.filter(function (x) { return x.no != null; }).length; }, 0), meters: Math.round(meters), time: null, runs: [], unplaced: [] },
      venueDraw: function (px, type, q) { return mapImageForPaper(cm, cr, plan.pens[ck] || [], px, type, q); }
    };
  }
  function sheetFrame(title, sub, pdf) {
    var sh = el('div', 'sh' + (paper === 'A3' ? ' a3' : '') + (pdf ? ' pdf' : ''));
    var hd = el('div', 'hd1'), l = el('div');
    l.appendChild(el('h1', '', title));
    l.appendChild(el('div', 'sub', sub));
    hd.appendChild(l); sh.appendChild(hd);
    var bd = el('div', 'bd'); sh.appendChild(bd);
    var ft = el('div', 'ft');
    ft.appendChild(el('span', '', '作成 ' + stamp(new Date())));
    ft.appendChild(el('span', 'src', sourceLine()));
    ft.appendChild(el('span', 'pz', ''));
    sh.appendChild(ft);
    return { node: sh, hd: hd, bd: bd, ft: ft };
  }
  function mapBox(aspect) { /* 地図の欄（.mp）と中の画像。画像は欄いっぱいに contain で置く（大きさは組んだ後に測る） */
    var mp = el('div', 'mp ab'), img = el('img');
    img.alt = '地図';
    mp.setAttribute('data-aspect', String(aspect));
    mp.appendChild(img);
    return { mp: mp, img: img };
  }
  var PAPER_DOT_LEGEND = '丸＝登録したサークル（オレンジは★）';
  function buildVenuePage(M, pdf) {
    var s = M.sum, ev = M.evLabel || (evName(S.ev) + ' ' + S.day + '日目'); // §27 ウ-3：巡回ルートの紙は巡回ルートの回・日
    /* 2026-12-09（§25）：ルートを引いていない紙は、見出しと赤い枠の言い方を「サークル一覧の紙」にする（赤い枠は守りの文なので残す） */
    var p = sheetFrame(s.route ? '会場内ルート（参考）' : '会場内のサークル一覧', ev + '（会場全体）　｜　とれはんっ！ Web 版で作成', pdf);
    if (s.route) {
      var tot = el('div', 'tot');
      tot.appendChild(el('b', '', '約 ' + s.meters + ' m'));
      tot.appendChild(el('small', '', M.engine ? '歩く距離の目安（アプリのルート案内と同じ計算）' : '地図上の線の長さの合計（机 1 つ＝' + W.spaceMeters + 'm で換算した目安）'));
      p.hd.appendChild(tot);
    }
    var wn = el('div', 'wn');
    wn.appendChild(el('b', '', (s.route ? 'このルート' : 'この紙') + 'はあくまで参考です。当日の混雑・通行止め・スタッフの誘導によって変わります。'));
    wn.appendChild(el('small', '', '会場では必ずスタッフ・掲示の案内に従ってください。'));
    p.node.insertBefore(wn, p.bd);
    p.bd.className = 'bd vn';
    var mb = mapBox(M.aspect);
    if (M.engine) mb.mp.setAttribute('data-pins', M.pinSmall ? 'small' : 'normal');
    p.bd.appendChild(mb.mp);
    var rt = el('div', 'rt');
    var b1 = el('div', 'bx');
    if (s.route) {
      b1.appendChild(el('h2', '', '回る順（' + s.stops + ' か所）'));
      if (s.runs.length) b1.appendChild(el('p', 'runs', s.runs.map(function (x) { return (x.a === x.b ? x.a : x.a + '〜' + x.b) + ' ' + grpLabel(x.gk); }).join(' → ')));
      if (s.time) b1.appendChild(el('p', '', 'かかる時間の目安：約 ' + fmtMin(s.time.total[0]) + '〜' + fmtMin(s.time.total[1]) + '（歩く時間と列に並ぶ時間）'));
      if (s.unplaced.length) b1.appendChild(el('p', 'warn', '通路から届かなかった所（番号なし）：' + s.unplaced.slice(0, 6).join('、') + (s.unplaced.length > 6 ? ' ほか ' + (s.unplaced.length - 6) + ' か所' : '')));
    } else {
      b1.appendChild(el('h2', '', 'ルート'));
      b1.appendChild(el('p', '', 'まだ引いていません。地図と登録したサークルだけを印刷しています。'));
    }
    rt.appendChild(b1);
    if (!M.engine) {
      var bn = el('div', 'bx');
      bn.appendChild(el('p', '', 'この催しは会場全体の通路の図がまだ無いため、この地図は今開いている配置図（' + M.curLabel + '）です。' + (s.route ? '番号は塊ごとの回る順です。' : '')));
      rt.appendChild(bn);
    }
    var b2 = el('div', 'bx');
    b2.appendChild(el('h2', '', '見かた'));
    b2.appendChild(el('p', '', s.route ? '赤い線＝ルート' + (M.engine ? '（点線は 2 階）' : '') + '／白い矢印＝進む向き／番号＝回る順（オレンジの丸は★のサークル）' : PAPER_DOT_LEGEND));
    if (M.pinSmall && s.route) b2.appendChild(el('p', 'vpin', '回る所が多いので、この図の丸は小さくして番号を省いています。番号は 2 枚目からの塊の紙で読めます'));
    if (M.engine && s.route) b2.appendChild(el('p', '', '黄色の札＝階が変わる所'));
    /* 2026-12-09（§25）：ルートを引いていない紙には、ルート図も距離・時間も無いので書かない */
    b2.appendChild(el('p', '', '2 枚目から：塊（東1・2・3 など）ごとの' + (s.route ? 'ルート図' : '地図') + 'とサークル一覧'));
    if (s.route) b2.appendChild(el('p', '', M.engine ? '距離と時間は目安です。混雑・通行止め・階段の上り下りで変わります。' : '距離は地図上の線の長さです。列・混雑・階段の上り下りは入れていません。'));
    rt.appendChild(b2);
    p.bd.appendChild(rt);
    return { node: p.node, img: mb.img };
  }
  function listRow(x, head) {
    var li = el('div', 'lr' + (head ? ' hd' : ''));
    li.appendChild(el('span', 'n', head ? '順' : (x.no == null ? '' : String(x.no))));
    li.appendChild(el('span', 'sp', head ? '配置' : x.sp));
    li.appendChild(el('span', 't', head ? 'サークル名' : (x.nm || '')));
    li.appendChild(el('span', 's', head ? '★' : (x.star ? '★' : '')));
    if (PDF_LIST_MEMO) li.appendChild(el('span', 'o', head ? 'メモ' : (x.memo || '')));
    li.appendChild(el('span', head ? 'k' : 'k bx1', head ? '回った' : (x.done ? '✓' : '')));
    if (!head) li.setAttribute('data-no', x.no == null ? '' : String(x.no));
    return li;
  }
  function blockSub(b) {
    var t = evName(S.ev) + ' ' + S.day + '日目 ' + b.label + '　｜　この塊のサークル ' + b.rows.length + ' か所';
    var rg = noRanges(b.rows);
    if (rg) t += '（番号 ' + rg + '）';
    if (b.runs.length > 1) t += '・この塊には ' + b.runs.length + ' 回入ります';
    return t;
  }
  /* 塊の紙：1 枚目＝上に地図・下に一覧（左右 2 つの欄）。入らない行は「の続き」の紙へ。入るかは組んだ紙の上で測る（行数を決め打ちしない） */
  function buildBlockPages(b, host, san, pdf) {
    var rows = b.rows.slice(), pages = [], miss = 0;
    /* 2026-12-09（§19-6-1）：番号の付いた行が 1 つも無い塊（ルートを引いていない）は「X のサークル一覧」 */
    var routed = b.rows.some(function (x) { return x.no != null; });
    for (var part = 0; part === 0 || rows.length; part++) {
      var first = part === 0, r0 = rows[0];
      var p = sheetFrame(first ? b.label + (routed ? ' のルート' : ' のサークル一覧') : b.label + ' の続き（' + (r0.no != null ? r0.no : r0.sp) + '〜）', blockSub(b), pdf);
      var wrap = p.bd, mb = null;
      if (first) {
        p.bd.className = 'bd bk';
        mb = mapBox(b.m.w / b.m.h);
        p.bd.appendChild(mb.mp);
        wrap = p.bd.appendChild(el('div', 'lw' + (PDF_LIST_MEMO ? ' memo' : '')));
        var lg = [];
        /* 2026-12-09（§24）：ルートを引いていない紙には、線・矢印・番号が無いので丸の意味だけを出す */
        lg.push(routed ? '赤い線＝ルート／白い矢印＝進む向き／番号＝回る順（オレンジは★）' : PAPER_DOT_LEGEND);
        if (b.off.length) lg.push('この図に載っていない所 ' + b.off.length + ' か所（一覧にはあります）');
        p.ft.insertBefore(el('span', '', lg.join('　')), p.ft.lastChild);
        /* 2026-12-09（§25・§26）：長い凡例が入る足は、中身は変えずに字（下限 6.5pt）と段の間を詰める。「載っていない所」の足は収まらなければ 2 行（index.html の .ft.lgd・.ft.off） */
        if (routed) p.ft.classList.add('lgd');
        if (b.off.length) p.ft.classList.add('off');
      } else {
        p.bd.className = 'bd ls' + (PDF_LIST_MEMO ? ' memo' : '');
      }
      var cols = [el('div', 'lc'), el('div', 'lc')];
      cols.forEach(function (c) { c.appendChild(listRow(null, true)); wrap.appendChild(c); });
      if (san) miss += san(p.node);
      host.appendChild(p.node);
      if (first) { /* 地図の高さ：地図の縦横比のまま、紙の中身の欄の BLOCK_MAP_FRAC まで */
        mb.mp.style.height = Math.floor(p.bd.clientHeight * BLOCK_MAP_FRAC) + 'px';
        var ir = mb.img.getBoundingClientRect(), need = ir.width * b.m.h / b.m.w;
        if (need < ir.height) mb.mp.style.height = Math.floor(mb.mp.offsetHeight - (ir.height - need)) + 'px';
      }
      var placed = 0;
      for (var ci = 0; ci < cols.length && rows.length; ci++) {
        var col = cols[ci];
        while (rows.length) {
          var li = listRow(rows[0]);
          if (san) miss += san(li);
          col.appendChild(li);
          if (col.scrollHeight > col.clientHeight + 1 && (placed || first)) { col.removeChild(li); break; }
          rows.shift(); placed++;
        }
      }
      if (!rows.length) {
        /* 2026-12-09（§19-6-3・§24）：塊の最後の紙（1 枚目で終わる時はその 1 枚目）は、行を左右 2 段に振り分け直す
           （左が多い時は 1 行まで）。順は今のまま＝左の上→下→右の上→下。左に入っていた行数より多くは入れないので、はみ出さない */
        var lrs = [];
        cols.forEach(function (c) { Array.prototype.forEach.call(c.querySelectorAll('.lr[data-no]'), function (x) { lrs.push(x); }); });
        var half = Math.ceil(lrs.length / 2);
        lrs.forEach(function (x, k) { cols[k < half ? 0 : 1].appendChild(x); });
      }
      pages.push({ node: p.node, img: mb ? mb.img : null, draw: first ? b.draw : null });
    }
    return { pages: pages, miss: miss };
  }
  var pageStyle = null, paperBusy = false;
  function clearPrinting() { document.body.classList.remove('printing'); $('sheet').textContent = ''; }
  window.addEventListener('afterprint', clearPrinting);
  /* 紙を全部組む（PDF とブラウザの印刷で同じ順）。opt.pdf＝PDF の字で組む（.sh.pdf）／opt.san＝組む前に字を置き換える */
  function buildPages(M, host, opt) {
    opt = opt || {};
    var san = opt.san || null, miss = 0;
    host.textContent = '';
    var v = buildVenuePage(M, opt.pdf);
    if (san) miss += san(v.node);
    host.appendChild(v.node);
    var pages = [{ node: v.node, img: v.img, draw: M.venueDraw }];
    M.blocks.forEach(function (b) {
      var bp = buildBlockPages(b, host, san, opt.pdf);
      miss += bp.miss;
      pages = pages.concat(bp.pages);
    });
    if (M.listRows) { var lp = buildListPages(M, host, san, opt.pdf); miss += lp.miss; pages = pages.concat(lp.pages); }
    pages.forEach(function (p, i) {
      var pz = p.node.querySelector('.ft .pz');
      if (pz) pz.textContent = paper + ' 横・' + (i + 1) + '／' + pages.length + ' 枚';
    });
    return { pages: pages, miss: miss };
  }
  /* §27 ウ-3：巡回ルートの紙の 2 枚目から＝回る順の一覧（地図ルートの一覧の紙と同じ行の形 .lr・2 段組み・1 段 24 行） */
  var LIST_PER_COL = 24;
  function buildListPages(M, host, san, pdf) {
    var out = [], miss = 0, rows = M.listRows, per = LIST_PER_COL * 2;
    for (var i = 0; i < rows.length; i += per) {
      var p = sheetFrame(i ? '回る順の続き（' + (i + 1) + '〜）' : '回る順（' + rows.length + ' か所）', M.evLabel + '　｜　とれはんっ！ Web 版で作成', pdf);
      p.bd.className = 'bd ls';
      var part = rows.slice(i, i + per);
      for (var c = 0; c < part.length; c += LIST_PER_COL) {
        var lc = p.bd.appendChild(el('div', 'lc'));
        var hd = lc.appendChild(el('div', 'lr hd'));
        ['順', '配置', 'サークル名', '★', '回った'].forEach(function (t, j) { hd.appendChild(el('span', j === 0 ? 'n' : j === 2 ? 't' : j === 4 ? 'k' : '', t)); }); // s27_29：最後の欄は「回った」（紙に手で ✓ を付ける□）
        part.slice(c, c + LIST_PER_COL).forEach(function (x) {
          var lr = lc.appendChild(el('div', 'lr'));
          lr.appendChild(el('span', 'n', x.no == null ? '' : String(x.no)));
          lr.appendChild(el('span', '', x.place));
          lr.appendChild(el('span', 't', x.name));
          lr.appendChild(el('span', '', x.star ? '★' : ''));
          lr.appendChild(el('span', 'k bx1', x.done ? '✓' : ''));
        });
      }
      if (san) miss += san(p.node);
      host.appendChild(p.node);
      out.push({ node: p.node });
    }
    return { pages: out, miss: miss };
  }
  /* 地図の画像を描いて img に入れる（描く大きさの約束＝紙の上の img の箱） */
  function loadPaperImg(p, px, type, q) {
    return new Promise(function (ok, ng) {
      var r = p.img.getBoundingClientRect();
      p.img.onload = function () { ok(); };
      p.img.onerror = function () { ng(new Error('map')); };
      p.img.src = p.draw(px, type, q, { w: r.width, h: r.height });
    });
  }
  /* src＝別の画面（§27 ウ-3 の巡回ルート）の紙。{ model: () => Promise<M>, name, btn }。無い時は地図ルートの紙 */
  function printSheet(src) {
    src = src && src.model ? src : null;
    if (!src && !curMap()) { toast('地図を読み込んでから印刷してください'); return; }
    if (paperBusy) return;
    paperBusy = true;
    (src ? src.model() : paperModel()).then(function (M) {
      var pages = buildPages(M, $('sheet')).pages;
      if (!pageStyle) { pageStyle = document.createElement('style'); document.head.appendChild(pageStyle); }
      pageStyle.textContent = '@page{size:' + paper + ' landscape;margin:0}';
      var px = paper === 'A3' ? 3600 : 2600;
      return Promise.all(pages.filter(function (p) { return p.img; }).map(function (p) { return loadPaperImg(p, px); }));
    }).then(function () {
      document.body.classList.add('printing');
      setTimeout(function () { window.print(); }, 30);
    }, function (e) { if (window.console) console.error(e); clearPrinting(); toast('紙を組めませんでした。ページを読み込み直してください'); }).then(function () { paperBusy = false; });
  }
  $('printLnk').addEventListener('click', function (e) { e.preventDefault(); printSheet(); });
  // ── PDF を作る（2026-12-06・jsPDF 4.2.1 と Noto Sans JP の部分集合。どちらも初めて押した時に読み込む） ──
  /* 紙は「ブラウザの印刷」と同じ #sheet に、同じ buildPages で組む。組み上がった紙の箱（背景・枠）と字の位置を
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
  function pdfDoc(L, A3, routed) {
    var d = new L.jsPDF({ orientation: 'landscape', unit: 'mm', format: A3 ? 'a3' : 'a4', compress: true, putOnlyUsedFonts: true }); // 使った字（Noto）だけを載せる＝使わない標準フォントの名前を残さない
    d.addFileToVFS('NotoSansJP-sub.ttf', L.font);
    d.addFont('NotoSansJP-sub.ttf', 'NotoSansJP', 'normal');
    d.setFont('NotoSansJP', 'normal');
    d.setProperties({ title: routed ? '会場内ルート（参考）' : '会場内のサークル一覧', creator: 'とれはんっ！ Web 版' }); // 題名は 1 枚目の見出しと揃える（2026-12-09・§26）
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
  function makePdf(src) {
    src = src && src.model ? src : null;
    if (pdfBusy || paperBusy) return;
    if (!src && !curMap()) { toast('地図を読み込んでから PDF を作ってください'); return; }
    var A3 = paper === 'A3', btn = src ? src.btn : $('pdfBtn');
    pdfBusy = true; btn.disabled = true;
    if (!pdfLib) toast('PDF を準備しています（初回だけ 約 1.5〜2.6 MB を読み込みます）');
    var name = src ? src.name + '_' + paper + '.pdf' : S.ev.id + '_' + S.day + '日目_' + paper + '.pdf';
    Promise.all([loadPdfLib(), src ? src.model() : paperModel()]).then(function (a) {
      var L = a[0], M = a[1];
      var doc = pdfDoc(L, A3, M.sum.route), meta = doc.getFont().metadata;
      var has = function (cp) { return meta.characterToGlyph(cp) !== 0; };
      var san = function (n) { return pdfSanitize(n, has); }, host = $('sheet');
      var all = buildPages(M, host, { pdf: true, san: san });
      var pages = all.pages, miss = all.miss;
      var imgs = pages.filter(function (p) { return p.img; });
      // 地図の画像：長い辺の px と JPEG の質。10 MB を超えたら次の段へ（全部の紙の地図を作り直す）
      var tries = A3 ? [[3600, 0.92], [2800, 0.85], [2000, 0.8]] : [[2600, 0.92], [2000, 0.85], [1400, 0.8]];
      var attempt = function (k) {
        return Promise.all(imgs.map(function (p) { return loadPaperImg(p, tries[k][0], 'image/jpeg', tries[k][1]); })).then(function () {
          var d = k === 0 ? doc : pdfDoc(L, A3, M.sum.route);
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
  $('pdfBtn').addEventListener('click', function () { makePdf(); });
  // §27 ウ-3：巡回ルート（tour.js）からも同じ紙・同じ PDF の作り方を使う
  window.RoutePaper = { print: function (src) { printSheet(src); }, pdf: function (src) { makePdf(src); }, paperSize: function () { return paper; } };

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
    renderList(); renderStartSel(); renderRoute(); renderBar(); renderSaveWhere(); renderChips();
  }
  function renderAll() {
    if (!S.ev || !plan) return;
    renderTabs(); renderSide(); renderAcct(); buildToolbar();
    $('modeMsg').hidden = !S.picking;
    draw();
    emitPlan();
  }
  /* まとめたタブ（12-09）：この日に入れたサークルを、地図の下の「回る順」（tour.js）へ渡す。1 つの一覧にする。 */
  function emitPlan() {
    if (!S.ev || !plan) return;
    var d = {
      ev: S.ev.id, day: S.day, order: plan.order || null,
      circles: plan.circles.filter(function (c) { return c.day === S.day && c.hall; }).map(function (c) {
        return { place: c.hall + ' ' + c.col + '-' + String(c.spot).padStart(2, '0') + (c.ab || ''), name: c.name, star: !!c.star, visited: !!c.visited };
      })
    };
    window.__routePlan = d;
    // 検査用（読むだけ）：今の日のサークル i 番目の机の真ん中が、画面のどこにあるか（clientX/Y）
    window.__routeCellPt = function (i) {
      var cs = plan.circles.filter(function (c) { return c.day === S.day && c.hall; }), c = cs[i], ci = c ? circleCi(c) : -1, m = curMap();
      if (ci < 0 || !m || (grpObj(c.day, c.gk) || {}).file !== curFile()) return null;
      var k = m.cells[ci], r = cv.getBoundingClientRect();
      return { x: r.left + view.tx + (k[0] + k[2] / 2) * view.s, y: r.top + view.ty + (k[1] + k[3] / 2) * view.s };
    };
    window.dispatchEvent(new CustomEvent('torehan:plan', { detail: d }));
  }

  // ── 起動 ──────────────────────────────────────────────────────────────
  renderAcct();
  renderPasteStar();
  buildToolbar();
  if (window.ResizeObserver) new ResizeObserver(function () { resize(); }).observe($('mapbox'));
  else window.addEventListener('resize', resize);
  /* §30-C：PC で止める地図の上端を、ヘッダーの高さ（幅で折り返して変わる）の下へ（index.html の --hdh） */
  (function () {
    var hd = document.querySelector('header');
    if (!hd) return;
    var put = function () { document.documentElement.style.setProperty('--hdh', Math.ceil(hd.getBoundingClientRect().height) + 'px'); };
    put();
    if (window.ResizeObserver) new ResizeObserver(put).observe(hd, { box: 'border-box' }); else window.addEventListener('resize', put);
  })();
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
