// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/roadBand.ts sha1=b6fb2093619979cce7680f205652397ebb3d59dd
/** route/roadBand.ts — 「ホール間の移動ルート」の灰色の帯（Rev1073・モック 2）
 *
 *  設計書（_assistant_images/bigsite_route/施設・Web版・PDF・アプリ取込_設計書_Claude案.md 334 行）の ✅(a)＝太い灰色の帯。
 *  ユーザーの指示（原文）「初期の詳細マップではホール間の移動ルートだけは常に表示するようにしておいて」。
 *
 *  🔴 帯の道のり・色・太さ・濃さはここ 1 か所だけ＝ルート画面の小地図（RoutePlanModal）・初期の詳細マップ（HallDetailMap）・
 *     実寸の会場マップ（VenueDetailMap）は全部ここから取る（式や定数を写して 2 本にしない＝2026-11-28 とれはんっ！7 の指示）。
 *  計算だけ（React Native・JSON に触れない）＝scripts/check-route-road-band.mjs がそのまま数える。
 */
                                                
import { projectPoint,                     } from './hallProjection.js';
import { EARLY_INDOOR_WALK, EARLY_ROOF_WALK,             } from './westSouthEarly.js';
import { pointAlong } from './floorTags.js';

/** 帯の色（ライトもダークも同じ）。 */
export const ROAD_COLOR = '#94A3B8';
/** 帯の太さ（通路網のメートル）。 */
export const ROAD_WIDTH_M = 8;

/** 帯の濃さ。巡回ルートの線（赤）が出ている時は薄くして、線の下に見えているようにする（設計書 334 行「ルートを出した後は薄く残す」）。 */
export function roadBandOpacity(hasRoute         )         {
  return hasRoute ? 0.3 : 0.6;
}

/** Rev1074: 会場の外の「道路」（OpenStreetMap の way・ODbL）。gen-route-network.mjs が route_real.html から写す。
 *  表示だけ＝網（walk・links）には入れない＝ルートの長さは変わらない。 */
                                                                                                    
/** 網のデータの道路（無い時は空）。network.ts の RouteVenue には足さない（型は表示側だけで持つ）。 */
export function streetPolys(venue            )                {
  const s = (venue                                            ).streets;
  return Array.isArray(s) ? s.filter((x) => Array.isArray(x.pts) && x.pts.length >= 2) : [];
}
/** 道路の描き方（画面の px）。モック mock_osm_1／mock_osm_3 の値。ルートの小地図と実寸の会場マップはここから取る。
 *  縁 → 地 → 真ん中の白い破線の順に重ねる。館の四角より先に描く（館の下）。 */
export const STREET_STYLE = {
  edge: '#A3ADBB', edgePx: 15,
  fill: '#D5DAE1', fillPx: 12,
  centre: '#FFFFFF', centrePx: 1.2, dashPx: [5, 4]         ,
  /** 小さい全体図（右下の枠）の中の道路の太さ（px）。破線は描かない。 */
  insetEdgePx: 3, insetFillPx: 2.2,
  /** 「道路」の札（白地・縁つき）。 */
  label: { w: 28, h: 14, r: 3, stroke: '#A3ADBB', strokePx: 1.2, text: '#4B5563', fontPx: 9 },
  /** 札を置く位置（道路の線の長さの割合）。 */
  labelAt: 0.5,
}         ;
/** 出典の表記（ODbL）。6 言語とも同じ文字（訳さない＝2026-11-28 決定）。押せない文字だけ（BN14）。2026-12-07 から地図の上には出さない（OsmAttribution と一緒に残すだけ・出典は情報タブの MapDataCredit）。 */
export const OSM_ATTRIBUTION = '© OpenStreetMap';
/** 出典の表記の見た目（モック mock_osm_1／mock_osm_3 の .osm）。 */
export const OSM_ATTRIBUTION_STYLE = {
  fontPx: 9.5, color: '#4B5563', bg: 'rgba(255,255,255,0.78)', padH: 4, padV: 2, radius: 3,
}         ;

/** 文字の幅の見積もり（画面の px）。全角は 1 字、それ以外は 0.62 字（StreetLabel の式）。 */
function textWPx(text        , fontPx        )         {
  return [...text].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 1 : 0.62), 0) * fontPx;
}
/** 「道路」の札の大きさ（画面の px・[幅, 高さ]）。幅は文字から（「道路」で 28 px＝モックの値。訳の長い言語は広げる）。 */
export function streetLabelSizePx(text        )                   {
  const L = STREET_STYLE.label;
  return [Math.max(L.w, textWPx(text, L.fontPx) + 10), L.h];
}
/** 「道路」の札が占める所（小地図の座標＝m）。札は道路の向きに回すので、回した四角を囲む外枠で返す。
 *  階の札・北コンコース／ブリッジの札はこれを避ける（TagScene.avoid）。unit＝画面の 1 px が何 m か。 */
