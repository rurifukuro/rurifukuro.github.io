// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/router.ts sha1=90fe6590bfa7570f824a8a41ab7d74676dca61db
/** route/router.ts — 机（サークルの場所）どうしの最短（Rev1012）
 *
 *  正典＝real_template.html の route()。違いは「1 回に 2 つの机」ではなく「回る机を全部 1 つのグラフへ足す」こと
 *  （同じ線に机が何個乗っても、足の点で線を切ってつなぐ＝route() の「同じ線なら足どうしを直接つなぐ」と同じ長さになる）。
 *
 *  ■ まとまりの外へ出るルート（§8-C）＝館の中を使ってよいのは出発と到着の館だけ。
 *    ほかの館の中を通る線は FOREIGN_W 倍、TRANSIT の表に無い館はさらに FOREIGN_W 倍（ほかに道が無い時だけ使う）。
 *    同じまとまりの中だけのルートは制限なし。検査＝scripts/check-route-hall-transit.mjs（部品/check_hall_transit.js の移植）。
 *  ■ 1 つの机から「同じまとまりの机ぜんぶ」へは 1 回、「ほかのまとまりの館 H の机ぜんぶ」へは館ごとに 1 回のダイクストラ
 *    （許される館の組 {出発の館, H} が同じなら同じ重み＝1 回で足りる）。
 */
import {                                             dist, hallsFor, nearestOn, plen } from './network.js';

export const FOREIGN_W = 1000;
/** 自分の側に出入口が無い館が、ほかに道が無い時だけ通ってよい隣の館（ユーザー 2026-11-23「3つとも認める」）。 */
export const TRANSIT                         = { 東3: '東2', 東6: '東5', 南1: '西2', 南2: '西2' };

                                                                                          
                                                   

/** 机を足したグラフ。desk[i] の node は deskNode[i]。 */
                            
                                                                         
                                                             
                                  
                                                                          
                                                               
 

/** 机の前の点 P から向き (fx, fy) へまっすぐ進んで最初に当たる通路の線（向きと直交する線）。FRONT_MAX m より遠ければ null。
 *  前にほかの机（others・横のずれ 0.9 m 未満）が立っていれば、その机より先の線は使わない（角の机が前の机を突き抜けない）。 */
export const FRONT_MAX = 6;
const FRONT_SIDE = 0.9;
function frontOn(pcs                         , P    , fx        , fy        , others       = []) {
  const ax = Math.abs(fx) >= Math.abs(fy) ? 0 : 1, s = Math.sign(ax === 0 ? fx : fy), o = 1 - ax;
  let wall = FRONT_MAX;
  for (const q of others) {
    const a = (q[ax] - P[ax]) * s;
    if (a > 0.05 && Math.abs(q[o] - P[o]) < FRONT_SIDE) wall = Math.min(wall, a);
  }
  let best                                                                              = null;
  for (const pc of pcs) {
    if (!pc.aisle) continue;
    const [A, B] = pc.ab;
    if (Math.abs(A[ax] - B[ax]) > 1e-6) continue; // 向きと直交する線だけ（ax 方向の座標が一定）
    if (P[o] < Math.min(A[o], B[o]) - 0.01 || P[o] > Math.max(A[o], B[o]) + 0.01) continue;
    const t = (A[ax] - P[ax]) * s;
    if (t < -0.01 || t > wall || (best && t >= best.c)) continue;
    const F     = ax === 0 ? [A[0], P[1]] : [P[0], A[1]];
    best = { sg: pc, F, pts: [P, F], c: Math.max(0, t) };
  }
  return best;
}

/** 机を（その館のまとまりの）通路網へ足す。机の足の点で線を切る。 */
/** シャッターの外 1 m（机の前の向き）。 */
export const SHUTTER_OUT_M = 1;
const SHUTTER_IN_M = 0.3;
/** 机の前の向きとシャッターの外向きが、これ以上そろっているシャッターだけを使う（cos）。 */
const GATE_MIN_DOT = 0.7;
/** 机からシャッターの線までがこれより遠い時は使わない（m）。 */
export const GATE_MAX_M = 12;

