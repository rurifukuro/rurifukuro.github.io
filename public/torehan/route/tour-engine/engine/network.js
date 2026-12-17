// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/network.ts sha1=1d3cd173f49919ff4ccc9d2bcb92863e0fefef9b
/** route/network.ts — 巡回ルートの通路網（グラフ）を作る（Rev1012・コミケ回のビッグサイト）
 *
 *  正典＝`_assistant_images/bigsite_route/部品/real_template.html` の build(false)（モック ㉑〜㉖ の赤ルートと同じ計算）。
 *  焼き込みデータ＝`src/data/routeNetwork.bigsight.json`（会場の形・scripts/gen-route-network.mjs の生成物）
 *    ＋回ごとの机 `src/data/routeDesks/<回>.json`（scripts/gen-route-desks.mjs の生成物）＝Rev1024。
 *
 *  🔴 このファイル（と route/ の他のファイル）は node_modules も json も import しない＝検査スクリプト
 *     （scripts/check-route-*.mjs）が Node でそのまま読めるようにする。データは引数で受け取る。
 *
 *  ■ シャッター: OK-94（シャッターは通れない）＝通れないシャッターは、館の中と外を行き来する出入口に使わない。
 *    館に出入りするのは入口と、通れる印（passable）のシャッター＝シャッターサークルの無いシャッター（ユーザー 2026-11-23
 *    「シャッターサークルが無いところは通れる」）だけ。シャッターの机へは館の外の通路から入り、机の点は行き止まり
 *    ＝シャッターを通る道にはならない（Rev1035・gates）。数えるのは check:route-walls（Rev1033）。
 *  ■ 青（非常口を使うルート）は作らない＝モック ㉑〜㉖ に青が無い。build の withExits は持たない。
 */

                                  

                                                                                                                                          
                                                                                                                              
                            
                                                               
                                                                                                                          
 
/** 会場の形（`src/data/routeNetwork.bigsight.json`）。回に依らない。机は持たない（Rev1024）。 */
                             
                                                    
                                                          
                                             
                           
                     
                     
                                                                                                                                         
                                                                               
 
/** 机の表＝館 → 列 → [番号, x(m), y(m)]（Rev1024: 回ごとのファイル `src/data/routeDesks/<回>.json` の desks）。 */
                                                                                        
/** 机の前の向き 1 件＝[番号, 向き x, 向き y, 種類]（route/desks.ts の RouteDeskFace と同じ形。desks.ts を import しないためここにも置く）。 */
                                                         
/** 会場の形＋その回の机（route/desks.ts の withDesks で作る）。 */
                                                      
                        
                                                                           
                                                     
                                                                                
                                                              
 

/** 日ごとの通行止め・重み（docs/route_weights/<event>/day<N>.json の中身）。 */
                               
                                                                                              
                                                                                             
                                                                                                    
                                                                            
                                                                                    
                  
                                                                                          
                                                         
                                                  
 
export const NO_WEIGHTS               = { closures: [], oneway: [], weights: {} };

                                                                              
                       
                                                                                      
                                                                 
                                                                                
             
                                        
                
                               
               
                                  
                                
 
/** L08: 辺の費用（道を選ぶ時の重み）。無ければ長さ。 */
export const edgeCost = (e      ) => e.c ?? e.w;
                                                                        
                                                                                                    
/** 線に沿って測る軸（0＝x・1＝y）。縦横の線は線の向き。斜めの線（diag・机のまわりの通路だけ）は長く動く方の軸。 */
export const alongAxis = (sg                               )        => {
  const [A, B] = sg.ab;
  return sg.diag ? (Math.abs(B[0] - A[0]) >= Math.abs(B[1] - A[1]) ? 0 : 1) : A[1] === B[1] ? 0 : 1;
};
/** 🔴 Rev1035（不明点 8(a)）: 通れないシャッター 1 枚ぶんの「外の入口」。
 *  シャッターの机（前が館の外）だけが、ここから外の通路へ出入りする＝机の点は行き止まり（つなぎ線 1 本だけ）なので、
 *  シャッターを通って館の中と外を行き来する道にはならない（OK-94 は変わらない＝scripts/check-route-walls.mjs が、机の点が行き止まりの時だけ越えてよいと数える）。 */
                       
                        
                                           
                                                   
                             
                               
          
                          
              
 
                        
                                                             
                                  
                         
                                               
                
                                                                                          
                                                                                              
                                                                                      
                                  
 

