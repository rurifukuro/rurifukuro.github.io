// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/components/hallMap/routeRetraceOffset.ts sha1=c7149632c52e7d8e55f8059096b808f46fc45aae
/**
 * 2026-12-16（テイトさん「ルートの件は今の3倍離すようにして、これはモック不要でこの指示で修正して」）:
 * 巡回ルートの線が同じ通路を往復する所（2 回目以降に同じ所を通る区間）を、進む向きの右へずらして描く。
 *   「今」＝開発9 のモックの「ずらした案」（2 回目 3px・3 回目 6px）。その 3 倍＝1 段 RETRACE_STEP_CANVAS_PX（細い線の 4.5 倍＝9px）。
 *
 * 規則（Claude 案・開発9 の試作 offset.mjs をそのまま移した）:
 *   - 線分（歩く順）を鎖にまとめ、直線の区間（run）へ間引く（階・種類の変わり目と U ターンの点は必ず残す）。
 *   - 前に通った区間と重なる区間（同じ階・向きの差 8° 以内・中心の離れ 1px 以内・重なり 3px 以上）だけ、
 *     その区間の進む向きの右へ 1 段・2 段…ずらす（前の線から半段以上空く一番小さい段）。1 回目の区間は今の線のまま。
 *   - 角はずらした線どうしの交点で結ぶ（外側の角で交点が遠すぎる時だけ面取り）。U ターンは短い横棒で結ぶ。
 *     段が変わる所は短い斜めで移る。新しい道は作らない（線は元の区間の横にずれるだけ）。
 *   - 机・壁に当たる所（obstacles）は、その区間の束（重なる区間どうし）だけ、通路に収まる幅まで 0.5px ずつ抑える。
 *     線の太さ（RETRACE_MIN_STEP_CANVAS_PX）より狭くしかずらせない所は、ずらさない（太い 1 本に見えるだけ＝元のまま重ねる）。
 *       当たり＝ずらした線の点が、机のマスから CLEAR（元の線がもっと近い時は元の近さ）より近い・館の外へ出る・館の縁へ寄りすぎる。
 *       行き先の机・線の端が乗る机は数えない（元から線が入る机）。館の外の帯（シャッターの外）の線は館の縁を数えない。
 * 線を描く所（RouteOverlayLayer）は、ここで作った線分をそのまま描き、矢印もその線の上に置く（routeArrows は変えない）。
 * 数は scripts/check-route-retrace-offset.mjs が数える。
 */
                                                    
import { CELL_W } from './constants.js';
import { routeDrawSizes } from './routeScreenSize.js';

/** 1 段の幅（キャンバス px）＝細い線（1 倍）の 4.5 倍＝9px（開発9 のモックの 1.5 倍の 3 倍）。倍率を変えても px のまま（線の太さだけが変わる）。 */
export const RETRACE_STEP_CANVAS_PX = 4.5 * routeDrawSizes(CELL_W, 1).thin;
/** ずらす向き（+1＝進む向きの右・モックと同じ）。 */
export const RETRACE_SIDE = 1;
/** 机のマスから線の中心まで空ける長さ（キャンバス px）＝机よけ（routeDeskClear.DESK_CLEAR_CANVAS_PX）と同じ。 */
export const RETRACE_DESK_CLEAR_PX = 4;
/** 館の縁から線の中心まで空ける長さ（キャンバス px）。 */
export const RETRACE_HALL_CLEAR_PX = 2;
/** これより狭くしかずらせない区間はずらさない（キャンバス px）＝細い線の太さ。 */
export const RETRACE_MIN_STEP_CANVAS_PX = routeDrawSizes(CELL_W, 1).thin;
/** 抑える時の 1 回の幅（キャンバス px）。 */
const CLAMP_STEP = 0.5;
const CLAMP_ITER = 80;

const TOL = 1.0;
const MIN_OV = 3;
const PAR_COS = Math.cos((8 * Math.PI) / 180);
const STRAIGHT_COS = Math.cos((10 * Math.PI) / 180);
const RDP_TOL = 0.35;

/** 線分（キャンバス px）。tag＝描く束（回った所・全体・館の外の帯など）。gate＝館の外の帯の線（館の縁を数えない）。 */
                                                                                                                          
/** 当たりを数える物（キャンバス px）。rects＝机のマス・halls＝館の外周・exempt＝行き先の机などの点（その点が入る机は数えない）。 */
                                                                                                                          
/** 抑えた区間（報告と検査用）。want＝ずらしたかった幅・got＝描いた幅（0＝重ねたまま）。 */
                                                                                                 

                                                                   
                                                                    
                             
                                                               
                                            
                        
              
                
              
               
 
                                                                                                                               

function chainsOf(segs              , eps = 1e-6)          {
  const out          = [];
  let cur               = null;
  for (const s of segs) {
    const l = cur ? cur.p[cur.p.length - 1] : null;
    if (cur && l && Math.abs(l[0] - s.x1) <= eps && Math.abs(l[1] - s.y1) <= eps) {
      cur.p.push([s.x2, s.y2]); cur.f.push(s.floor); cur.t.push(s.tag); cur.g.push(!!s.gate);
    } else {
      cur = { p: [[s.x1, s.y1], [s.x2, s.y2]], f: [s.floor], t: [s.tag], g: [!!s.gate] };
      out.push(cur);
    }
  }
  return out;
}

