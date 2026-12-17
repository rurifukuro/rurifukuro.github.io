// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/router.ts sha1=3a2a782ff7b904108791adc6ada6f7396142ee2a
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
import {                                                                    alongAxis, dist, edgeCost, hallsFor, nearestOn, plen } from './network.js';
import { guard, redBands } from './bendRules.js';

export const FOREIGN_W = 1000;
/** 自分の側に出入口が無い館が、ほかに道が無い時だけ通ってよい隣の館（ユーザー 2026-11-23「3つとも認める」）。 */
export const TRANSIT                         = { 東3: '東2', 東6: '東5', 南1: '西2', 南2: '西2' };

/** Rev1082（ユーザー 2026-11-29・とれはんっ！7 経由「西から東へ行く時わざわざ南通るのはおかしい／外の道路のところ通る方行くよ普通」）:
 *  西（西1〜4）→ 東 は 1F の外の道（K-1F-西東・分かれ道 K-1F-西東-東1）だけ＝南2 の外の階段からの 2F（K-2F-南東）を使わない。
 *  南 → 東 は今までどおり 2 本の近いほう／東 → 西・南 はギャラリア → K-2F-東西 のまま（どちらもルート用ファイルの一方通行）。
 *  一方通行・通行止めは出発の館で変えられない＝出発と到着の館で決める（検査＝scripts/check-route-direction.mjs）。 */
export const WEST_TO_EAST_BANNED = ['K-2F-南東']         ;
/** Rev1124 要望M（2026-12-03 テイトさん「これって追加した西1階の線通って東いけないようにするって事だよね？ / それなら推奨でOK」）:
 *  東（東1〜8）に着く経路は 2F の渡り廊下 K-2F-東西 を使わない＝西 1F のアトリウムの線 7 本（K-1F-アトリウム-*）を通って東へ行かない。
 *  東 → 西・南 は今までどおり K-2F-東西（ルート用ファイルの一方通行）。検査＝scripts/check-route-east-no-2f.mjs。 */
export const TO_EAST_BANNED = ['K-2F-東西']         ;
const WEST_HALL = /^西[1-4]$/, EAST_HALL = /^東\d$/;
/** 館 fromHall → toHall で使わない連絡路（無ければ null）。 */
export function bannedLinks(fromHall        , toHall        )                     {
  if (!EAST_HALL.test(toHall)) return null;
  return new Set        (WEST_HALL.test(fromHall) ? [...WEST_TO_EAST_BANNED, ...TO_EAST_BANNED] : TO_EAST_BANNED);
}

                                                                                          
                                                   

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
    if (pc.diag) {
      // 1214-n14: 斜めの線＝机の前の向き（face。東7 の斜めの机も縦か横の向き）へまっすぐ進んで当たる所
      const dx = B[0] - A[0], dy = B[1] - A[1], den = fx * dy - fy * dx;
      if (Math.abs(den) < 1e-6) continue;
      const r = ((A[0] - P[0]) * dy - (A[1] - P[1]) * dx) / den, u = ((A[0] - P[0]) * fy - (A[1] - P[1]) * fx) / den, e = 0.01 / Math.hypot(dx, dy);
      const t = r * Math.hypot(fx, fy);
      if (u < -e || u > 1 + e || t < -0.01 || t > wall || (best && t >= best.c)) continue;
      const F     = [A[0] + u * dx, A[1] + u * dy];
      best = { sg: pc, F, pts: [P, F], c: Math.max(0, t) };
      continue;
    }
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
                            
                                                                
                                                       
                                            
                                                                         
              
                                                                            
                              
                                                                         
                                                                                         
                    
 
/** 要望G: 出発点の線の続き（StartPath.then の 1 本）。 */
                                                                                                                                        
/** 出発点の代わりの線（use(行き先) の時だけ path から出る）。Rev1075 要望H: 並べて何本か持てる。 */
                                                                         
/** Rev1094（A-2）: 出発点の線の上の点が、正典の線のどこ（頭からの長さ m）にあるか。0.5 m より離れていれば null。 */
const START_ON_M = 0.5;
function arcOn(L      , p    )                {
  let best = Infinity, at = 0, s0 = 0;
  for (let i = 1; i < L.length; i++) {
    const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2)) : 0;
    const d = Math.hypot(ax + t * dx - p[0], ay + t * dy - p[1]);
    if (d < best) { best = d; at = s0 + t * l; }
    s0 += l;
  }
  return best <= START_ON_M ? at : null;
}
/** Rev1094（A-2）: 出発点の線（ids）にその日の通行止めか一方通行の逆向きがあれば true＝その線はつながない。
 *  進む向き＝sp.pts の順（出発 → 網）。正典の線の上の最初と最後の点の位置で向きを決める。決められない時も true（安全側）。
 *  buildGraph の決まり（G.rules）が無い網（テストで手で作る網など）では何もしない。 */
export function blockedStart(G       , pts      , ids          )          {
  const R = G.rules;
  if (!R) return false;
  for (const id of ids) {
    if (R.closed.has(id)) return true;
    const dir = R.oneway.get(id);
    if (!dir) continue;
    const L = G.data.net.walk[id] ?? G.data.paths.find((p) => p.id === id)?.pts ?? G.data.links.find((k) => k.id === id)?.pts;
    if (!L || L.length < 2) return true;
    const on = pts.map((p) => arcOn(L, p)).filter((v)              => v !== null);
    if (on.length < 2 || Math.abs(on[on.length - 1] - on[0]) < 0.01) return true;
    if ((on[on.length - 1] > on[0]) !== (dir === 'forward')) return true;
  }
  return false;
}
/** start を渡すと、desks の後ろ（index＝desks.length から順に）に出発点を足す。渡さない時は以前と同じ。
 *  出発点の点は行き止まり（その線 1 本だけ）＝机どうしの長さは足さない時と同じ。 */
