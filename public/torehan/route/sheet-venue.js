// 紙（PDF・ブラウザの印刷）の地図を描く部品（2026-12-07・とれはんっ！10 の修正指示 f4c93bd2 と追補）。
//   1 枚目＝会場全体のルート図：アプリのルート案内の地図（RoutePlanModal の mapBody）と同じ層・同じ色・同じ大きさの約束で、
//          キャンバスに描く。線・矢印・階の札・北コンコース／ブリッジの札・番号の丸は、写したアプリの部品（tour-engine）の計算だけを使う。
//   2 枚目から＝塊（東1・2・3 など＝配置図 1 枚の単位）のルート図：Web の配置図（maps/*.json＝アプリと同じ配置図）の上に、
//          同じ計算の線を、アプリの館の配置図と同じ変換（hallProjection）で移して描く。
//   🔴 新しい道・つなぎの線は作らない＝通路網（tour-engine）が返す線だけを描く。館の変換が作れない所の線は切る（推測の線を出さない）。
//   🔴 登録者数は描かない。サークル名も地図には描かない（番号だけ）。
import * as E from './tour-engine/index.js';

const RED = '#E11D48';           // アプリの ROUTE_LINE_COLOR
const STAR = '#D97706';          // アプリの STAR_COLOR
const INK = '#1A1A2E';           // アプリの theme.text
const HALL_FILL = '#F0F6FF';     // アプリの theme.background
const HALL_LINE = '#C8D8EA';     // アプリの theme.border
const HALL_TEXT = '#3F4A58';     // アプリの theme.subtext
const FLOOR_TAG = '#FFB400';     // アプリの FLOOR_TAG_COLOR
const FONT = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif';
const SKY_TEXT = { route_2f_north_concourse: '北コンコース', route_2f_bridge: 'ブリッジ' };
const STREET_TEXT = '道路';

export function hasEvent(id) { return E.EVENTS.some((e) => e.id === id); }

const wait = () => new Promise((ok) => setTimeout(ok, 0));

/** その日のルート（アプリと同じ計算）。entries＝[{key, hall, col, spot, star, groups}]（同じ机は 1 つにまとめて渡す）。
 *  withRoute＝false なら順番を作らない（点だけ）。返す numByKey＝key → 回る番号（1 から）。 */
export async function dayRoute(evId, day, entries, withRoute, how) {
  const ev = E.EVENTS.find((e) => e.id === evId);
  if (!ev) return null;
  const net = await E.networkFor(evId);
  if (!net) return null;
  const TC = window.TourCore;
  const stops = entries.map((x, j) => ({
    id: 'e' + j, hall: x.hall, col: x.col, n: x.spot, star: !!x.star, wall: ev.wallCol[x.hall] === x.col,
    shutter: TC.faceKind(net.face, x.hall, x.col, x.spot) === 'shutter', groups: x.groups || 1,
  }));
  const W = E.weightsFor(evId, day);
  const P = E.prepare(net, W.weights, stops, W.transit, { edition: evId });
  let t0 = performance.now();
  for (let i = 0; i < P.rows.length; i++) {
    P.rows[i]();
    if (performance.now() - t0 > 30) { await wait(); t0 = performance.now(); }
  }
  const keyOf = (s) => entries[Number(s.id.slice(1))].key;
  const unplacedKeys = P.unplaced.map(keyOf);
  const numByKey = new Map();
  let order = [], legs = [], lines = [], overlayPolys = [], meters = 0, time = null;
  if (withRoute && P.stops.length) {
    // §27（D-5・C-10）：画面で選んだ回る順（アプリと同じ）。厳選で★が無い時は空になるので欲張りへ戻す
    if (how && how.sel === 'pick') order = E.Plan.pickOrder(P);
    if (!order.length) order = E.Plan.greedyOrder(P, how && how.mode === 'starFirst' ? 'starFirst' : 'all');
    order.forEach((i, k) => numByKey.set(keyOf(P.stops[i]), k + 1));
    legs = order.length >= 2 ? E.Plan.routeLegs(P, order) : [];
    lines = legs.flatMap((L) => E.Router.polylines(L));
    overlayPolys = legs.flatMap((L) => E.Router.overlayPolylines(L, P.DG).polys);
    meters = order.length >= 2 ? E.Plan.walkLength(P, order) : 0;
    time = E.estimateTime(meters, order.map((i) => P.stops[i]));
  }
  return {
    ev, net, P, order, numByKey, unplacedKeys, legs, lines, overlayPolys, meters, time,
    floorTags: legs.length ? E.Floor.routeFloorTags(legs, net) : [],
    sky: legs.length ? E.Floor.skywalkTagsShown(E.Floor.skywalkLabels(legs, net)) : [],
    keyOf,
  };
}

