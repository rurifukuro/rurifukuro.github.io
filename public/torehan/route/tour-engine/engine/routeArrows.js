// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/routeArrows.ts sha1=41cfb920bd2c162da86fbc9f6f06335eb3ee136f
/**
 * routeArrows.ts — ルートの線の上に「進む向き」の矢印（＞の形）を並べる位置と角度（Rev1157 想定）
 *
 * テイトさん原文（2026-12-05）：「ルート案内図などの線が引かれる各種マップについて進む方向の矢印を描くようにしたい」
 * 形（白い山形＋線と同じ赤の縁・間隔 60px）はテイトさんが 2026-12-05 に OK（Rev1158）＝テイトさん原文（2026-12-05）：「矢印はそれで問題無さそうだね」。
 * 細かい数値（角の避け方・重なりの扱いなど）と置き方は Claude 案のまま（数値はこのファイルの ROUTE_ARROW 1 か所）:
 *   - 線の上に小さな山形（＞）を一定の間隔で並べる。白い山形＋線と同じ赤の縁（地の白い床の上でも、赤い線の上でも読める）。
 *     線の太さ・色・道すじは変えない（矢印は線の上に重ねて描くだけ）。
 *   - 間隔と大きさは「画面の上の px」で決め、各マップの作法で自分の単位へ直す
 *     （ルート画面＝u()・会場マップ＝u()・ホールの配置図＝routeScreenSize と同じく倍率で割る）。
 *   - 角（曲がり目）の真上に置かない＝矢印の前後 cornerClear の範囲で線の向きが bendDeg 以上変わる所は避ける。
 *   - 線の端から cornerClear の内側には置かない。避ける丸（番号の丸・終点の印・設備の印）の中には置かない。
 *   - 1 本の線に最低 1 個＝決まった間隔で置けなかった線は、置ける所を真ん中から外へ探して 1 個置く。
 *     置ける所が 1 つも無い線（とても短い線・丸に挟まれた線）は 0 個（例外）。
 *   - 線を渡した順が優先の順。先に置いた矢印の近くには後の線の矢印を置かない：
 *     同じ向きなら間隔の SAME_DIR_GAP 倍・違う向き（行って戻る所）なら ANY_DIR_GAP 倍の内側を避ける
 *     ＝重なった線は同じ向きの矢印を二重にせず、行って戻る所は向きの違う矢印が交互に並ぶ。
 *
 * React Native に触れない（scripts/check-route-arrows.mjs がこの関数をそのまま数える）。描くのは各マップ。
 */
                                    

/** 矢印の数値（画面の上の px）。形を直す時はここだけを直す。 */
export const ROUTE_ARROW = {
  /** 矢印どうしの間隔（線に沿った長さ）。 */
  SPACING_PX: 60,
  /** 山形の半分の幅（線と直角の向き）。 */
  HALF_PX: 3.6,
  /** 山形の奥行き（線の向き）。 */
  DEPTH_PX: 3.6,
  /** 山形の白い線の太さ。 */
  STROKE_PX: 1.6,
  /** 白い線の外側に付ける縁（線と同じ赤）の太さ（片側）。 */
  HALO_PX: 1,
  /** 山形の色（線が濃い赤＝白）。縁は ROUTE_LINE_COLOR（各マップが theme/routeColors から読む）。 */
  COLOR: '#FFFFFF',
  /** 太い線（選んだ 1 区間・次まで）の上では山形をこの倍だけ大きく（間隔は同じ）。 */
  THICK_SCALE: 1.3,
  /** 角と線の端から離す長さ（矢印の真ん中から）。 */
  CORNER_CLEAR_PX: 9,
  /** これより向きが変わる所を「角」とみなす（度）。 */
  BEND_DEG: 25,
  /** 避ける丸の外側に足すすき間。 */
  AVOID_PAD_PX: 2,
  /** 先に置いた同じ向きの矢印から、間隔の何倍の内側に置かないか。 */
  SAME_DIR_GAP: 0.6,
  /** 先に置いた違う向きの矢印から、間隔の何倍の内側に置かないか（行って戻る所は交互に並ぶ）。 */
  ANY_DIR_GAP: 0.35,
}         ;