export function addDesks(G       , desks        , transit                         = TRANSIT, start                          )            {
  const N = G.N.slice(), adj = G.adj.map((a) => a.slice());
  const nn = (x        , y        , tag         ) => { N.push({ i: N.length, x, y, tag }); adj.push([]); return N.length - 1; };
  // L08（§3-1）: c＝費用（混雑回避の倍率が掛かった通路を足の点で切った線だけ持つ）。無ければ費用＝長さ w。
  const e2 = (a        , b        , w        , lab        , pts      , c         ) => {
    if (a === b) return;
    const cc = c !== undefined ? { c } : {};
    adj[a].push({ to: b, w, kind: 'interior', lab, floor: 1, pts, ids: [], fwd: true, ...cc });
    adj[b].push({ to: a, w, kind: 'interior', lab, floor: 1, pts: pts.slice().reverse(), ids: [], fwd: false, ...cc });
  };
  const byPiece = new Map                                    ();
  const deskNode           = [];
  const byHall = new Map                ();
  for (const d of desks) { const a = byHall.get(d.h) ?? []; a.push(d); byHall.set(d.h, a); }
  for (const d of desks) {
    const ly = 'g:' + d.g, pcs = G.pieces[ly] ?? [];
    // Rev1033（不明点 18）: 壁の上に描かれた机（東7 の壁沿い A 列は館の四角の 0.4 m 外）は、館の四角の中へ寄せた点からつなぐ
    //   ＝つなぎ線が壁の外を横に走ってから館へ入らない（scripts/check-route-walls.mjs）。
    //    Rev1034: 同じ館群のほかの館の四角の中に在る机は寄せない（当時の例＝C109 の東2 ス列が東1 の四角の中に在った＝寄せると 4 m 後ろへ戻って机を通る。Rev1278 で「ス」は東1 にしたので、この例は無くなった）。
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
    const pc = b.sg, [A, B] = pc.ab, c = alongAxis(pc);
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
    if (blockedStart(G, sp.pts, sp.ids)) return -1; // Rev1094（A-2）: 続き（then）・代わり（alt）の線も attach を通るので同じに見る
    const E = sp.pts[sp.pts.length - 1], w = plen(sp.pts), kind = sp.kind ?? 'outside', floor = sp.floor ?? 1;
    const link = (s        , f        ) => {
      adj[s].push({ to: f, w, kind, lab: sp.lab, floor, pts: sp.pts, ids: sp.ids, fwd: true });
      adj[f].push({ to: s, w, kind, lab: sp.lab, floor, pts: sp.pts.slice().reverse(), ids: sp.ids, fwd: false });
    };
    // 要望G: 続ける線がある時は、続きを先につないで（その最初の点＝エスカレーター）、そこまでを sp 自身の線（階・種類）で結ぶ。
    if (sp.then?.length) {
      const [nx, ...rest] = sp.then;
      if (nx.pts.length < 2 || Math.hypot(nx.pts[0][0] - E[0], nx.pts[0][1] - E[1]) >= 0.01) return -1;
      const s1 = attach({ desk: sp.desk, pts: nx.pts, ly: nx.ly ?? sp.ly, lab: nx.lab, ids: nx.ids, floor: nx.floor, kind: nx.kind, at: nx.at, then: rest });
      if (s1 < 0) return -1;
      N[s1].tag = undefined; // 途中の点は机ではない
      const s = nn(sp.pts[0][0], sp.pts[0][1], 'desk');
      link(s, s1);
      return s;
    }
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
    const pc = b.sg, [A, B] = pc.ab, c = alongAxis(pc);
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
    // L08（§3-3）: もとの線に混雑回避の倍率が掛かっていれば、切った線も同じ倍率（机へ入る spur・つなぎ線には掛けない）
    const pm = G.pm?.get(pc) ?? 1;
    for (let i = 1; i < chain.length; i++) {
      const a = N[chain[i - 1]], b = N[chain[i]], w = dist(a, b);
      e2(chain[i - 1], chain[i], w, pc.ly.slice(2), [[a.x, a.y], [b.x, b.y]], pm > 1 ? w * pm : undefined);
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

/** dd＝選ぶ重み（費用×ほかの館の FOREIGN_W）・ln＝その道の長さ（m）・cc＝その道の費用（FOREIGN_W を掛けない＝倍率がすべて 1 なら ln と同じ）。
 *  L08（§3-1）: 道は費用で選び、画面に出すのは長さ（ln）だけ。 */
                                                                                                                    

/* Rev1082 要望I: 曲がりの数え方。線の向きが TURN_DOT（約 10°）より大きく変わったら 1 回・長さ 1 mm 未満の区間は飛ばす。
 * 1 本の線（pts）の中の曲がり＋線と線のつなぎ目の曲がり＝描く折れ線の曲がりと同じ。 */
const TURN_DOT = 0.985;
/** 同じ重みとみなす差。 */
const TIE_EPS = 1e-6;
                                                            
const ETURN = new WeakMap                ();
function edgeTurn(DG           , u        , e      )           {
  const c = ETURN.get(e);
  if (c) return c;
  const p       = e.pts ? e.pts : [[DG.N[u].x, DG.N[u].y], [DG.N[e.to].x, DG.N[e.to].y]], ds       = [];
  for (let i = 1; i < p.length; i++) {
    const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dy);
    if (l > 1e-3) ds.push([dx / l, dy / l]);
  }
  let t = 0;
  for (let i = 1; i < ds.length; i++) if (ds[i - 1][0] * ds[i][0] + ds[i - 1][1] * ds[i][1] < TURN_DOT) t++;
  const x = { f: ds[0] ?? null, l: ds[ds.length - 1] ?? null, t };
  ETURN.set(e, x);
  return x;
}
const turnOf = (a           , b           ) => (a && b && a[0] * b[0] + a[1] * b[1] < TURN_DOT ? 1 : 0);
/** (重み, 曲がり) の辞書順＝重みが TIE_EPS 以内で同じなら曲がりの少ないほう。 */
const lessWT = (w1        , t1        , w2        , t2        ) => w1 < w2 - TIE_EPS || (Math.abs(w1 - w2) <= TIE_EPS && t1 < t2);

/** Rev1082 要望I（leg の描く線だけ）: dijkstra と同じ重み・同じ線の中で、重みが同じ（TIE_EPS 以内）道が何本もある時は
 *  曲がる回数がいちばん少ない道を選ぶ。状態＝(点, 入ってきた向き)＝点ごとに 1 本だけ残すと、向きの違う同じ重みの道を落とす。
 *  重みは変えない＝距離の表（distanceRows）は dijkstra のまま。 */
export function fewTurnPath(DG           , s        , t        , ok                    , gw             , mode          , ban                     ) 
                                                                            {
  const key = new Map                (), SW           = [], ST           = [], SL           = [], SV           = [], SD                = [], PV           = [], PU           = [], PE           = [];
  const sid = (v        , d           ) => {
    const k = d ? `${v}|${Math.round(d[0] * 1e4)},${Math.round(d[1] * 1e4)}` : `${v}|-`;
    let i = key.get(k);
    if (i === undefined) { i = SW.length; key.set(k, i); SW.push(Infinity); ST.push(0); SL.push(Infinity); SV.push(v); SD.push(d); PV.push(-1); PU.push(-1); PE.push(-1); }
    return i;
  };
  const hp                             = [];
  const less = (a                          , b                          ) => lessWT(a[0], a[1], b[0], b[1]);
  const push = (x                          ) => {
    hp.push(x);
    let i = hp.length - 1;
    while (i > 0) { const q = (i - 1) >> 1; if (!less(hp[i], hp[q])) break; [hp[i], hp[q]] = [hp[q], hp[i]]; i = q; }
  };
  const pop = () => {
    const top = hp[0], last = hp.pop() ;
    if (hp.length) {
      hp[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < hp.length && less(hp[l], hp[m])) m = l;
        if (r < hp.length && less(hp[r], hp[m])) m = r;
        if (m === i) break;
        [hp[m], hp[i]] = [hp[i], hp[m]]; i = m;
      }
    }
    return top;
  };
  const s0 = sid(s, null);
  SW[s0] = 0; ST[s0] = 0; SL[s0] = 0;
  push([0, 0, s0]);
  while (hp.length) {
    const [w, tt, i] = pop();
    if (w !== SW[i] || tt !== ST[i]) continue;
    const u = SV[i];
    if (u === t) {
      const path                     = [];
      for (let k = i; PV[k] >= 0; k = PV[k]) path.unshift([PU[k], PE[k]]);
      return { w, turns: tt, ln: SL[i], path };
    }
    const list = DG.adj[u];
    for (let ei = 0; ei < list.length; ei++) {
      const e = list[ei];
      if (ban && e.ids?.some((id) => ban.has(id))) continue;
      const fh = ok && e.kind === 'interior' ? foreignHalls(DG, e, ok) : [];
      if (fh.length && mode === 'strict') continue;
      const ec = edgeCost(e);
      const ew = !fh.length ? ec : fh.every((h) => gw.has(h)) ? ec * FOREIGN_W : ec * FOREIGN_W * FOREIGN_W;
      const x = edgeTurn(DG, u, e), nw = w + ew, nt = tt + turnOf(SD[i], x.f) + x.t;
      const j = sid(e.to, x.l ?? SD[i]);
      if (lessWT(nw, nt, SW[j], ST[j])) { SW[j] = nw; ST[j] = nt; SL[j] = SL[i] + e.w; PV[j] = i; PU[j] = u; PE[j] = ei; push([nw, nt, j]); }
    }
  }
  return null;
}

/** 机 from から、許される館 ok・抜けてよい館 gw の重みでダイクストラ。targets を全部取ったら止まる。
 *  ban＝使わない連絡路（Rev1082・bannedLinks）。その id を持つ線は通らない。 */
export function dijkstra(DG           , s        , ok                    , gw             , mode          , targets              , ban                     )           {
  const n = DG.N.length;
  const dd = new Float64Array(n).fill(Infinity), ln = new Float64Array(n).fill(Infinity), cc = new Float64Array(n).fill(Infinity);
  const pvU = new Int32Array(n).fill(-1), pvE = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dd[s] = 0; ln[s] = 0; cc[s] = 0;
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
      if (ban && e.ids?.some((id) => ban.has(id))) continue;
      const fh = ok && e.kind === 'interior' ? foreignHalls(DG, e, ok) : [];
      if (fh.length && mode === 'strict') continue;
      const ec = edgeCost(e);
      const w = !fh.length ? ec : fh.every((h) => gw.has(h)) ? ec * FOREIGN_W : ec * FOREIGN_W * FOREIGN_W;
      if (du + w < dd[e.to]) { dd[e.to] = du + w; ln[e.to] = ln[u] + e.w; cc[e.to] = cc[u] + ec; pvU[e.to] = u; pvE[e.to] = ei; heapPush(hp, [dd[e.to], e.to]); }
    }
  }
  return { dd, ln, cc, pvU, pvE };
}

