// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/tour.ts sha1=e9ae46bf9746dd698a332ae5a792adc7e09bdfc6
/** route/tour.ts — 回る順番（Rev1012・Claude 案）
 *
 *  ・13 か所まで＝厳密（Held-Karp）。14 か所から＝近い順 → 2-opt → or-opt（設計書 §8-D）。
 *  ・始点＝決めた点（今いる所）か、決めない（いちばん短くなる所から）。終点は決めない。
 *  ・M は対称な長さの表（m）。届かない組（Infinity）は大きな値として扱う。
 */
                                         

const BIG = 1e9;
const d = (M        , a        , b        ) => { const v = M[a][b]; return Number.isFinite(v) ? v : BIG; };

/** 並びの歩く長さ（m）。start があれば start → 先頭も足す。 */
export function orderLength(M        , order          , start         )         {
  let s = 0;
  if (start !== undefined && order.length) s += d(M, start, order[0]);
  for (let i = 1; i < order.length; i++) s += d(M, order[i - 1], order[i]);
  return s;
}

export const EXACT_MAX = 13;

function heldKarp(M        , nodes          , start         )           {
  const n = nodes.length;
  const FULL = (1 << n) - 1;
  const dp = new Float64Array((1 << n) * n).fill(Infinity);
  const par = new Int8Array((1 << n) * n).fill(-1);
  for (let j = 0; j < n; j++) dp[(1 << j) * n + j] = start === undefined ? 0 : d(M, start, nodes[j]);
  for (let mask = 1; mask <= FULL; mask++) {
    for (let j = 0; j < n; j++) {
      if (!(mask & (1 << j))) continue;
      const cur = dp[mask * n + j];
      if (cur === Infinity) continue;
      for (let k = 0; k < n; k++) {
        if (mask & (1 << k)) continue;
        const nm = mask | (1 << k), v = cur + d(M, nodes[j], nodes[k]);
        if (v < dp[nm * n + k]) { dp[nm * n + k] = v; par[nm * n + k] = j; }
      }
    }
  }
  let bj = 0;
  for (let j = 1; j < n; j++) if (dp[FULL * n + j] < dp[FULL * n + bj]) bj = j;
  const out           = [];
  for (let mask = FULL, j = bj; j >= 0;) { out.unshift(nodes[j]); const p = par[mask * n + j]; mask ^= 1 << j; j = p; }
  return out;
}

function nearestNeighbor(M        , nodes          , start         )           {
  const left = new Set(nodes);
  const out           = [];
  let cur = start;
  if (cur === undefined) {
    // 決めない始点＝いちばん端の点（ほかとの長さの合計が最大）から
    let best = nodes[0], bs = -1;
    for (const a of nodes) { let s = 0; for (const b of nodes) s += d(M, a, b); if (s > bs) { bs = s; best = a; } }
    cur = best; out.push(best); left.delete(best);
  }
  while (left.size) {
    let nx = -1, nd = Infinity;
    for (const b of left) { const v = d(M, cur, b); if (v < nd) { nd = v; nx = b; } }
    out.push(nx); left.delete(nx); cur = nx;
  }
  return out;
}

/** 2-opt と or-opt（1〜3 か所の塊を別の位置へ・向きも）で、よくならなくなるまで直す。 */
function improve(M        , p          , start         )           {
  const n = p.length;
  const fixedFirst = start !== undefined;
  const at = (i        ) => (i < 0 ? start : i >= n ? undefined : p[i]);
  const dd = (a                    , b                    ) => (a === undefined || b === undefined ? 0 : d(M, a, b));
  let better = true, guard = 0;
  while (better && guard++ < 200) {
    better = false;
    // 2-opt: p[i..j] を逆に
    for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
      const prev = i === 0 ? (fixedFirst ? start : undefined) : p[i - 1], next = at(j + 1);
      const delta = dd(prev, p[j]) + dd(p[i], next) - dd(prev, p[i]) - dd(p[j], next);
      if (delta < -1e-7) { reverse(p, i, j); better = true; }
    }
    // or-opt
    for (let len = 1; len <= 3; len++) for (let i = 0; i + len <= n; i++) {
      const seg = p.slice(i, i + len);
      const prev = i === 0 ? (fixedFirst ? start : undefined) : p[i - 1], next = at(i + len);
      const removeGain = dd(prev, seg[0]) + dd(seg[len - 1], next) - dd(prev, next);
      const rest = p.slice(0, i).concat(p.slice(i + len));
      let bestDelta = -1e-7, bestPos = -1, bestRev = false;
      for (let k = 0; k <= rest.length; k++) {
        if (k === i) continue;
        const a = k === 0 ? (fixedFirst ? start : undefined) : rest[k - 1], b = k < rest.length ? rest[k] : undefined;
        for (const rev of [false, true]) {
          const f = rev ? seg[len - 1] : seg[0], l = rev ? seg[0] : seg[len - 1];
          const add = dd(a, f) + dd(l, b) - dd(a, b);
          const delta = add - removeGain;
          if (delta < bestDelta) { bestDelta = delta; bestPos = k; bestRev = rev; }
        }
      }
      if (bestPos >= 0) {
        const s2 = bestRev ? seg.slice().reverse() : seg;
        const np = rest.slice(0, bestPos).concat(s2, rest.slice(bestPos));
        for (let q = 0; q < n; q++) p[q] = np[q];
        better = true;
      }
    }
  }
  return p;
}
function reverse(p          , i        , j        ) { while (i < j) { [p[i], p[j]] = [p[j], p[i]]; i++; j--; } }

/** nodes を回る最短の順番（始点 start は nodes に含めない）。 */
export function solveOrder(M        , nodes          , start         )           {
  if (nodes.length <= 1) return nodes.slice();
  if (nodes.length <= EXACT_MAX) return heldKarp(M, nodes, start);
  return improve(M, nearestNeighbor(M, nodes, start), start);
}

/** 並びのいちばん安い位置へ x を差し込む（厳選の差し込み）。 */
export function cheapestInsert(M        , order          , x        , start         )           {
  let bestK = order.length, best = Infinity;
  for (let k = 0; k <= order.length; k++) {
    const a = k === 0 ? start : order[k - 1], b = k < order.length ? order[k] : undefined;
    const add = (a === undefined ? 0 : d(M, a, x)) + (b === undefined ? 0 : d(M, x, b)) - (a !== undefined && b !== undefined ? d(M, a, b) : 0);
    if (add < best) { best = add; bestK = k; }
  }
  return order.slice(0, bestK).concat([x], order.slice(bestK));
}