/** Rev1035（不明点 8(a)）: シャッターの机の外の入口と、机 → 外の通路の線。
 *  同じ館の通れないシャッターのうち、外向きが机の前とそろっていて、机からいちばん近いもの。 */
export function shutterGate(G       , hall        , D    , fx        , fy        )                                                         {
  let best                                                                           = null;
  for (const g of G.gates ?? []) {
    if (g.hall !== hall || g.out[0] * fx + g.out[1] * fy < GATE_MIN_DOT) continue;
    const [A, B] = [g.p0, g.p1], dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((D[0] - A[0]) * dx + (D[1] - A[1]) * dy) / L2)) : 0;
    const F     = [A[0] + t * dx, A[1] + t * dy], d = Math.hypot(F[0] - D[0], F[1] - D[1]);
    if (d <= GATE_MAX_M && (!best || d < best.d)) best = { g, F, d, clamped: t <= 0 || t >= 1 };
  }
  if (!best) return null;
  const { g, F } = best, o = g.out, m = g.spur[0];
  // 机がシャッターの幅の外（端の横）に在る時は、まず机の前へ出てから（壁の 0.3 m 手前まで）シャッターの端へ寄る。
  // 斜めに端へ向かうと、机の前から出る形にならない（scripts/check-route-aisles.mjs ② が数える）。
  const depth = (F[0] - D[0]) * o[0] + (F[1] - D[1]) * o[1];
  const P            = best.clamped && depth - SHUTTER_IN_M > 0.05 ? [D[0] + o[0] * (depth - SHUTTER_IN_M), D[1] + o[1] * (depth - SHUTTER_IN_M)] : null;
  const T     = [F[0] + o[0] * SHUTTER_OUT_M, F[1] + o[1] * SHUTTER_OUT_M];
  const Q     = [m[0] + o[0] * SHUTTER_OUT_M, m[1] + o[1] * SHUTTER_OUT_M];
  const raw       = [D, ...(P ? [P] : []), F, T, Q, ...g.spur.slice(1)];
  const pts       = [];
  for (const p of raw) { const q = pts[pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) pts.push(p); }
  return { g, pts, F };
}

/** Rev1056 要望E: 網の外から入る出発点（東の待機列）。pts の終わりは ly の線（ギャラリア）の上＝そこで網に乗る。
 *  出発点の点は行き止まり（この線 1 本だけ）＝ほかの机どうしの道にはならない。 */
                            
                                                                
                                                       
                                            
                                                                         
              
                                                                            
                              
 
/** 出発点の代わりの線（use(行き先) の時だけ path から出る）。Rev1075 要望H: 並べて何本か持てる。 */
                                                                         
/** start を渡すと、desks の後ろ（index＝desks.length から順に）に出発点を足す。渡さない時は以前と同じ。
 *  出発点の点は行き止まり（その線 1 本だけ）＝机どうしの長さは足さない時と同じ。 */
