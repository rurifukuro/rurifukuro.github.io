/**
 * start-kinds.js — 地図ルートの「出発（1番目に行く所）」の、待機列とホールの点（§37・2026-12-13）。
 *   アプリの写し：待機列＝巡回ルートの出発（RoutePlanModal の「待機列から選ぶ」）、ホール＝道案内の出発（StartPicker の「ホールから選ぶ」）。
 *   🔴 新しい道は作らない。点は次の 2 つだけで決める：
 *     ・今の地図のホール＝その館の机の真ん中（アプリの「ホールから」＝館の真ん中と同じ）
 *     ・待機列・ほかの地図のホール＝tour-engine（アプリの複製）の Guide.hallGuide が今の通路網だけで出した道の終わり
 *       （今の地図のホールの出入口）を、sheet-venue.js と同じ館の変換（hallProjection）で今の地図へ移した点。
 *       今の地図に館が複数ある時は、道がいちばん短い館の出入口。地図の外に出た点は地図のふちへ寄せる（線は引かない）。
 *   エンジンに無い回（C107 など）・館の変換が作れない地図では、待機列とほかの地図のホールは出さない（アプリと同じ＝線が引けない入場は出さない）。
 *   待機列が使える館はアプリの巡回ルートと同じ決まり（Guide.entryApplies）。
 */
import * as E from './tour-engine/index.js';

const G = E.Guide;
const EDGE = 8; // 地図のふちから内へ寄せる幅（地図の px）

/** 館ごとの変換（sheet-venue.js の projectionsFor と同じ作り方・当たりが悪い館は使わない）。 */
function projections(net, m) {
  const out = new Map();
  m.halls.forEach((hall, hi) => {
    const rect = net.halls[hall];
    if (!rect) return;
    const cells = m.cells.filter((c) => c[4] === hi).map((c) => ({ col: c[5], spot: Number(c[6]), x: c[0] + c[2] / 2, y: c[1] + c[3] / 2 }));
    const H = cells.length ? E.Proj.buildHallProjection(hall, rect, E.Proj.pairsForHall(net, hall, cells)) : null;
    if (H && H.looErrM <= E.Proj.MAX_LOO_ERR_M) out.set(hall, H);
  });
  return out;
}
const r1 = (v) => Math.round(v * 10) / 10;
const inMap = (p, m) => ({ x: r1(Math.min(m.w - EDGE, Math.max(EDGE, p[0]))), y: r1(Math.min(m.h - EDGE, Math.max(EDGE, p[1]))) });

/** start（Guide の出発）から今の地図の館へ入る点。道が無ければ null。 */
function entryPoint(net, W, evId, start, Hs, m, ok) {
  let best = null;
  for (const [hall, H] of Hs) {
    if (ok && !ok(hall)) continue;
    const r = G.hallGuide(net, W.weights, W.transit, start, hall, evId);
    if (!r || r.kind !== 'route' || !r.polys || !r.polys.length) continue;
    if (best && r.len >= best.len) continue;
    const line = r.polys[r.polys.length - 1].p;
    best = { len: r.len, hall, door: r.doorId, p: E.Proj.projectPoint(H, line[line.length - 1]) };
  }
  if (!best || !isFinite(best.p[0]) || !isFinite(best.p[1])) return null;
  return Object.assign(inMap(best.p, m), { to: best.hall, door: best.door, len: Math.round(best.len) });
}

/** 今の地図の出発の候補。queue＝{ eastQueue|westSouthEarly|westSouthGeneral: 点 }・hall＝{ 館: 点 }（並びは dayHalls の順）。 */
export async function startPoints(evId, dayHalls, m) {
  const out = { queue: {}, hall: {} };
  const centre = {};
  m.halls.forEach((h, hi) => {
    const cs = m.cells.filter((c) => c[4] === hi);
    if (!cs.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cs) { x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0] + c[2]); y1 = Math.max(y1, c[1] + c[3]); }
    centre[h] = { x: r1((x0 + x1) / 2), y: r1((y0 + y1) / 2), to: h };
  });
  let net = null, W = null, Hs = new Map();
  if (E.EVENTS.some((e) => e.id === evId)) {
    try {
      net = await E.networkFor(evId); W = E.defaultWeightsFor(evId);
      Hs = projections(net, m);
    } catch (e) { net = null; Hs = new Map(); }
  }
  if (net && Hs.size) {
    for (const en of G.guideEntries(net, W.weights, evId)) {
      const p = entryPoint(net, W, evId, { kind: 'entry', entry: en }, Hs, m, (h) => G.entryApplies(en, h));
      if (p) out.queue[en] = p;
    }
  }
  for (const h of dayHalls) {
    if (centre[h]) { out.hall[h] = centre[h]; continue; }
    if (!net || !Hs.size || !net.halls[h]) continue;
    const p = entryPoint(net, W, evId, { kind: 'hall', hall: h }, Hs, m);
    if (p) out.hall[h] = p;
  }
  return out;
}

window.RouteStartKinds = { startPoints };
window.dispatchEvent(new Event('routestartkinds'));