export function streetLabelBoxes(streets               , unit        , text        )           {
  const [wp, hp] = streetLabelSizePx(text);
  const out           = [];
  for (const s of streets) {
    const pa = pointAlong(s.pts, STREET_STYLE.labelAt);
    if (!pa) continue;
    const t = (pa.deg * Math.PI) / 180, c = Math.abs(Math.cos(t)), sn = Math.abs(Math.sin(t));
    const w = (wp * c + hp * sn) * unit, h = (wp * sn + hp * c) * unit;
    out.push({ x: pa.at[0] - w / 2, y: pa.at[1] - h / 2, w, h });
  }
  return out;
}

/** 帯の道のり（通路網のメートル）。館の外の道（paths の outside）・ギャラリアとアトリウム（net.layers の `c:`）・歩く線（net.walk）。
 *  アーリー入場の ①②（屋上・屋内の 2F）の 2 本は いつも入れない（Rev1081: サークルのルートに使わない＝アーリー入場の日も出さない）。
 *  Rev1063〜Rev1080 はアーリー入場から始める時だけ入れていた。_opts.early は Rev1081 から効かない（呼び出し側の形はそのまま）。 */
export function roadBandPolys(venue            , _opts                    )         {
  const out         = venue.paths.filter((p) => p.kind === 'outside').map((p) => p.pts);
  for (const [k, segs] of Object.entries(venue.net.layers)) if (k.startsWith('c:')) for (const s of segs) out.push([s[0], s[1]]);
  for (const [k, w] of Object.entries(venue.net.walk)) {
    if (k === EARLY_ROOF_WALK || k === EARLY_INDOOR_WALK) continue;
    out.push(w);
  }
  return out;
}


/** 西1・西2 の四角（アトリウム）。この中の帯は灰色の帯として描かない（Rev1131・要望M A・2026-12-04 テイトさん「隠す」）。
 *  値の出どころ＝2026-12-14 に配置図（C108 の西1・西2）から測り直した。左右＝西側・東側の入口 O46/O47・O50/O51（x −322.5 と −248.5＝館の境目 −285.5 から同じ 37.0 m）、
 *  上＝上の入口 O48/O49（y −380.9）、下＝降りた所（y −300）。前の値は 4983bef の net.layers['c:K-アトリウム'] の 4 辺（x −334〜−251・y −374〜−300）で、左へ 7.0 m ずれていた。
 *  floorShapes（OSM の形）からは出せない（形が違う）＝ここに定数で置く。
 *  🔴 描く時だけ隠す＝ルートの計算・赤い線・routeNetwork の walk は変えない（新しい道も作らない）。
 *  中かどうかは名前でなく座標で決める＝あとで四角の中へ足した walk も隠れる。検査＝npm run check:route-atrium-hide。 */
export const ATRIUM_SQUARE = { x0: -322.5, y0: -380.9, x1: -248.5, y1: -300 }         ;
/** 四角で切った後、四角の縁からこの距離（m）以内に収まる切れ端は捨てる（四角の中の線が出入口の点へ伸びる短い端）。 */
export const ATRIUM_STUB_M = 1.5;

const atriumDist = (p    ) => {
  const s = ATRIUM_SQUARE;
  return Math.hypot(Math.max(s.x0 - p[0], 0, p[0] - s.x1), Math.max(s.y0 - p[1], 0, p[1] - s.y1));
};