function rdp(pts      , tol        )           {
  if (pts.length <= 2) return pts.map((_, i) => i);
  const keep = new Array         (pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const st                     = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop() ;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const L = Math.hypot(bx - ax, by - ay);
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = L > 1e-9 ? Math.abs((pts[i][0] - ax) * (by - ay) - (pts[i][1] - ay) * (bx - ax)) / L : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = true; st.push([a, bi], [bi, b]); }
  }
  return keep.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
}

/** 鎖を直線の区間へ（階・種類の変わり目と U ターンの点は必ず残す）。 */
function simplify(ch       )         {
  const cut = [0];
  for (let i = 1; i < ch.p.length - 1; i++) {
    const a = ch.p[i - 1], b = ch.p[i], c = ch.p[i + 1];
    const u1     = [b[0] - a[0], b[1] - a[1]], u2     = [c[0] - b[0], c[1] - b[1]];
    const back = u1[0] * u2[0] + u1[1] * u2[1] < 0
      && Math.abs(u1[0] * u2[1] - u1[1] * u2[0]) < 0.5 * Math.hypot(u1[0], u1[1]) * Math.hypot(u2[0], u2[1]);
    if (ch.f[i - 1] !== ch.f[i] || ch.t[i - 1] !== ch.t[i] || back) cut.push(i);
  }
  cut.push(ch.p.length - 1);
  const V       = [ch.p[0]], F           = [], T           = [], G            = [];
  for (let k = 0; k + 1 < cut.length; k++) {
    const sub = ch.p.slice(cut[k], cut[k + 1] + 1);
    const idx = rdp(sub, RDP_TOL);
    for (let j = 1; j < idx.length; j++) { V.push(sub[idx[j]]); F.push(ch.f[cut[k]]); T.push(ch.t[cut[k]]); G.push(ch.g[cut[k]]); }
  }
  return { V, F, T, G };
}

function runsOf(chains          )               {
  const runs               = [];
  chains.forEach((c, ci) => {
    for (let i = 0; i + 1 < c.V.length; i++) {
      const a = c.V[i], b = c.V[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-9) continue;
      const u     = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      runs.push({ ci, i, a, b, L, u, n: [-u[1], u[0]], floor: c.F[i], tag: c.T[i], gate: c.G[i], off: 0, pos: 0, lane: 0 });
    }
  });
  return runs;
}

/** E が R と同じ所を通る長さ（R の上の [t0,t1]）と、R から見た E の横の位置（lo,hi）。同じ所でなければ null。 */
function overlapOn(R            , E            )                                                            {
  const pa = (p    )     => [(p[0] - R.a[0]) * R.u[0] + (p[1] - R.a[1]) * R.u[1], (p[0] - R.a[0]) * R.n[0] + (p[1] - R.a[1]) * R.n[1]];
  let A = pa(E.a), B = pa(E.b);
  if (A[0] > B[0]) [A, B] = [B, A];
  let t0 = Math.max(0, A[0]), t1 = Math.min(R.L, B[0]);
  if (t1 - t0 < MIN_OV) return null;
  // R の長さの中で、E が R の中心から TOL 以内にいる所だけを「同じ所を通る」とみなす
  const nAt = (t        ) => A[1] + (B[1] - A[1]) * ((t - A[0]) / (B[0] - A[0] || 1));
  const slope = (B[1] - A[1]) / (B[0] - A[0] || 1);
  if (Math.abs(slope) > 1e-9) {
    const ta = A[0] + (-TOL - A[1]) / slope, tb = A[0] + (TOL - A[1]) / slope;
    t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
  } else if (Math.abs(A[1]) > TOL) return null;
  if (t1 - t0 < MIN_OV) return null;
  const n0 = nAt(t0), n1 = nAt(t1);
  return { t0, t1, lo: Math.min(n0, n1), hi: Math.max(n0, n1) };
}

/** 段を決める（前に通った区間と重なる所だけ）。戻り値＝重なった区間の組（束にまとめる）。 */
function assignLanes(runs              , d        , side        , skipRun                                        )                     {
  const pairs                     = [];
  for (let r = 0; r < runs.length; r++) {
    const R = runs[r];
    const occ                     = [];
    for (let e = 0; e < r; e++) {
      const E = runs[e];
      if (E.floor !== R.floor) continue;
      if (Math.abs(R.u[0] * E.u[0] + R.u[1] * E.u[1]) < PAR_COS) continue;
      const o = overlapOn(R, E);
      if (!o) continue;
      const sn = Math.sign(R.n[0] * E.n[0] + R.n[1] * E.n[1]);
      occ.push([o.lo + E.off * sn, o.hi + E.off * sn]);
      pairs.push([r, e]);
    }
    if (!occ.length || (skipRun && skipRun(R, r))) continue;
    for (let k = 0; k < 20; k++) {
      const pos = k * d * side;
      if (occ.every(([lo, hi]) => (pos < lo ? lo - pos : pos > hi ? pos - hi : 0) >= 0.5 * d)) { R.off = pos; R.lane = k; break; }
    }
  }
  for (const R of runs) R.pos = R.off;
  return pairs;
}