export function addDesks(G       , desks        , transit                         = TRANSIT, start                          )            {
  const N = G.N.slice(), adj = G.adj.map((a) => a.slice());
  const nn = (x        , y        , tag         ) => { N.push({ i: N.length, x, y, tag }); adj.push([]); return N.length - 1; };
  const e2 = (a        , b        , w        , lab        , pts      ) => {
    if (a === b) return;
    adj[a].push({ to: b, w, kind: 'interior', lab, floor: 1, pts, ids: [], fwd: true });
    adj[b].push({ to: a, w, kind: 'interior', lab, floor: 1, pts: pts.slice().reverse(), ids: [], fwd: false });
  };
  const byPiece = new Map                                    ();
  const deskNode           = [];
  const byHall = new Map                ();
  for (const d of desks) { const a = byHall.get(d.h) ?? []; a.push(d); byHall.set(d.h, a); }
  for (const d of desks) {
    const ly = 'g:' + d.g, pcs = G.pieces[ly] ?? [];
    // Rev1033（不明点 18）: 壁の上に描かれた机（東7 の壁沿い A 列は館の四角の 0.4 m 外）は、館の四角の中へ寄せた点からつなぐ
    //   ＝つなぎ線が壁の外を横に走ってから館へ入らない（scripts/check-route-walls.mjs）。
    //    Rev1034: 同じ館群のほかの館の四角の中に在る机は寄せない（C109 の東2 ス列は東1 の四角の中＝寄せると 4 m 後ろへ戻って机を通る）。
    const hr = G.data.halls[d.h];
    const inGroup = (G.data.groups.find((g) => g.key === d.g)?.halls ?? []).some((h) => {
      const r = G.data.halls[h];
      return !!r && d.x >= Math.min(r[0], r[2]) && d.x <= Math.max(r[0], r[2]) && d.y >= Math.min(r[1], r[3]) && d.y <= Math.max(r[1], r[3]);
    });
    const P     = hr && !inGroup
      ? [Math.max(Math.min(hr[0], hr[2]), Math.min(Math.max(hr[0], hr[2]), d.x)), Math.max(Math.min(hr[1], hr[3]), Math.min(Math.max(hr[1], hr[3]), d.y))]
      : [d.x, d.y];
    // 🔴 Rev1034（不明点 9）: 机へは前から入る＝机の前の向きへまっすぐ進んで最初に当たる通路の線（前の向きと直交する線）へつなぐ。
    //    シャッターの机で外の入口が見つからない時だけ（今のデータでは 0 件＝scripts/check-route-aisles.mjs ② が「外の通路から入らない」で数える）、館の内側（背中側）の通路の線へつなぐ。
    //    向きが無い・前に通路の線が無い机だけ、いちばん近い通路の線（無ければ以前どおり最寄りの線）へつなぐ。
    const fc = G.data.face?.[d.h]?.[d.c]?.find((q) => q[0] === d.n);
    // 🔴 Rev1035（不明点 8(a)＝①）: シャッターの机は前が館の外＝外の通路から入る。
    //    机 → シャッターの線 → シャッターの外 1 m → 壁に沿って枝へ → 枝の先（外の通路）を 1 本の線にする。
    //    机の点はこの 1 本だけで行き止まり＝シャッターを通って館の中と外を行き来する道にはならない（OK-94）。
    if (fc && fc[3] === 'shutter') {
      const gw = shutterGate(G, d.h, [d.x, d.y], fc[1], fc[2]);
      if (gw) {
        const s = nn(d.x, d.y, 'desk'), lab = 'シャッター ' + gw.g.id + ' の外';
        adj[s].push({ to: gw.g.end, w: plen(gw.pts), kind: 'spur', lab, floor: 1, pts: gw.pts, ids: [gw.g.id, gw.g.spurId], fwd: true });
        adj[gw.g.end].push({ to: s, w: plen(gw.pts), kind: 'spur', lab, floor: 1, pts: gw.pts.slice().reverse(), ids: [gw.g.id, gw.g.spurId], fwd: false });
        deskNode.push(s);
        continue;
      }
    }
    const others = (byHall.get(d.h) ?? []).filter((q) => q !== d).map((q)     => [q.x, q.y]);
    const b = (fc && frontOn(pcs, P, fc[3] === 'shutter' ? -fc[1] : fc[1], fc[3] === 'shutter' ? -fc[2] : fc[2], others))
      ?? nearestOn(pcs.filter((q) => q.aisle), P) ?? nearestOn(pcs, P);
    if (!b) { deskNode.push(-1); continue; }
    const s = nn(d.x, d.y, 'desk'), f = nn(b.F[0], b.F[1]);
    const bp       = P[0] === d.x && P[1] === d.y ? b.pts : [[d.x, d.y], ...b.pts];
    e2(s, f, plen(bp), d.g, bp);
    const pc = b.sg, [A, B] = pc.ab, c = A[1] === B[1] ? 0 : 1;
    const t = (b.F[c] - A[c]) * Math.sign(B[c] - A[c] || 1);
    const list = byPiece.get(pc) ?? [];
    list.push({ f, t });
    byPiece.set(pc, list);
    deskNode.push(s);
  }
  let all = desks;
  const alt                                = [];
  const nG = G.N.length;
  // 出発点の線 1 本を網につなぐ。つながらない時は -1。
  const attach = (sp           )         => {
    if (sp.pts.length < 2) return -1;
    const E = sp.pts[sp.pts.length - 1], w = plen(sp.pts), kind = sp.kind ?? 'outside', floor = sp.floor ?? 1;
    const link = (s        , f        ) => {
      adj[s].push({ to: f, w, kind, lab: sp.lab, floor, pts: sp.pts, ids: sp.ids, fwd: true });
      adj[f].push({ to: s, w, kind, lab: sp.lab, floor, pts: sp.pts.slice().reverse(), ids: sp.ids, fwd: false });
    };
    if (sp.at === 'node') {
      // もとの網の点（机・足は数えない）でぴったり重なるもの
      let f = -1;
      for (let k = 0; k < nG; k++) if (Math.abs(N[k].x - E[0]) < 0.01 && Math.abs(N[k].y - E[1]) < 0.01) { f = k; break; }
      if (f < 0) return -1;
      const s = nn(sp.pts[0][0], sp.pts[0][1], 'desk');
      link(s, f);
      return s;
    }
    const b = nearestOn(G.pieces[sp.ly] ?? [], E);
    if (!b || b.c >= 0.01) return -1;
    const s = nn(sp.pts[0][0], sp.pts[0][1], 'desk'), f = nn(b.F[0], b.F[1]);
    link(s, f);
    const pc = b.sg, [A, B] = pc.ab, c = A[1] === B[1] ? 0 : 1;
    const list = byPiece.get(pc) ?? [];
    list.push({ f, t: (b.F[c] - A[c]) * Math.sign(B[c] - A[c] || 1) });
    byPiece.set(pc, list);
    return s;
  };
  for (const sp of start === undefined ? [] : Array.isArray(start) ? start : [start]) {
    const s = attach(sp), i = all.length;
    deskNode.push(s);
    // Rev1075 要望H: alt は 1 本か、並べた何本か（東の待機列＝配置の無いシャッターごと）
    if (s >= 0 && sp.alt) for (const x of Array.isArray(sp.alt) ? sp.alt : [sp.alt]) {
      const s2 = attach(x.path);
      if (s2 >= 0) alt.push({ i, s: s2, use: x.use });
    }
    all = all.concat([sp.desk]);
  }
  // 足の点で線を切る（もとの線の両端 u・v と足を、線の上の順につなぐ）。もとの u–v もそのまま残す（長さは同じか長い）。
  for (const [pcObj, feet] of byPiece) {
    const pc = pcObj                                   ;
    feet.sort((a, b) => a.t - b.t);
    const chain = [pc.u, ...feet.map((q) => q.f), pc.v];
    for (let i = 1; i < chain.length; i++) {
      const a = N[chain[i - 1]], b = N[chain[i]];
      e2(chain[i - 1], chain[i], dist(a, b), pc.ly.slice(2), [[a.x, a.y], [b.x, b.y]]);
    }
  }
  return { G, N, adj, desks: all, deskNode, transit, ...(alt.length ? { alt } : {}) };
}