/** 線分 a→b のうち四角の中（縁を含まない）に在る t の区間（Liang–Barsky）。無ければ null。 */
function atriumClipT(a    , b    )                          {
  const s = ATRIUM_SQUARE;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a[0] - s.x0], [dx, s.x1 - a[0]], [-dy, a[1] - s.y0], [dy, s.y1 - a[1]]]         ) {
    if (p === 0) { if (q <= 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r;
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}

/** 帯の線から四角の中の部分を切り取る（外の部分はそのまま残す）。 */
export function hideAtriumSquare(polys        )         {
  const out         = [];
  for (const pl of polys) {
    let cur       = [];
    const flush = () => {
      if (cur.length >= 2 && !cur.every((p) => atriumDist(p) <= ATRIUM_STUB_M)) out.push(cur);
      cur = [];
    };
    if (pl.length === 1) { if (atriumDist(pl[0]) > ATRIUM_STUB_M) out.push(pl); continue; }
    for (let i = 1; i < pl.length; i++) {
      const a = pl[i - 1], b = pl[i];
      const c = atriumClipT(a, b);
      if (!c) { if (!cur.length) cur.push(a); cur.push(b); continue; }
      const at = (t        )     => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (c[0] > 0) { if (!cur.length) cur.push(a); cur.push(at(c[0])); }
      flush();
      if (c[1] < 1) cur = [at(c[1]), b];
    }
    flush();
  }
  return out;
}

/** 配置図（館ごとの page 座標）へ移す時に刻む長さ（m）。帯は 8 m の太さ＝2 m ごとで足りる。 */
const BAND_SUBDIV_M = 2;
/** 表示中の館の四角からこれより遠い点は移さない（館の変換を遠くまで伸ばしても配置図の外へ出るだけ＝計算を省く）。 */
export const BAND_REACH_M = 60;
/** 移した後の線をまとめる時の許し（page px）。帯は太いので 0.5 px のずれは見えない＝View の数を減らす。 */
const SIMPLIFY_PAGE_PX = 0.5;

const inRect = (p    , r                                  ) =>
  p[0] >= Math.min(r[0], r[2]) && p[0] <= Math.max(r[0], r[2]) && p[1] >= Math.min(r[1], r[3]) && p[1] <= Math.max(r[1], r[3]);
const rectDist = (p    , r                                  ) =>
  Math.hypot(Math.max(Math.min(r[0], r[2]) - p[0], 0, p[0] - Math.max(r[0], r[2])), Math.max(Math.min(r[1], r[3]) - p[1], 0, p[1] - Math.max(r[1], r[3])));

/** 点と線分の距離（Douglas–Peucker 用）。 */
function segDist(p    , a    , b    )         {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
/** 折れ線を許し eps でまとめる（端の点は残す）。 */
export function simplifyLine(pts      , eps        )       {
  if (pts.length <= 2) return pts.slice();
  const keep = new Array         (pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack                     = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop() ;
    let m = -1, md = eps;
    for (let k = i + 1; k < j; k++) {
      const d = segDist(pts[k], pts[i], pts[j]);
      if (d > md) { md = d; m = k; }
    }
    if (m >= 0) { keep[m] = true; stack.push([i, m], [m, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}

/** 配置図の上の帯 1 本（page 座標）と、その館の 1 m あたりの page px（帯の太さを決める）。 */
                                                                     

/** 館の変換の 1 m あたりの page px（アフィンの面積の倍率の平方根）。 */
export function pagePxPerM(H                )         {
  return Math.sqrt(Math.abs(H.A[0] * H.A[4] - H.A[1] * H.A[3])) || 1;
}

/**
 * 帯の道のり（メートル）を、表示中の館のまとまりの配置図（page 座標）へ移す（初期の詳細マップ用）。
 *   - 表示中の館の四角の中の点は移さない＝配置図のマスの上に帯を重ねない（館の中は配置図そのもの）。
 *   - 館の外の点は、四角までがいちばん近い表示中の館の変換で移す（BAND_REACH_M より遠い点は移さない）。
 *   - 使う館が変わる所・移さない点で線を切る＝別々の館の変換をまたいで線をつながない（推測の線を出さない）。
 *   - 配置図（キャンバス）の外へ出た分は描く側（HallDetailMap）がキャンバスの枠で切る（clipBandToBox）。
 */
export function projectRoadBand(polys        , halls                  )             {
  if (halls.length === 0) return [];
  const out             = [];
  for (const pl of polys) {
    let cur                                          = null;
    const flush = () => {
      if (cur && cur.pts.length >= 2) out.push({ hall: cur.H.hall, pts: simplifyLine(cur.pts, SIMPLIFY_PAGE_PX), pxPerM: pagePxPerM(cur.H) });
      cur = null;
    };
    const visit = (p    ) => {
      if (halls.some((h) => inRect(p, h.rect))) { flush(); return; }
      let best                        = null, bd = BAND_REACH_M;
      for (const h of halls) {
        const d = rectDist(p, h.rect);
        if (d <= bd) { bd = d; best = h; }
      }
      if (!best) { flush(); return; }
      if (cur && cur.H !== best) flush();
      if (!cur) cur = { H: best, pts: [] };
      cur.pts.push(projectPoint(best, p));
    };
    if (pl.length > 0) visit(pl[0]);
    for (let i = 0; i + 1 < pl.length; i++) {
      const a = pl[i], b = pl[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BAND_SUBDIV_M));
      for (let k = 1; k <= n; k++) visit([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    flush();
  }
  return out;
}

/** 線分を四角 [0,0]–[w,h] の中へ切る（Liang–Barsky）。外なら null。 */
function clipToBox(p    , q    , w        , h        )                  {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let t0 = 0, t1 = 1;
  const P = [-dx, dx, -dy, dy], Q = [p[0], w - p[0], p[1], h - p[1]];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
    const t = Q[i] / P[i];
    if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[p[0] + t0 * dx, p[1] + t0 * dy], [p[0] + t1 * dx, p[1] + t1 * dy]];
}

/** キャンバス px の線分（帯の太さつき）。 */
                                                                                      

/** キャンバス px にした帯を、キャンバス（w × h）の枠で切って線分にする。長さ 0 の線分は捨てる。 */
export function clipBandToBox(bands                            , box                          )            {
  if (!(box.w > 0 && box.h > 0)) return [];
  const out            = [];
  for (const b of bands) {
    for (let i = 0; i + 1 < b.pts.length; i++) {
      const c = clipToBox(b.pts[i], b.pts[i + 1], box.w, box.h);
      if (!c || Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) < 0.5) continue;
      out.push({ x1: c[0][0], y1: c[0][1], x2: c[1][0], y2: c[1][1], w: b.w });
    }
  }
  return out;
}