/** ずらした線を組む（区間の off をそのまま使う）。 */
function build(runs              , chains          , owners         , noJoin = false)           {
  const byChain = new Map                      ();
  for (const R of runs) {
    const l = byChain.get(R.ci);
    if (l) l.push(R); else byChain.set(R.ci, [R]);
  }
  const ends                                                = [];
  for (const [ci, rs] of byChain) {
    const pts       = [], fl               = [];
    const add = (p    , R            ) => { pts.push(p); if (pts.length > 1) fl.push(R); };
    const sh = (R            , p    )     => [p[0] + R.n[0] * R.off, p[1] + R.n[1] * R.off];
    pts.push(sh(rs[0], rs[0].a));
    for (let k = 1; k < rs.length; k++) {
      const P = rs[k - 1], Q = rs[k], v = Q.a;
      const c = P.u[0] * Q.u[0] + P.u[1] * Q.u[1], cr = P.u[0] * Q.u[1] - P.u[1] * Q.u[0];
      if (P.off === 0 && Q.off === 0) { add(v, P); continue; }
      if (c > STRAIGHT_COS) {
        if (Math.abs(P.off - Q.off) < 1e-9 && Math.abs(cr) < 1e-3) { add(sh(Q, v), P); continue; }
        if (Math.abs(P.off - Q.off) >= 1e-9) {
          // 段が変わる所＝短い斜めで移る
          const h = Math.abs(P.off - Q.off), pv = sh(P, v), qv = sh(Q, v);
          add([pv[0] - P.u[0] * h, pv[1] - P.u[1] * h], P);
          add([qv[0] + Q.u[0] * h, qv[1] + Q.u[1] * h], Q);
          continue;
        }
      }
      // U ターン＝短い横棒
      if (c < -STRAIGHT_COS) { add(sh(P, v), P); add(sh(Q, v), Q); continue; }
      // 角＝ずらした線どうしの交点
      const p0 = sh(P, v), q0 = sh(Q, v);
      const den = P.u[0] * Q.u[1] - P.u[1] * Q.u[0];
      const s = ((q0[0] - p0[0]) * Q.u[1] - (q0[1] - p0[1]) * Q.u[0]) / den;
      const X     = [p0[0] + P.u[0] * s, p0[1] + P.u[1] * s];
      const lim = 2.5 * Math.max(Math.abs(P.off), Math.abs(Q.off)) + 0.5;
      // 内側の角（s<=0）は必ず交点で切る（面取りすると線が×に交わる）。外側の角は交点が遠すぎる時だけ面取り。
      if (s <= 0 || Math.hypot(X[0] - v[0], X[1] - v[1]) <= lim) add(X, P);
      else { add(p0, P); add(q0, Q); }
    }
    const last = rs[rs.length - 1];
    add(sh(last, last.b), last);
    // ずらした線が短い区間で向きが逆になった所（内側の角で線が折り返す所）は、前後の線の交点へまとめる
    for (let guard = 0; guard < 50; guard++) {
      let hit = -1;
      for (let i = 1; i + 2 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], R = fl[i];
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
        if (L > 1e-6 && dx * R.u[0] + dy * R.u[1] < -0.5 * L) { hit = i; break; }
      }
      if (hit < 0) break;
      const p0 = pts[hit - 1], p1 = pts[hit], q0 = pts[hit + 1], q1 = pts[hit + 2];
      const u     = [p1[0] - p0[0], p1[1] - p0[1]], w     = [q1[0] - q0[0], q1[1] - q0[1]];
      const den = u[0] * w[1] - u[1] * w[0];
      if (Math.abs(den) < 1e-9) { pts.splice(hit, 2, [(p1[0] + q0[0]) / 2, (p1[1] + q0[1]) / 2]); fl.splice(hit, 1); continue; }
      const s2 = ((q0[0] - p0[0]) * w[1] - (q0[1] - p0[1]) * w[0]) / den;
      pts.splice(hit, 2, [p0[0] + u[0] * s2, p0[1] + u[1] * s2]);
      fl.splice(hit, 1);
    }
    ends.push({ ci, pts, fl });
  }
  // 鎖どうしの継ぎ目（元で端が重なっていた所）は、点を動かさず短い線で先の鎖の端とつなぐ
  // （点を動かすと、同じ所を通る 2 本目の鎖が斜めにゆがむため）。つなぐ線はその鎖の線の直前・直後に置く（歩く順のまま）。
  const orig = chains.map((c) => [c.V[0], c.V[c.V.length - 1]]);
  const joinAt = (x        , ex        )                => {
    if (noJoin) return null;
    const X = ends[x], ix = ex ? X.pts.length - 1 : 0;
    let best                                                                    = null;
    for (let y = 0; y <= x; y++) {
      const Y = ends[y];
      for (const [ey, iy] of [[0, 0], [1, Y.pts.length - 1]]         ) {
        if (y === x && ey >= ex) continue; // 同じ鎖は終わりの端→始めの端だけ
        const p = orig[X.ci][ex], q = orig[Y.ci][ey];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) continue;
        const A = X.pts[ix], B = Y.pts[iy], g = Math.hypot(A[0] - B[0], A[1] - B[1]);
        if (!best || g < best.g) best = { A, B, g, R: X.fl[ex ? X.fl.length - 1 : 0], RY: Y.fl[ey ? Y.fl.length - 1 : 0] };
      }
    }
    if (!best || best.g <= 1e-6) return null;
    // 向きは先の鎖の端 → この鎖の端（試作と同じ・全ルートの数はこの向きで数えた）
    const j         = { x1: best.B[0], y1: best.B[1], x2: best.A[0], y2: best.A[1], floor: best.R.floor, tag: best.R.tag, gate: best.R.gate, join: true };
    if (owners) j.JR = [best.R, best.RY];
    return j;
  };
  const out           = [];
  ends.forEach((E, x) => {
    const j0 = joinAt(x, 0);
    if (j0) out.push(j0);
    for (let i = 0; i + 1 < E.pts.length; i++) {
      const a = E.pts[i], b = E.pts[i + 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
      const R = E.fl[i];
      const g         = { x1: a[0], y1: a[1], x2: b[0], y2: b[1], floor: R.floor, tag: R.tag, gate: R.gate };
      if (owners) g.R = R;
      out.push(g);
    }
    const j1 = joinAt(x, 1);
    if (j1) out.push(j1);
  });
  return out;
}