/* 二分ヒープ（[重み, node]） */
function heapPush(h                    , x                  ) {
  h.push(x);
  let i = h.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
}
function heapPop(h                    ) {
  const top = h[0], last = h.pop() ;
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]]; i = m;
    }
  }
  return top;
}

/** 許される館（null＝制限なし）。 */
export function allowedHalls(from      , toHall        , toGroup        , mode          )                     {
  if (mode === 'off' || from.g === toGroup) return null;
  return new Set([from.h, toHall]);
}

function foreignHalls(DG           , e      , ok             )           {
  if (!e.pts) return [];
  const k = [...ok].sort().join('|');
  e.fh = e.fh || {};
  return e.fh[k] || (e.fh[k] = Object.keys(hallsFor(DG.G.data, e.pts, [...ok])).filter((h) => !ok.has(h)));
}

                                                                                                  

/** 机 from から、許される館 ok・抜けてよい館 gw の重みでダイクストラ。targets を全部取ったら止まる。 */
export function dijkstra(DG           , s        , ok                    , gw             , mode          , targets              )           {
  const n = DG.N.length;
  const dd = new Float64Array(n).fill(Infinity), ln = new Float64Array(n).fill(Infinity);
  const pvU = new Int32Array(n).fill(-1), pvE = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dd[s] = 0; ln[s] = 0;
  let left = targets ? targets.size : -1;
  const hp                     = [[0, s]];
  while (hp.length) {
    const [du, u] = heapPop(hp);
    if (done[u]) continue;
    done[u] = 1;
    if (targets && targets.has(u) && --left === 0) break;
    const list = DG.adj[u];
    for (let ei = 0; ei < list.length; ei++) {
      const e = list[ei];
      const fh = ok && e.kind === 'interior' ? foreignHalls(DG, e, ok) : [];
      if (fh.length && mode === 'strict') continue;
      const w = !fh.length ? e.w : fh.every((h) => gw.has(h)) ? e.w * FOREIGN_W : e.w * FOREIGN_W * FOREIGN_W;
      if (du + w < dd[e.to]) { dd[e.to] = du + w; ln[e.to] = ln[u] + e.w; pvU[e.to] = u; pvE[e.to] = ei; heapPush(hp, [dd[e.to], e.to]); }
    }
  }
  return { dd, ln, pvU, pvE };
}

