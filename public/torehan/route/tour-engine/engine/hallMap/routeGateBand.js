// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/components/hallMap/routeGateBand.ts sha1=eca6a8730764d38c8dc1640c8cfeae2551087420
/**
 * Rev1035（不明点 8(a)＝①・2026-11-25 ユーザー決定）: シャッター前の机へ館の外から来る線の見せ方。
 *
 * 配置図は館の中しか描かない。シャッターの机（前が館の外）へは、シャッターを通らずに（OK-94）館の外の通路から着く。
 * その外の区間は、館の絵の外側に細い「館の外」の帯を描き、線をその上に短く描く（モック mock_不明点8_③シャッター_東1）。
 *   - 帯は机のマスの外側の辺から外へ、配置図の軸にそろえて描く（シャッターの机は配置図の外周の辺に並ぶ）。
 *     机のマスとシャッターの線が帯の半分より離れている時（机の前に通路がある＝C108 南2 a28・a29）は、帯をシャッターの線から外へ
 *     ＝館の中の線（机 → シャッターの線）が帯を突き抜けて折り返さない。
 *   - 線＝シャッターの線の足 → 帯の真ん中 → 帯に沿って、外の通路へ進む向きへ GATE_STUB_CELLS マスぶん。
 *   - 同じ辺の帯が、文字の分を足すと重なる・接する時は 1 本にまとめ、文字（館の外）は 1 つだけ＝帯の +向きの端に足した所に置く（線と重ならない）。
 * 座標はすべてキャンバス px（地図の中身の座標）。React Native に触れない＝scripts/check-route-engine.mjs から数える。
 */
/** キャンバス px での線分（RouteOverlayLayer.OverlaySeg と同じ形）。 */
                                                                                                 

/** キャンバス px での「館の外」の 1 か所（routeOverlayGeom.PageGate をキャンバス px へ移したもの）。 */
                                                                                                                                                              
/** 「館の外」の帯（軸にそろえた四角）と文字の置き場所。vertical＝帯が縦長（館の左右の辺）。 */
                                                                                                                                                  

/** 番号の丸の半径（キャンバス px）。scale＝RouteOverlayLayer の scale（マス 1 つの横幅）。
 *  Rev1036（不明点 8(b)）: 丸の重なりを数える検査（scripts/check-route-stop-place.mjs）と描く側（RouteOverlayLayer）で同じ値を使うため、ここ 1 か所に置いた。式は Rev1021 から変えていない。 */
export const stopRadius = (scale        ) => Math.max(9, scale * 0.26);
/** 帯の太さ（マスの横幅の何倍）。細い帯＝番号の丸（直径 18px 前後）が収まる程度。 */
export const GATE_BAND_CELLS = 0.8;
/** 帯に沿って描く線の長さ（マスの横幅の何倍）。 */
export const GATE_STUB_CELLS = 1.6;
/** 帯を線の手前・先へはみ出させる長さ（マスの横幅の何倍）。 */
const BAND_PAD_CELLS = 0.6;
/** 文字を置くために帯の端へ足す長さ（マスの横幅の何倍）。 */
export const GATE_LABEL_CELLS = 2.2;
/** 同じ辺とみなす内側の辺のずれ（px）。 */
const SAME_EDGE_PX = 4;

export function gateBands(gates              , cellW        )                                                                                              {
  const bw = cellW * GATE_BAND_CELLS, stub = cellW * GATE_STUB_CELLS, pad = cellW * BAND_PAD_CELLS, lab = cellW * GATE_LABEL_CELLS;
  const all                   = [], leg                   = [], done                   = [];
  // 帯の 1 片＝{ 縦か・外向き・内側の辺の座標・沿う向きの区間 }
  const pieces                                                                           = [];
  for (const g of gates) {
    const vertical = g.nx !== 0; // 外向きが左右＝帯は縦長
    const s = vertical ? g.nx : g.ny;
    const foot = vertical ? g.x : g.y, edge0 = vertical ? g.ex : g.ey;
    const edge = (foot - edge0) * s > bw / 2 ? foot : edge0;
    // 線: 足 → 帯の真ん中（外向きに、内側の辺から bw/2） → 帯に沿って stub
    const toMid = (vertical ? edge - g.x : edge - g.y) * s + bw / 2;
    const mx = g.x + g.nx * toMid, my = g.y + g.ny * toMid;
    const tx = mx + g.ax * stub, ty = my + g.ay * stub;
    // Rev1042（未決 20＝A）: 回った所どうしの区間の分は薄い線（done）へ
    const list = g.strong ? leg : g.faded ? done : all;
    list.push({ x1: g.x, y1: g.y, x2: mx, y2: my, floor: 1 }, { x1: mx, y1: my, x2: tx, y2: ty, floor: 1 });
    const a0 = vertical ? my : mx, a1 = vertical ? ty : tx;
    pieces.push({ vertical, s, edge, lo: Math.min(a0, a1) - pad, hi: Math.max(a0, a1) + pad });
  }
  // 同じ辺（縦横・外向き・内側の辺）ごとに、重なる・接する片を 1 本へ
  const bands             = [];
  const used = new Array(pieces.length).fill(false);
  for (let i = 0; i < pieces.length; i++) {
    if (used[i]) continue;
    const grp = [pieces[i]]; used[i] = true;
    for (let grew = true; grew;) {
      grew = false;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j]) continue;
        const p = pieces[j];
        if (p.vertical !== pieces[i].vertical || p.s !== pieces[i].s || Math.abs(p.edge - pieces[i].edge) > SAME_EDGE_PX) continue;
        // 文字の分（帯の +向きの端に足す）まで含めて重なれば 1 本に＝足した後の帯どうしが重ならない
        if (grp.some((q) => p.lo <= q.hi + lab && q.lo <= p.hi + lab)) { grp.push(p); used[j] = true; grew = true; }
      }
    }
    const { vertical, s } = pieces[i];
    const edge = grp.reduce((m, q) => m + q.edge, 0) / grp.length;
    const lo = Math.min(...grp.map((q) => q.lo)), hi = Math.max(...grp.map((q) => q.hi));
    const c0 = s > 0 ? edge : edge - bw; // 外向きの軸での帯の左（上）の辺
    const len = hi - lo + lab;
    const label = vertical ? { x: c0, y: hi, w: bw, h: lab } : { x: hi, y: c0, w: lab, h: bw };
    bands.push(vertical ? { x: c0, y: lo, w: bw, h: len, vertical, label } : { x: lo, y: c0, w: len, h: bw, vertical, label });
  }
  return { bands, all, leg, done };
}