// ---- 通路に収まる幅まで抑える ----
function pip(x        , y        , ring      )          {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
                                                           
/**
 * 館の外周の索引（速さのため・答えは pip と、館の縁までの一番近い辺の長さ（全部の辺を見た時）と同じ）。
 *   内外＝外接の箱の外なら外・箱の中だけ pip。縁までの長さ＝縁から EDGE_CAP 以内に来うる辺だけを升目から引き、EDGE_CAP で頭打ち
 *   （使う所は「EDGE_CAP より近いか」しか見ない＝RETRACE_HALL_CLEAR_PX 以下の値と比べるだけ）。
 */
const EDGE_CAP = RETRACE_HALL_CLEAR_PX;
const gkey = (a        , b        ) => (a + 4096) * 8192 + (b + 4096);
class HallIndex {
                   B = 16;
                   box        ;
                   g                         ;
           rings        ;
  constructor(rings        ) {
    this.rings = rings;
    this.box = rings.map((ring) => ({
      l: Math.min(...ring.map((p) => p[0])), t: Math.min(...ring.map((p) => p[1])),
      r: Math.max(...ring.map((p) => p[0])), b: Math.max(...ring.map((p) => p[1])),
    }));
    this.g = rings.map((ring) => {
      const m = new Map                  ();
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j], [bx, by] = ring[i];
        for (let a = Math.floor((Math.min(ax, bx) - EDGE_CAP) / this.B); a <= Math.floor((Math.max(ax, bx) + EDGE_CAP) / this.B); a++) {
          for (let b = Math.floor((Math.min(ay, by) - EDGE_CAP) / this.B); b <= Math.floor((Math.max(ay, by) + EDGE_CAP) / this.B); b++) {
            const k = gkey(a, b);
            const l = m.get(k);
            if (l) l.push(i); else m.set(k, [i]);
          }
        }
      }
      return m;
    });
  }
  inside(h        , x        , y        )          {
    const r = this.box[h];
    if (x < r.l || x > r.r || y < r.t || y > r.b) return false;
    return pip(x, y, this.rings[h]);
  }
  /** min(EDGE_CAP, 館 h の縁までの長さ)。縁から EDGE_CAP 以内の辺は必ずその点の升目に入っている。 */
  capDist(h        , x        , y        )         {
    const ring = this.rings[h];
    let m = EDGE_CAP;
    for (const i of this.g[h].get(gkey(Math.floor(x / this.B), Math.floor(y / this.B))) ?? []) {
      const j = i === 0 ? ring.length - 1 : i - 1;
      const [ax, ay] = ring[j], [bx, by] = ring[i];
      const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = L2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2)) : 0;
      m = Math.min(m, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
    return m;
  }
}
const ptRect = (x        , y        , r      ) => Math.hypot(Math.max(r.l - x, 0, x - r.r), Math.max(r.t - y, 0, y - r.b));
function segRect(a    , b    , r      )         {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L));
  let m = Infinity;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    m = Math.min(m, ptRect(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r));
    if (m === 0) break;
  }
  return m;
}

