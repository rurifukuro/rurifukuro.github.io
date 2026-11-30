// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/eastQueue.ts sha1=dccdc153240b5508b95b18a9e0074672f4c17f1b
/** route/eastQueue.ts — 出発点「東の待機列」（Rev1056 要望E）
 *
 *  東の朝の待機列（東3・東7 の北東の海側の駐車場）から入る道。全員同じ道を通る（ユーザー 2026-11-28）:
 *   待機列 → 岸壁沿い → 道路 → 東1〜3 の左の外の通路（P-東1東2東3-1）→ つなぎ目（K-1F-東3ギャラリア）→ 分かれ目（ギャラリアの上）。
 *  分かれ目から先は、行き先の館で決まる（ギャラリアを東へ＝東1〜6／ギャラリアを西へ＝東7・8 の入口）＝ふつうの最短。
 *  開場直後はギャラリアに接した出入口からしか入れない＝この道は分かれ目で網に乗る（網の辺にはしない＝普段のルートは変わらない）。
 *  線の正典は部品\build_real.py の WALK（route_real.html → gen-route-network.mjs で生成）。ここは線をつなぐだけ。
 */
                                                                         
                                                          

export const EAST_QUEUE_WALK = 'K-1F-東待機列';
const SIDE_PATH = 'P-東1東2東3-1';
const JOINT = 'K-1F-東3ギャラリア';
const GALLERIA = 'c:K-ギャラリア';
/** Rev1075 要望H: 東1〜3 の外周の道（待機列の線の終わりから東へ）。 */
const OUTER_PATH = 'P-東1東2東3-3';
const EAST123 = ['東1', '東2', '東3'];
const EAST123_LY = 'g:東1|東2|東3';
/** Rev1075 要望H: 待機列の先で左右に分かれる回（東の館が工事で閉じていた回）。回の名前の表で持つ＝東4〜6 が空いていることからは決めない。
 *  ユーザー 2026-11-28「回の名前の表」。表に無い回（C110 以降など）は Rev1056 の線のまま＝全員ギャラリアへ。 */
export const EAST_QUEUE_SHUTTER_EDITIONS                    = ['C108', 'C109'];
/** Rev1075 要望H: シャッターからこの距離（m）以内に机が 1 つでもあれば、そのシャッターは入口に使わない（ユーザー 2026-11-28「3 m」）。 */
export const SHUTTER_DESK_CLEAR_M = 3;
/** ルーターの中の名前（館・まとまり）。画面には出さない（画面の文言は i18n）。 */
export const EAST_QUEUE_HALL = '東待機列';

const same = (a    , b    ) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

/** 待機列 → 分かれ目の 1 本の線。データが揃わない（別の会場・線が途切れる）時は null＝出発点を出さない。 */
export function eastQueueStart(D            , opt                                  )                   {
  const q = D.net?.walk?.[EAST_QUEUE_WALK], j = D.net?.walk?.[JOINT];
  const side = D.paths.find((p) => p.id === SIDE_PATH)?.pts;
  if (!q || q.length < 2 || !j || j.length < 2 || !side || side.length < 2) return null;
  const qEnd = q[q.length - 1];
  // 東1〜3 の左の外の通路を、待機列の線の終わり（上の端）からつなぎ目の始まり（下の端）へ
  const sp = same(side[0], qEnd) ? side : same(side[side.length - 1], qEnd) ? side.slice().reverse() : null;
  if (!sp || !same(sp[sp.length - 1], j[0])) return null;
  const pts       = [...q, ...sp.slice(1), ...j.slice(1)];
  const s = pts[0];
  const desk       = { h: EAST_QUEUE_HALL, c: '', n: 0, x: s[0], y: s[1], g: EAST_QUEUE_HALL };
  const base            = { desk, pts, ly: GALLERIA, lab: '外の通路', ids: [EAST_QUEUE_WALK, SIDE_PATH, JOINT] };
  if (!opt?.G || !opt.edition || !EAST_QUEUE_SHUTTER_EDITIONS.includes(opt.edition)) return base;
  const alt = shutterAlts(D, opt.G, q, desk);
  return alt.length ? { ...base, alt } : base;
}

const segDist = (p    , a    , b    ) => {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
  return Math.hypot(a[0] + t * ex - p[0], a[1] + t * ey - p[1]);
};
/** 光線 P + t·dir（t > 0）が線分 AB に最初に当たる t（当たらない時は null）。 */
const rayHit = (P    , dir    , A    , B    )                => {
  const ex = B[0] - A[0], ey = B[1] - A[1], den = dir[0] * ey - dir[1] * ex;
  if (Math.abs(den) < 1e-9) return null;
  const qx = A[0] - P[0], qy = A[1] - P[1];
  const t = (qx * ey - qy * ex) / den, u = (qx * dir[1] - qy * dir[0]) / den;
  return t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
};