export const dist = (a                          , b                          ) => Math.hypot(a.x - b.x, a.y - b.y);
export const plen = (p      ) => {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
};
const mid = (o              )     => [(o.p0[0] + o.p1[0]) / 2, (o.p0[1] + o.p1[1]) / 2];

export const LINK_JA                         = {
  'K-ギャラリア': 'ギャラリア（東の大通路）', 'K-アトリウム': '西1・西2 の間', 'K-2F-東西': '階段 → 2F の渡り廊下 → 階段',
  'K-O37': '南1 ③ の通路', 'K-1F-西東': '1F 西1 の西側の外 → 東1〜3 の上の通路',
  'K-2F-南東': '南2 の東の外の階段（O39 の外）→ 2F の渡り廊下 → 階段',
  'K-1F-西東-東1': '1F 西1 の西側の外 → 東ターミナル前 → 東1 の右の通路', 'K-1F-東3ギャラリア': '東1〜3 の左の外の通路 → ギャラリア',
  'K-1F-東待機列': '東の待機列 → 岸壁沿い → 道路 → 東1〜3 の左の外の通路',
  // 要望L（2026-12-02）: 西1 と西2 の間の中央通路（館の中の境の通路の上の端 → 上の外の通路）
  'K-1F-西中央通路': '西1 と西2 の間の中央通路 → 上の外の通路',
  'K-1F-アトリウム-中央通路': 'アトリウム（降りた所 → 西1 と西2 の間の中央通路）',
  'K-1F-アトリウム-O46': 'アトリウム（降りた所 → 西1 の入口 O46）',
  'K-1F-アトリウム-O47': 'アトリウム（降りた所 → 西1 の入口 O47）',
  'K-1F-アトリウム-O48': 'アトリウム（降りた所 → 西1 の入口 O48）',
  'K-1F-アトリウム-O49': 'アトリウム（降りた所 → 西2 の入口 O49）',
  'K-1F-アトリウム-O50': 'アトリウム（降りた所 → 西2 の入口 O50）',
  'K-1F-アトリウム-O51': 'アトリウム（降りた所 → 西2 の入口 O51）',
  // Rev1057（要望F）: 西南のアーリー入場（網の辺にはしない＝出発点の線だけ）
  // Rev1063: 区間3＝屋上の線そのものを東の階段まで延ばした（K-2F-南東 に合流しない）／② の降り口＝南2 の館内のエスカレーター（候補 B）
  // Rev1081: ①② はサークルのルートに使わない（データは残す）。アーリー入場は南 2F の廊下（K-2F-南東）の 1 点から＝westSouthEarly.ts
  'K-4F-西屋上アーリー': '西の館の屋上（4F）→ 企業の出入口の横 → コの字のエスカレーターで 2F → 2F の北コンコースとブリッジ → エスカレーターで 1F（東の階段）（南 4F の企業の屋上待機・アプリでは使わない）',
  'K-2F-南アーリー': '南の館の屋内 2F → 南2 ホールの中のエスカレーター（階段の横）で 1F → 南2 の右の外の通路（O39 の外）（Rev1081 からサークルのルートに使わない）',
};
const layerKind = (ly        )           => (ly.startsWith('g:') ? 'interior' : 'concourse');
const layerLab = (ly        ) => (ly.startsWith('g:') ? ly.slice(2) : LINK_JA[ly.slice(2)] ?? ly.slice(2));

/** 🔴 1214-n14: diag＝斜めの線。手で描いた通路の線（docs/route_aisles/）の斜めの机の並びの前だけに在る（東7）。縦横の線には付けない＝今までと同じ式で扱う。 */
                                                                                
                                                                                              