const gwOf = (T                        , a        , b        ) => new Set([T[a], T[b]].filter(Boolean)            );

                                                     
                      
                                                                   
                                                                     
            
 
/** L08（§3-1）: 区間の費用（道を選んだ重み・FOREIGN_W を掛けない）。倍率がすべて 1 なら len と同じ。
 *  🔴 画面・共有に出すのは len（長さ）だけ＝これは順番を決める側（plan.ts）が使う。 */
export const legCost = (L     ) => L.steps.reduce((a, s) => a + edgeCost(s.e), 0);

/* Rev1117 要望G 段差の赤（試算3・テイトさん 2026-12-02「上限3000で入れる」）:
 * fewTurnPath の道の描く線に step3-15 の赤（意味のない 3〜15 m の段差）がある時だけ、
 * 重み・長さ・網の曲がりが今の道と同じ道を数え上げ（TIE_CAP 本まで）、描く線に赤の無い道へ乗り換える。
 * 候補が何本もあれば描く線の曲がりが少ないほう。上限に当たったら今の道のまま。
 * 赤の判定は bendRules.ts（検査 check-route-bends と同じ 1 か所）。新しい線は作らない・重みも距離の表も変えない。 */
const TIE_CAP = 3000;
/** 描く線（ルート画面＋配置図）の赤。all＝全部の帯の合計（守る点の消失を含む）・s315＝step3-15 の数。 */
function redOf(L     , DG           )                                {
  const { A } = guard(L);
  const n = redBands(A, polylines(L), overlayPolylines(L, DG).polys);
  let all = 0;
  for (const k in n) all += n[k];
  return { all, s315: n['step3-15'] ?? 0 };
}
/** 描く線（polylines）の曲がりの数（TURN_DOT・1 mm 未満の区間は飛ばす）。 */
function drawnTurns(L     )         {
  let n = 0;
  for (const r of polylines(L)) {
    const ds       = [];
    for (let i = 1; i < r.p.length; i++) { const dx = r.p[i][0] - r.p[i - 1][0], dy = r.p[i][1] - r.p[i - 1][1], l = Math.hypot(dx, dy); if (l > 1e-3) ds.push([dx / l, dy / l]); }
    for (let i = 1; i < ds.length; i++) if (ds[i - 1][0] * ds[i][0] + ds[i - 1][1] * ds[i][1] < TURN_DOT) n++;
  }
  return n;
}
/** 網の曲がりの数（fewTurnPath の turns と同じ数え方）。 */
function graphTurns(DG           , path                    )         {
  let T = 0, d            = null;
  for (const [u, ei] of path) { const x = edgeTurn(DG, u, DG.adj[u][ei]); T += turnOf(d, x.f) + x.t; d = x.l ?? d; }
  return T;
}
/** s → t の重みが最短と同じ（TIE_EPS 以内）道を全部（dijkstra と同じ重み）。TIE_CAP 本に当たったら null。 */
function tiePaths(DG           , s        , t        , ok                    , gw             , mode          , ban                    )                              {
  const wOf = (e      ) => {
    if (ban && e.ids?.some((id) => ban.has(id))) return Infinity;
    const fh = ok && e.kind === 'interior' ? foreignHalls(DG, e, ok) : [];
    if (fh.length && mode === 'strict') return Infinity;
    const ec = edgeCost(e);
    return !fh.length ? ec : fh.every((h) => gw.has(h)) ? ec * FOREIGN_W : ec * FOREIGN_W * FOREIGN_W;
  };
  const { dd } = dijkstra(DG, s, ok, gw, mode, undefined, ban);
  if (dd[t] === Infinity) return null;
  const n = DG.N.length, lim = dd[t] + TIE_EPS;
  const tight = (u        , e      ) => { const w = wOf(e); return w !== Infinity && Math.abs(dd[u] + w - dd[e.to]) <= TIE_EPS && dd[e.to] <= lim; };
  const radj = new Map                  ();
  for (let u = 0; u < n; u++) if (dd[u] <= lim) for (const e of DG.adj[u]) if (tight(u, e)) { let a = radj.get(e.to); if (!a) radj.set(e.to, (a = [])); a.push(u); }
  const reach = new Uint8Array(n), q = [t];
  reach[t] = 1;
  while (q.length) { const v = q.pop() ; for (const u of radj.get(v) ?? []) if (!reach[u]) { reach[u] = 1; q.push(u); } }
  const out                       = [], onp = new Uint8Array(n), cur                     = [];
  let capped = false;
  const dfs = (u        ) => {
    if (out.length >= TIE_CAP) { capped = true; return; }
    if (u === t) { out.push(cur.slice()); return; }
    onp[u] = 1;
    const list = DG.adj[u];
    for (let ei = 0; ei < list.length && !capped; ei++) { const e = list[ei]; if (reach[e.to] && !onp[e.to] && tight(u, e)) { cur.push([u, ei]); dfs(e.to); cur.pop(); } }
    onp[u] = 0;
  };
  dfs(s);
  return capped ? null : out;
}