/** 矢印 1 個＝真ん中の点と進む向き（ラジアン・atan2(dy, dx)）。 */
                                                                   
/** 矢印を置かない丸（番号の丸・終点の印・設備の印など）。 */
                                                               

                                 
                        
                  
                           
                      
                                        
                 
                               
                                
                             
               
                                                           
                                
                                                 
                   
 

/** 各マップの単位での矢印の大きさ。px＝画面の上の px をそのマップの単位へ直す関数（u() など）。 */
                                  
                                                                                                                               
 

export function routeArrowSizes(px                              , thick = false)                  {
  const k = thick ? ROUTE_ARROW.THICK_SCALE : 1;
  const half = px(ROUTE_ARROW.HALF_PX * k), depth = px(ROUTE_ARROW.DEPTH_PX * k);
  const stroke = px(ROUTE_ARROW.STROKE_PX * k), halo = px(ROUTE_ARROW.HALO_PX);
  const extent = Math.hypot(half, depth / 2) + stroke / 2 + halo;
  return {
    spacing: px(ROUTE_ARROW.SPACING_PX), half, depth, stroke, halo,
    cornerClear: Math.max(px(ROUTE_ARROW.CORNER_CLEAR_PX), extent), extent, pad: px(ROUTE_ARROW.AVOID_PAD_PX),
  };
}

/** 山形の 3 点（翼・先・翼）。先は進む向きの側。 */
export function chevronPoints(a            , half        , depth        )               {
  const ux = Math.cos(a.angle), uy = Math.sin(a.angle);
  const nx = -uy, ny = ux;
  const bx = a.x - ux * depth / 2, by = a.y - uy * depth / 2;
  return [[bx + nx * half, by + ny * half], [a.x + ux * depth / 2, a.y + uy * depth / 2], [bx - nx * half, by - ny * half]];
}

/** 端がつながって続く線分を 1 本の折れ線にまとめる（RouteOverlayLayer の線分 → 折れ線）。並びの順は変えない。 */
export function chainSegs(segs                                                               , eps = 1e-6)         {
  const out         = [];
  let cur              = null;
  for (const s of segs) {
    const last = cur ? cur[cur.length - 1] : null;
    if (cur && last && Math.abs(last[0] - s.x1) <= eps && Math.abs(last[1] - s.y1) <= eps) {
      cur.push([s.x2, s.y2]);
    } else {
      cur = [[s.x1, s.y1], [s.x2, s.y2]];
      out.push(cur);
    }
  }
  return out;
}

                                                                              

function prep(line               )              {
  const p       = [];
  for (const q of line) {
    if (!q || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) continue;
    const last = p[p.length - 1];
    if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 1e-9) continue;
    p.push([q[0], q[1]]);
  }
  if (p.length < 2) return null;
  const S = [0], ux           = [], uy           = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dy);
    S.push(S[i] + l); ux.push(dx / l); uy.push(dy / l);
  }
  return { p, S, ux, uy, L: S[S.length - 1] };
}

/** 長さ s の所が入っている線分の番号。 */
function segAt(P      , s        )         {
  let lo = 0, hi = P.S.length - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (P.S[m] <= s) lo = m; else hi = m - 1;
  }
  return lo;
}

/**
 * 線ごとの矢印（渡した順と同じ並び）。線の単位はそのまま（キャンバス px でもメートルでもよい）。
 * 点が 1 個以下・長さ 0 の線は 0 個。
 */