/** 斜めの線 a–b と線 c–d の交点。端の許しは DIAG_TOL（正典から作る時に座標を 0.01 m に丸めるので、端が線の上からわずかにずれる）。 */
const DIAG_TOL = 0.05;
function diagCross([a, b]          , [c, d]          )            {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  const lr = Math.hypot(rx, ry), ls = Math.hypot(sx, sy);
  if (!(lr > 0 && ls > 0) || Math.abs(den) < 1e-6 * lr * ls) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  const et = DIAG_TOL / lr, eu = DIAG_TOL / ls;
  return t < -et || t > 1 + et || u < -eu || u > 1 + eu ? null : [a[0] + t * rx, a[1] + t * ry];
}
/** 斜めの線へ水平・垂直だけで下ろした時のいちばん近い点（下ろせない時は端へ L 字）。 */
function nearestOnDiag([A, B]          , P    )                                  {
  const dx = B[0] - A[0], dy = B[1] - A[1], tx = (P[0] - A[0]) / dx, ty = (P[1] - A[1]) / dy;
  const cand       = [A, B];
  if (ty >= 0 && ty <= 1) cand.unshift([A[0] + ty * dx, P[1]]);
  if (tx >= 0 && tx <= 1) cand.unshift([P[0], A[1] + tx * dy]);
  let F = cand[0], c = Infinity;
  for (const q of cand) { const m = Math.abs(q[0] - P[0]) + Math.abs(q[1] - P[1]); if (m < c - 1e-9) { F = q; c = m; } }
  return { F, pts: F[0] === P[0] || F[1] === P[1] ? [P, F] : [P, [F[0], P[1]], F], c };
}

/** 点 P を、線の集まりのいちばん近い線へ「水平・垂直だけ」でつなぐ（線の外なら L 字）。 */
export function nearestOn                                         (segs     , P    )                                                {
  let best                                                = null;
  for (const sg of segs) {
    if (sg.diag) { const q = nearestOnDiag(sg.ab, P); if (!best || q.c < best.c) best = { sg, ...q }; continue; }
    const [A, B] = sg.ab, hz = A[1] === B[1];
    let F    , pts      ;
    if (hz) {
      const lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]), fx = Math.max(lo, Math.min(hi, P[0]));
      F = [fx, A[1]]; pts = fx === P[0] ? [P, F] : [P, [fx, P[1]], F];
    } else {
      const lo = Math.min(A[1], B[1]), hi = Math.max(A[1], B[1]), fy = Math.max(lo, Math.min(hi, P[1]));
      F = [A[0], fy]; pts = fy === P[1] ? [P, F] : [P, [P[0], fy], F];
    }
    const c = Math.abs(P[0] - F[0]) + Math.abs(P[1] - F[1]);
    if (!best || c < best.c) best = { sg, F, pts, c };
  }
  return best;
}
                     