function clampToAisles(runs              , chains          , pairs                    , d        , ob                  , exemptExtra      , noJoin         , strict = false)                                              {
  const { rects } = ob;
  const HI = new HallIndex(ob.halls);
  const H = ob.halls.map((_, h) => h);
  const exempt = [...ob.exempt, ...exemptExtra];
  // 行き先の机・線の端が乗る机は数えない
  const ex = new Set        ();
  rects.forEach((r, i) => { if (exempt.some((p) => p[0] >= r.l - 0.5 && p[0] <= r.r + 0.5 && p[1] >= r.t - 0.5 && p[1] <= r.b + 0.5)) ex.add(i); });
  const cs = 40, G = new Map                  ();
  const C = RETRACE_DESK_CLEAR_PX;
  rects.forEach((r, i) => {
    if (ex.has(i)) return;
    for (let a = Math.floor((r.l - C) / cs); a <= Math.floor((r.r + C) / cs); a++) {
      for (let b = Math.floor((r.t - C) / cs); b <= Math.floor((r.b + C) / cs); b++) {
        const k = gkey(a, b);
        const l = G.get(k);
        if (l) l.push(i); else G.set(k, [i]);
      }
    }
  });
  // 束（重なる区間どうし）＝同じ幅で抑える
  const par = runs.map((_, i) => i);
  const find = (i        )         => (par[i] === i ? i : (par[i] = find(par[i])));
  for (const [a, b] of pairs) par[find(a)] = find(b);
  const idx = new Map                    ();
  runs.forEach((R, i) => idx.set(R, i));
  const step = new Map                ();
  runs.forEach((R, i) => { if (R.pos !== 0) step.set(find(i), d); });
  const need = new Map                                 ();
  const needOf = (R            , ri        ) => {
    let m = need.get(R);
    if (!m) need.set(R, (m = new Map()));
    let v = m.get(ri);
    if (v === undefined) { v = Math.min(C, segRect(R.a, R.b, rects[ri])) - 0.25; m.set(ri, v); }
    return v;
  };
  const hallNeed = new Map                           ();
  const hallNeedOf = (R            )                => {
    const hit = hallNeed.get(R);
    if (hit !== undefined) return hit;
    let m = Infinity;
    const n = Math.max(1, Math.ceil(R.L));
    for (let k = 0; k <= n; k++) {
      const x = R.a[0] + ((R.b[0] - R.a[0]) * k) / n, y = R.a[1] + ((R.b[1] - R.a[1]) * k) / n;
      const ins = H.filter((h) => HI.inside(h, x, y));
      m = Math.min(m, ins.length ? Math.min(...ins.map((h) => HI.capDist(h, x, y))) : -1);
    }
    // 元の線が館の外へ出る区間は館の縁を数えない（m は EDGE_CAP＝RETRACE_HALL_CLEAR_PX で頭打ち＝下の min と同じ）
    const v = m < 0 ? null : Math.min(RETRACE_HALL_CLEAR_PX, m) - 0.25;
    hallNeed.set(R, v);
    return v;
  };
  /** 1 本の線分が当たるか（区間と線分の形だけで決まる＝反復のあいだ同じ形の線分は覚えた答えを使う）。 */
  const hitMemo = new Map                 ();
  const hits = (g        , R            , ri0        )          => {
    const key = `${ri0}|${g.x1}|${g.y1}|${g.x2}|${g.y2}`;
    const hit = hitMemo.get(key);
    if (hit !== undefined) return hit;
    let out = false;
    const L = Math.hypot(g.x2 - g.x1, g.y2 - g.y1), n = Math.max(1, Math.ceil(L));
    for (let k = 0; k <= n && !out; k++) {
      const x = g.x1 + ((g.x2 - g.x1) * k) / n, y = g.y1 + ((g.y2 - g.y1) * k) / n;
      for (const ri of G.get(gkey(Math.floor(x / cs), Math.floor(y / cs))) ?? []) {
        if (ptRect(x, y, rects[ri]) < needOf(R, ri)) { out = true; break; }
      }
      if (out || R.gate) continue;
      const hn = hallNeedOf(R);
      if (hn == null) continue;
      // 入っている館のうち一番内側の縁までの長さ（EDGE_CAP で頭打ち・hn は EDGE_CAP より小さい＝比べた答えは頭打ち無しと同じ）
      let best = -1;
      for (const h of H) if (HI.inside(h, x, y)) best = Math.max(best, HI.capDist(h, x, y));
      if (best < hn) out = true;
    }
    hitMemo.set(key, out);
    return out;
  };
  const sc = strict ? strictChecks(runs, HI, H, d) : null;
  let segs           = [];
  for (let it = 0; it < CLAMP_ITER; it++) {
    runs.forEach((R, i) => { R.off = R.pos === 0 ? 0 : (R.pos / d) * (step.get(find(i)) ?? d); });
    segs = build(runs, chains, true, noJoin);
    const bad = new Set        ();
    for (const g of segs) {
      const R = g.R;
      if (!R || R.pos === 0) continue;
      const ri0 = idx.get(R) ;
      const root = find(ri0);
      if (bad.has(root)) continue;
      if (hits(g, R, ri0) || (sc && sc.outside(g))) bad.add(root);
    }
    if (sc) {
      const own = (g        ) => (g.R ? [g.R] : g.JR ?? []).filter((R) => R.pos !== 0);
      for (const g of segs) if (!g.R && own(g).length && sc.outside(g)) for (const R of own(g)) bad.add(find(idx.get(R) ));
      for (const [g, h] of sc.newCrossings(segs, (x) => own(x).length > 0)) for (const R of [...own(g), ...own(h)]) bad.add(find(idx.get(R) ));
    }
    if (!bad.size) break;
    // 線の太さより狭くしかずらせない所はずらさない（元の重なりに戻す）
    for (const root of bad) {
      const v = (step.get(root) ?? d) - CLAMP_STEP;
      step.set(root, v < RETRACE_MIN_STEP_CANVAS_PX ? 0 : v);
    }
  }
  const clamped                 = [];
  runs.forEach((R, i) => {
    const s = step.get(find(i)) ?? d;
    if (R.pos !== 0 && s < d) clamped.push({ a: R.a, b: R.b, L: R.L, want: R.pos, got: R.off, tag: R.tag });
  });
  return { segs, clamped };
}