const gwOf = (T                        , a        , b        ) => new Set([T[a], T[b]].filter(Boolean)            );

                                                     
                                                                                         

/** 机 i → 机 j の最短（経路つき）。 */
export function leg(DG           , i        , j        , mode           = 'normal')             {
  const A = DG.desks[i], B = DG.desks[j], t = DG.deskNode[j];
  // Rev1057 要望F: 出発点が行き先で出発の点を替える時（東へは屋上から）
  // Rev1075 要望H: 使える線が何本もある時（東の待機列＝空いているシャッターごと）は、歩く道で近いほう
  const as = DG.alt?.filter((x) => x.i === i && x.use(B)) ?? [];
  if (t < 0) return null;
  let r                                     = null;
  for (const s of as.length ? as.map((x) => x.s) : [DG.deskNode[i]]) {
    if (s < 0) continue;
    const r2 = dijkstra(DG, s, allowedHalls(A, B.h, B.g, mode), gwOf(DG.transit, A.h, B.h), mode, new Set([t]));
    if (r2.dd[t] !== Infinity && (!r || r2.dd[t] < r.dd[t])) r = r2;
  }
  if (!r) return null;
  const steps         = [];
  for (let v = t; r.pvU[v] >= 0; v = r.pvU[v]) steps.unshift({ a: DG.N[r.pvU[v]], b: DG.N[v], e: DG.adj[r.pvU[v]][r.pvE[v]] });
  return { len: r.ln[t], steps, from: A, to: B, cross: A.g !== B.g };
}

/** 机どうしの長さの表（m）。1 行ずつ作る＝画面側は行の合間に描画へ返せる（「やめる」を効かせる）。
 *  行 i を作る関数の配列を返す。届かない組は Infinity。 */
export function distanceRows(DG           , mode           = 'normal')                                              {
  const n = DG.desks.length;
  const M = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity));
  const rows                 = [];
  for (let i = 0; i < n; i++) rows.push(() => {
    M[i][i] = 0;
    const A = DG.desks[i], s = DG.deskNode[i];
    if (s < 0) return;
    // 行き先を「同じまとまり」「ほかのまとまりの館ごと」に分ける（j > i だけ計算して対称に写す）
    const cls = new Map                  ();
    for (let j = i + 1; j < n; j++) {
      if (DG.deskNode[j] < 0) continue;
      const B = DG.desks[j];
      const k = mode === 'off' || B.g === A.g ? '' : B.h;
      const l = cls.get(k) ?? [];
      l.push(j);
      cls.set(k, l);
    }
    for (const [k, js] of cls) {
      const ok = k === '' ? null : new Set([A.h, k]);
      const gw = k === '' ? new Set        () : gwOf(DG.transit, A.h, k);
      const r = dijkstra(DG, s, ok, gw, mode, new Set(js.map((j) => DG.deskNode[j])));
      for (const j of js) { const v = r.ln[DG.deskNode[j]]; M[i][j] = v; M[j][i] = v; }
    }
  });
  return { M, rows };
}