/** 通路網を作る（real_template.html の build(false) の移植＋通行止め・重み・一方通行）。 */
export function buildGraph(D                  , W               = NO_WEIGHTS)        {
  const N          = [], adj           = [], key = new Map                ();
  const closed = new Set(W.closures);
  const groupOf                         = {};
  for (const g of D.groups) for (const h of g.halls) groupOf[h] = g.key;
  const OP                               = {};
  for (const o of D.openings) OP[o.id] = o;
  const USE = (k           ) => k.route_use && !D.net.disabled_links.includes(k.id) && !closed.has(k.id);
  const nd = (x        , y        , tag         ) => {
    const k = Math.round(x * 2) + ',' + Math.round(y * 2);
    let i = key.get(k);
    if (i === undefined) { i = N.length; N.push({ i, x, y, tag }); adj.push([]); key.set(k, i); } else if (tag && !N[i].tag) N[i].tag = tag;
    return i;
  };
  const mult = (ids          ) => ids.reduce((m, id) => m * (W.weights[id] ?? 1), 1);
  const oneway = new Map(W.oneway.map((o) => [o.id, o.dir]         ));
  // useOw=false＝一方通行を見ない（連絡路の端から館内・通路の線へつなぐ短い線。向きを付けると上り口へ入れなくなる＝Rev1052）
  // L08（§3-1）: w＝長さだけ。重み（mult）は費用 c にだけ掛ける（重みが 1 の線は c を持たない＝今までと同じ）。作った辺を返す（混雑回避の倍率を後で掛ける）。
  const ed = (a        , b        , kind          , lab        , floor = 1, pts              = null, ids           = [], useOw = true)         => {
    if (a === b) return [];
    if (ids.some((id) => closed.has(id))) return [];
    const w = pts ? plen(pts) : dist(N[a], N[b]), m = mult(ids);
    const cc = m !== 1 ? { c: w * m } : {};
    const ow = useOw ? ids.map((id) => oneway.get(id)).find(Boolean) : undefined;
    const made         = [];
    if (ow !== 'reverse') { const e       = { to: b, w, kind, lab, floor, pts, ids, fwd: true, ...cc }; adj[a].push(e); made.push(e); }
    if (ow !== 'forward') { const e       = { to: a, w, kind, lab, floor, pts: pts ? pts.slice().reverse() : null, ids, fwd: false, ...cc }; adj[b].push(e); made.push(e); }
    return made;
  };
  let segs        = [];
  for (const [ly, list] of Object.entries(D.net.layers)) for (const ab of list) segs.push({ ly, ab, cut: [] });
  // 🔴 Rev1034（不明点 9）: 机の在る館は、館の中の線を「机のまわりの通路の線」（D.aisles・scripts/route-aisles.mjs）に差し替える。
  //    以前の館の中の線は机の列と無関係に引かれていて、机の上を通っていた（＝机を突っ切るルート）。
  //    会場の形の線は、その館の四角の中の部分だけ消す（四角の外＝館どうしのつなぎ・机の無い館は残す）。
  //    切り口の点は、あとで同じ館群のいちばん近い通路の線へつなぐ（stubs）。
  const stubs                          = [];
  if (D.aisles) {
    const AH = Object.keys(D.aisles).filter((h) => D.halls[h] && groupOf[h]);
    const rectOf = (h        ) => { const r = D.halls[h]; return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])]; };
    const kept        = [];
    for (const sg of segs) {
      const rs = sg.ly.startsWith('g:') ? AH.filter((h) => 'g:' + groupOf[h] === sg.ly).map(rectOf) : [];
      if (!rs.length) { kept.push(sg); continue; }
      const [A, B] = sg.ab, c = A[1] === B[1] ? 0 : 1, o = 1 - c, lo = Math.min(A[c], B[c]), hi = Math.max(A[c], B[c]);
      let iv                     = [[lo, hi]];
      for (const r of rs) {
        if (A[o] < r[o] - 0.01 || A[o] > r[o + 2] + 0.01) continue;
        iv = iv.flatMap(([u, v])                     => (r[c + 2] <= u || r[c] >= v ? [[u, v]] : ([[u, Math.min(v, r[c])], [Math.max(u, r[c + 2]), v]]                      ).filter(([p, q]) => q - p > 1e-6)));
      }
      const at = (t        )     => (c === 0 ? [t, A[1]] : [A[0], t]);
      for (const [u, v] of iv) {
        if (v - u < 0.5) continue;
        kept.push({ ly: sg.ly, ab: [at(u), at(v)], cut: [] });
        if (u > lo + 1e-6) stubs.push({ P: at(u), ly: sg.ly });
        if (v < hi - 1e-6) stubs.push({ P: at(v), ly: sg.ly });
      }
    }
    for (const h of AH) for (const a of D.aisles[h]) kept.push({ ly: 'g:' + groupOf[h], ab: [[a[0], a[1]], [a[2], a[3]]], cut: [], aisle: true, ...(a[0] !== a[2] && a[1] !== a[3] ? { diag: true          } : {}) });
    segs = kept;
  }
  const within = (v        , a        , b        ) => v >= Math.min(a, b) - 0.01 && v <= Math.max(a, b) + 0.01;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const s1 = segs[i], s2 = segs[j];
    if (s1.ly !== s2.ly) continue;
    if (s1.diag || s2.diag) {
      const q = diagCross(s1.ab, s2.ab);
      if (q) { s1.cut.push(q); s2.cut.push(q); }
      continue;
    }
    const h1 = s1.ab[0][1] === s1.ab[1][1], h2 = s2.ab[0][1] === s2.ab[1][1];
    if (h1 !== h2) {
      const H = h1 ? s1 : s2, V = h1 ? s2 : s1, x = V.ab[0][0], y = H.ab[0][1];
      if (within(x, H.ab[0][0], H.ab[1][0]) && within(y, V.ab[0][1], V.ab[1][1])) { s1.cut.push([x, y]); s2.cut.push([x, y]); }
    } else {
      const c = h1 ? 1 : 0, o = 1 - c;
      if (Math.abs(s1.ab[0][c] - s2.ab[0][c]) > 0.01) continue;
      for (const q of s2.ab) if (within(q[o], s1.ab[0][o], s1.ab[1][o])) s1.cut.push(q);
      for (const q of s1.ab) if (within(q[o], s2.ab[0][o], s2.ab[1][o])) s2.cut.push(q);
    }
  }
  const segsOf = (ly        ) => segs.filter((s) => s.ly === ly);
  const attach                                              = [];
  const hook = (P    , tag        , ly        , ids          , useOw = true) => {
    const b = nearestOn(segsOf(ly), P);
    if (!b) return;
    b.sg.cut.push(b.F);
    attach.push([nd(P[0], P[1], tag), ly, b.pts, ids, useOw]);
  };
  // Rev1034: 切り口の点を、同じ館群の通路の線へつなぐ（館の外から来た線が館の四角の縁で終わる所）。
  for (const s of stubs) {
    const b = nearestOn(segsOf(s.ly).filter((q) => q.aisle), s.P);
    if (!b) continue;
    b.sg.cut.push(b.F);
    attach.push([nd(s.P[0], s.P[1]), s.ly, b.pts, [], true]);
  }
  const open = D.openings.filter((o) => isOpenable(o) && !closed.has(o.id));
  const extra                       = {};
  const add = (pid        , P    ) => (extra[pid] = extra[pid] || []).push(P);
  const gates         = [];
  for (const sp of D.paths.filter((p) => p.kind === 'spur')) {
    const o = OP[sp.connects [0]];
    // 🔴 Rev1035（不明点 8(a)）: 通れないシャッターは館の中へはつながない＝枝の先を外の通路の上の点にしておくだけ。
    //    机（シャッターの机）からの線は router.ts の addDesks が、シャッターの外 1 m → 枝 → 外の通路でつなぐ。
    if (o && o.kind === 'shutter' && !o.passable && !closed.has(o.id) && !closed.has(sp.id) && !closed.has(sp.connects [1]) && sp.pts.length >= 2) {
      const e = sp.pts[sp.pts.length - 1], a = sp.pts[0], b = sp.pts[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 1e-6) {
        add(sp.connects [1], e);
        gates.push({ id: o.id, hall: o.hall, p0: o.p0, p1: o.p1, spurId: sp.id, spur: sp.pts, out: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], end: -1 });
      }
      continue;
    }
    if (!o || !(o.kind === 'shutter' && o.passable) || closed.has(o.id)) continue;
    const e = sp.pts[sp.pts.length - 1];
    add(sp.connects [1], e);
    const m = mid(o);
    ed(nd(m[0], m[1], o.id), nd(e[0], e[1]), 'spur', 'シャッター ' + o.id + (o.label ? '（' + o.label + '）' : ''), 1, sp.pts.length > 2 ? sp.pts : null, [o.id, sp.id]);
  }
  // 🔴 Rev1052: つなぎ目（joint）に線（D.net.walk）があれば、点ではなく線の 1 本の辺でつなぐ＝辺が ids [k.id] を持つ
  //    ＝docs/route_weights の oneway・closures・weights が効く（点でつなぐと辺が無く、oneway が効かなかった）。
  //    線の両端は k.paths のどれかの外の通路の上（その通路をそこで切る）。乗っていない端があれば、その連絡路は使わない。
  const onPath = (pid        , q    ) => {
    const p = D.paths.find((x) => x.id === pid);
    if (!p) return false;
    const [A, B] = [p.pts[0], p.pts[p.pts.length - 1]];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L < 1e-6) return false;
    const t = ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1])) / (L * L);
    const cx = (q[0] - A[0]) * (B[1] - A[1]) - (q[1] - A[1]) * (B[0] - A[0]);
    return t >= -1e-6 && t <= 1 + 1e-6 && Math.abs(cx) / L < 0.05;
  };
  for (const k of D.links) if (USE(k) && k.kind === 'joint') {
    const wp = D.net.walk[k.id];
    if (!wp) { for (const pid of k.paths ?? []) add(pid, k.pt ); continue; }
    const A = wp[0], B = wp[wp.length - 1];
    // Rev1055（要望 D）: 端を ends で書く連絡路（'p:<外の通路>'＝その通路を切る／'K-…'・'c:…'・'g:…'＝その連絡帯・館群の線へつなぐ）。
    //    例＝K-1F-東3ギャラリア（東1〜3 の左の外の通路の下の端 → ギャラリア）。端が通路の上に無い・閉じていれば使わない。
    if (k.ends) {
      const E = [A, B];
      if (k.ends.some((e, i) => (e.startsWith('p:') ? closed.has(e.slice(2)) || !onPath(e.slice(2), E[i]) : closed.has(e)))) continue;
      k.ends.forEach((e, i) => { if (e.startsWith('p:')) add(e.slice(2), E[i]); else hook(E[i], 'joint', e.startsWith('c:') || e.startsWith('g:') ? e : 'c:' + e, [k.id], false); });
      ed(nd(A[0], A[1]), nd(B[0], B[1]), 'outside', LINK_JA[k.id] || k.id, k.floor ?? 1, wp, [k.id]);
      continue;
    }
    const pa = (k.paths ?? []).find((pid) => !closed.has(pid) && onPath(pid, A)), pb = (k.paths ?? []).find((pid) => !closed.has(pid) && onPath(pid, B));
    if (!pa || !pb) continue;
    add(pa, A); add(pb, B);
    ed(nd(A[0], A[1]), nd(B[0], B[1]), 'outside', LINK_JA[k.id] || k.id, k.floor ?? 1, wp, [k.id]);
  }
  // 🔴 Rev1033（不明点 18）: 館をまたぐ連絡（portal）は「出入口の外側 → 相手の館群の外の通路」へつなぐ。
  //    以前は出入口の真ん中から相手の館群の館内の線へ直線でつないでいた＝K-O37（南1 ③）が 西2 の上の壁を越えていた。
  //    いまは出入口の外の点（スパーの先・無ければ出入口の真ん中）から、相手の館群の外の通路へ水平・垂直だけでつなぐ。
  //    相手の館へ入るのはその館の通れる出入口から（壁・閉じたシャッターは越えない＝scripts/check-route-walls.mjs が数える）。
  for (const k of D.links) if (USE(k) && k.kind === 'portal') {
    const o = OP[k.opening ];
    if (!o || !open.includes(o)) continue;
    const sp = D.paths.find((p) => p.kind === 'spur' && p.connects?.[0] === o.id && !closed.has(p.id));
    const A = sp ? sp.pts[sp.pts.length - 1] : mid(o);
    for (const g of k.groups ?? []) {
      if (g === groupOf[o.hall]) continue;
      const cand = D.paths
        .filter((p) => p.kind === 'outside' && p.group === g && !closed.has(p.id))
        .map((p) => ({ id: p.id, ab: [p.pts[0], p.pts[p.pts.length - 1]]             }));
      const b = nearestOn(cand, A);
      if (!b) continue;
      if (wallCrossings(D, groupOf, b.pts, [o.id], closed).length) continue;
      add(b.sg.id, b.F);
      ed(nd(A[0], A[1]), nd(b.F[0], b.F[1]), 'outside', LINK_JA[k.id] ?? k.id, 1, b.pts.length > 2 ? b.pts : null, [o.id, k.id]);
    }
  }
  // Rev1052: 階段の端が外の通路（'p:<通路の id>'）なら、その点で通路を切る＝階段の点がそのまま外の通路の点になる（館の中を通らない）。
  //    端が通路の上に無ければ、その連絡路は使わない（下の walkway の段で外す）。
  const walkOk = new Set        ();
  for (const k of D.links) if (USE(k) && k.kind === 'walkway') {
    const wp = D.net.walk[k.id] || k.pts , ends = [wp[0], wp[wp.length - 1]];
    const bad = k.ends .some((e, i) => e.startsWith('p:') && (closed.has(e.slice(2)) || !onPath(e.slice(2), ends[i])));
    if (bad) continue;
    k.ends .forEach((e, i) => { if (e.startsWith('p:')) add(e.slice(2), ends[i]); });
    walkOk.add(k.id);
  }
  for (const P of D.paths.filter((p) => p.kind === 'outside')) {
    const [A, B] = P.pts, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ps = [A, B, ...(extra[P.id] || [])]
      .map((q) => [q, ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1])) / L]         )
      .sort((a, b) => a[1] - b[1]);
    for (let i = 1; i < ps.length; i++) ed(nd(ps[i - 1][0][0], ps[i - 1][0][1]), nd(ps[i][0][0], ps[i][0][1]), 'outside', '外の通路', 1, null, [P.id]);
  }
  for (const g of gates) { const e = g.spur[g.spur.length - 1]; g.end = nd(e[0], e[1]); }
  for (const o of open) {
    const m = mid(o);
    nd(m[0], m[1], o.id);
    hook(m, o.id, 'g:' + groupOf[o.hall], [o.id]);
  }
  for (const k of D.links) if (USE(k) && k.kind === 'concourse') for (const id of k.members ?? []) {
    if (!OP[id] || closed.has(id)) continue;
    hook(mid(OP[id]), id, 'c:' + k.id, [id, k.id]);
  }
  for (const k of D.links) if (USE(k) && k.kind === 'walkway' && walkOk.has(k.id)) {
    const wp = D.net.walk[k.id] || k.pts , A = wp[0], B = wp[wp.length - 1];
    const a = nd(A[0], A[1], 'stair'), b = nd(B[0], B[1], 'stair');
    // Rev1052: 端は連絡路（'K-…' → 'c:K-…'）か館群（'g:…'）か外の通路（'p:…'＝上で通路を切った点そのもの）。
    //    端から線へつなぐ短い線は一方通行を見ない。
    const lyOf = (e        ) => (e.startsWith('g:') || e.startsWith('c:') ? e : 'c:' + e);
    k.ends .forEach((e, i) => { if (!e.startsWith('p:')) hook(i ? B : A, 'stair', lyOf(e), [k.id], false); });
    ed(a, b, 'walk', LINK_JA[k.id] || k.id, 2, wp, [k.id]);
  }
  const pieces                          = {};
  const pe = new Map               ();
  for (const sg of segs) {
    const [A, B] = sg.ab, c = alongAxis(sg);
    const ps = [A, B, ...sg.cut].sort((p, q) => (p[c] - q[c]) * Math.sign(B[c] - A[c]));
    for (let i = 1; i < ps.length; i++) {
      const u = nd(ps[i - 1][0], ps[i - 1][1]), v = nd(ps[i][0], ps[i][1]);
      if (u === v) continue;
      const made = ed(u, v, layerKind(sg.ly), layerLab(sg.ly), 1, [ps[i - 1], ps[i]], sg.ly.startsWith('c:') ? [sg.ly.slice(2)] : []);
      const pc        = sg.aisle ? { u, v, ab: [ps[i - 1], ps[i]], ly: sg.ly, aisle: true, ...(sg.diag ? { diag: true          } : {}) } : { u, v, ab: [ps[i - 1], ps[i]], ly: sg.ly };
      (pieces[sg.ly] = pieces[sg.ly] || []).push(pc);
      pe.set(pc, made);
    }
  }
  for (const [u, ly, pts, ids, useOw] of attach) {
    const F = pts[pts.length - 1];
    ed(u, nd(F[0], F[1]), layerKind(ly), layerLab(ly), 1, pts, ids, useOw);
  }
  const G        = { N, adj, pieces, groupOf, data: D, gates, rules: { closed, oneway } };
  // L08（§3-2・§3-3）: 避ける時だけ、通路の辺の費用に混雑回避の倍率を掛ける（長さ w は変えない）。
  //   机へ入る最後の線（spur・つなぎ線）は Piece ではない＝掛からない。足の点で切った線は addDesks が G.pm から引き継ぐ。
  if (W.avoid && W.congestion) {
    const f = W.congestion(G), pm = new Map               ();
    for (const [pc, made] of pe) {
      const m = f(pc);
      if (!(m > 1) || !Number.isFinite(m)) continue;
      pm.set(pc, m);
      for (const e of made) e.c = edgeCost(e) * m;
    }
    if (pm.size) G.pm = pm;
  }
  return G;
}

