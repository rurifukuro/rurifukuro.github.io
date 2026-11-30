// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/westSouthEarly.ts sha1=85941d5f3cb2770199c4dad0927c593f137229e6
/** route/westSouthEarly.ts — 出発点「西南のアーリー入場から」（Rev1057 要望F・Rev1063 で線を館内マップに合わせた・Rev1081 で南 2F の廊下の 1 点から）
 *
 *  Rev1081（ユーザー 2026-11-29・とれはんっ！7 経由）: 「南4階の企業が先に伝えてた屋上待機になるみたいで、サークルは午前午後と同じルートを辿る模様で
 *  そのルート上の南の2階廊下に待機となるようなのでそうして欲しい」。
 *   ＝サークルは南の館の 2F の廊下（K-2F-南東 の縦の区間）の 1 点 ★（earlyCircleWait＝線から求める・座標は書かない）で待ち、そこから いつもの網 で 1 番目の館へ向かう。
 *   1 番目が東でも西・南でも同じ 1 点から出る（屋上は使わない・行き先で出る点を変えない）。新しい線は引かない。
 *   出発点の線は ★ → K-2F-南東 の始まりの点（今ある網の点・at: 'node'）だけ。東へは そこから K-2F-南東（南 → 東の一方通行）をそのまま通る。
 *  ① K-4F-西屋上アーリー・② K-2F-南アーリー の線はデータに残す（どちらもサークルのルートには使わない・出発点の線にも通路の帯にも出さない）。
 *   ① は南 4F の企業の屋上待機の線。Rev1057〜Rev1080 は 1 番目が東なら ①、西・南なら ② から出ていた（ユーザー 2026-11-28 の聞き取り）。
 *  線の正典は部品\build_real.py の WALK（route_real.html → gen-route-network.mjs で生成）。ここは線をつなぐだけ。
 *  網の辺にはしない（route_use: false）＝普段のルートは変わらない。
 */
                                                       
                                          

/** ① 屋上（4F）→ コの字のエスカレーターで 2F → 2F の北コンコースとブリッジ → 東の階段。南 4F の企業の屋上待機・アプリでは使わない（Rev1081・データは残す）。 */
export const EARLY_ROOF_WALK = 'K-4F-西屋上アーリー';
/** ② 南の館の屋内 2F → 南2 ホールの中のエスカレーターで 1F → 1F の外の道の点（O39 の外）。Rev1081 からサークルのルートに使わない（データは残す）。 */
export const EARLY_INDOOR_WALK = 'K-2F-南アーリー';
/** ルーターの中の名前（館・まとまり）。画面には出さない（画面の文言は i18n）。 */
export const EARLY_HALL = '西南アーリー';
/** Rev1081: サークルが待つ南の館の 2F の廊下＝いつもの網の線（南2 の東の外の階段 → 2F → ギャラリア）。 */
export const EARLY_WAIT_WALK = 'K-2F-南東';
/** Rev1081: サークルの待機区間と ★（列の先頭）は座標を書かない＝廊下の線（EARLY_WAIT_WALK）から毎回求める
 *  （とれはんっ！7 2026-11-29「待機区間と★は座標を直書きせず、南の線の定数を参照する形に／線が動いたときに一緒に動くように」）。
 *  線の正典は部品\build_real.py の WALK（'K-2F-南東'）＝線を動かせば待機区間と ★ も一緒に動く（check:route-early-start ⑧）。
 *  待機区間＝線の中の縦の区間（x が同じ 2 点）のうち いちばん長いもの。今の網では x = −189.27・y = −548.3〜−205。
 *  ★＝待機区間の、線の始まり側の端（南の館 2F の入口側・今の網では (−189.27, −548.3)）。
 *  ⏳ Claude 案＝列の先頭をこの端にする。置く所はユーザーの確認待ち（線の形は G-A〜G-C の答えまで変えない）。
 *  ★ を縦の区間の途中にすると、東へ行く時に廊下を いったん戻ってから進む線になる（その時は東だけ別の線にする）。 */
                                
                                        
              
                    
           
              
           
  
export function earlyWaitSection(w                  )                          {
  if (!w) return null;
  let best                          = null, bl = 0;
  for (let i = 0; i + 1 < w.length; i++) {
    const [ax, ay] = w[i], [bx, by] = w[i + 1];
    if (Math.abs(bx - ax) >= 0.01) continue;
    const l = Math.abs(by - ay);
    if (l > bl) { bl = l; best = { seg: i, head: [ax, ay], tail: [bx, by] }; }
  }
  return best;
}
/** ★（列の先頭）。線が無い・縦の区間が無い時は null＝出発点を出さない。 */
export function earlyCircleWait(D                                           )            {
  const s = earlyWaitSection(D.net?.walk?.[EARLY_WAIT_WALK]);
  return s ? [s.head[0], s.head[1]] : null;
}

/** 札の箱の大きさ（画面の px）。小地図は px ÷ (1 m あたりの px) で m に直して描く。 */
export const FLOOR_TAG_W_PX = 52;
export const FLOOR_TAG_H_PX = 15;