/**
 * 2026-12-16（開発16 の続き・Claude 案）: m で描く図（ホールの実寸マップ・区間の小さい図）だけの当たり（strict）。
 *   この 2 つの図は 1 m が 1〜2px と小さく、9px（1 段）より短い折れ（机の角を回る短い横棒など）が多い。そこをずらすと、
 *   短い区間の向きが逆になって前後がまとめられ、長い斜めの線ができる＝ほかの線と新しく交わる・館の外へ出ることがある。
 *   その束は配置図の机・壁と同じく「当たり」として幅を抑える（線の太さより狭くしかずらせなければ、ずらさない）。
 *     新しい交差＝ずらした線どうしが、つながらない所で交わり、そこから d 以内に元の線の交点が無い。
 *     館の外＝ずらした線の点が、どの館にも入らず縁からも EDGE_CAP より遠く、そこから d 以内に元の線の館の外の点が無い。
 */
function strictChecks(runs              , HI           , H          , d        ) {
  const cs = 24;
  const add = (m                   , p    ) => { const k = gkey(Math.floor(p[0] / cs), Math.floor(p[1] / cs)); const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); };
  const nearIn = (m                   , x        , y        , r        ) => {
    for (let a = Math.floor((x - r) / cs); a <= Math.floor((x + r) / cs); a++) for (let b = Math.floor((y - r) / cs); b <= Math.floor((y + r) / cs); b++) {
      for (const q of m.get(gkey(a, b)) ?? []) if (Math.hypot(q[0] - x, q[1] - y) <= r) return true;
    }
    return false;
  };
  const outAt = (x        , y        ) => !H.some((h) => HI.inside(h, x, y) || HI.capDist(h, x, y) < EDGE_CAP);
  const origOut = new Map              ();
  for (const R of runs) {
    const n = Math.max(1, Math.ceil(R.L));
    for (let k = 0; k <= n; k++) { const x = R.a[0] + ((R.b[0] - R.a[0]) * k) / n, y = R.a[1] + ((R.b[1] - R.a[1]) * k) / n; if (outAt(x, y)) add(origOut, [x, y]); }
  }
  const crossOf = (A                                                    , B                                                    )            => {
    for (const p of [[A.x1, A.y1], [A.x2, A.y2]]) for (const q of [[B.x1, B.y1], [B.x2, B.y2]]) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) return null;
    const d1x = A.x2 - A.x1, d1y = A.y2 - A.y1, d2x = B.x2 - B.x1, d2y = B.y2 - B.y1, den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((B.x1 - A.x1) * d2y - (B.y1 - A.y1) * d2x) / den, u = ((B.x1 - A.x1) * d1y - (B.y1 - A.y1) * d1x) / den;
    return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [A.x1 + d1x * t, A.y1 + d1y * t] : null;
  };
  const origX = new Map              ();
  const os = runs.map((R) => ({ x1: R.a[0], y1: R.a[1], x2: R.b[0], y2: R.b[1], floor: R.floor }));
  for (let i = 0; i < os.length; i++) for (let j = i + 1; j < os.length; j++) {
    if (os[i].floor !== os[j].floor) continue;
    const X = crossOf(os[i], os[j]);
    if (X) add(origX, X);
  }
  const outMemo = new Map                 ();
  return {
    outside(g        )          {
      const key = `${g.x1}|${g.y1}|${g.x2}|${g.y2}`;
      const hit = outMemo.get(key);
      if (hit !== undefined) return hit;
      const L = Math.hypot(g.x2 - g.x1, g.y2 - g.y1), n = Math.max(1, Math.ceil(L));
      let out = false;
      for (let k = 0; k <= n && !out; k++) {
        const x = g.x1 + ((g.x2 - g.x1) * k) / n, y = g.y1 + ((g.y2 - g.y1) * k) / n;
        if (outAt(x, y) && !nearIn(origOut, x, y, d)) out = true;
      }
      outMemo.set(key, out);
      return out;
    },
    newCrossings(segs          , moved                        )                     {
      const out                     = [];
      const mv = segs.map(moved);
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
        const A = segs[i], B = segs[j];
        if (A.floor !== B.floor || (!mv[i] && !mv[j])) continue;
        if (Math.max(A.x1, A.x2) < Math.min(B.x1, B.x2) || Math.max(B.x1, B.x2) < Math.min(A.x1, A.x2)
          || Math.max(A.y1, A.y2) < Math.min(B.y1, B.y2) || Math.max(B.y1, B.y2) < Math.min(A.y1, A.y2)) continue;
        const X = crossOf(A, B);
        if (X && !nearIn(origX, X[0], X[1], d)) out.push([A, B]);
      }
      return out;
    },
  };
}