/* ── 壁を越えない検査（Rev1033・不明点 18＝K-O37 が 西2 の上の壁を越えていた） ── */
/** 通れる出入口＝入口・通れる印のシャッター（閉じたシャッター・非常口は通らない＝OK-94）。 */
export const isOpenable = (o              ) => (o.kind === 'shutter' && !!o.passable) || o.kind === 'entrance';
                                                             
/** 出入口からこの距離（m）までの壁の越え方は、その出入口を通ったとみなす（線を引いた位置の丸め）。 */
export const WALL_TOL = 0.6;
const segDist = (p    , A    , B    ) => {
  const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - A[0] - t * dx, p[1] - A[1] - t * dy);
};
/**
 * 線（1F）が館群の壁を越える所のうち、通れる出入口を通らないものを返す（空＝壁を越えない）。
 *  - 館群（groupOf の値）ごとに見る＝同じ館群の館どうしの境目（西1 と 西2 の間など）は壁として数えない。
 *  - 館の四角の辺の上は「中」として数える。
 *  - 正当＝越える点が通れる出入口から WALL_TOL 以内、または ids に入っている出入口の「真正面の線」
 *    （出入口の幅の範囲・その出入口の館群へ出入りする越え方）。入口の点が館の四角から離れて置かれている所
 *    （東4・東5・東7 のギャラリア側の入口・東7-B）のつなぎを正当に数えるため。
 *    線の端の点から WALL_TOL 以内も正当（端の点＝机や出入口が壁の上に描かれている所）。
 */