/** 経路の線を階ごとにまとめる（real_template.html の polylines）。 */
export function polylines(L     )                               {
  const out                               = [];
  let cur                                    = null;
  for (const s of L.steps) {
    const p       = s.e.pts ? s.e.pts : [[s.a.x, s.a.y], [s.b.x, s.b.y]];
    if (!cur || cur.floor !== s.e.floor) { cur = { floor: s.e.floor, p: p.slice() }; out.push(cur); } else cur.p.push(...p.slice(1));
  }
  return out;
}

/** Rev1035（不明点 8(a)＝①）: シャッターの机の外の入口を通った 1 か所（通路網のメートル）。
 *  D＝机の点・F＝シャッターの線の上の足・out＝館の外向き・along＝外へ出てから壁に沿って進む向き（どれも単位ベクトル）。 */
                                                                             

/** この区間がシャッターの机の外の入口（router.addDesks の 'spur'・片方の端が机の点）なら、その出入口。 */
export function gateOfStep(DG           , s      )                                {
  if (s.e.kind !== 'spur' || !s.e.pts || (s.a.tag !== 'desk' && s.b.tag !== 'desk')) return null;
  return DG.G.gates?.find((g) => g.id === s.e.ids[0]) ?? null;
}

/** 会場詳細マップ（配置図）用の線＝polylines と同じだが、シャッターの机の外の入口は「机 → シャッターの線」までにして、
 *  外の 1 か所（gates）として別に返す。配置図は館の中しか描かない＝外の区間は配置図の外側の帯に短く描く（RouteOverlayLayer）。
 *  ルート画面の地図（会場全体）は polylines のまま＝外の通路をそのまま描く。 */
export function overlayPolylines(L     , DG           )                                                              {
  const polys                               = [];
  const gates              = [];
  let cur                                    = null;
  const add = (floor        , p      ) => {
    if (!cur || cur.floor !== floor) { cur = { floor, p: p.slice() }; polys.push(cur); } else cur.p.push(...p.slice(1));
  };
  for (const s of L.steps) {
    const g = gateOfStep(DG, s);
    if (g && s.e.pts) {
      // 机の点から外へ向かう並びにそろえる（机 → 外の通路の向きが正典の並び＝router.addDesks）
      const fromDesk = s.a.tag === 'desk';
      const pts = fromDesk ? s.e.pts : s.e.pts.slice().reverse();
      // F＝次の点が「F + 外向き × SHUTTER_OUT_M」になっている点（shutterGate の T）
      let k = -1;
      for (let i = 0; i + 1 < pts.length; i++) {
        const dx = pts[i + 1][0] - pts[i][0] - g.out[0] * SHUTTER_OUT_M, dy = pts[i + 1][1] - pts[i][1] - g.out[1] * SHUTTER_OUT_M;
        if (Math.hypot(dx, dy) < 1e-6) { k = i; break; }
      }
      if (k >= 0) {
        const inside = pts.slice(0, k + 1), T = pts[k + 1], Q = pts[k + 2];
        let ax = Q ? Q[0] - T[0] : 0, ay = Q ? Q[1] - T[1] : 0;
        // 壁に沿って進まない（シャッターの真ん中の前に机がある）時は、枝の先の向きの壁に沿う成分
        if (Math.hypot(ax, ay) < 1e-6 && pts[k + 3]) { ax = pts[k + 3][0] - T[0]; ay = pts[k + 3][1] - T[1]; }
        const dot = ax * g.out[0] + ay * g.out[1];
        ax -= dot * g.out[0]; ay -= dot * g.out[1];
        const la = Math.hypot(ax, ay);
        const along     = la > 1e-6 ? [ax / la, ay / la] : [-g.out[1], g.out[0]];
        gates.push({ hall: g.hall, D: pts[0], F: pts[k], out: g.out, along });
        if (fromDesk) { add(1, inside); cur = null; } else { cur = null; add(1, inside.slice().reverse()); }
        continue;
      }
    }
    add(s.e.floor, s.e.pts ? s.e.pts : [[s.a.x, s.a.y], [s.b.x, s.b.y]]);
  }
  return { polys, gates };
}