/** 机 i → 机 j の最短（経路つき）。 */
export function leg(DG           , i        , j        , mode           = 'normal')             {
  return legTo(DG, i, DG.deskNode[j], DG.desks[j], mode);
}

/** 要望J（ホール間の道案内）: 机 i → 網の点 t。B＝行き先（館・館群・点）を持つ仮の机。
 *  leg と同じ選び方（出発の点の替え・曲がりの少ない道・段差の赤の乗り換え）。leg はこれを呼ぶだけ＝巡回ルートの道は変わらない。 */
export function legTo(DG           , i        , t        , B      , mode           = 'normal')             {
  const A = DG.desks[i];
  // Rev1057 要望F: 出発点が行き先で出発の点を替える時（東へは屋上から）
  // Rev1075 要望H: 使える線が何本もある時（東の待機列＝空いているシャッターごと）は、歩く道で近いほう
  const as = DG.alt?.filter((x) => x.i === i && x.use(B)) ?? [];
  if (t < 0) return null;
  // Rev1082 要望I: 同じ重みの道が何本もある時は曲がりの少ない道（fewTurnPath）
  let r                                 = null;
  for (const s of as.length ? as.map((x) => x.s) : [DG.deskNode[i]]) {
    if (s < 0) continue;
    const r2 = fewTurnPath(DG, s, t, allowedHalls(A, B.h, B.g, mode), gwOf(DG.transit, A.h, B.h), mode, bannedLinks(A.h, B.h));
    if (r2 && (!r || lessWT(r2.w, r2.turns, r.w, r.turns))) r = r2;
  }
  if (!r) return null;
  const mk = (path                    )      => ({ len: r .ln, steps: path.map(([u, ei]) => ({ a: DG.N[u], b: DG.N[DG.adj[u][ei].to], e: DG.adj[u][ei] })), from: A, to: B, cross: A.g !== B.g, G: DG.G });
  let best = mk(r.path);
  // Rev1117 要望G 段差の赤（試算3）: 今の道に step3-15 の赤がある時だけ、重み・長さ・網の曲がりが同じで赤の無い道へ乗り換える
  const s0 = r.path.length ? r.path[0][0] : -1;
  if (s0 < 0 || redOf(best, DG).s315 === 0) return best;
  const ps = tiePaths(DG, s0, t, allowedHalls(A, B.h, B.g, mode), gwOf(DG.transit, A.h, B.h), mode, bannedLinks(A.h, B.h));
  if (!ps || ps.length < 2) return best;
  const gt0 = graphTurns(DG, r.path);
  let red = true, bd = drawnTurns(best);
  for (const p of ps) {
    const len = p.reduce((a, [u, ei]) => a + DG.adj[u][ei].w, 0);
    if (Math.abs(len - r.ln) > 1e-3 || graphTurns(DG, p) !== gt0) continue;
    const L2 = mk(p), d = drawnTurns(L2);
    if ((red || d < bd) && redOf(L2, DG).all === 0) { best = L2; red = false; bd = d; }
  }
  return best;
}