/** 会場全体の範囲（アプリの fullVb と同じ＝館の四角と通路の点・余白 14 m）。 */
export function venueBox(net) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const r of Object.values(net.halls)) { add(r[0], r[1]); add(r[2], r[3]); }
  for (const p of net.paths) for (const q of p.pts) add(q[0], q[1]);
  const pad = 14;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}

function poly(g, pts) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
}
function stroke(g, pts, color, w, o) {
  if (!pts || pts.length < 2) return;
  o = o || {};
  g.save();
  g.globalAlpha = o.alpha == null ? 1 : o.alpha;
  g.strokeStyle = color; g.lineWidth = w;
  g.lineCap = o.cap || 'round'; g.lineJoin = 'round';
  g.setLineDash(o.dash || []);
  poly(g, pts); g.stroke();
  g.restore();
}
function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
  g.closePath();
}
function text(g, s, x, y, px, color, bold, align) {
  g.save();
  g.fillStyle = color;
  g.font = (bold ? 'bold ' : '') + px + 'px ' + FONT;
  g.textAlign = align || 'left';
  g.textBaseline = 'alphabetic';
  g.fillText(s, x, y);
  g.restore();
}
/** 進む向きの矢印（アプリの RouteArrowsSvg＝赤い縁取り→白の山形）。 */
function arrows(g, list, sz) {
  for (const a of list) {
    const pts = E.Arrows.chevronPoints(a, sz.half, sz.depth);
    stroke(g, pts, RED, sz.stroke + 2 * sz.halo);
    stroke(g, pts, '#FFFFFF', sz.stroke);
  }
}
/** Web の配置図に引いた自動ルート（書き込みの線）の上に、進む向きの矢印を描く（アプリと同じ置き方・大きさ）。
    px(n)＝画面（紙）の n px が地図の何 px か。手書き（ペン）には付けない。番号の字の所は避ける。
    pins＝番号の丸（{x, y}）を描く時。丸（アプリと同じ半径 7 px）を避け、番号の字の箱は見ない。 */