export function placeRouteArrows(lines                            , o                )                 {
  const placed               = [...(o.prior ?? [])];
  const pad = o.pad ?? 0;
  const cosBend = Math.cos(((o.bendDeg ?? ROUTE_ARROW.BEND_DEG) * Math.PI) / 180);
  const w = Math.max(o.cornerClear, o.extent);
  const sameGap = o.spacing * ROUTE_ARROW.SAME_DIR_GAP;
  const anyGap = Math.max(o.spacing * ROUTE_ARROW.ANY_DIR_GAP, o.extent * 2.5);
  const avoid = o.avoid ?? [];
  if (!(o.spacing > 0) || !Number.isFinite(o.spacing)) return lines.map(() => []);

  const at = (P      , s        )                    => {
    if (s - w < -1e-9 || s + w > P.L + 1e-9) return null;
    const i = segAt(P, s);
    const ux = P.ux[i], uy = P.uy[i];
    // 前後 w の範囲の線分の向きが、真ん中の向きから bendDeg 以上ずれない（角の真上・すぐ近くに置かない）
    for (let j = segAt(P, Math.max(0, s - w)); j < P.ux.length && P.S[j] < s + w; j++) {
      if (P.S[j + 1] <= s - w) continue;
      if (P.ux[j] * ux + P.uy[j] * uy < cosBend) return null;
    }
    const t = s - P.S[i];
    const x = P.p[i][0] + ux * t, y = P.p[i][1] + uy * t;
    for (const c of avoid) if (Math.hypot(x - c.x, y - c.y) < c.r + pad + o.extent) return null;
    const angle = Math.atan2(uy, ux);
    for (const a of placed) {
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < anyGap) return null;
      if (d < sameGap && Math.cos(angle - a.angle) > 0.5) return null;
    }
    return { x, y, angle };
  };

  return lines.map((line) => {
    const P = prep(line);
    if (!P || P.L < 2 * w) return [];
    const mine               = [];
    const n = Math.max(1, Math.round(P.L / o.spacing));
    const slot = P.L / n;
    const step = slot / 16;
    for (let k = 0; k < n; k++) {
      const s0 = slot * (k + 0.5);
      // 決まった所に置けなければ、自分の枠（前後に半分）の中で近い所へずらす
      for (let m = 0; m <= 8; m++) {
        const a = at(P, s0 + step * m) ?? (m > 0 ? at(P, s0 - step * m) : null);
        if (a) { mine.push(a); placed.push(a); break; }
      }
    }
    if (mine.length === 0) {
      // 最低 1 個：真ん中から外へ、置ける所を探す
      const st = Math.max(P.L / 64, 1e-6);
      for (let m = 0; m * st <= P.L / 2 + 1e-9; m++) {
        const a = at(P, P.L / 2 + st * m) ?? (m > 0 ? at(P, P.L / 2 - st * m) : null);
        if (a) { mine.push(a); placed.push(a); break; }
      }
    }
    return mine;
  });
}

/** 線の束（routeFade の lineRuns の key）の矢印を置く順＝次まで（l）→ 全体（a）→ 回った（d）。重なった所は先の束の矢印だけ。 */
export const ARROW_RUN_PRIORITY                    = ['l', 'a', 'd'];

/**
 * 線の束ごとの矢印（RouteOverlayLayer・VenueDetailMap が使う）。太い束（次まで）は山形を THICK_SCALE 倍。
 * ARROW_RUN_PRIORITY の順に置き、前の束の矢印を prior として渡す（同じ道の上で二重にしない）。
 * linesOf＝その束の、矢印を付ける線（ほかの階の薄い線は呼ぶ側が外す）。
 */
export function placeRunArrows                                                    (
  runs              , px                              , linesOf                    , avoid                       ,
)                                                             {
  const rank = (k        ) => { const i = ARROW_RUN_PRIORITY.indexOf(k); return i < 0 ? ARROW_RUN_PRIORITY.length : i; };
  const order = [...runs].sort((a, b) => rank(a.key) - rank(b.key));
  const out = new Map                                                       ();
  const prior               = [];
  for (const run of order) {
    const sz = routeArrowSizes(px, run.width === 'thick');
    const arrows = placeRouteArrows(linesOf(run), { spacing: sz.spacing, cornerClear: sz.cornerClear, extent: sz.extent, avoid, pad: sz.pad, prior }).flat();
    prior.push(...arrows);
    out.set(run.key, { arrows, sz });
  }
  return out;
}