/** 机どうしの長さの表（m）。1 行ずつ作る＝画面側は行の合間に描画へ返せる（「やめる」を効かせる）。
 *  行 i を作る関数の配列を返す。届かない組は Infinity。
 *  L08（§3-1）: C＝同じ道の費用の表（混雑回避の倍率込み・FOREIGN_W なし）。倍率がすべて 1 なら M と同じ値。
 *  順番を決めるのは C（避ける時）、画面の「歩く 約 N 分（N m）」は M（長さ）。 */
export function distanceRows(DG           , mode           = 'normal')                                                                 {
  const n = DG.desks.length;
  const M = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity));
  const C = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity));
  const rows                 = [];
  for (let i = 0; i < n; i++) rows.push(() => {
    M[i][i] = 0; C[i][i] = 0;
    const A = DG.desks[i], s = DG.deskNode[i];
    if (s < 0) return;
    // 行き先を「同じまとまり」「ほかのまとまりの館ごと」に分ける（j > i だけ計算して対称に写す）
    // Rev1082: 使わない連絡路（bannedLinks）も組の鍵に入れる（西 → 東 は K-2F-南東 を使わない 1 回）
    const cls = new Map                                                              ();
    for (let j = i + 1; j < n; j++) {
      if (DG.deskNode[j] < 0) continue;
      const B = DG.desks[j];
      const k = mode === 'off' || B.g === A.g ? '' : B.h;
      const ban = bannedLinks(A.h, B.h);
      const key = `${k}|${ban ? [...ban].sort().join(',') : ''}`;
      const c = cls.get(key) ?? { k, ban, js: [] };
      c.js.push(j);
      cls.set(key, c);
    }
    for (const { k, ban, js } of cls.values()) {
      const ok = k === '' ? null : new Set([A.h, k]);
      const gw = k === '' ? new Set        () : gwOf(DG.transit, A.h, k);
      const r = dijkstra(DG, s, ok, gw, mode, new Set(js.map((j) => DG.deskNode[j])), ban);
      for (const j of js) { const v = r.ln[DG.deskNode[j]], c = r.cc[DG.deskNode[j]]; M[i][j] = v; M[j][i] = v; C[i][j] = c; C[j][i] = c; }
    }
  });
  return { M, C, rows };
}

/** Rev1082 要望I: 描く線の「行って同じ線を戻る」短い棘を消す（通路の列より少し先にある網の点・短い枝の先）。
 *  2 本の区間がまっすぐ逆向き（SPIKE_DOT より逆）で、短いほうが SPIKE_MAX_M 以下なら、間の点を落とす＝線は元の線の上だけ
 *  （新しい道は足さない）。長い行き戻りは消さない（道の選び方の問題＝ここで隠さない）。距離（len）は変えない。
 *  行きと戻りの間に JOG_M 未満の小さな横ずれ（網の点を 0.5 m の升目にまとめた時の線の端のずれ）を挟んだ棘も同じに落とす。
 *  Rev1082 ア（条件 1）: 守る点（fixed）は落とさない＝A→B→A の B が扉・シャッター・つなぎ目なら残す。 */