const strip = (g        )             => ({ x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, floor: g.floor, tag: g.tag, gate: g.gate });

function chainEnds(segs              )       {
  const o       = [];
  let last            = null;
  for (const g of segs) {
    if (!last || Math.hypot(last[0] - g.x1, last[1] - g.y1) > 1e-6) { if (last) o.push(last); o.push([g.x1, g.y1]); }
    last = [g.x2, g.y2];
  }
  if (last) o.push(last);
  return o;
}

                                                                                                  

/**
 * 線分（歩く順・キャンバス px）を、往復する所だけずらした線分にする。
 * opt.d＝1 段の幅（既定 RETRACE_STEP_CANVAS_PX）・opt.side（+1 右／-1 左）・opt.obstacles＝当たりを数える物（無ければ抑えない）。
 * opt.skipRun・opt.noJoin は検査（わざと壊す）用。
 */
export function offsetRetraces(segs              , opt   
                                                                 
                                                                        
                                                                          
                                               
  = {})                {
  const d = opt.d ?? RETRACE_STEP_CANVAS_PX, side = opt.side ?? RETRACE_SIDE;
  if (!segs.length) return { segs: [], runs: [], clamped: [] };
  const chains = chainsOf(segs).map(simplify);
  const runs = runsOf(chains);
  const pairs = assignLanes(runs, d, side, opt.skipRun);
  if (!runs.some((R) => R.pos !== 0)) return { segs: segs.map((s) => ({ ...s })), runs, clamped: [] };
  if (!opt.obstacles) return { segs: build(runs, chains, false, !!opt.noJoin).map(strip), runs, clamped: [] };
  const cl = clampToAisles(runs, chains, pairs, d, opt.obstacles, chainEnds(segs), !!opt.noJoin, !!opt.strict);
  return { segs: cl.segs.map(strip), runs, clamped: cl.clamped };
}

/**
 * 選んだ 1 区間（太い線）を、下の細い線（walk＝offsetRetraces の結果）と同じ幅でずらす＝太い線が細い線の真上に載る。
 * 細い線に同じ所（同じ階・同じ向き・横の離れ 1px 以内）が無い区間は、選んだ区間だけで往復を数えてずらす（「次まで」で全体の線が無い時など）。
 */
export function offsetLegLike(leg              , walk                      , opt                                                                                       = {})                {
  if (!leg.length) return { segs: [], runs: [], clamped: [] };
  const alone = offsetRetraces(leg, opt);
  if (!walk || !walk.runs.length) return alone;
  const chains = chainsOf(leg).map(simplify);
  const runs = runsOf(chains);
  if (runs.length !== alone.runs.length) return alone;
  let lastW = -1, changed = false;
  runs.forEach((R, i) => {
    R.off = alone.runs[i].off; R.pos = alone.runs[i].pos; R.lane = alone.runs[i].lane;
    let best                                   = null;
    walk.runs.forEach((W, w) => {
      if (W.floor !== R.floor) return;
      if (R.u[0] * W.u[0] + R.u[1] * W.u[1] < PAR_COS) return; // 同じ向きだけ
      const o = overlapOn(R, W);
      if (!o || o.t1 - o.t0 < Math.min(MIN_OV, 0.5 * R.L)) return;
      const ov = o.t1 - o.t0;
      // 歩く順で前の区間に続く物を先に（同じ向きで 2 回通る所は、歩いた順の方を選ぶ）
      const score = (w >= lastW ? 1e6 : 0) - (w >= lastW ? w : 0) * 1e-3 + ov;
      if (!best || score > best.ov) best = { w, ov: score };
    });
    if (best) {
      const W = walk.runs[(best                 ).w];
      lastW = (best                 ).w;
      if (R.off !== W.off) changed = true;
      R.off = W.off; R.pos = W.pos; R.lane = W.lane;
    }
  });
  if (!changed) return alone;
  return { segs: build(runs, chains, false).map(strip), runs, clamped: alone.clamped };
}

/** 配置図の線の束（RouteOverlayLayer の lineRuns に渡す前の形・キャンバス px）。 */
                                                                                                 
                                                                          
                                                                                     
 