function markArrows(g, marks, px, pins) {
  const lines = [], avoid = [];
  let color = RED;
  if (pins) for (const p of pins) avoid.push({ x: p.x, y: p.y, r: px(7) });
  for (const m of marks) {
    if (m.t === 'p' && m.d.length >= 4) {
      const p = [];
      for (let i = 0; i + 1 < m.d.length; i += 2) p.push([m.d[i], m.d[i + 1]]);
      lines.push(p); color = m.c;
    } else if (m.t === 'x' && !(pins && /^[0-9]+$/.test(String(m.v)))) {
      const em = Array.from(String(m.v)).length * 0.6;
      avoid.push({ x: m.d[0] + m.w * (em + 0.6) / 2, y: m.d[1] + m.w * 1.49 / 2, r: m.w * Math.max(em + 0.6, 1.49) / 2 });
    }
  }
  if (!lines.length) return;
  const sz = E.Arrows.routeArrowSizes(px);
  g.save(); g.setLineDash([]); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const a of E.Arrows.placeRouteArrows(lines, { spacing: sz.spacing, cornerClear: sz.cornerClear, extent: sz.extent, avoid, pad: sz.pad }).flat()) {
    const pts = E.Arrows.chevronPoints(a, sz.half, sz.depth);
    stroke(g, pts, color, sz.stroke + 2 * sz.halo);
    stroke(g, pts, '#FFFFFF', sz.stroke);
  }
  g.restore();
}
function dot(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
function numCircle(g, x, y, r, n, star, fpx) {
  dot(g, x, y, r, star ? STAR : INK);
  if (n != null) text(g, String(n), x, y + fpx * 0.39, fpx, '#FFFFFF', true, 'center');
}

/** 1 枚目の地図（会場全体）。o.cssW・o.cssH＝紙の上の地図の箱（CSS px）。o.px＝キャンバスの長い辺の px。
 *  大きさの約束はアプリと同じ「画面の上の px を 1 m あたりの px で割る」＝紙の上の CSS px を基準にする。 */
/** 2026-12-09（§19-6-2）：回る所が VENUE_SMALL_OVER か所より多い時、1 枚目の番号の丸を小さく（半分）して番号を省く。
 *  番号は 2 枚目からの塊の紙で読む。それ以下の時は今までと同じ（丸 7・字 9）。 */
export const VENUE_SMALL_OVER = 40;
export function venuePinStyle(n) { return n > VENUE_SMALL_OVER ? { small: true, r: 3.5 } : { small: false, r: 7 }; }

// §27（C-11）：o.vb＝範囲（無ければ会場全体）／o.hi＝枠を紫にする館（道案内の行き先）／o.marks＝[{x, y, kind:'start'|'goal'}]
//   （道案内の ● 出発（緑）と ■ 着いた入口（紫）＝アプリ HallGuideView と同じ色・大きさ。番号の丸の代わりに矢印と札が避ける）
export const GUIDE_GOAL = '#7C3AED', GUIDE_START = '#15803D';
// §39：アプリ HallGuideView の F4_SHAPE_FILL・F4_SHAPE_STROKE・F4_FAINT_LINE（4F の行き先の地図の時だけ・o.f4）
//   o.f4＝{ shapes:[点の列], approx:[{rect, text}], labels:[{at, text}], walk:[点の列], goalText }
export const F4_SHAPE_FILL = '#F5F3FF', F4_SHAPE_STROKE = '#A78BFA', F4_FAINT_LINE = '#DDD6FE';
export function drawVenue(R, o) {
  const net = R.net, vb = o.vb || venueBox(net);
  const ppm = Math.min(o.cssW / vb.w, o.cssH / vb.h); // 紙の上の 1 m＝CSS px
  const u = (px) => px / ppm;
  const sc = o.px / Math.max(vb.w, vb.h);
  const c = document.createElement('canvas');
  c.width = Math.round(vb.w * sc); c.height = Math.round(vb.h * sc);
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(sc, 0, 0, sc, -vb.x * sc, -vb.y * sc);
  const P = R.P, has = R.lines.length > 0;
  const SS = E.Band.STREET_STYLE;
  const streets = E.Band.streetPolys(net);
  // 道路（館の下）
  for (const s of streets) stroke(g, s.pts, SS.edge, u(SS.edgePx), { cap: 'butt' });
  for (const s of streets) stroke(g, s.pts, SS.fill, u(SS.fillPx), { cap: 'butt' });
  for (const s of streets) stroke(g, s.pts, SS.centre, u(SS.centrePx), { cap: 'butt', dash: SS.dashPx.map(u) });
  // 館
  for (const [h, r] of Object.entries(net.halls)) {
    const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]), w = Math.abs(r[2] - r[0]), hh = Math.abs(r[3] - r[1]);
    g.fillStyle = HALL_FILL; g.fillRect(x, y, w, hh);
    g.strokeStyle = o.hi === h ? GUIDE_GOAL : HALL_LINE; g.lineWidth = u(o.hi === h ? 2 : 1); g.setLineDash([]); g.strokeRect(x, y, w, hh);
    text(g, h, r[0] + u(3), r[1] + u(11), u(10), HALL_TEXT, false);
  }
  // ホール間の通路の帯・吹き抜けの 4 辺
  const op = E.Band.roadBandOpacity(has);
  for (const p of E.Band.hideAtriumSquare(E.Band.roadBandPolys(net, { early: false }))) stroke(g, p, E.Band.ROAD_COLOR, E.Band.ROAD_WIDTH_M, { alpha: op });
  if (E.Atrium.ATRIUM_OUTLINE) stroke(g, E.Atrium.ATRIUM_OUTLINE_PTS, E.Atrium.ATRIUM_OUTLINE.color, E.Atrium.ATRIUM_OUTLINE.widthM, { alpha: op });
  // §39（アプリ 1.0.34・HallGuideView のモック②）：4F の行き先の時だけ（o.f4）、4F の形・南3／南4 の目安の点線・名前・4F の薄い線。
  //   形・線はアプリの写し（tour-engine の Shapes.floorShapeDefs(4)・通路網の K-4F- の線）だけ。字は呼ぶ側（guide.js）がアプリの文言で渡す。
  const F4 = o.f4;
  if (F4) {
    for (const s of F4.shapes) {
      g.save(); poly(g, s); g.closePath();
      g.globalAlpha = 0.55; g.fillStyle = F4_SHAPE_FILL; g.fill();
      g.globalAlpha = 1; g.strokeStyle = F4_SHAPE_STROKE; g.lineWidth = u(1); g.setLineDash([u(4), u(3)]); g.stroke();
      g.restore();
    }
    for (const a of F4.approx) {
      const b = a.rect, x0 = Math.min(b[0], b[2]), x1 = Math.max(b[0], b[2]), y0 = Math.min(b[1], b[3]), y1 = Math.max(b[1], b[3]);
      g.save(); g.strokeStyle = F4_SHAPE_STROKE; g.lineWidth = u(1); g.setLineDash([u(4), u(3)]);
      g.strokeRect(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4); g.restore();
      text(g, a.text, x0 + u(3), y1 - u(4), u(8.5), GUIDE_GOAL, false);
    }
    for (const lb of F4.labels) text(g, lb.text, lb.at[0], lb.at[1], u(9), GUIDE_GOAL, true);
    for (const p of F4.walk) stroke(g, p, F4_FAINT_LINE, u(2));
  }
  // ルートの線（2F は点線・4F は紫の点線＝アプリ HallGuideView）
  for (const l of R.lines) stroke(g, l.p, l.floor >= 4 ? GUIDE_GOAL : RED, u(2.5), { dash: l.floor === 2 ? [u(5), u(4)] : l.floor >= 4 ? [u(6), u(3)] : [] });
  // 札と矢印の置き場所（アプリの mapLayout と同じ作り方）
  const placed = P ? P.stops.map((s, i) => ({ i, d: P.DG.desks[i], key: R.keyOf(s) })) : [];
  const ps = venuePinStyle(placed.length);
  const marks = o.marks || [];
  const circles = placed.map((x) => ({ c: [x.d.x, x.d.y], r: ps.r * u(1) }))
    .concat(marks.map((m) => ({ c: [m.x, m.y], r: (m.kind === 'goal' ? Math.SQRT2 : 1) * 7.75 * u(1) })));
  // §39（アプリ 1.0.34 の Rev1287・Rev1289）：階の札とブリッジの札はまとめて置く（placeRouteTags）・道路の札も避ける（streetLabelBoxes）
  //   ＝アプリの RoutePlanModal の mapBody と HallGuideView と同じ呼び方（札の置き場所の計算はアプリの写しのまま）。
  const S = { halls: Object.values(net.halls), lines: R.lines.map((l) => l.p), circles, vb, avoid: E.Band.streetLabelBoxes(streets, u(1), STREET_TEXT) };
  const tagBoxes = (R.floorTags.length || R.sky.length)
    ? E.Floor.placeRouteTags(R.floorTags.map((t) => t.at), R.sky, R.sky.map((s) => SKY_TEXT[s.key] || ''), u(1), S) : { floor: [], sky: [] };
  const ftBoxes = tagBoxes.floor, skyBoxes = tagBoxes.sky;
  const sz = E.Arrows.routeArrowSizes((px) => px / ppm);
  if (has) {
    const avoid = circles.map((q) => ({ x: q.c[0], y: q.c[1], r: q.r }));
    for (const t of R.floorTags) avoid.push({ x: t.at[0], y: t.at[1], r: 3 * u(1) });
    for (const s of R.sky) avoid.push({ x: s.at[0], y: s.at[1], r: 2.5 * u(1) });
    arrows(g, E.Arrows.placeRouteArrows(R.lines.map((l) => l.p), { spacing: sz.spacing, cornerClear: sz.cornerClear, extent: sz.extent, avoid, pad: sz.pad }).flat(), sz);
  }
  // 北コンコース・ブリッジの札
  R.sky.forEach((s, k) => {
    const pl = skyBoxes[k];
    if (!pl) return;
    const b = pl.box;
    stroke(g, pl.lead, RED, u(1.2), { cap: 'butt' });
    dot(g, s.at[0], s.at[1], u(2.5), RED);
    g.save(); g.globalAlpha = 0.95;
    roundRect(g, b.x, b.y, b.w, b.h, b.h / 2); g.fillStyle = '#FFFFFF'; g.fill();
    g.strokeStyle = RED; g.lineWidth = u(1.2); g.setLineDash([]); g.stroke(); g.restore();
    text(g, SKY_TEXT[s.key] || '', b.x + b.w / 2, b.y + b.h / 2 + u(3.3), u(9), RED, true, 'center');
  });
  // 番号の丸（ルートが無い時は番号無しの丸）
  for (const x of placed) numCircle(g, x.d.x, x.d.y, u(ps.r), ps.small ? null : R.numByKey.get(x.key), P.stops[x.i].star, u(9));
  for (const m of marks) {
    g.lineWidth = u(1.5); g.strokeStyle = '#FFFFFF'; g.setLineDash([]);
    if (m.kind === 'start') { dot(g, m.x, m.y, u(7), GUIDE_START); g.beginPath(); g.arc(m.x, m.y, u(7), 0, Math.PI * 2); g.stroke(); }
    else { g.fillStyle = GUIDE_GOAL; g.fillRect(m.x - u(7), m.y - u(7), u(14), u(14)); g.strokeRect(m.x - u(7), m.y - u(7), u(14), u(14)); }
  }
  // §39：屋上が行き先の時の「屋上へ出る」（■ の右・アプリ HallGuideView と同じ位置と大きさ）
  if (F4 && F4.goalText) { const gm = marks.find((m) => m.kind === 'goal'); if (gm) text(g, F4.goalText, gm.x + u(10), gm.y + u(3), u(9), GUIDE_GOAL, true); }
  // 階が変わる所の札
  R.floorTags.forEach((t, k) => {
    const pl = ftBoxes[k];
    if (!pl) return;
    const b = pl.box;
    stroke(g, pl.lead, FLOOR_TAG, u(1.5), { cap: 'butt' });
    dot(g, t.at[0], t.at[1], u(3), FLOOR_TAG);
    roundRect(g, b.x, b.y, b.w, b.h, b.h / 2); g.fillStyle = '#FFFFFF'; g.fill();
    g.strokeStyle = FLOOR_TAG; g.lineWidth = u(2); g.setLineDash([]); g.stroke();
    text(g, t.label, b.x + b.w / 2, b.y + b.h / 2 + u(3.2), u(9), INK, true, 'center');
  });
  // 道路の札（線に沿って回す）
  for (const s of streets) {
    const at = E.Floor.pointAlong(s.pts, SS.labelAt);
    if (!at) continue;
    const L = SS.label;
    const w = u(Math.max(L.w, [...STREET_TEXT].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 1 : 0.62), 0) * L.fontPx + 10)), h = u(L.h);
    g.save();
    g.translate(at.at[0], at.at[1]); g.rotate(at.deg * Math.PI / 180);
    roundRect(g, -w / 2, -h / 2, w, h, u(L.r)); g.fillStyle = '#FFFFFF'; g.fill();
    g.strokeStyle = L.stroke; g.lineWidth = u(L.strokePx); g.setLineDash([]); g.stroke();
    text(g, STREET_TEXT, 0, u(L.fontPx * 0.35), u(L.fontPx), L.text, true, 'center');
    g.restore();
  }
  // 地図の出典（右下）
  g.setTransform(1, 0, 0, 1, 0, 0);
  const A = E.Band.OSM_ATTRIBUTION_STYLE, k = sc / ppm; // CSS px → キャンバス px
  const fpx = A.fontPx * k;
  g.font = fpx + 'px ' + FONT;
  const tw = g.measureText(E.Band.OSM_ATTRIBUTION).width, bw = tw + A.padH * 2 * k, bh = fpx + A.padV * 2 * k;
  roundRect(g, c.width - bw - 2 * k, c.height - bh - 2 * k, bw, bh, A.radius * k); g.fillStyle = A.bg; g.fill();
  text(g, E.Band.OSM_ATTRIBUTION, c.width - 2 * k - A.padH * k, c.height - 2 * k - A.padV * k - fpx * 0.2, fpx, A.color, false, 'right');
  return c;
}