export const SPIKE_MAX_M = 3;
const SPIKE_DOT = -0.999;
export const JOG_M = 0.25;
/** a→b と b2→c がまっすぐ逆向きで、短いほうが SPIKE_MAX_M 以下。 */
function isSpike(a    , b    , b2    , c    )          {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b2[0], vy = c[1] - b2[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
  return lu >= 1e-3 && lv >= 1e-3 && (ux * vx + uy * vy) / (lu * lv) <= SPIKE_DOT && Math.min(lu, lv) <= SPIKE_MAX_M;
}
const same = (a    , b    ) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3;
function dropSpikesF(p      , f           )                            {
  const o       = [], of            = [];
  for (let k = 0; k < p.length; k++) {
    const c = p[k], L = o[o.length - 1];
    if (L && same(c, L) && k < p.length - 1) { if (f[k]) of[of.length - 1] = true; continue; }
    for (;;) {
      const n = o.length;
      if (n >= 2 && !of[n - 1] && isSpike(o[n - 2], o[n - 1], o[n - 1], c)) { o.pop(); of.pop(); continue; }
      if (n >= 3 && !of[n - 1] && !of[n - 2] && Math.hypot(o[n - 1][0] - o[n - 2][0], o[n - 1][1] - o[n - 2][1]) < JOG_M && isSpike(o[n - 3], o[n - 2], o[n - 1], c)) { o.pop(); o.pop(); of.pop(); of.pop(); continue; }
      break;
    }
    const L2 = o[o.length - 1];
    if (L2 && same(c, L2)) { if (k === p.length - 1) o[o.length - 1] = c; if (f[k]) of[of.length - 1] = true; continue; }
    o.push(c); of.push(!!f[k]);
  }
  return { p: o, f: of };
}
/** fixed を渡さない時は両端だけを守る（前の呼び方と同じ）。 */
export function dropSpikes(p      , fixed            )       {
  return dropSpikesF(p, p.map((_, i) => i === 0 || i === p.length - 1 || !!fixed?.[i])).p;
}

/** Rev1082 ア-2: 同じ向きに並ぶ点（守る点でない・前後を結ぶ線から STRAIGHT_M 未満）を 1 本にまとめる。 */
const STRAIGHT_M = 0.05;
function mergeStraight(p      , f           )                            {
  const o       = [], of            = [];
  for (let k = 0; k < p.length; k++) {
    const n = o.length;
    if (n >= 2 && !of[n - 1]) {
      const a = o[n - 2], b = o[n - 1], c = p[k], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy);
      const t = l < 1e-9 ? -1 : ((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / (l * l);
      if (t > 0 && t < 1 && Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l < STRAIGHT_M) { o.pop(); of.pop(); }
    }
    o.push(p[k]); of.push(f[k]);
  }
  return { p: o, f: of };
}

/** Rev1082 ア-3: 同じ館・同じ道の中の STEP_MAX_M 未満の段差（前後がまっすぐ同じ向きの短い横ずれ）を、描く線だけ斜めの短い線にする。
 *  段差の 2 つの角も、前後のまっすぐな線の向こうの端も守る点でない時だけ（扉・つなぎ目へつながる段差は残す＝条件 1）。
 *  斜めにする長さは前後とも段差の STEP_RUN 倍まで（向きの変わりは約 9.5° ＝曲がり 1 回に数えない）・前後の線の半分まで。
 *  元の線からのずれは段差の長さ未満＝新しい道は足さない。網・距離（len）は変えない。
 *  L09 案B（11-30「同じ形すべて」）: 斜めの片側の線が STEP_RUN 倍より短く、その線の向こうの角から守る点（扉・つなぎ目など）へ
 *  横へ曲がる時は、斜めをその角まで延ばす（角の点そのものを斜めの端にする＝短い線と段差の間にできていた小さな折れを 1 本にまとめる）。
 *  延ばした先も元の線の角＝新しい道は足さない。1 つの点は 1 つの斜めにしか使わない（used）。 */
export const STEP_MAX_M = 3;
const STEP_RUN = 3;
function smoothSteps(p      , f           )                            {
  const v = p, n = v.length;
  const dir = (a    , b    )                           => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return l < 1e-9 ? [0, 0, 0] : [dx / l, dy / l, l]; };
  const rep = new Map                                ();
  const used = new Array         (n).fill(false);
  for (let i = 1; i + 2 < n; i++) {
    if (f[i - 1] || f[i] || f[i + 1] || f[i + 2] || used[i - 1] || used[i]) continue;
    const u = dir(v[i - 1], v[i]), s = dir(v[i], v[i + 1]), w = dir(v[i + 1], v[i + 2]);
    if (!u[2] || !s[2] || !w[2] || s[2] >= STEP_MAX_M) continue;
    if (u[0] * w[0] + u[1] * w[1] <= TURN_DOT || Math.abs(s[0] * u[0] + s[1] * u[1]) >= 0.9) continue;
    const d1 = Math.min(STEP_RUN * s[2], u[2] / 2), d2 = Math.min(STEP_RUN * s[2], w[2] / 2);
    let a = i, k = 2, q0     = [v[i][0] - u[0] * d1, v[i][1] - u[1] * d1], q1     = [v[i + 1][0] + w[0] * d2, v[i + 1][1] + w[1] * d2];
    // L09 案B: 後ろ側の線が短く（d2 が STEP_RUN 倍に届かない）、その先 v[i+3] が守る点で v[i+2] から横へ曲がる時は、斜めを角 v[i+2] まで
    if (d2 < STEP_RUN * s[2] && i + 3 < n && f[i + 3]) { const x = dir(v[i + 2], v[i + 3]); if (x[2] && Math.abs(x[0] * w[0] + x[1] * w[1]) < 0.9) { q1 = v[i + 2]; k = 3; } }
    // 前側も同じ（手前 v[i-2] が守る点で、まだ斜めに使っていず、そこから横へ来る時は、斜めを角 v[i-1] から）
    if (d1 < STEP_RUN * s[2] && i - 2 >= 0 && f[i - 2] && !used[i - 2]) { const x = dir(v[i - 2], v[i - 1]); if (x[2] && Math.abs(x[0] * u[0] + x[1] * u[1]) < 0.9) { q0 = v[i - 1]; a = i - 1; k += 1; } }
    rep.set(a, { k, q: [q0, q1] });
    for (let j = a; j < a + k; j++) used[j] = true;
  }
  if (!rep.size) return { p: v, f };
  const o       = [], of            = [];
  for (let i = 0; i < n; i++) {
    const r = rep.get(i);
    if (r) { o.push(...r.q); of.push(false, false); i += r.k - 1; continue; }
    o.push(v[i]); of.push(f[i]);
  }
  return { p: o, f: of };
}

/** 要望G (B)-2（テイトさん 2026-12-01「斜めを入れる」）: smoothSteps の後に残った段差（1 階・横ずれ B2_MAX_M 未満）の 2 つの角を、
 *  前後のまっすぐな線の上へずらして 1 本の斜めにする。向きの変わりは B2_DEG[0]（約 9.5°＝曲がり 1 回に数えない）、だめなら B2_DEG[1]。
 *  条件＝前後の線が同じ向き（TURN_DOT）・段差の線が横向き（smoothSteps と同じ）・2 つの角が守る点でない。
 *  前後の線の向こうの端から B2_END_M は残す（扉・つなぎ目・机の席は動かない）。
 *  斜めにしてよいかは描く時に決める（座標の表は持たない）: 斜めの線を CLEAR_STEP ごとに見て、
 *   ・出発・行き先以外の机の体（向きの前 BODY_FRONT・後ろ BODY_BACK・横 BODY_SIDE の四角／向きの無い机は ±BODY_SIDE）に入らない
 *     （机の体はさらに四方へ DIAG_MARGIN＝0.3 m 広げて見る＝斜めが机のすぐ脇をかすめない。テイトさん 2026-12-02「0.3 m」・ノート 126。
 *      入る斜めは使わず段差のまま＝長さ・赤は変わらない。0 に戻すと check-route-draw-clear の「near」が赤）
 *   ・どの点も館の四角の中で、館のまとまり（groups）が全部同じ（壁をまたがない・館の外は壁の形が分からないので斜めにしない）
 *  時だけ。網・距離（len）・曲がりの数・通路は変えない（描く線だけ）。網（L.G）が無い時は今までどおり（斜めにしない）。
 *  検査＝scripts/check-route-draw-clear.mjs（机の体と館の四角を検査が自分で作る）。 */
const B2_MAX_M = 15;
const B2_DEG = [9.5, 25];
const B2_END_M = 0.05;
const BODY_FRONT = 0.2, BODY_BACK = 0.7, BODY_SIDE = 0.9, BODY_CS = 4, CLEAR_STEP = 0.05;
const DIAG_MARGIN = 0.3; // 斜めの余白（机の体の四方へ）。テイトさん 2026-12-02「0.3 m」・ノート 126
                                             
                                                                                            
const CLEAR = new WeakMap                            ();
const deskKey = (d                             ) => `${d.h}|${d.c}|${d.n}`;
function clearMap(G       )           {
  const D = G.data;
  const had = CLEAR.get(D);
  if (had) return had;
  const grid = new Map                                  ();
  for (const [h, cols] of Object.entries(D.desks ?? {})) for (const [c, arr] of Object.entries(cols)) arr.forEach((q, i) => {
    const f = D.face?.[h]?.[c]?.[i];
    let r       = [q[1] - BODY_SIDE, q[2] - BODY_SIDE, q[1] + BODY_SIDE, q[2] + BODY_SIDE];
    if (f) {
      const ax = Math.abs(f[1]) >= Math.abs(f[2]) ? 0 : 1, sg = Math.sign(ax === 0 ? f[1] : f[2]) || 1, P     = [q[1], q[2]];
      const lo     = [0, 0], hi     = [0, 0];
      lo[ax] = P[ax] + Math.min(sg * BODY_FRONT, -sg * BODY_BACK); hi[ax] = P[ax] + Math.max(sg * BODY_FRONT, -sg * BODY_BACK);
      lo[1 - ax] = P[1 - ax] - BODY_SIDE; hi[1 - ax] = P[1 - ax] + BODY_SIDE;
      r = [lo[0], lo[1], hi[0], hi[1]];
    }
    r = [r[0] - DIAG_MARGIN, r[1] - DIAG_MARGIN, r[2] + DIAG_MARGIN, r[3] + DIAG_MARGIN];
    const x = { k: deskKey({ h, c, n: q[0] }), r };
    for (let gx = Math.floor(r[0] / BODY_CS); gx <= Math.floor(r[2] / BODY_CS); gx++) for (let gy = Math.floor(r[1] / BODY_CS); gy <= Math.floor(r[3] / BODY_CS); gy++) {
      const g = `${gx},${gy}`, a = grid.get(g);
      if (a) a.push(x); else grid.set(g, [x]);
    }
  });
  const R = Object.entries(D.halls ?? {}).map(([h, r]) => [G.groupOf[h] ?? h, Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])]         );
  const where = (q    ) => {
    const o           = [];
    for (const [g, x0, y0, x1, y1] of R) if (q[0] >= x0 - 1e-6 && q[0] <= x1 + 1e-6 && q[1] >= y0 - 1e-6 && q[1] <= y1 + 1e-6 && !o.includes(g)) o.push(g);
    return o.sort().join(',');
  };
  const m = { grid, where };
  CLEAR.set(D, m);
  return m;
}
/** a → b の斜めが、skip 以外の机の体に入らず、1 つの館のまとまりの中だけを通るか。 */
function clearLine(M          , a    , b    , skip             )          {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / CLEAR_STEP));
  let g0                = null;
  for (let k = 0; k <= n; k++) {
    const q     = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    const g = M.where(q);
    if (!g || (g0 !== null && g !== g0)) return false;
    g0 = g;
    for (const x of M.grid.get(`${Math.floor(q[0] / BODY_CS)},${Math.floor(q[1] / BODY_CS)}`) ?? [])
      if (!skip.has(x.k) && q[0] > x.r[0] && q[0] < x.r[2] && q[1] > x.r[1] && q[1] < x.r[3]) return false;
  }
  return true;
}
const dirOf = (a    , b    )                           => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return l < 1e-9 ? [0, 0, 0] : [dx / l, dy / l, l]; };
                                                 