/**
 * 配置図（HallDetailMap → RouteOverlayLayer）の線をまとめてずらす（アプリと scripts/check-route-retrace-offset.mjs が同じ物を呼ぶ）。
 *   歩く順＝回った所どうし（allDone）→ 全体（all）→ 館の外の帯の回った分（gateDone）→ 帯の全体（gateAll）。
 *   選んだ 1 区間（leg ＋ gateLeg）は offsetLegLike で下の細い線と同じ幅に載せる。
 *   obstacles が無い時はずらさない（机・壁に当たる所を抑えられない＝今までどおりの線）。
 */
export function offsetOverlayLines(L              , obstacles                                     , opt                                                  = {})                                             {
  if (!obstacles) return { ...L, clamped: [] };
  const tagAs = (a                  , tag        , gate         )               => a.map((s) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, floor: s.floor, tag, gate }));
  const walk = [...tagAs(L.allDone, 'd', false), ...tagAs(L.all, 'a', false), ...tagAs(L.gateDone, 'gd', true), ...tagAs(L.gateAll, 'ga', true)];
  const W = walk.length ? offsetRetraces(walk, { ...opt, obstacles }) : null;
  const legIn = [...tagAs(L.leg ?? [], 'l', false), ...tagAs(L.gateLeg, 'gl', true)];
  const G = legIn.length ? offsetLegLike(legIn, W, { ...opt, obstacles }) : null;
  const pick = (segs                          , tag        )                   => (segs ?? [])
    .filter((s) => s.tag === tag && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 1e-6)
    .map((s) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, floor: s.floor }));
  return {
    allDone: pick(W?.segs, 'd'), all: pick(W?.segs, 'a'), gateDone: pick(W?.segs, 'gd'), gateAll: pick(W?.segs, 'ga'),
    leg: L.leg ? pick(G?.segs, 'l') : null, gateLeg: pick(G?.segs, 'gl'),
    clamped: [...(W?.clamped ?? []), ...(G?.clamped ?? [])],
  };
}

/** m で描く図（ホールの実寸マップ・区間の小さい図）の線（RoutePoly と同じ形）。 */
                                                            
/**
 * 2026-12-16（開発16 の続き・テイトさん「今の3倍離す」の範囲・Claude 案）: 座標が m の図（VenueDetailMap・miniLegLayout）の往復の線をずらす。
 *   1 段は画面の px で配置図と同じ（RETRACE_STEP_CANVAS_PX）＝m の点を ppm（画面 px／m）倍して offsetOverlayLines で数え、m へ戻す。
 *   当たりの物＝館の四角（この 2 つの図は机を描かない）・行き先の点（exempt）＋新しい交差・館の外へ出る所（strict＝strictChecks）。
 *   ずらした線分は、つながる物どうし 1 本の折れ線へ戻す。
 *   ppm が無い（0・非数）時は元のまま返す。opt.strict は既定 true（false は検査の「わざと壊す」用）。
 */
export function offsetMeterPolys(
  L                                                                                          ,
  halls                                , exempt               , ppm        , opt                                                  = {},
)                                                                                                                    {
  if (!(ppm > 0) || !Number.isFinite(ppm)) return { ...L, clamped: [] };
  const toSegs = (ps                    )                   => ps.flatMap((q) => q.p.slice(1).map((b, k) => ({
    x1: q.p[k][0] * ppm, y1: q.p[k][1] * ppm, x2: b[0] * ppm, y2: b[1] * ppm, floor: q.floor,
  })));
  const ring = (r                   )       => {
    const x0 = Math.min(r[0], r[2]) * ppm, y0 = Math.min(r[1], r[3]) * ppm, x1 = Math.max(r[0], r[2]) * ppm, y1 = Math.max(r[1], r[3]) * ppm;
    const out       = [], steps = 20;
    const edge = (a    , b    ) => { for (let k = 0; k < steps; k++) out.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]); };
    edge([x0, y0], [x1, y0]); edge([x1, y0], [x1, y1]); edge([x1, y1], [x0, y1]); edge([x0, y1], [x0, y0]);
    return out;
  };
  const obstacles                   = { rects: [], halls: halls.map(ring), exempt: exempt.map((p) => [p[0] * ppm, p[1] * ppm]      ) };
  const R = offsetOverlayLines({ allDone: toSegs(L.allDone), all: toSegs(L.all), leg: L.leg ? toSegs(L.leg) : null, gateDone: [], gateAll: [], gateLeg: [] }, obstacles, { strict: true, ...opt });
  const join = (segs                  )                     => {
    const out                     = [];
    let cur                          = null, lx = NaN, ly = NaN;
    for (const s of segs) {
      if (!cur || cur.floor !== s.floor || Math.hypot(s.x1 - lx, s.y1 - ly) > 1e-3) { cur = { floor: s.floor, p: [[s.x1 / ppm, s.y1 / ppm]] }; out.push(cur); }
      cur.p.push([s.x2 / ppm, s.y2 / ppm]); lx = s.x2; ly = s.y2;
    }
    return out;
  };
  return { allDone: join(R.allDone), all: join(R.all), leg: R.leg ? join(R.leg) : null, clamped: R.clamped };
}
