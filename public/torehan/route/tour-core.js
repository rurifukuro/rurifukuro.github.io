/* tour-core.js — Web 版の巡回ルート（6-F・最大 5 サークル）の計算だけ（画面は持たない）
 *
 *  設計書 §8-B（施設・Web版・PDF・アプリ取込_設計書_Claude案.md）：
 *   ・回れるのは 5 つまで。開始と終わりは「登録した 5 つの中だけ」から選ぶ（入口・駅は選べない）。
 *   ・開始と終わりを固定し、間の並びを全部試して一番短い順を出す（両端固定＝3! = 6 通り／決めない＝5! = 120 通り）。
 *   ・距離は区間ごとの 2 点ルートの長さの合計＝区間の長さは呼ぶ側が渡す（legMeters(i, j)）。
 *     列・混雑・階段の上り下りは入れない＝画面と PDF に「あくまで参考」。
 *   ・回る時間の目安＝アプリ（src/utils/route/plan.ts の estimateTime）と同じ数え方：
 *     歩く（分速 80〜60 m）＋並ぶ・買う（壁 20 分・島 5 分・シャッター前 40 分）。丸める前の合計を 10 分単位で四捨五入。
 *   ・取込 URL v=2：`#v=2&ev=c109&day=1&c=東5-ト-42,…&ends=1`。名前は入れない（マスだけ）。
 *     使うキーは v・ev・day・c・ends だけ。`code=`・`slug=`・`share=` は使わない（既存の 5 つのパーサに拾わせない）。
 *
 *  🔴 ここは数だけを返す。文言（「約 1,300 m」「あくまで参考」など）は画面側＝UI-G15（モック ⑭⑮ の一度 OK の後）。
 *  🔴 探した言葉・選んだサークルはどこにも送らない＝このファイルは通信も保存もしない。
 *  Node でも読める（scripts/test-tour-core.mjs）。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TourCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Web 版で回れる数（§8-B）。6 つ目は画面が案内の箱を出す。 */
  var MAX_STOPS = 5;
  /** 回る順番を決めるのに要る最小の数（1 つでは順番が無い）＝Claude 案。 */
  var MIN_STOPS = 2;

  // ════════════════════════════════════════════════════════════════════════
  //  回る順番
  // ════════════════════════════════════════════════════════════════════════

  /** a の並びを辞書順に全部回す（a は昇順で渡す）。cb が false を返したら止める。 */
  function permute(a, cb) {
    var n = a.length, p = a.slice();
    if (cb(p) === false) return;
    for (;;) {
      var i = n - 2;
      while (i >= 0 && p[i] >= p[i + 1]) i--;
      if (i < 0) return;
      var j = n - 1;
      while (p[j] <= p[i]) j--;
      var t = p[i]; p[i] = p[j]; p[j] = t;
      for (var l = i + 1, r = n - 1; l < r; l++, r--) { t = p[l]; p[l] = p[r]; p[r] = t; }
      if (cb(p) === false) return;
    }
  }

  /** 並び（index の列）の長さ（m）。届かない区間が 1 つでもあれば Infinity。 */
  function orderLength(order, legMeters) {
    var s = 0;
    for (var i = 1; i < order.length; i++) {
      var v = legMeters(order[i - 1], order[i]);
      if (typeof v !== 'number' || !(v >= 0) || !isFinite(v)) return Infinity;
      s += v;
    }
    return s;
  }

  /** 区間の長さを 1 回ずつだけ数える（a→b と b→a は同じ長さとして扱う＝2 点ルートは向きで変わらない）。 */
  function memoLegs(n, legMeters) {
    var cache = {};
    return function (a, b) {
      if (a === b) return 0;
      var k = a < b ? a + ',' + b : b + ',' + a;
      if (!(k in cache)) cache[k] = legMeters(Math.min(a, b), Math.max(a, b));
      return cache[k];
    };
  }

  /**
   * 回る順番を決める。
   * @param n          回る数（2〜5）。index 0..n-1＝登録した順。
   * @param legMeters  (i, j) → 区間の長さ（m）。届かない時は Infinity（または null）。
   * @param opts       { start?: index, end?: index }＝固定する開始・終わり（登録した中から）。無ければ決めない。
   * @returns {
   *   ok: true, order: index[], meters: number（丸める前）, tried: 試した並びの数,
   *   lengths: 試した並びの長さ（昇順・届かないものは除く）, registeredMeters: 登録した順の長さ（届かなければ Infinity）
   * } または { ok: false, reason: 'count' | 'start' | 'end' | 'same-ends' | 'unreachable' }
   *  同じ長さの並びは、辞書順で先に出たもの（＝登録した順に近いもの）を採る＝毎回同じ答え。
   */
  function solveTour(n, legMeters, opts) {
    opts = opts || {};
    if (!(n >= MIN_STOPS && n <= MAX_STOPS) || Math.floor(n) !== n) return { ok: false, reason: 'count' };
    var start = opts.start, end = opts.end;
    var hasS = start !== undefined && start !== null, hasE = end !== undefined && end !== null;
    if (hasS && !(start >= 0 && start < n && Math.floor(start) === start)) return { ok: false, reason: 'start' };
    if (hasE && !(end >= 0 && end < n && Math.floor(end) === end)) return { ok: false, reason: 'end' };
    if (hasS && hasE && start === end) return { ok: false, reason: 'same-ends' };
    var leg = memoLegs(n, legMeters);
    var mid = [];
    for (var i = 0; i < n; i++) if (!(hasS && i === start) && !(hasE && i === end)) mid.push(i);
    var best = null, bestM = Infinity, tried = 0, lengths = [];
    permute(mid, function (p) {
      var order = (hasS ? [start] : []).concat(p, hasE ? [end] : []);
      tried++;
      var m = orderLength(order, leg);
      if (isFinite(m)) lengths.push(m);
      if (m < bestM - 1e-9) { bestM = m; best = order; }
    });
    var reg = [];
    for (var r = 0; r < n; r++) reg.push(r);
    var registeredMeters = orderLength(reg, leg);
    if (!best) return { ok: false, reason: 'unreachable' };
    lengths.sort(function (a, b) { return a - b; });
    return { ok: true, order: best, meters: bestM, tried: tried, lengths: lengths, registeredMeters: registeredMeters };
  }

  /** 画面に出す距離＝10 m 単位に丸める（1,299 → 1,300・§8-B）。 */
  function roundMeters10(m) { return Math.round(m / 10) * 10; }

  // ════════════════════════════════════════════════════════════════════════
  //  回る時間の目安（アプリ plan.ts と同じ数え方）
  // ════════════════════════════════════════════════════════════════════════
  var WALK_SPEED_FAST = 80;
  var WALK_SPEED_SLOW = 60;
  var QUEUE_MIN = { wall: 20, island: 5, shutter: 40 };

  /** 10 分単位の四捨五入（0 より大きい時は最低 10 分）＝アプリの round10 と同じ。 */
  function round10(min) { return min <= 0 ? 0 : Math.max(10, Math.floor(min / 10 + 0.5) * 10); }

  /** 机の種類。シャッター前は推測しない（明示の印がある時だけ）＝アプリと同じ（当面は印を持たない）。 */
  function deskKind(hall, col, wallCol, shutter) {
    if (shutter) return 'shutter';
    return wallCol && Object.prototype.hasOwnProperty.call(wallCol, hall) && wallCol[hall] === col ? 'wall' : 'island';
  }

  /**
   * 歩く m と回るマスの種類（'wall' | 'island' | 'shutter' の列）から、回る時間の目安（分）を出す。
   * @returns { meters, walk: [速い, 遅い], queue, total: [速い, 遅い], single: 両端が同じ値か, counts }
   *  single が true の時、画面は 1 つの値だけ出す（「約 1 時間（目安）」）。
   */
  function estimateTime(meters, kinds) {
    var counts = { wall: 0, island: 0, shutter: 0 };
    for (var i = 0; i < kinds.length; i++) {
      var k = kinds[i];
      if (k === 'shutter') counts.shutter++; else if (k === 'wall') counts.wall++; else counts.island++;
    }
    var q = counts.wall * QUEUE_MIN.wall + counts.island * QUEUE_MIN.island + counts.shutter * QUEUE_MIN.shutter;
    var wf = meters / WALK_SPEED_FAST, ws = meters / WALK_SPEED_SLOW;
    var total = [round10(wf + q), round10(ws + q)];
    return {
      meters: Math.round(meters),
      walk: [round10(wf), round10(ws)],
      queue: round10(q),
      total: total,
      single: total[0] === total[1],
      counts: counts,
    };
  }

  /** 「1 時間 30 分」の形に分ける。 */
  function splitHM(min) { return { h: Math.floor(min / 60), m: min % 60 }; }

  // ════════════════════════════════════════════════════════════════════════
  //  取込 URL（v=2）
  // ════════════════════════════════════════════════════════════════════════
  var URL_VERSION = 2;
  /** v=2 で使ってよいキー（これ以外が来たら開けない＝名前などを URL に載せさせない）。 */
  var ALLOWED_KEYS = ['v', 'ev', 'day', 'c', 'ends'];
  /** 既存のパーサ（予約・routemap・サークル DB・招待）が拾うキーと経路の語＝新しい URL に入れない（§8）。 */
  var FORBIDDEN_KEYS = ['code', 'slug', 'share'];
  var FORBIDDEN_PATH_WORDS = ['reserve', 'routemap', 'circledb', 'invite', 'join/'];
  var MAX_CELL_CHARS = 32;
  var MAX_QUERY_CHARS = 1024;
  var EV_RE = /^c[0-9]{2,4}$/;
  var CELL_RE = /^([^\s,\-#&=?]+)-([^\s,\-#&=?]+)-0*([0-9]{1,4})(ab|a|b)?$/;

  /** マス 1 つ → URL の 1 件（例 {hall:'東5', col:'ト', n:42} → '東5-ト-42'）。番号は 0 を詰めない。 */
  function cellText(cell) {
    return String(cell.hall) + '-' + String(cell.col) + '-' + String(cell.n) + (cell.suffix || '');
  }

  /** URL の 1 件 → マス。読めなければ null。 */
  function parseCell(s) {
    if (typeof s !== 'string' || !s || s.length > MAX_CELL_CHARS) return null;
    var m = CELL_RE.exec(s);
    if (!m) return null;
    var n = parseInt(m[3], 10);
    if (!(n >= 1)) return null;
    return { hall: m[1], col: m[2], n: n, suffix: m[4] || '' };
  }

  function checkCells(cells) {
    if (!cells || cells.length < MIN_STOPS) return 'count-few';
    if (cells.length > MAX_STOPS) return 'count-many';
    var seen = {};
    for (var i = 0; i < cells.length; i++) {
      var t = cellText(cells[i]);
      var back = parseCell(t);
      if (!back || cellText(back) !== t) return 'cell';
      if (seen[t]) return 'duplicate';
      seen[t] = 1;
    }
    return null;
  }

  /** 中身（ev・day・c・ends）だけの query 文字列（先頭の # や ? は付けない）。作れない時は例外。 */
  function buildQuery(plan) {
    var ev = String(plan.ev || '').toLowerCase();
    if (!EV_RE.test(ev)) throw new Error('ev');
    var day = plan.day;
    if (!(day >= 1 && day <= 9) || Math.floor(day) !== day) throw new Error('day');
    var bad = checkCells(plan.cells);
    if (bad) throw new Error(bad);
    var c = plan.cells.map(function (x) { return encodeURIComponent(cellText(x)); }).join(',');
    return 'v=' + URL_VERSION + '&ev=' + ev + '&day=' + day + '&c=' + c + (plan.ends ? '&ends=1' : '');
  }

  /** Web 版の URL のフラグメント（#v=2&…）。フラグメントなのでサーバーには届かない。 */
  function buildTourHash(plan) { return '#' + buildQuery(plan); }
  /** 中継ページ → アプリの新しい受け口（§8・既存の routemap は広げない）。 */
  function buildAppUrl(plan) { return 'torehan://routeplan?' + buildQuery(plan); }

  /**
   * URL（フラグメント・query・まるごとの URL のどれでも）→ 巡回の中身。受け取った値は信用しない。
   * @param opts { events?: ['C109', …]（選べる回・大文字）, halls?: ['東1', …]（その回・日の館） }
   * @returns { ok: true, v, ev: 'C109', day, cells, ends } または { ok: false, reason }
   *  reason: 'empty' | 'too-long' | 'forbidden-key' | 'unknown-key' | 'repeated-key' | 'version' | 'event' | 'day'
   *          | 'cell' | 'count-few' | 'count-many' | 'duplicate' | 'ends' | 'hall'
   *  🔴 6 つ以上の c は「開けない」（count-many）＝Web は 5 つまで＝作れない値（§8-B）。
   */
  function parseTour(input, opts) {
    opts = opts || {};
    var s = String(input == null ? '' : input);
    var hi = s.indexOf('#'), qi = s.indexOf('?');
    if (hi >= 0) s = s.slice(hi + 1);
    else if (qi >= 0) s = s.slice(qi + 1);
    if (!s) return { ok: false, reason: 'empty' };
    if (s.length > MAX_QUERY_CHARS) return { ok: false, reason: 'too-long' };
    var got = {};
    var parts = s.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var k = eq >= 0 ? parts[i].slice(0, eq) : parts[i];
      var v = eq >= 0 ? parts[i].slice(eq + 1) : '';
      if (FORBIDDEN_KEYS.indexOf(k.toLowerCase()) >= 0) return { ok: false, reason: 'forbidden-key' };
      if (ALLOWED_KEYS.indexOf(k) < 0) return { ok: false, reason: 'unknown-key' };
      if (Object.prototype.hasOwnProperty.call(got, k)) return { ok: false, reason: 'repeated-key' };
      got[k] = v;
    }
    if (got.v !== String(URL_VERSION)) return { ok: false, reason: 'version' };
    var ev = String(got.ev || '');
    if (!EV_RE.test(ev)) return { ok: false, reason: 'event' };
    var EV = ev.toUpperCase();
    if (opts.events && opts.events.indexOf(EV) < 0) return { ok: false, reason: 'event' };
    if (!/^[1-9]$/.test(got.day || '')) return { ok: false, reason: 'day' };
    var day = +got.day;
    if (got.ends !== undefined && got.ends !== '0' && got.ends !== '1') return { ok: false, reason: 'ends' };
    var raw = String(got.c || '').split(',');
    if (raw.length > MAX_STOPS) return { ok: false, reason: 'count-many' };
    var cells = [];
    for (var j = 0; j < raw.length; j++) {
      var txt;
      try { txt = decodeURIComponent(raw[j]); } catch (e) { return { ok: false, reason: 'cell' }; }
      try { txt = txt.normalize('NFC'); } catch (e) { /* 古い環境はそのまま */ }
      var cell = parseCell(txt);
      if (!cell) return { ok: false, reason: 'cell' };
      if (opts.halls && opts.halls.indexOf(cell.hall) < 0) return { ok: false, reason: 'hall' };
      cells.push(cell);
    }
    var bad = checkCells(cells);
    if (bad) return { ok: false, reason: bad };
    return { ok: true, v: URL_VERSION, ev: EV, day: day, cells: cells, ends: got.ends === '1' };
  }

  /** URL に禁じた語が入っていないか（検査用）。入っていれば true。 */
  function hasForbiddenWords(url) {
    var u = String(url).toLowerCase();
    for (var i = 0; i < FORBIDDEN_KEYS.length; i++) if (new RegExp('[?#&]' + FORBIDDEN_KEYS[i] + '=').test(u)) return true;
    for (var j = 0; j < FORBIDDEN_PATH_WORDS.length; j++) if (u.indexOf(FORBIDDEN_PATH_WORDS[j]) >= 0) return true;
    return false;
  }

  return {
    MAX_STOPS: MAX_STOPS, MIN_STOPS: MIN_STOPS,
    permute: permute, orderLength: orderLength, solveTour: solveTour, roundMeters10: roundMeters10,
    WALK_SPEED_FAST: WALK_SPEED_FAST, WALK_SPEED_SLOW: WALK_SPEED_SLOW, QUEUE_MIN: QUEUE_MIN,
    round10: round10, deskKind: deskKind, estimateTime: estimateTime, splitHM: splitHM,
    URL_VERSION: URL_VERSION, ALLOWED_KEYS: ALLOWED_KEYS, FORBIDDEN_KEYS: FORBIDDEN_KEYS, FORBIDDEN_PATH_WORDS: FORBIDDEN_PATH_WORDS,
    cellText: cellText, parseCell: parseCell, buildTourHash: buildTourHash, buildAppUrl: buildAppUrl,
    parseTour: parseTour, hasForbiddenWords: hasForbiddenWords,
  };
});
