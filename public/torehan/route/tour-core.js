/* tour-core.js — Web 版の巡回ルート（6-F）の計算だけ（画面は持たない）
 *
 *  設計書 §8-B（施設・Web版・PDF・アプリ取込_設計書_Claude案.md）：
 *   ・✅ 2026-11-30 ユーザー決定（原文「サークル配置・サークル名だけ入れれて、登録上限は内容にしよう」）
 *     ＝入れるのは配置とサークル名の 2 つだけ・回る数の上限は無い（旧：最大 5 つ）。
 *   ・開始と終わりは「入れた中だけ」から選ぶ（入口・駅は選べない）。
 *   ・開始と終わりを固定し、間の並びの一番短い順を出す。解き方は間の数 m で変える（Claude 案）：
 *       m ≤ 7 ＝全部試す（7! = 5,040 通りまで・同じ長さは辞書順で先）／m ≤ 13 ＝厳密（Held-Karp・アプリの EXACT_MAX と同じ）
 *       ／m ≥ 14 ＝近い順 → 2-opt → or-opt（アプリ src/utils/route/tour.ts と同じ考え方・終わりの固定を足した形）。
 *   ・入力（配置・サークル名）の読み方と重なりの検査＝readEntry・addEntry（名前は URL に入れない）。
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

  /** 回る順番を決めるのに要る最小の数（1 つでは順番が無い）＝Claude 案。上限は無い（2026-11-30 ユーザー決定）。 */
  var MIN_STOPS = 2;
  /** 間の数がここまでなら全部試す（7! = 5,040 通り）。tried・lengths もこの時だけ返す。 */
  var PERMUTE_MAX = 7;
  /** 間の数がここまでなら厳密（Held-Karp）＝アプリ tour.ts の EXACT_MAX と同じ。 */
  var EXACT_MAX = 13;
  /** 近似の時、届かない区間を「とても長い」として扱う値＝アプリ tour.ts の BIG と同じ。 */
  var BIG = 1e9;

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
   * @param n          回る数（2 以上・上限なし）。index 0..n-1＝入れた順。
   * @param legMeters  (i, j) → 区間の長さ（m）。届かない時は Infinity（または null）。
   * @param opts       { start?: index, end?: index }＝固定する開始・終わり（入れた中から）。無ければ決めない。
   * @returns {
   *   ok: true, order: index[], meters: number（丸める前）, method: 'all' | 'exact' | 'approx',
   *   tried: 試した並びの数（'all' の時だけ・ほかは null）,
   *   lengths: 試した並びの長さ（'all' の時だけ・昇順・届かないものは除く・ほかは null）,
   *   registeredMeters: 入れた順の長さ（届かなければ Infinity）
   * } または { ok: false, reason: 'count' | 'start' | 'end' | 'same-ends' | 'unreachable' }
   *  'all'：同じ長さの並びは、辞書順で先に出たもの（＝入れた順に近いもの）を採る＝毎回同じ答え。
   *  'exact'：一番短い長さを必ず出す（同じ長さが複数ある時の選び方は決まっているが辞書順とは限らない）。
   *  'approx'：一番短いとは限らない（画面は「あくまで参考」）。届かない区間を避けきれない時は unreachable。
   */
  function solveTour(n, legMeters, opts) {
    opts = opts || {};
    if (!(n >= MIN_STOPS) || !isFinite(n) || Math.floor(n) !== n) return { ok: false, reason: 'count' };
    var start = opts.start, end = opts.end;
    var hasS = start !== undefined && start !== null, hasE = end !== undefined && end !== null;
    if (hasS && !(start >= 0 && start < n && Math.floor(start) === start)) return { ok: false, reason: 'start' };
    if (hasE && !(end >= 0 && end < n && Math.floor(end) === end)) return { ok: false, reason: 'end' };
    if (hasS && hasE && start === end) return { ok: false, reason: 'same-ends' };
    var leg = memoLegs(n, legMeters);
    var mid = [];
    for (var i = 0; i < n; i++) if (!(hasS && i === start) && !(hasE && i === end)) mid.push(i);
    var S = hasS ? start : undefined, E = hasE ? end : undefined;
    var reg = [];
    for (var r = 0; r < n; r++) reg.push(r);
    var registeredMeters = orderLength(reg, leg);
    var best = null, bestM = Infinity, tried = null, lengths = null, method;
    if (mid.length <= PERMUTE_MAX) {
      method = 'all'; tried = 0; lengths = [];
      permute(mid, function (p) {
        var order = (hasS ? [start] : []).concat(p, hasE ? [end] : []);
        tried++;
        var m = orderLength(order, leg);
        if (isFinite(m)) lengths.push(m);
        if (m < bestM - 1e-9) { bestM = m; best = order; }
      });
      if (best) lengths.sort(function (a, b) { return a - b; });
    } else {
      method = mid.length <= EXACT_MAX ? 'exact' : 'approx';
      var p = method === 'exact' ? heldKarp(leg, mid, S, E) : improve(leg, nearestNeighbor(leg, mid, S), S, E);
      if (p) {
        best = (hasS ? [start] : []).concat(p, hasE ? [end] : []);
        bestM = orderLength(best, leg);
        if (!isFinite(bestM)) best = null;
      }
    }
    if (!best) return { ok: false, reason: 'unreachable' };
    return { ok: true, order: best, meters: bestM, method: method, tried: tried, lengths: lengths, registeredMeters: registeredMeters };
  }

  /** 区間の長さ（届かない時は Infinity）。 */
  function legOf(leg, a, b) {
    var v = leg(a, b);
    return typeof v === 'number' && v >= 0 && isFinite(v) ? v : Infinity;
  }

  /**
   * 厳密（Held-Karp）。nodes を全部回る一番短い並び（start・end は nodes に含めない・undefined なら決めない）。
   * 届かない区間は Infinity のまま数える＝どの並びも届かなければ null。
   * 同じ長さの時は先に見つけたものを残す（< で比べる）＝毎回同じ答え。
   */
  function heldKarp(leg, nodes, start, end) {
    var n = nodes.length, FULL = (1 << n) - 1, i, j, k;
    var dp = new Float64Array((FULL + 1) * n);
    var par = new Int8Array((FULL + 1) * n);
    for (i = 0; i < dp.length; i++) { dp[i] = Infinity; par[i] = -1; }
    for (j = 0; j < n; j++) dp[(1 << j) * n + j] = start === undefined ? 0 : legOf(leg, start, nodes[j]);
    for (var mask = 1; mask <= FULL; mask++) {
      for (j = 0; j < n; j++) {
        if (!(mask & (1 << j))) continue;
        var cur = dp[mask * n + j];
        if (cur === Infinity) continue;
        for (k = 0; k < n; k++) {
          if (mask & (1 << k)) continue;
          var nm = mask | (1 << k), v = cur + legOf(leg, nodes[j], nodes[k]);
          if (v < dp[nm * n + k]) { dp[nm * n + k] = v; par[nm * n + k] = j; }
        }
      }
    }
    var bj = -1, bv = Infinity;
    for (j = 0; j < n; j++) {
      var t = dp[FULL * n + j] + (end === undefined ? 0 : legOf(leg, nodes[j], end));
      if (t < bv) { bv = t; bj = j; }
    }
    if (bj < 0) return null;
    var out = [];
    for (var m2 = FULL, q = bj; q >= 0;) { out.unshift(nodes[q]); var pq = par[m2 * n + q]; m2 ^= 1 << q; q = pq; }
    return out;
  }

  /** 近似の距離（届かない区間は BIG）＝アプリ tour.ts の d と同じ。 */
  function bigOf(leg, a, b) { var v = legOf(leg, a, b); return v === Infinity ? BIG : v; }

  /** 近い順。始点を決めない時は「ほかとの長さの合計が一番大きい点」から（アプリ tour.ts と同じ）。 */
  function nearestNeighbor(leg, nodes, start) {
    var left = nodes.slice(), out = [], cur = start, i, s;
    if (cur === undefined) {
      var best = nodes[0], bs = -1;
      for (i = 0; i < nodes.length; i++) {
        s = 0;
        for (var k = 0; k < nodes.length; k++) if (k !== i) s += bigOf(leg, nodes[i], nodes[k]);
        if (s > bs) { bs = s; best = nodes[i]; }
      }
      cur = best; out.push(best); left.splice(left.indexOf(best), 1);
    }
    while (left.length) {
      var nx = -1, nd = Infinity;
      for (i = 0; i < left.length; i++) { var v = bigOf(leg, cur, left[i]); if (v < nd) { nd = v; nx = i; } }
      cur = left[nx]; out.push(cur); left.splice(nx, 1);
    }
    return out;
  }

  /**
   * 2-opt と or-opt（1〜3 か所の塊を別の位置へ・向きも）で、よくならなくなるまで直す。
   * アプリ tour.ts の improve に「終わりの固定（end）」を足した形＝並びの前に start、後ろに end がつながる。
   */
  function improve(leg, p, start, end) {
    var n = p.length;
    var at = function (i) { return i < 0 ? start : i >= n ? end : p[i]; };
    var dd = function (a, b) { return a === undefined || b === undefined ? 0 : bigOf(leg, a, b); };
    var better = true, guard = 0, i, j, t;
    while (better && guard++ < 200) {
      better = false;
      // 2-opt: p[i..j] を逆に
      for (i = 0; i < n - 1; i++) for (j = i + 1; j < n; j++) {
        var prev = at(i - 1), next = at(j + 1);
        var delta = dd(prev, p[j]) + dd(p[i], next) - dd(prev, p[i]) - dd(p[j], next);
        if (delta < -1e-7) { for (var l = i, r = j; l < r; l++, r--) { t = p[l]; p[l] = p[r]; p[r] = t; } better = true; }
      }
      // or-opt
      for (var len = 1; len <= 3; len++) for (i = 0; i + len <= n; i++) {
        var seg = p.slice(i, i + len);
        var pv = at(i - 1), nx = at(i + len);
        var removeGain = dd(pv, seg[0]) + dd(seg[len - 1], nx) - dd(pv, nx);
        var rest = p.slice(0, i).concat(p.slice(i + len));
        var bestDelta = -1e-7, bestPos = -1, bestRev = false;
        for (var k = 0; k <= rest.length; k++) {
          if (k === i) continue;
          var a = k === 0 ? start : rest[k - 1], b = k < rest.length ? rest[k] : end;
          for (var rv = 0; rv < 2; rv++) {
            var f = rv ? seg[len - 1] : seg[0], la = rv ? seg[0] : seg[len - 1];
            var d2 = dd(a, f) + dd(la, b) - dd(a, b) - removeGain;
            if (d2 < bestDelta) { bestDelta = d2; bestPos = k; bestRev = !!rv; }
          }
        }
        if (bestPos >= 0) {
          var s2 = bestRev ? seg.slice().reverse() : seg;
          var np = rest.slice(0, bestPos).concat(s2, rest.slice(bestPos));
          for (var q = 0; q < n; q++) p[q] = np[q];
          better = true;
        }
      }
    }
    return p;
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

  /** 机の種類。シャッター前は推測しない（明示の印がある時だけ）＝アプリと同じ。印＝その回の机ファイルの前の向きの種類が shutter（tour.js が机ファイルから渡す）。 */
  function deskKind(hall, col, wallCol, shutter) {
    if (shutter) return 'shutter';
    return wallCol && Object.prototype.hasOwnProperty.call(wallCol, hall) && wallCol[hall] === col ? 'wall' : 'island';
  }

  /** その回の机ファイルの前の向き（face＝館 → 列 → [番号, 向き x, 向き y, 種類] の並び）から、机 1 つの種類を読む。無ければ ''。
   *  アプリの RoutePlanModal の buildStops と同じ見方（face[館][列] の中で番号が同じ行の 4 つ目）。 */
  function faceKind(face, hall, col, n) {
    var rows = face && Object.prototype.hasOwnProperty.call(face, hall) && face[hall] && Object.prototype.hasOwnProperty.call(face[hall], col) ? face[hall][col] : null;
    if (!rows) return '';
    for (var i = 0; i < rows.length; i++) if (rows[i][0] === n) return rows[i][3] || '';
    return '';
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
  /** 壊れた URL を早く捨てるための長さの見張り（回る数の上限ではない）。1 件 ≈ 23 字なので約 300 か所まで入る＝Claude 案。
   *  🔴 アプリの受け口（torehan://routeplan）も同じ長さを受け入れること。 */
  var MAX_QUERY_CHARS = 8192;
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
    var q = 'v=' + URL_VERSION + '&ev=' + ev + '&day=' + day + '&c=' + c + (plan.ends ? '&ends=1' : '');
    // 作れても開けない URL は作らない（parseTour の too-long と同じ見張り）。
    if (q.length > MAX_QUERY_CHARS) throw new Error('too-long');
    return q;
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
   *          | 'cell' | 'count-few' | 'duplicate' | 'ends' | 'hall'
   *  回る数の上限は無い（2026-11-30 ユーザー決定）。長すぎる URL だけ too-long で捨てる。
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

  // ════════════════════════════════════════════════════════════════════════
  //  入力（サークル配置・サークル名の 2 つ）＝2026-11-30 ユーザー決定。読み方は Claude 案。
  //   ・配置：館は opts.halls の最長一致、残りは「列・番号・a/b」を丸ごと読む（後ろに余りがあれば読まない）。
  //     列の大文字・小文字は分ける（東7「A」と南「a」は別の列＝アプリ parseLocation と同じ）。
  //   ・名前：なくても可・40 字まで（今のダイアログの maxlength と同じ）。🔴 URL には入れない（端末の中だけ）。
  // ════════════════════════════════════════════════════════════════════════
  var NAME_MAX = 40;
  /** 列・番号・a/b（アプリ parseLocation の 2 つの形を、余りを許さない形にしたもの）。 */
  var PLACE_REST_RE = /^([A-Za-zぁ-んァ-ン]+)-?0*([0-9]{1,4})(ab|a|b)?$/u;
  var PLACE_REST_NUM_RE = /^([0-9]+)-0*([0-9]{1,4})(ab|a|b)?$/u;

  /** 全角→半角（NFKC）・いろいろなダッシュ→ '-'・数字の前の長音→ '-'・空白をまとめる。 */
  function normalizePlace(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKC'); } catch (e) { /* 古い環境はそのまま */ }
    t = t.replace(/[‐-―−﹘﹣－]/g, '-');
    t = t.replace(/[ーｰ](?=\s*[0-9])/g, '-');
    t = t.replace(/\s+/g, ' ').trim();
    return t;
  }

  /** 名前：制御文字・見えない向き記号を外し、空白をまとめ、40 字（コードポイント）で切る。 */
  function cleanName(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFC'); } catch (e) { /* そのまま */ }
    t = t.replace(/[\t\n\v\f\r]/g, ' '); // 改行・タブは空白として残す（前後の語がくっつかないように）
    t = t.replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g, '');
    t = t.replace(/\s+/g, ' ').trim();
    var cps = Array.from(t);
    return cps.length > NAME_MAX ? cps.slice(0, NAME_MAX).join('') : t;
  }

  /**
   * 入力 2 つ → 1 件。
   * @param opts { halls: ['東1', …]（その回・日の館）, hasCell?: (cell) → boolean（マップにあるか） }
   * @returns { ok: true, entry: { cell: {hall, col, n, suffix}, name } }
   *          または { ok: false, reason: 'place-empty' | 'hall' | 'cell' | 'not-on-map' }
   */
  function readEntry(placeText, nameText, opts) {
    opts = opts || {};
    var t = normalizePlace(placeText);
    if (!t) return { ok: false, reason: 'place-empty' };
    var halls = opts.halls || [], hall = null;
    for (var i = 0; i < halls.length; i++) {
      var h = String(halls[i]);
      if (t.indexOf(h) === 0 && (!hall || h.length > hall.length)) hall = h;
    }
    if (!hall) return { ok: false, reason: 'hall' };
    var rest = t.slice(hall.length).replace(/^[\s-]+/, '').replace(/\s+/g, '');
    var m = PLACE_REST_RE.exec(rest) || PLACE_REST_NUM_RE.exec(rest);
    if (!m) return { ok: false, reason: 'cell' };
    var n = parseInt(m[2], 10);
    if (!(n >= 1)) return { ok: false, reason: 'cell' };
    var cell = { hall: hall, col: m[1], n: n, suffix: m[3] || '' };
    var back = parseCell(cellText(cell));
    if (!back || cellText(back) !== cellText(cell)) return { ok: false, reason: 'cell' };
    if (typeof opts.hasCell === 'function' && !opts.hasCell(cell)) return { ok: false, reason: 'not-on-map' };
    return { ok: true, entry: { cell: cell, name: cleanName(nameText) } };
  }

  /**
   * 1 件を足す（元の list は変えない）。同じ配置（cellText が同じ）が入っていれば足さない。
   * @returns { ok: true, list } または { ok: false, reason: 'duplicate', index: 既にある位置 }
   */
  function addEntry(list, entry) {
    var key = cellText(entry.cell);
    for (var i = 0; i < list.length; i++) if (cellText(list[i].cell) === key) return { ok: false, reason: 'duplicate', index: i };
    return { ok: true, list: list.concat([entry]) };
  }

  /** 入れた一覧 → URL の中身（名前は落とす＝URL に載せない）。 */
  function entriesToPlan(list, ev, day, ends) {
    return { ev: ev, day: day, cells: list.map(function (e) { return e.cell; }), ends: !!ends };
  }

  return {
    MIN_STOPS: MIN_STOPS, PERMUTE_MAX: PERMUTE_MAX, EXACT_MAX: EXACT_MAX,
    permute: permute, orderLength: orderLength, solveTour: solveTour, roundMeters10: roundMeters10,
    heldKarp: heldKarp, nearestNeighbor: nearestNeighbor, improve: improve,
    NAME_MAX: NAME_MAX, normalizePlace: normalizePlace, cleanName: cleanName,
    readEntry: readEntry, addEntry: addEntry, entriesToPlan: entriesToPlan,
    WALK_SPEED_FAST: WALK_SPEED_FAST, WALK_SPEED_SLOW: WALK_SPEED_SLOW, QUEUE_MIN: QUEUE_MIN,
    round10: round10, deskKind: deskKind, faceKind: faceKind, estimateTime: estimateTime, splitHM: splitHM,
    URL_VERSION: URL_VERSION, ALLOWED_KEYS: ALLOWED_KEYS, FORBIDDEN_KEYS: FORBIDDEN_KEYS, FORBIDDEN_PATH_WORDS: FORBIDDEN_PATH_WORDS,
    cellText: cellText, parseCell: parseCell, buildTourHash: buildTourHash, buildAppUrl: buildAppUrl,
    parseTour: parseTour, hasForbiddenWords: hasForbiddenWords,
  };
});