/** Rev1075 要望H: 東1〜3 の「配置の無いシャッター」（3 m 以内に机が無い）。回ごとの机から導く＝手で選ばない。 */
export function freeShutters(D                  )                         {
  const pts       = [];
  for (const h of Object.keys(D.desks)) for (const c of Object.keys(D.desks[h])) for (const r of D.desks[h][c]) pts.push([r[1], r[2]]);
  return D.openings.filter((o) => o.kind === 'shutter' && EAST123.includes(o.hall)
    && !pts.some((p) => segDist(p, o.p0, o.p1) <= SHUTTER_DESK_CLEAR_M));
}

/** Rev1075 要望H: 待機列 → 外周の道 → 配置の無いシャッター → 館の中の通路、を 1 本ずつ。行き先が東1〜3 の時、どれも使える＝
 *  ルーター（leg）が行き先まで歩いていちばん近い線を選ぶ（直線で近いシャッターだと、入ってすぐ外へ出て隣から入り直す線になる）。
 *  ユーザー 2026-11-28「東123は配置のないシャッターの近いところから、目的のサークルに近い方から入る」「奥も外周から」「1本だけ変える」。 */
function shutterAlts(D            , G       , q      , desk      )             {
  const outer = D.paths.find((p) => p.id === OUTER_PATH)?.pts, pcs = G.pieces[EAST123_LY] ?? [];
  const qEnd = q[q.length - 1];
  if (!outer || outer.length < 2 || !pcs.length) return [];
  const op = same(outer[0], qEnd) ? outer : same(outer[outer.length - 1], qEnd) ? outer.slice().reverse() : null;
  if (!op) return [];
  const made              = [];
  for (const o of freeShutters(G.data)) {
    const r = D.halls[o.hall];
    if (!r) continue;
    const M     = [(o.p0[0] + o.p1[0]) / 2, (o.p0[1] + o.p1[1]) / 2];
    // 館の中へ向く法線（館の四角の真ん中の側）
    const ex = o.p1[0] - o.p0[0], ey = o.p1[1] - o.p0[1], L = Math.hypot(ex, ey);
    if (L < 1e-6) continue;
    let nin     = [-ey / L, ex / L];
    const cx = (r[0] + r[2]) / 2 - M[0], cy = (r[1] + r[3]) / 2 - M[1];
    if (nin[0] * cx + nin[1] * cy < 0) nin = [-nin[0], -nin[1]];
    // 外へ＝外周の道に当たる所／中へ＝館の中の通路の線に当たる所
    let k = -1, tOut = Infinity;
    for (let i = 0; i + 1 < op.length; i++) { const t = rayHit(M, [-nin[0], -nin[1]], op[i], op[i + 1]); if (t !== null && t < tOut) { tOut = t; k = i; } }
    let tIn = Infinity;
    for (const p of pcs) { const t = rayHit(M, nin, p.ab[0], p.ab[1]); if (t !== null && t < tIn) tIn = t; }
    if (k < 0 || tIn === Infinity) continue;
    const X     = [M[0] - nin[0] * tOut, M[1] - nin[1] * tOut], I     = [M[0] + nin[0] * tIn, M[1] + nin[1] * tIn];
    const raw       = [...q, ...op.slice(1, k + 1), X, M, I], pts       = [];
    for (const p of raw) { const z = pts[pts.length - 1]; if (!z || !same(z, p)) pts.push(p); }
    made.push({ desk, pts, ly: EAST123_LY, lab: '外の通路', ids: [EAST_QUEUE_WALK, OUTER_PATH, o.id] });
  }
  // シャッターの机（前が館の外＝並ぶのは外）は、館へ入らずに外周の道から机の枝へ＝待機列の線の終わり（外周の道の端の点）で網に乗る。
  //   ここが無いと、空いているシャッターから 1 m 入ってすぐ外へ戻る線になる。
  const isShutterDesk = (to      ) => G.data.face?.[to.h]?.[to.c]?.find((r) => r[0] === to.n)?.[3] === 'shutter';
  return [
    ...made.map((path) => ({ path, use: (to      ) => EAST123.includes(to.h) && !isShutterDesk(to) })),
    { path: { desk, pts: q, ly: EAST123_LY, at: 'node', lab: '外の通路', ids: [EAST_QUEUE_WALK] }, use: (to      ) => EAST123.includes(to.h) && isShutterDesk(to) },
  ];
}