function diagSteps(p      , f           , cx         )       {
  const v = p.slice(), fx = f.slice();
  let M                  = null;
  for (let i = 1; i + 2 < v.length; i++) {
    if (fx[i] || fx[i + 1]) continue;
    const u = dirOf(v[i - 1], v[i]), s = dirOf(v[i], v[i + 1]), w = dirOf(v[i + 1], v[i + 2]);
    if (!u[2] || !s[2] || !w[2] || s[2] >= B2_MAX_M) continue;
    if (u[0] * w[0] + u[1] * w[1] <= TURN_DOT || Math.abs(s[0] * u[0] + s[1] * u[1]) >= 0.9) continue;
    const dx = v[i + 1][0] - v[i][0], dy = v[i + 1][1] - v[i][1];
    const along = u[0] * dx + u[1] * dy, h = Math.abs(u[0] * dy - u[1] * dx);
    const m1 = Math.max(0, u[2] - B2_END_M), m2 = Math.max(0, w[2] - B2_END_M);
    for (const deg of B2_DEG) {
      const T = Math.max(0, h / Math.tan((deg * Math.PI) / 180) - along);
      if (T > m1 + m2) continue;
      let d1 = Math.min(m1, T / 2), d2 = T - d1;
      if (d2 > m2) { d2 = m2; d1 = T - d2; }
      const Q0     = [v[i][0] - u[0] * d1, v[i][1] - u[1] * d1], Q1     = [v[i + 1][0] + w[0] * d2, v[i + 1][1] + w[1] * d2];
      if (!clearLine((M ??= clearMap(cx.G)), Q0, Q1, cx.skip)) continue;
      // 斜めの両端は次の段差の角にしない（斜めを重ねない）
      v[i] = Q0; v[i + 1] = Q1; fx[i] = fx[i + 1] = true;
      i++;
      break;
    }
  }
  return v;
}