/** 小地図の座標（m）の四角。 */
                                                                    
/** 札が避けるもの（どれも小地図の座標＝m）。 */
                        
                                               
                                            
                
                
                       
                                  
                       
             
  

/** 札と指す点のあいだ（画面の px）。この範囲で箱を置く。 */
const TAG_GAP_MIN_PX = 6, TAG_GAP_MAX_PX = 72, TAG_STEP_PX = 3;
/** 小地図のホールの名前（左上・文字 10 px × 2 字＋余白）が占める所（画面の px）。 */
const HALL_NAME_W_PX = 26, HALL_NAME_H_PX = 15;

/** Rev1064: 札の箱を、指す点（at）のまわりで「ホール・赤い線・丸・ほかの札・地図の外」と重ならない所へ置く。
 *  候補＝点から 6〜72 px 離れた所を 3 px 刻みの格子で全部。重なりに重みを付けて数え、いちばん小さい所を選ぶ（Claude 案）。
 *  重み: 地図の外 ≫ 赤い線・丸・ほかの札・ホールの名前・引き出し線が赤い線を横切る／なぞる ≫ ホールの中 ≫ 引き出し線が丸の縁をかすめる ≫ 点からの距離。
 *  ホールの中の空き地は、線を避けるために使うことがある（4F→2F は西のホールの間に点がある＝ホールに掛けないと線に重なる幅がある）。
 *  unit＝画面の 1 px が何 m か（小地図の u(1)）。箱と点は画面で引き出し線（lead）でつなぐ。 */
export function placeFloorTags(ats      , unit        , S          )                                    {
  const w = FLOOR_TAG_W_PX * unit, h = FLOOR_TAG_H_PX * unit, m = 3 * unit;
  const out                                    = [];
  const dots = ats.map((c) => ({ c, r: 3 * unit }));
  const G = TAG_GAP_MAX_PX * unit, st = TAG_STEP_PX * unit;
  for (const at of ats) {
    let best                                         = null, bs = Infinity;
    for (let x = at[0] - w - G; x <= at[0] + G; x += st) {
      for (let y = at[1] - h - G; y <= at[1] + G; y += st) {
        const box         = { x, y, w, h };
        const lead           = [at, nearestOnBox(box, at)];
        const gap = Math.hypot(lead[1][0] - at[0], lead[1][1] - at[1]) / unit;
        if (gap < TAG_GAP_MIN_PX || gap > TAG_GAP_MAX_PX) continue;
        const s = tagScore(box, lead, S, out, dots.filter((q) => q.c !== at), m, unit) + gap * 0.05;
        if (s < bs) { bs = s; best = { box, lead }; }
      }
    }
    out.push(best ?? { box: { x: at[0] - w / 2, y: at[1] - h - 6 * unit, w, h }, lead: [at, at] });
  }
  return out;
}

/** 箱の重なりの点数（0＝何とも重ならない）。m＝箱のまわりに空ける余白（m）。 */
export function tagScore(box        , lead          , S          , placed                                   , dots                        , m = 0, unit = 0)         {
  const g         = { x: box.x - m, y: box.y - m, w: box.w + 2 * m, h: box.h + 2 * m };
  const A = box.w * box.h;
  let s = 0;
  // 地図の外
  s += 1e6 * (1 - overlapArea(box, S.vb) / A);
  // 赤い線: 箱に入る長さ・引き出し線が横切る・なぞる（点のそば 4 px は数えない＝点は ① の線の上）
  const [a, b] = lead, L = Math.hypot(b[0] - a[0], b[1] - a[1]), near = 2 * unit;
  const lx0 = Math.min(a[0], b[0]) - near, lx1 = Math.max(a[0], b[0]) + near, ly0 = Math.min(a[1], b[1]) - near, ly1 = Math.max(a[1], b[1]) + near;
  for (const q of segsOf(S.lines)) {
    if (q.x1 >= g.x && q.x0 <= g.x + g.w && q.y1 >= g.y && q.y0 <= g.y + g.h) s += 1e3 * (clipLen(q.a, q.b, g) / box.h);
    if (q.x1 < lx0 || q.x0 > lx1 || q.y1 < ly0 || q.y0 > ly1) continue;
    if (segCross(a, b, q.a, q.b, 1e-6)) s += 1e3;
    if (unit > 0) for (let d = 4 * unit; d <= L; d += 2 * unit) {
      const p     = [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L];
      if (distSeg([q.a, q.b], p) < near) { s += 100; break; }
    }
  }
  // 丸・ほかの札の点（箱が重なる・引き出し線が通る）
  for (const q of [...S.circles, ...dots]) {
    if (circleHitsBox(q.c, q.r, g)) s += 1e3;
    if (L > 0 && distSeg([a, b], q.c) < q.r && Math.hypot(q.c[0] - a[0], q.c[1] - a[1]) > q.r) s += 5;
  }
  // ほかの札（箱どうし・引き出し線どうし）
  for (const o of placed) {
    s += 1e3 * (overlapArea(g, o.box) / A);
    if (segHitsBox(o.lead[0], o.lead[1], g) || segHitsBox(a, b, o.box)) s += 1e3;
  }
  // ホール（中の空き地は軽く、左上の館の名前＝小地図の文字の所は赤い線と同じ重さで避ける）
  for (const r of S.halls) {
    const R         = { x: Math.min(r[0], r[2]), y: Math.min(r[1], r[3]), w: Math.abs(r[2] - r[0]), h: Math.abs(r[3] - r[1]) };
    s += 10 * (overlapArea(g, R) / A);
    if (unit > 0) s += 1e3 * (overlapArea(g, { x: R.x, y: R.y, w: HALL_NAME_W_PX * unit, h: HALL_NAME_H_PX * unit }) / A);
  }
  return s;
}

                                                                            
const SEGS = new WeakMap               ();
/** 線を区間に割って、外枠を付けておく（同じ線の配列なら作り直さない）。 */
function segsOf(lines        )        {
  let v = SEGS.get(lines);
  if (!v) {
    v = [];
    for (const p of lines) for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1];
      v.push({ a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
    }
    SEGS.set(lines, v);
  }
  return v;
}