/** 塊の配置図（Web の maps/*.json）への変換＝アプリの hallProjectionFor と同じ（マスの真ん中と机を突き合わせ・当たりが悪い館は描かない）。 */
function projectionsFor(net, m) {
  const out = [];
  m.halls.forEach((hall, hi) => {
    const rect = net.halls[hall];
    if (!rect) return;
    const cells = m.cells.filter((c) => c[4] === hi).map((c) => ({ col: c[5], spot: Number(c[6]), x: c[0] + c[2] / 2, y: c[1] + c[3] / 2 }));
    const H = cells.length ? E.Proj.buildHallProjection(hall, rect, E.Proj.pairsForHall(net, hall, cells)) : null;
    if (H && H.looErrM <= E.Proj.MAX_LOO_ERR_M) out.push(H);
  });
  return out;
}

/** 2 枚目から：塊の配置図＋同じ計算の線・矢印・番号の丸。paintMap＝route.js の配置図の描き方（今の Web の地図と同じ）。
 *  o.cssW・o.cssH＝紙の上の地図の箱（CSS px）。o.px＝キャンバスの長い辺の px。返す drawn＝描けた館。 */
export function drawBlock(R, m, paintMap, o) {
  const sc = Math.min(3, o.px / Math.max(m.w, m.h));
  const k = 1 / Math.min(o.cssW / m.w, o.cssH / m.h); // 紙の上の 1 CSS px＝地図の px
  const c = document.createElement('canvas');
  c.width = Math.round(m.w * sc); c.height = Math.round(m.h * sc);
  const g = c.getContext('2d');
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
  g.setTransform(sc, 0, 0, sc, 0, 0);
  paintMap(g, m, sc, { label: '#1b2438' });
  const Hs = projectionsFor(R.net, m);
  const P = R.P;
  // 線：館の中だけ（館の変換が作れない所・館の外は切る）。階ごとに折れ線へまとめる
  const segs = Hs.length && R.overlayPolys.length ? E.Proj.projectPolylines(R.overlayPolys, Hs) : [];
  // 番号の丸（この塊の館の机だけ）
  const dots = [];
  P.stops.forEach((s, i) => {
    const H = Hs.find((h) => h.hall === s.hall);
    if (!H) return;
    const d = P.DG.desks[i], p = E.Proj.projectPoint(H, [d.x, d.y]);
    dots.push({ x: p[0], y: p[1], n: R.numByKey.get(R.keyOf(s)), star: s.star });
  });
  // §39（アプリ 1.0.34 の Rev1302・RouteOverlayLayer と同じ）：往復する所だけ進む向きの右へずらす（1 段＝RETRACE_STEP_CANVAS_PX）。
  //   Web の配置図（maps/*.json）は机 1 つの幅＝アプリの CELL_W（index.json の mark.cellW＝26）＝アプリのキャンバス px と同じ物差し＝そのまま渡す。
  //   当たりの物＝机のマス・館の外周（館の四角の 4 辺を 1 辺 20 に刻んで写した輪＝アプリの hallRingPage）・番号の丸の机の点（exempt）。
  //   🔴 新しい道は作らない（今の線をずらすだけ＝アプリと同じ計算）。
  const ring = (H) => {
    const [x0, y0, x1, y1] = H.rect, st = 20, out = [];
    const edge = (a, b) => { for (let q = 0; q < st; q++) out.push(E.Proj.projectPoint(H, [a[0] + (b[0] - a[0]) * q / st, a[1] + (b[1] - a[1]) * q / st])); };
    edge([x0, y0], [x1, y0]); edge([x1, y0], [x1, y1]); edge([x1, y1], [x0, y1]); edge([x0, y1], [x0, y0]);
    return out;
  };
  const seg0 = segs.map((s) => ({ x1: s.a[0], y1: s.a[1], x2: s.b[0], y2: s.b[1], floor: s.floor }));
  const shifted = seg0.length ? E.Retrace.offsetOverlayLines({ allDone: [], all: seg0, leg: null, gateDone: [], gateAll: [], gateLeg: [] },
    { rects: m.cells.map((c) => ({ l: c[0], t: c[1], r: c[0] + c[2], b: c[1] + c[3] })), halls: Hs.map(ring), exempt: dots.map((d) => [d.x, d.y]) }).all : [];
  const byFloor = new Map();
  for (const s of shifted) {
    if (!byFloor.has(s.floor)) byFloor.set(s.floor, []);
    byFloor.get(s.floor).push({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 });
  }
  const lines = [];
  for (const [floor, ss] of byFloor) for (const p of E.Arrows.chainSegs(ss)) lines.push({ floor, p });
  for (const l of lines) stroke(g, l.p, RED, 2.5 * k, { dash: l.floor === 2 ? [5 * k, 4 * k] : [] });
  if (lines.length) {
    const sz = E.Arrows.routeArrowSizes((px) => px * k);
    const avoid = dots.map((d) => ({ x: d.x, y: d.y, r: 7 * k }));
    arrows(g, E.Arrows.placeRouteArrows(lines.map((l) => l.p), { spacing: sz.spacing, cornerClear: sz.cornerClear, extent: sz.extent, avoid, pad: sz.pad }).flat(), sz);
  }
  for (const d of dots) numCircle(g, d.x, d.y, 7 * k, d.n, d.star, 9 * k);
  return { canvas: c, drawn: Hs.map((h) => h.hall) };
}

/** その配置図のうち、線と机を描ける館（館の変換が作れた館）。 */
export function drawableHalls(net, m) { return projectionsFor(net, m).map((h) => h.hall); }

window.SheetVenue = { hasEvent, dayRoute, drawVenue, drawBlock, venueBox, drawableHalls, markArrows, venuePinStyle, VENUE_SMALL_OVER };
window.dispatchEvent(new Event('sheetvenue'));
