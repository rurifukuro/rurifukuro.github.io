/*
 * route-core.js — ウェブ版「地図ルート」の計算部分（とれはんっ！ Rev844・〔OK-65〕）。
 *
 * 画面（route.js）から切り離した「純粋な計算」だけを置く＝Node でも同じ物を動かして試せる。
 *   ・スペース番号の読み取り（X のポストをそのまま貼っても拾う）
 *   ・地図の格子化と最短経路（重みは route-weights.js の 1 か所だけ）
 *   ・回る順番（アプリと同じ「★を全部先」＝★を先に一番短い順・その後に残りを一番短い順。解き方は tour-core.js）
 *   ・アプリのペン書き込みと同じ形の書き込み（線・番号）を作る
 *   ・書き込みの当たり判定など（アプリの utils/imageMarks.ts・utils/mapMarks.ts と同じ式）
 *
 * 🔴 座標はアプリの会場詳細マップのキャンバス等倍 px（scripts/gen-route-map-data.cjs が書き出す地図と同じ）。
 *    アプリ側の式（imageMarks.ts / mapMarks.ts）を変えたら、ここも同じ Rev で直す。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RouteCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── アプリと揃える上限（utils/imageMarks.ts・hallMap/mapPenStore.ts） ─────────────
  var MAX_MARKS = 200;
  var MAX_POINTS = 600;
  var MAX_SEGMENTS = 8000;
  var MAX_TEXT_LEN = 40;
  var WRAP_EM = 20;
  var MAX_COORD = 100000;
  var MARK_COLORS = ['#FF3B30', '#FF9500', '#FFD60A', '#34C759', '#0A84FF', '#AF52DE', '#111111', '#FFFFFF'];
  var MARK_COLOR_NAMES = ['赤', '橙', '黄', '緑', '青', '紫', '黒', '白'];
  var SCREEN_WIDTHS = [2, 4, 8];
  var SCREEN_TEXT_SIZES = [12, 16, 22];

  var r1 = function (v) { return Math.round(v * 10) / 10; };

  // ════════════════════════════════════════════════════════════════════════
  //  書き込み（アプリと同じ形）
  // ════════════════════════════════════════════════════════════════════════
  function sanitizeMarkText(v) {
    if (typeof v !== 'string') return '';
    // eslint-disable-next-line no-control-regex
    return Array.from(v.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069]+/g, ' ').trim())
      .slice(0, MAX_TEXT_LEN).join('').trim();
  }
  function isCoord(v) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= MAX_COORD; }

  /** utils/mapMarks.ts の sanitizeMapMarks と同じ。形の合わない 1 件だけ捨てる。 */
  function sanitizeMarks(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var k = 0; k < raw.length; k++) {
      if (out.length >= MAX_MARKS) break;
      var m = raw[k];
      if (!m || typeof m !== 'object') continue;
      var t = m.t, c = m.c, w = m.w, d = m.d;
      if (typeof c !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(c)) continue;
      if (!isCoord(w) || w <= 0) continue;
      if (!Array.isArray(d)) continue;
      if (t === 'p') {
        if (d.length < 2 || d.length % 2 !== 0 || d.length > MAX_POINTS * 2) continue;
        if (!d.every(isCoord)) continue;
        out.push({ t: 'p', c: c, w: w, d: d.slice() });
      } else if (t === 'r') {
        if (d.length !== 4 || !d.every(isCoord)) continue;
        if (d[2] <= 0 || d[3] <= 0) continue;
        out.push({ t: 'r', c: c, w: w, d: d.slice() });
      } else if (t === 'a') {
        if (d.length !== 4 || !d.every(isCoord)) continue;
        if (d[0] === d[2] && d[1] === d[3]) continue;
        out.push({ t: 'a', c: c, w: w, d: d.slice() });
      } else if (t === 'x') {
        if (d.length !== 2 || !d.every(isCoord)) continue;
        var v = sanitizeMarkText(m.v);
        if (!v) continue;
        out.push({ t: 'x', c: c, w: w, d: [d[0], d[1]], v: v });
      }
    }
    return out;
  }

  /** 部品の数（アプリの mapPenStore.segmentCount と同じ）。 */
  function segmentCount(marks) {
    var n = 0;
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      n += m.t === 'p' ? Math.max(1, m.d.length / 2 - 1) : m.t === 'r' ? 4 : m.t === 'a' ? 3 : 1;
    }
    return n;
  }

  function markTextBackground(c) {
    var m = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/.exec(c);
    if (!m) return 'rgba(255,255,255,0.85)';
    var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
    var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.6 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.85)';
  }

  function arrowHeadPoints(x1, y1, x2, y2, w) {
    var len = Math.hypot(x2 - x1, y2 - y1);
    var head = Math.min(w * 5, len * 0.45);
    var ang = Math.atan2(y2 - y1, x2 - x1);
    return [
      x2 - head * Math.cos(ang - 0.5), y2 - head * Math.sin(ang - 0.5),
      x2 - head * Math.cos(ang + 0.5), y2 - head * Math.sin(ang + 0.5),
    ];
  }

  function textEm(v) {
    var em = 0;
    var a = Array.from(v);
    for (var i = 0; i < a.length; i++) em += (a[i].codePointAt(0) || 0) >= 0x2e80 ? 1 : 0.6;
    return em;
  }

  /** 外接矩形 [x, y, w, h]（imageMarks.markBounds と同じ式）。 */
  function markBounds(m) {
    var hw = m.w / 2;
    if (m.t === 'x') {
      var em = textEm(m.v);
      var lines = Math.max(1, Math.ceil(em / WRAP_EM));
      return [m.d[0], m.d[1], m.w * (Math.min(em, WRAP_EM) + 0.6), m.w * (lines * 1.25 + 0.24)];
    }
    if (m.t === 'r') return [m.d[0] - hw, m.d[1] - hw, m.d[2] + m.w, m.d[3] + m.w];
    var pts = m.t === 'a' ? m.d.concat(arrowHeadPoints(m.d[0], m.d[1], m.d[2], m.d[3], m.w)) : m.d;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i + 1 < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    }
    if (!isFinite(x0)) return [0, 0, 0, 0];
    return [x0 - hw, y0 - hw, x1 - x0 + m.w, y1 - y0 + m.w];
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  /** 当たった書き込みの添字（新しい物が先）。無ければ -1（imageMarks.hitTestMarks と同じ順序）。 */
  function hitTestMarks(marks, x, y, tol) {
    var i, m, r;
    for (i = marks.length - 1; i >= 0; i--) {
      m = marks[i];
      r = tol + m.w / 2;
      if (m.t === 'x') {
        var b = markBounds(m);
        if (x >= b[0] - tol && x <= b[0] + b[2] + tol && y >= b[1] - tol && y <= b[1] + b[3] + tol) return i;
      } else if (m.t === 'r') {
        var rx = m.d[0], ry = m.d[1], rw = m.d[2], rh = m.d[3];
        if (distToSegment(x, y, rx, ry, rx + rw, ry) <= r || distToSegment(x, y, rx + rw, ry, rx + rw, ry + rh) <= r
          || distToSegment(x, y, rx + rw, ry + rh, rx, ry + rh) <= r || distToSegment(x, y, rx, ry + rh, rx, ry) <= r) return i;
      } else if (m.t === 'a') {
        var h = arrowHeadPoints(m.d[0], m.d[1], m.d[2], m.d[3], m.w);
        if (distToSegment(x, y, m.d[0], m.d[1], m.d[2], m.d[3]) <= r || distToSegment(x, y, h[0], h[1], m.d[2], m.d[3]) <= r
          || distToSegment(x, y, h[2], h[3], m.d[2], m.d[3]) <= r) return i;
      } else {
        var d = m.d;
        if (d.length >= 2 && d.length < 4 && Math.hypot(x - d[0], y - d[1]) <= r) return i;
        for (var k = 0; k + 3 < d.length; k += 2) {
          if (distToSegment(x, y, d[k], d[k + 1], d[k + 2], d[k + 3]) <= r) return i;
        }
      }
    }
    for (i = marks.length - 1; i >= 0; i--) {
      m = marks[i];
      if (m.t !== 'r') continue;
      if (x >= m.d[0] && x <= m.d[0] + m.d[2] && y >= m.d[1] && y <= m.d[1] + m.d[3]) return i;
    }
    return -1;
  }

  /** 線の間引き（utils/mapMarks.simplifyStroke と同じ RDP＋点数上限）。 */
  function simplifyStroke(d, eps, maxPoints) {
    var cap = maxPoints || MAX_POINTS;
    var n = d.length / 2;
    if (n <= 2) return d.map(r1);
    var keep = new Uint8Array(n);
    keep[0] = 1; keep[n - 1] = 1;
    var stack = [[0, n - 1]];
    while (stack.length) {
      var ab = stack.pop(), a = ab[0], b = ab[1];
      var ax = d[a * 2], ay = d[a * 2 + 1], bx = d[b * 2], by = d[b * 2 + 1];
      var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      var maxDist = -1, idx = -1;
      for (var i = a + 1; i < b; i++) {
        var px = d[i * 2], py = d[i * 2 + 1];
        var dist = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
        if (dist > maxDist) { maxDist = dist; idx = i; }
      }
      if (idx >= 0 && maxDist > eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
    }
    var out = [];
    for (var j = 0; j < n; j++) if (keep[j]) out.push(r1(d[j * 2]), r1(d[j * 2 + 1]));
    if (out.length / 2 > cap) {
      var mm = out.length / 2, step = mm / cap, cut = [];
      for (var q = 0; q < cap - 1; q++) { var ii = Math.floor(q * step); cut.push(out[ii * 2], out[ii * 2 + 1]); }
      cut.push(out[out.length - 2], out[out.length - 1]);
      return cut;
    }
    return out;
  }

  // ════════════════════════════════════════════════════════════════════════
  //  スペース番号の読み取り
  // ════════════════════════════════════════════════════════════════════════
  /** 全角英数・半角カナ・各種ダッシュを揃える（アプリの normalizeOcrText と同じ方向）。 */
  function normalizeText(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKC'); } catch (e) { /* 古い環境はそのまま */ }
    return t.replace(/[‐-―−﹣－]/g, '-').replace(/　/g, ' ');
  }

  function hiraToKata(s) {
    return s.replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); });
  }
  /** 照合の緩い鍵＝大小文字とひらがな/カタカナを区別しない。 */
  function foldCol(s) { return hiraToKata(String(s)).toUpperCase(); }

  var WEEK = ['日', '月', '火', '水', '木', '金', '土'];

  /** 行の中の「何日目」。見つからなければ null。dates＝['YYYY-MM-DD', …]（1 日目から）。 */
  function detectDay(line, dates) {
    var s = line, m;
    var n = dates.length;
    m = /(?:^|[^0-9])([1-9])\s*(?:日目|day)/i.exec(s);
    if (m) { var d = +m[1]; return d >= 1 && d <= n ? d : null; }
    m = /day\s*([1-9])(?![0-9])/i.exec(s);
    if (m) { var d2 = +m[1]; return d2 >= 1 && d2 <= n ? d2 : null; }
    if (/初日/.test(s)) return 1;
    if (/最終日/.test(s)) return n;
    m = /(?:^|[^0-9])(\d{1,2})\s*(?:\/|月)\s*(\d{1,2})(?![0-9])/.exec(s);
    if (m) {
      for (var i = 0; i < n; i++) {
        var p = String(dates[i] || '').split('-');
        if (p.length === 3 && +p[1] === +m[1] && +p[2] === +m[2]) return i + 1;
      }
    }
    m = /\(\s*([月火水木金土日])\s*\)|([月火水木金土日])曜/.exec(s);
    if (m) {
      var wd = WEEK.indexOf(m[1] || m[2]), hit = 0, at = null;
      for (var k = 0; k < n; k++) {
        var dt = new Date(String(dates[k]) + 'T00:00:00');
        if (!isNaN(dt.getTime()) && dt.getDay() === wd) { hit++; at = k + 1; }
      }
      if (hit === 1) return at;
    }
    return null;
  }

  /**
   * その日の全ホール群のマスから索引を作る。
   * groups: [{ key, map }]（map＝書き出した地図 JSON）
   */
  function buildSpaceIndex(groups) {
    var exact = new Map(), loose = new Map();
    groups.forEach(function (g, gi) {
      var cells = g.map.cells;
      for (var ci = 0; ci < cells.length; ci++) {
        var c = cells[ci];
        var hit = { gi: gi, ci: ci, hall: g.map.halls[c[4]] || '', col: String(c[5]), spot: +c[6] };
        var k1 = hit.col + '|' + hit.spot, k2 = foldCol(hit.col) + '|' + hit.spot;
        if (!exact.has(k1)) exact.set(k1, []);
        exact.get(k1).push(hit);
        if (!loose.has(k2)) loose.set(k2, []);
        loose.get(k2).push(hit);
      }
    });
    return { exact: exact, loose: loose, groups: groups };
  }

  var DATE_RE = /\d{4}\s*[-/年.]\s*\d{1,2}\s*[-/月.]\s*\d{1,2}\s*日?|\d{1,2}\s*[/月]\s*\d{1,2}\s*日?|\d{1,2}:\d{2}/g;
  // コミケの回（C108・c107）・「コミケ108」など、イベントを指す語（区切り無しの 3 桁だけ＝「C12」はスペース番号として残す）
  // Rev848: 後読み (?<!…) は iOS 16.3 以前の Safari で構文エラー＝このファイル全体が読めなくなる。
  //   「直前の 1 文字がこれなら外す」は matchAll で確かめる（外したら 1 文字だけ進めて探し直す＝後読みと同じ結果）。
  function matchAll(re, s, badPrev) {
    var out = [], m;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      if (badPrev && m.index > 0 && badPrev.test(s.charAt(m.index - 1))) { re.lastIndex = m.index + 1; continue; }
      out.push(m);
      if (!m[0].length) re.lastIndex++;
    }
    return out;
  }
  function blankMatches(s, ms) {
    for (var i = ms.length - 1; i >= 0; i--) s = s.slice(0, ms[i].index) + ' '.repeat(ms[i][0].length) + s.slice(ms[i].index + ms[i][0].length);
    return s;
  }
  var EVENT_C_RE = /[Cc]\d{3}(?![0-9])/g;
  var ALNUM_PREV = /[A-Za-z0-9]/;
  // Rev849（R2 V-2）: 直後が区切り（-）の数字は回ではなくスペース番号（「コミケ 12-34」の 12）＝拾わない。
  // Rev850（R3 Z-4）: 後ろの数字も否定する＝「コミケ 123-45」で \d{3} が失敗したあと \d{2} へ戻って「12」だけ消すのを防ぐ。
  //   区切りの前の空白も見る（「コミケ 12 - 34」の 12 はスペース番号）。
  var EVENT_WORD_RE = /(?:コミケ|コミックマーケット)\s*\d{2,3}(?![0-9])(?!\s*[-－‐−ー])/g;
  var HALL_RE = /(東|西|南|北)\s*([1-9])?(?:\s*ホール)?/g;
  // 列（英字・かな 1〜2 字）＋任意の区切り＋番号＋ab。前後が英字・かなの続きなら拾わない（単語の一部を読まない）。
  var LOC_ALPHA_PREV = /[A-Za-zぁ-ゖァ-ヺ]/;
  var LOC_ALPHA_RE = /([A-Za-zぁ-ゖァ-ヺ]{1,2})\s*(-|ー|・)?\s*0*(\d{1,3})\s*(ab|a|b|AB|A|B)?(?![0-9A-Za-z])/g;
  // 数字の列（GSF・SSF など）は区切りの「-」が必須（日付・個数と取り違えない）。
  var LOC_NUM_PREV = /[0-9]/;
  var LOC_NUM_RE = /(\d{1,2})\s*-\s*0*(\d{1,3})\s*(ab|a|b|AB|A|B)?(?![0-9])/g;

  function lookup(index, col, spot) {
    var hits = index.exact.get(col + '|' + spot);
    if (hits && hits.length) return hits;
    return index.loose.get(foldCol(col) + '|' + spot) || [];
  }

  function hallMatches(hallName, filter) {
    if (!filter) return true;
    if (filter.num) return hallName === filter.side + filter.num;
    return hallName.indexOf(filter.side) === 0;
  }

  /**
   * 貼り付けた文から登録候補を拾う。
   *   text: 1 行に 1 つでも、X のポストそのままでもよい
   *   ctx: { dates:['YYYY-MM-DD',…], defaultDay, indexForDay(day) → buildSpaceIndex の結果 }
   * 戻り値: { items:[{day, gi, ci, hall, col, spot, ab, name}], failed:[{line, reason}] }
   *   日の指定（1日目・初日・日付・曜日）は書いた行から下の行にも効く（見出し行だけに書くポストが多い）。
   */
  function parseSpaces(text, ctx) {
    var lines = normalizeText(text).split(/\r?\n/);
    var day = ctx.defaultDay || 1;
    var items = [], failed = [];
    for (var li = 0; li < lines.length; li++) {
      var raw = lines[li];
      var line = raw.trim();
      if (!line) continue;
      var d = detectDay(line, ctx.dates);
      if (d) day = d;
      var index = ctx.indexForDay(day);
      if (!index) { failed.push({ line: line, reason: day + '日目の地図がありません' }); continue; }
      var body = line.replace(DATE_RE, ' ').replace(/[1-9]\s*日目|初日|最終日|day\s*[1-9]|[(（]\s*[月火水木金土日](?:曜日?)?\s*[)）]|[月火水木金土日]曜日?/gi, ' ');
      // イベント名（C108・DF64 など）をスペース番号と読まない
      // Rev849（R2 V-2）: 「コミケ」の語を先に消す。C108 を先に空白にすると「コミケ C108 12-34」が
      //   「コミケ      12-34」になり、「コミケ＋空白＋12」が回として読まれてスペース番号の 12 が消えていた。
      body = body.replace(EVENT_WORD_RE, function (w) { return ' '.repeat(w.length); });
      // Rev850（R3 Z-1）: その日の地図に C 列の同じ番号があるものは消さない（DF64 の「C123」はスペース番号）。
      //   消すと行に数字が残らず、下の「数字の無い行は黙って飛ばす」で失敗一覧にも出ずに落ちていた。
      body = blankMatches(body, matchAll(EVENT_C_RE, body, ALNUM_PREV).filter(function (m) { return !lookup(index, 'C', +m[0].slice(1)).length; }));
      (ctx.ignoreWords || []).forEach(function (w) {
        if (!w) return;
        var re = new RegExp(String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'gi');
        body = blankMatches(body, matchAll(re, body, ALNUM_PREV));
      });
      // ホール名（東7・西・南1 など）。位置を覚えておき、その直後のスペース番号にだけ効かせる。
      var halls = [], hm;
      HALL_RE.lastIndex = 0;
      while ((hm = HALL_RE.exec(body))) halls.push({ at: hm.index, end: hm.index + hm[0].length, side: hm[1], num: hm[2] || '' });
      var found = [], cand = [], m;
      var bodyNoHall = body;
      for (var hi = halls.length - 1; hi >= 0; hi--) {
        var h = halls[hi];
        bodyNoHall = bodyNoHall.slice(0, h.at) + ' '.repeat(h.end - h.at) + bodyNoHall.slice(h.end);
      }
      matchAll(LOC_ALPHA_RE, bodyNoHall, LOC_ALPHA_PREV).forEach(function (m) { cand.push({ at: m.index, len: m[0].length, col: m[1], spot: +m[3], ab: (m[4] || '').toLowerCase(), dash: !!m[2] }); });
      matchAll(LOC_NUM_RE, bodyNoHall, LOC_NUM_PREV).forEach(function (m) { cand.push({ at: m.index, len: m[0].length, col: m[1], spot: +m[2], ab: (m[3] || '').toLowerCase(), dash: true }); });
      var reason = '', missReason = '';
      cand.forEach(function (c) {
        if (!c.spot) return;
        var filter = null;
        for (var q = halls.length - 1; q >= 0; q--) if (halls[q].end <= c.at) { filter = halls[q]; break; }
        var all = lookup(index, c.col, c.spot);
        var hits = all.filter(function (x) { return hallMatches(x.hall, filter); });
        if (!hits.length) {
          // 形はスペース番号だが地図に無い＝理由を分けて出す（「読めない」と言わない）
          if (!missReason && c.dash) {
            var where = all.map(function (x) { return x.hall; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
            missReason = where.length
              ? '書かれたホールにはこの番号がありません（' + where.join('・') + ' にあります）'
              : 'この日の地図にこの番号がありません（日付・ホールを確かめてください）';
          }
          return;
        }
        if (hits.length > 1) {
          // 同じ列・番号が別のホールにもある＝ホール名が無いと決められない
          var same = hits.every(function (x) { return x.gi === hits[0].gi && x.ci === hits[0].ci; });
          if (!same) { reason = '同じ番号が複数のホールにあります（例: 東7 A-01 のようにホール名も書いてください）'; return; }
        }
        found.push({ c: c, hit: hits[0] });
      });
      // 区切り（-）付きで読めた物があれば、区切り無しの候補は捨てる（「C108」などの取り違えを防ぐ）
      if (found.some(function (f) { return f.c.dash; })) found = found.filter(function (f) { return f.c.dash; });
      if (!found.length) {
        // 見出し（「1日目」だけの行）や数字の無い文はスペースを書いた行ではない＝黙って飛ばす
        if (!reason && !missReason && (d || !/[0-9]/.test(bodyNoHall))) continue;
        failed.push({ line: line, reason: reason || missReason || 'スペース番号が読めませんでした' });
        continue;
      }
      var name = '';
      if (found.length === 1) {
        var f0 = found[0].c;
        name = (bodyNoHall.slice(0, f0.at) + ' ' + bodyNoHall.slice(f0.at + f0.len))
          .replace(/[「」『』【】\[\]()（）<>＜＞|｜:：,，、。・/#＃@＠]+/g, ' ')
          .replace(/\s+/g, ' ').trim();
        name = Array.from(name).slice(0, 40).join('');
      }
      found.forEach(function (f) {
        items.push({ day: day, gi: f.hit.gi, ci: f.hit.ci, hall: f.hit.hall, col: f.hit.col, spot: f.hit.spot, ab: f.c.ab, name: name });
      });
    }
    return { items: items, failed: failed };
  }

  /** 表示用のスペース番号（例: 東7 A-01a）。 */
  function spaceLabel(hall, col, spot, ab) {
    var s = (spot < 10 ? '0' : '') + spot;
    return (hall && hall !== '第一展示場' ? hall + ' ' : '') + col + '-' + s + (ab || '');
  }

  // ════════════════════════════════════════════════════════════════════════
  //  格子と最短経路
  // ════════════════════════════════════════════════════════════════════════
  /** 通り抜けられない所（マス・出入口以外の施設）と、通路の広さ・ホールの外を持つ格子を作る。 */
  function buildGrid(map, W) {
    var g = W.gridPx;
    var cols = Math.ceil(map.w / g), rows = Math.ceil(map.h / g), N = cols * rows;
    var blocked = new Uint8Array(N);
    var INF = 3; // マスを少しだけ太らせる（島の中の細い隙間を通り抜けない）
    function blockRect(x0, y0, x1, y1) {
      var c0 = Math.max(0, Math.ceil((x0 - INF) / g - 0.5)), c1 = Math.min(cols - 1, Math.floor((x1 + INF) / g - 0.5));
      var rr0 = Math.max(0, Math.ceil((y0 - INF) / g - 0.5)), rr1 = Math.min(rows - 1, Math.floor((y1 + INF) / g - 0.5));
      for (var r = rr0; r <= rr1; r++) for (var c = c0; c <= c1; c++) blocked[r * cols + c] = 1;
    }
    map.cells.forEach(function (c) { blockRect(c[0], c[1], c[0] + c[2], c[1] + c[3]); });
    (map.fac || []).forEach(function (f) { if (f[4] !== 'entrance') blockRect(Math.min(f[0], f[2]), Math.min(f[1], f[3]), Math.max(f[0], f[2]), Math.max(f[1], f[3])); });

    // ホールの範囲（マスの外接＋余白）。外は連絡通路など＝割増し
    var inHall = new Uint8Array(N);
    var boxes = {};
    map.cells.forEach(function (c) {
      var b = boxes[c[4]] || (boxes[c[4]] = [Infinity, Infinity, -Infinity, -Infinity]);
      b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]);
      b[2] = Math.max(b[2], c[0] + c[2]); b[3] = Math.max(b[3], c[1] + c[3]);
    });
    Object.keys(boxes).forEach(function (k) {
      var b = boxes[k], M = 60;
      var c0 = Math.max(0, Math.floor((b[0] - M) / g)), c1 = Math.min(cols - 1, Math.floor((b[2] + M) / g));
      var rr0 = Math.max(0, Math.floor((b[1] - M) / g)), rr1 = Math.min(rows - 1, Math.floor((b[3] + M) / g));
      for (var r = rr0; r <= rr1; r++) for (var c = c0; c <= c1; c++) inHall[r * cols + c] = 1;
    });

    // 通路の広さ＝いちばん近い壁（マス）までの距離（格子の歩数）
    var clr = new Int32Array(N).fill(-1);
    var queue = new Int32Array(N), qh = 0, qt = 0, i;
    for (i = 0; i < N; i++) if (blocked[i]) { clr[i] = 0; queue[qt++] = i; }
    while (qh < qt) {
      var u = queue[qh++], ur = (u / cols) | 0, uc = u - ur * cols;
      var nb = [ur > 0 ? u - cols : -1, ur < rows - 1 ? u + cols : -1, uc > 0 ? u - 1 : -1, uc < cols - 1 ? u + 1 : -1];
      for (var k = 0; k < 4; k++) { var v = nb[k]; if (v >= 0 && clr[v] < 0) { clr[v] = clr[u] + 1; queue[qt++] = v; } }
    }
    var cost = new Float32Array(N);
    for (i = 0; i < N; i++) {
      if (blocked[i]) { cost[i] = Infinity; continue; }
      var cp = clr[i] < 0 ? W.wideAisleCap : clr[i] * g;
      var c1x = 1 + W.wideAisle * Math.max(0, 1 - cp / W.wideAisleCap);
      cost[i] = c1x * (inHall[i] ? 1 : W.outsideHall);
    }

    // つながっている塊（いちばん大きい塊だけを「歩ける所」として使う）
    var comp = new Int32Array(N).fill(-1), sizes = [], best = -1, bestSize = 0;
    for (i = 0; i < N; i++) {
      if (blocked[i] || comp[i] >= 0) continue;
      var id = sizes.length, cnt = 0;
      qh = 0; qt = 0; queue[qt++] = i; comp[i] = id;
      while (qh < qt) {
        var x = queue[qh++], xr = (x / cols) | 0, xc = x - xr * cols; cnt++;
        var n4 = [xr > 0 ? x - cols : -1, xr < rows - 1 ? x + cols : -1, xc > 0 ? x - 1 : -1, xc < cols - 1 ? x + 1 : -1];
        for (var q = 0; q < 4; q++) { var y = n4[q]; if (y >= 0 && !blocked[y] && comp[y] < 0) { comp[y] = id; queue[qt++] = y; } }
      }
      sizes.push(cnt);
      if (cnt > bestSize) { bestSize = cnt; best = id; }
    }

    // 1 マスの長辺の中央値＝1 スペース
    var longs = map.cells.map(function (c) { return Math.max(c[2], c[3]); }).sort(function (a, b) { return a - b; });
    var spacePx = longs.length ? longs[longs.length >> 1] : 26;

    return {
      g: g, cols: cols, rows: rows, N: N, blocked: blocked, cost: cost, comp: comp, main: best,
      mPerPx: W.spaceMeters / spacePx,
      dist: new Float64Array(N), parent: new Int32Array(N), stamp: new Int32Array(N), run: 0,
    };
  }

  function nodeXY(G, n) { var r = (n / G.cols) | 0, c = n - r * G.cols; return [(c + 0.5) * G.g, (r + 0.5) * G.g]; }

  /** (x, y) にいちばん近い「歩ける所」の格子。無ければ -1。 */
  function nearestFree(G, x, y) {
    var g = G.g, cx = Math.floor(x / g), cy = Math.floor(y / g);
    for (var R = 4; R <= 256; R *= 2) {
      var best = -1, bd = Infinity;
      for (var r = Math.max(0, cy - R); r <= Math.min(G.rows - 1, cy + R); r++) {
        for (var c = Math.max(0, cx - R); c <= Math.min(G.cols - 1, cx + R); c++) {
          var n = r * G.cols + c;
          if (G.blocked[n] || G.comp[n] !== G.main) continue;
          var dx = (c + 0.5) * g - x, dy = (r + 0.5) * g - y, d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = n; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // 二分ヒープ（距離・格子番号）
  function Heap(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  Heap.prototype.push = function (key, val) {
    if (this.n >= this.k.length) {
      var k2 = new Float64Array(this.k.length * 2); k2.set(this.k); this.k = k2;
      var v2 = new Int32Array(this.v.length * 2); v2.set(this.v); this.v = v2;
    }
    var i = this.n++, K = this.k, V = this.v;
    while (i > 0) { var p = (i - 1) >> 1; if (K[p] <= key) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = key; V[i] = val;
  };
  Heap.prototype.pop = function () {
    var K = this.k, V = this.v, top = V[0], topK = K[0];
    var n = --this.n;
    if (n > 0) {
      var key = K[n], val = V[n], i = 0;
      for (;;) {
        var l = 2 * i + 1; if (l >= n) break;
        var r = l + 1, c = r < n && K[r] < K[l] ? r : l;
        if (K[c] >= key) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = key; V[i] = val;
    }
    this.lastKey = topK;
    return top;
  };

  var SQ2 = Math.SQRT2;
  /** src から最短経路。targets（格子番号の配列）を全部確定したら打ち切る。戻り値＝各 target までの重み付き距離。 */
  function dijkstra(G, src, targets) {
    var run = ++G.run, dist = G.dist, stamp = G.stamp, parent = G.parent, cost = G.cost, cols = G.cols, rows = G.rows, g = G.g;
    var want = new Map();
    targets.forEach(function (t) { want.set(t, (want.get(t) || 0) + 1); });
    var remaining = want.size;
    var heap = new Heap(4096);
    stamp[src] = run; dist[src] = 0; parent[src] = -1;
    heap.push(0, src);
    var done = new Uint8Array(0); // 確定済みは dist と比べて判定
    while (heap.n > 0 && remaining > 0) {
      var u = heap.pop(), du = heap.lastKey;
      if (du > dist[u]) continue;
      if (want.has(u)) { want.delete(u); remaining--; if (!remaining) break; }
      var ur = (u / cols) | 0, uc = u - ur * cols, cu = cost[u];
      for (var dr = -1; dr <= 1; dr++) {
        var vr = ur + dr; if (vr < 0 || vr >= rows) continue;
        for (var dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          var vc = uc + dc; if (vc < 0 || vc >= cols) continue;
          var v = vr * cols + vc, cv = cost[v];
          if (cv === Infinity) continue;
          var step = g;
          if (dr && dc) {
            // 斜めは角をかすめない（両隣が歩ける時だけ）
            if (cost[ur * cols + vc] === Infinity || cost[vr * cols + uc] === Infinity) continue;
            step = g * SQ2;
          }
          var nd = du + step * (cu + cv) / 2;
          if (stamp[v] !== run || nd < dist[v]) { stamp[v] = run; dist[v] = nd; parent[v] = u; heap.push(nd, v); }
        }
      }
    }
    void done;
    return targets.map(function (t) { return stamp[t] === run ? dist[t] : Infinity; });
  }

  function pathTo(G, target) {
    var run = G.run, out = [];
    if (G.stamp[target] !== run) return null;
    for (var n = target; n >= 0; n = G.parent[n]) out.push(n);
    return out.reverse();
  }

  // ════════════════════════════════════════════════════════════════════════
  //  回る順番
  // ════════════════════════════════════════════════════════════════════════
  //  2026-12-06 アプリと同じ「★を全部先」にした（テイトさん「A4は同じにする」＝★の回る順はアプリと同じ）。
  //  ★のサークルを先に一番短い順で回り、その後に残りを一番短い順で回る（アプリ plan.ts の greedyOrder 'starFirst'）。
  //  解き方もアプリ tour.ts の solveOrder と同じ＝13 か所まで厳密（Held-Karp）・14 か所から 近い順 → 2-opt → or-opt。
  //  ウェブ版だけの「出発地点へ戻る」は、最後の組の終わりを出発地点に固める（アプリには戻る形が無い）。
  var BIG = 1e9;

  function tourCore() {
    var g = typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.TourCore) return g.TourCore;
    if (typeof require === 'function') return require('./tour-core.js');
    throw new Error('tour-core.js が読み込まれていません');
  }

  /** nodes を回る一番短い順（start・end は nodes に含めない）＝アプリ tour.ts の solveOrder と同じ分け方。 */
  function solveOrder(leg, nodes, start, end) {
    if (nodes.length <= 1) return nodes.slice();
    var T = tourCore();
    if (nodes.length <= T.EXACT_MAX) return T.heldKarp(leg, nodes, start, end);
    return T.improve(leg, T.nearestNeighbor(leg, nodes, start), start, end);
  }

  /** M＝長さの表（0＝出発地点・1..n＝サークル）。star[k]＝k が★。back＝最後に出発地点へ戻る。 */
  function starFirstOrder(M, star, back) {
    var leg = function (a, b) { var v = M[a][b]; return isFinite(v) ? v : BIG; };
    var st = [], rest = [];
    for (var k = 1; k < M.length; k++) (star[k] ? st : rest).push(k);
    var end = back ? 0 : undefined;
    var first = solveOrder(leg, st, 0, rest.length ? undefined : end);
    var from = first.length ? first[first.length - 1] : 0;
    return first.concat(solveOrder(leg, rest, from, end));
  }

  /* §27（D-5・C-10・2026-12-09）：回る順の選び方をアプリの RoutePlanModal と同じにする。
     how＝{ sel:'greedy'|'pick', mode:'all'|'starFirst' }。既定（画面）は 欲張り・全部まとめて。
     厳選＝★を一番短い順で回る通り道から PICK_NEAR_M m 以内の所を、一番短くなる所へ差し込む（アプリ plan.ts の pickOrder）。★が無い時は空。 */
  var PICK_NEAR_M = 30;
  function cheapestInsert(leg, order, x, start, end) {
    var bestK = order.length, best = Infinity;
    for (var k = 0; k <= order.length; k++) {
      var a = k === 0 ? start : order[k - 1], b = k < order.length ? order[k] : end;
      var add = (a === undefined ? 0 : leg(a, x)) + (b === undefined ? 0 : leg(x, b)) - (a !== undefined && b !== undefined ? leg(a, b) : 0);
      if (add < best) { best = add; bestK = k; }
    }
    return order.slice(0, bestK).concat([x], order.slice(bestK));
  }
  function segDistPx(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    var t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function orderBy(G, nodes, M, star, back, how) {
    var leg = function (a, b) { var v = M[a][b]; return isFinite(v) ? v : BIG; };
    var end = back ? 0 : undefined, st = [], rest = [];
    for (var k = 1; k < M.length; k++) (star[k] ? st : rest).push(k);
    if (how.sel !== 'pick') return how.mode === 'starFirst' ? starFirstOrder(M, star, back) : solveOrder(leg, st.concat(rest).sort(function (a, b) { return a - b; }), 0, end);
    if (!st.length) return [];
    var order = solveOrder(leg, st, 0, end), seq = [0].concat(order, back ? [0] : []), lines = [];
    for (var s = 1; s < seq.length; s++) {
      dijkstra(G, nodes[seq[s - 1]], [nodes[seq[s]]]);
      lines.push((pathTo(G, nodes[seq[s]]) || [nodes[seq[s - 1]], nodes[seq[s]]]).map(function (nd) { return nodeXY(G, nd); }));
    }
    var lim = (how.nearM || PICK_NEAR_M) / G.mPerPx, cand = [];
    rest.forEach(function (r) {
      var q = nodeXY(G, nodes[r]), m = Infinity;
      lines.forEach(function (ln) {
        if (ln.length === 1) m = Math.min(m, Math.hypot(q[0] - ln[0][0], q[1] - ln[0][1]));
        for (var i = 1; i < ln.length; i++) m = Math.min(m, segDistPx(q, ln[i - 1], ln[i]));
      });
      if (m <= lim) cand.push({ k: r, d: m });
    });
    cand.sort(function (a, b) { return a.d - b.d || a.k - b.k; });
    cand.forEach(function (c) { order = cheapestInsert(leg, order, c.k, 0, end); });
    return order;
  }

  var tick = function () { return new Promise(function (r) { setTimeout(r, 0); }); };

  /**
   * 1 つのホール群のルートを引く。
   *   G     : buildGrid の結果（同じ地図・同じ重みなら使い回せる）
   *   map   : 書き出した地図 JSON
   *   stops : [{ ci, star:true|false, label }]（ci＝map.cells の添字。star＝お気に入りの★）
   *   start : { x, y }（キャンバス px）
   *   back  : true＝最後に出発地点へ戻る
   * 戻り値 Promise<{ order:[stops の添字], legs:[{to, px, m}], totalM, marks, unreachable:[stops の添字] }>
   */
  async function planRoute(G, map, stops, start, back, W, onProgress, how) {
    var src = nearestFree(G, start.x, start.y);
    if (src < 0) throw new Error('出発地点の近くに通路が見つかりません');
    var nodes = [src], unreachable = [], use = [];
    stops.forEach(function (s, i) {
      var c = map.cells[s.ci];
      var n = c ? nearestFree(G, c[0] + c[2] / 2, c[1] + c[3] / 2) : -1;
      if (n < 0) unreachable.push(i); else { nodes.push(n); use.push(i); }
    });
    var n = use.length;
    var star = [false].concat(use.map(function (i) { return stops[i].star === true; }));
    var M = [];
    for (var a = 0; a <= n; a++) {
      M.push(dijkstra(G, nodes[a], nodes));
      if (onProgress) onProgress(a + 1, n + 1 + n);
      if (a % 4 === 3) await tick();
    }
    var order = how ? orderBy(G, nodes, M, star, back, how) : starFirstOrder(M, star, back); // how が無い呼び方は前のまま（★を先）

    // 経路をつなぐ
    var eps = 0.75 * G.g, pts = [], legs = [], prev = 0, totalPx = 0;
    var seq = back ? order.concat([0]) : order;
    for (var s = 0; s < seq.length; s++) {
      var k = seq[s];
      dijkstra(G, nodes[prev], [nodes[k]]);
      var path = pathTo(G, nodes[k]) || [nodes[prev], nodes[k]];
      var flat = [];
      path.forEach(function (nd) { var p = nodeXY(G, nd); flat.push(p[0], p[1]); });
      var simp = simplifyStroke(flat, eps, 1e9);
      var len = 0;
      for (var q = 2; q < simp.length; q += 2) len += Math.hypot(simp[q] - simp[q - 2], simp[q + 1] - simp[q - 1]);
      totalPx += len;
      legs.push({ to: k === 0 ? -1 : use[k - 1], px: len, m: len * G.mPerPx });
      if (pts.length) simp = simp.slice(2);
      for (var z = 0; z < simp.length; z++) pts.push(simp[z]);
      prev = k;
      if (onProgress) onProgress(n + 1 + s + 1, n + 1 + seq.length);
      if (s % 8 === 7) await tick();
    }

    // 書き込み：線（600 点ずつ）＋番号＋出発地点
    var marks = [];
    if (pts.length >= 4) {
      for (var i0 = 0; i0 < pts.length / 2 - 1; i0 += MAX_POINTS - 1) {
        var chunk = pts.slice(i0 * 2, Math.min(pts.length, (i0 + MAX_POINTS) * 2));
        if (chunk.length >= 4) marks.push({ t: 'p', c: W.routeColor, w: W.routeWidth, d: chunk });
      }
    }
    var sw = W.labelSize;
    var sp = nodeXY(G, src);
    marks.push(labelMark('S', W.routeColor, sw, sp[0], sp[1]));
    order.forEach(function (k, idx) {
      var st = stops[use[k - 1]], c = map.cells[st.ci];
      var col = (st.star === true ? W.starColor : W.labelColor) || '#111111';
      marks.push(labelMark(String(idx + 1), col, sw, c[0] + c[2] / 2, c[1] + c[3] / 2));
    });
    return {
      order: order.map(function (k) { return use[k - 1]; }),
      legs: legs, totalM: totalPx * G.mPerPx, marks: marks, unreachable: unreachable,
      segments: segmentCount(marks),
    };
  }

  /** §27（2026-12-09）：ウェブ版で選べる回＝データの中で一番新しいコミケ 1 回（id が C＋番号で、番号が一番大きい物）。
   *  手で回を書かない＝次の回をデータに足すと、そのまま切り替わる。コミケが 1 つも無ければ null。 */
  function latestComiket(list) {
    var best = null, bn = -1;
    (list || []).forEach(function (e) {
      var m = /^C(\d+)$/.exec((e && e.id) || '');
      if (m && +m[1] > bn) { bn = +m[1]; best = e; }
    });
    return best;
  }

  /** §27（2026-12-09）：日を替えた時に開くホールのタブ（テイトさん「日付を切り替えた時今見てるホールは固定にして欲しい」）。
   *  ① 同じタブ（key）がその日にあれば、それ ② 無ければ、今のホールを 1 つでも含むタブ（タブの並びで先の物）
   *  ③ それも無ければ、その日の先頭のタブ。key はホールを | でつないだ物（例 東1|東2|東3）。 */
  function pickDayGroup(fromKey, groups) {
    groups = groups || [];
    if (!groups.length) return null;
    for (var i = 0; i < groups.length; i++) if (groups[i].key === fromKey) return groups[i].key;
    var halls = String(fromKey || '').split('|').filter(Boolean);
    for (var j = 0; j < groups.length; j++) {
      var hs = String(groups[j].key).split('|');
      for (var k = 0; k < hs.length; k++) if (halls.indexOf(hs[k]) >= 0) return groups[j].key;
    }
    return groups[0].key;
  }

  /** §27（2026-12-09）：ホールのタブの並び＝東→西→南、同じ棟の中は番号の小さい順（テイトさん「アプリ版みたいに東→西→南にして、あと各ホールは数字順に並べる」）。
   *  アプリの一覧（ListScreen の HALL_ORDER：東1→8、西1→2、南）と同じ向き。手で並べない＝タブの中で一番前に来るホールで決める。
   *  東・西・南でないホール（例 第一展示場）は後ろに、元の並びのまま。番号の無いホール（例 南）は同じ棟の番号の後ろ。新しい配列を返す。 */
  var HALL_AREAS = ['東', '西', '南'];
  function hallRank(h) {
    var m = /^(\D*?)(\d+)?$/.exec(String(h || '')) || [];
    var a = HALL_AREAS.indexOf(m[1] || '');
    return [a < 0 ? HALL_AREAS.length : a, m[2] ? +m[2] : 1e6];
  }
  function hallGroupOrder(groups) {
    var rows = (groups || []).map(function (g, i) {
      var best = null;
      String(g.key).split('|').forEach(function (h) { var r = hallRank(h); if (!best || r[0] < best[0] || (r[0] === best[0] && r[1] < best[1])) best = r; });
      return { g: g, r: best || [HALL_AREAS.length, 1e6], i: i };
    });
    rows.sort(function (a, b) { return a.r[0] - b.r[0] || (a.r[0] < HALL_AREAS.length ? a.r[1] - b.r[1] : 0) || a.i - b.i; });
    return rows.map(function (x) { return x.g; });
  }

  /** 文字の書き込みを (cx, cy) を中心に置く。 */
  function labelMark(v, c, w, cx, cy) {
    var em = textEm(v);
    var bw = w * (em + 0.6), bh = w * (1.25 + 0.24);
    return { t: 'x', c: c, w: w, d: [r1(cx - bw / 2), r1(cy - bh / 2)], v: v };
  }

  return {
    MAX_MARKS: MAX_MARKS, MAX_POINTS: MAX_POINTS, MAX_SEGMENTS: MAX_SEGMENTS, MAX_TEXT_LEN: MAX_TEXT_LEN,
    MARK_COLORS: MARK_COLORS, MARK_COLOR_NAMES: MARK_COLOR_NAMES, SCREEN_WIDTHS: SCREEN_WIDTHS, SCREEN_TEXT_SIZES: SCREEN_TEXT_SIZES,
    sanitizeMarkText: sanitizeMarkText, sanitizeMarks: sanitizeMarks, segmentCount: segmentCount,
    markTextBackground: markTextBackground, arrowHeadPoints: arrowHeadPoints, markBounds: markBounds,
    hitTestMarks: hitTestMarks, simplifyStroke: simplifyStroke, textEm: textEm,
    normalizeText: normalizeText, foldCol: foldCol, detectDay: detectDay,
    buildSpaceIndex: buildSpaceIndex, parseSpaces: parseSpaces, spaceLabel: spaceLabel,
    buildGrid: buildGrid, nearestFree: nearestFree, planRoute: planRoute, starFirstOrder: starFirstOrder, PICK_NEAR_M: PICK_NEAR_M, labelMark: labelMark, latestComiket: latestComiket, pickDayGroup: pickDayGroup, hallGroupOrder: hallGroupOrder,
  };
});