export function wallCrossings(D            , groupOf                        , pts      , ids           = [], closed              = new Set())            {
  const R = Object.entries(D.halls).map(([h, r]) => [groupOf[h] ?? h, Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])]         );
  const legal = D.openings.filter((o) => isOpenable(o) && !closed.has(o.id));
  const own = legal.filter((o) => ids.includes(o.id));
  const E = 1e-6;
  const state = (x        , y        ) => {
    const s = new Set        ();
    for (const [g, x0, y0, x1, y1] of R) if (x >= x0 - E && x <= x1 + E && y >= y0 - E && y <= y1 + E) s.add(g);
    return [...s].sort().join(',');
  };
  const out            = [];
  let prev                = null, prevP            = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const p     = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      const st = state(p[0], p[1]);
      if (prev !== null && prevP && st !== prev) {
        const q     = [(p[0] + prevP[0]) / 2, (p[1] + prevP[1]) / 2];
        const gs = new Set([...prev.split(','), ...st.split(',')].filter(Boolean));
        const end = pts[pts.length - 1];
        const ok = Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) <= WALL_TOL || Math.hypot(q[0] - end[0], q[1] - end[1]) <= WALL_TOL
          || legal.some((o) => segDist(q, o.p0, o.p1) <= WALL_TOL)
          || own.some((o) => {
            if (!gs.has(groupOf[o.hall] ?? o.hall)) return false;
            const hz = o.p0[1] === o.p1[1], c = hz ? 0 : 1;
            return q[c] >= Math.min(o.p0[c], o.p1[c]) - WALL_TOL && q[c] <= Math.max(o.p0[c], o.p1[c]) + WALL_TOL;
          });
        if (!ok) out.push({ at: [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100], from: prev, to: st });
      }
      prev = st; prevP = p;
    }
  }
  return out;
}