function distSeg(pts      , p    )         {
  const q = nearestOnLine(pts, p);
  return Math.hypot(q[0] - p[0], q[1] - p[1]);
}
function overlapArea(a        , b        )         {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 0 && y > 0 ? x * y : 0;
}
function nearestOnBox(b        , p    )     {
  return [Math.max(b.x, Math.min(p[0], b.x + b.w)), Math.max(b.y, Math.min(p[1], b.y + b.h))];
}
function circleHitsBox(c    , r        , b        )          {
  const q = nearestOnBox(b, c);
  return (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 < r * r;
}
/** 線分のうち箱の中にある長さ（Liang–Barsky）。 */
function clipLen(a    , b    , B        )         {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a[0] - B.x], [dx, B.x + B.w - a[0]], [-dy, a[1] - B.y], [dy, B.y + B.h - a[1]]]         ) {
    if (p === 0) { if (q < 0) return 0; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; }
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}
function segHitsBox(a    , b    , B        )          {
  return clipLen(a, b, B) > 0 || (a[0] === b[0] && a[1] === b[1] && nearestOnBox(B, a)[0] === a[0] && nearestOnBox(B, a)[1] === a[1]);
}
/** 2 本の線分が交わるか（端の e 以内の触れ合いは数えない＝引き出し線は ① の線の上の点から出る）。 */
function segCross(a    , b    , c    , d    , e        )          {
  const cr = (o    , p    , q    ) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  if (((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e))) {
    // 交点が引き出し線の始まり（点 a）でない
    const t = d1 / (d1 - d2);
    return t > 1e-3;
  }
  return false;
}

function nearestOnLine(pts      , p    )     {
  let best     = pts[0], bd = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L)) : 0;
    const q     = [ax + t * dx, ay + t * dy], d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/** 南 2F の廊下の ★ から出る 1 本の出発点（行き先で変えない）。★ → 廊下を始まりの点（今ある網の点）まで。
 *  網（buildGraph）は点を 0.5 m の升目で 1 つにまとめる＝廊下の線の始まり（-192, -548.3）の網の点は（-191.98, -548.28）。
 *  出発点の線の終わりは、G を渡された時はその升目の網の点そのものにする（ルーターは 0.01 m 以内で重なる網の点にしかつながない）。
 *  データが揃わない（別の会場・線が途切れる・線に縦の区間が無い・線の始まりが網の点でない）時は null＝出発点を出さない。 */
export function westSouthEarlyStart(D            , G        )                   {
  const w = D.net?.walk?.[EARLY_WAIT_WALK];
  if (!w || w.length < 2) return null;
  const sec = earlyWaitSection(w);
  if (!sec) return null;
  const p0     = [sec.head[0], sec.head[1]];
  // ★ ＝ w[sec.seg]。そこから線を始まりの点（w[0]）まで戻る。★ が線の始まりそのものなら 2 点とも ★（終わりは下で網の点へ寄せる）
  const pts       = [p0];
  for (let i = sec.seg - 1; i >= 0; i--) pts.push([w[i][0], w[i][1]]);
  if (pts.length === 1) pts.push([p0[0], p0[1]]);
  if (G) {
    // network.ts の nd と同じ升目（x・y を 2 倍して丸める）
    const cell = (x        , y        ) => Math.round(x * 2) + ',' + Math.round(y * 2);
    const want = cell(w[0][0], w[0][1]), n = G.N.find((q) => cell(q.x, q.y) === want);
    if (!n) return null;
    pts[pts.length - 1] = [n.x, n.y];
  }
  return {
    desk: { h: EARLY_HALL, c: '', n: 0, x: p0[0], y: p0[1], g: EARLY_HALL },
    pts, ly: '', lab: '2F の通路', ids: [EARLY_WAIT_WALK], floor: 2, kind: 'walk', at: 'node',
  };
}