/** Rev1082 ア（7 の条件 1）: 描く線で消したりまとめたりしない点（守る点）。
 *  始点・終点（線の端＝机の席・階の切り替え）／扉・シャッターの線（ids が O 番号・S-O、シャッターの枝 'spur'）は全部の点／
 *  網の点で札（tag）のあるもの（扉・つなぎ目 joint・机）／線の種類（kind）か ids が変わる点（館の出入り口・ブリッジ・北コンコースの出入り口）。 */
const DOOR_ID = /^(O\d+|S-O)/;
const idsKey = (e      ) => (e.ids ?? []).slice().sort().join('+');
                                                                              
function appendStep(cur         , s      , p      ) {
  const all = s.e.kind === 'spur' || (s.e.ids ?? []).some((id) => DOOR_ID.test(id));
  if (!cur.p.length) { cur.p.push(p[0]); cur.fx.push(true); }
  else if (cur.last) {
    const q = cur.last;
    if (q.b.tag || s.a.tag || q.e.kind !== s.e.kind || idsKey(q.e) !== idsKey(s.e)) cur.fx[cur.fx.length - 1] = true;
  }
  if (all) cur.fx[cur.fx.length - 1] = true;
  for (let i = 1; i < p.length; i++) { cur.p.push(p[i]); cur.fx.push(all); }
  cur.last = s;
}
/** 描く線の仕上げ: 棘を落とす（ア-1）→ 同じ向きの点をまとめる（ア-2）→ 短い段差を斜めにする（ア-3）
 *  → 残った段差を机・壁に当たらない時だけ斜めにする（要望G (B)-2・1 階だけ・cx が無い時はしない）。守る点は動かさない。 */
function tidyRun(r         , cx                )                             {
  if (r.fx.length) { r.fx[0] = true; r.fx[r.fx.length - 1] = true; }
  const a = dropSpikesF(r.p, r.fx), b = mergeStraight(a.p, a.f), c = smoothSteps(b.p, b.f);
  return { floor: r.floor, p: cx && r.floor === 1 ? diagSteps(c.p, c.f, cx) : c.p };
}
const drawCtx = (L     , G                   )                 => (G ? { G, skip: new Set([L.from, L.to].filter(Boolean).map(deskKey)) } : null);

/** 経路の線を階ごとにまとめる（real_template.html の polylines）。 */
export function polylines(L     )                               {
  const out            = [];
  let cur                 = null;
  for (const s of L.steps) {
    const p       = s.e.pts ? s.e.pts : [[s.a.x, s.a.y], [s.b.x, s.b.y]];
    if (!cur || cur.floor !== s.e.floor) { cur = { floor: s.e.floor, p: [], fx: [], last: null }; out.push(cur); }
    appendStep(cur, s, p);
  }
  const cx = drawCtx(L, L.G);
  return out.map((r) => tidyRun(r, cx));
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
  const polys            = [];
  const gates              = [];
  let cur                 = null;
  const add = (floor        , s      , p      ) => {
    if (!cur || cur.floor !== floor) { cur = { floor, p: [], fx: [], last: null }; polys.push(cur); }
    appendStep(cur, s, p);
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
        if (fromDesk) { add(1, s, inside); cur = null; } else { cur = null; add(1, s, inside.slice().reverse()); }
        continue;
      }
    }
    add(s.e.floor, s, s.e.pts ? s.e.pts : [[s.a.x, s.a.y], [s.b.x, s.b.y]]);
  }
  const cx = drawCtx(L, DG.G);
  return { polys: polys.map((r) => tidyRun(r, cx)), gates };
}