/* ── 館の中の判定（real_template.html の hallsFor と同じ） ── */
export const HALL_IN = 2;
export const HALL_EDGE = 6;
                                             
const rectCache = new WeakMap                                                                        ();
function rects(D                  ) {
  let c = rectCache.get(D);
  if (!c) {
    const R                       = {}, X                       = {};
    for (const [h, r] of Object.entries(D.halls)) {
      const x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]), x1 = Math.max(r[0], r[2]), y1 = Math.max(r[1], r[3]);
      R[h] = [x0 + HALL_IN, y0 + HALL_IN, x1 - HALL_IN, y1 - HALL_IN];
      X[h] = [x0 - HALL_EDGE, y0 - HALL_EDGE, x1 + HALL_EDGE, y1 + HALL_EDGE];
    }
    c = { R, X };
    rectCache.set(D, c);
  }
  return c;
}
const inR = (r      , x        , y        ) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
function eachPt(p      , f                                ) {
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) f(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
  }
}
/** 線の上を 1 m ごとに見て、どの館の中を何点通るか（出発・到着の館＝広げた四角を先に見る）。 */
export function hallsFor(D                  , p      , own          )                         {
  const { R, X } = rects(D);
  const cnt                         = {};
  const keys = Object.keys(R);
  eachPt(p, (x, y) => {
    let h = own.find((o) => X[o] && inR(X[o], x, y));
    if (!h) h = keys.find((k) => inR(R[k], x, y));
    if (h) cnt[h] = (cnt[h] || 0) + 1;
  });
  return cnt;
}
