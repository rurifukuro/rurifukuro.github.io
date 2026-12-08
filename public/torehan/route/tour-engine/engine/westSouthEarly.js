// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/westSouthEarly.ts sha1=a6630d68dbb4cb06093006393570a3ed7d72c718
/** route/westSouthEarly.ts — 西南の出発点 2 つ（Rev1057 要望F・Rev1063 で線を館内マップに合わせた・Rev1082 要望G で広場から・Rev1089 で 2 行に分けた）
 *
 *  Rev1089（ユーザー 2026-11-30「一度OK」・とれはんっ！7 経由）: 西南の出発点を「アーリー」と「午前・午後」の 2 行に分けた。
 *
 *  ■ westSouthEarlyStart＝「西南のアーリー入場から」
 *   ・西・東の館へ: 屋上（4F）の線 ① K-4F-西屋上アーリー から。
 *     西（西1〜4）＝屋上 → 4F→2F のエスカレーター → 2F に降りた所 → 一般の西の線の終わり（2F→1F のエスカレーター）→ 1F の線 → 網の点。
 *       エスカレーターで向きを変える所が線では行って戻るに見える（約 16 m）＝ユーザー「折り返しでオッケー」（11-30）＝線は変えない。
 *     東（東1〜8）＝屋上 → 4F→2F → 2F の北コンコースとブリッジ → 屋上の線の終わり（エスカレーター A）＝網の点。
 *       要望G Rev C（統一・ユーザー「この形でOK」）: 屋上の線の終わりを東の階段からエスカレーター A へ（一般の東の線と同じ緑の線）。
 *       Rev1083 で東8 に入れた一般の東の線は、アーリーではこの屋上の線で上書きした（午前・午後には東の線が残る）。
 *   ・南の館へ（南1〜4・どの館群にも当たらない館も）: 南の館 2F の通路 ② K-2F-南アーリー から。
 *     要望G Rev C（南アーリー案1・ユーザー「案１」）: 斜め（2F の始まり → 南2 の中のエスカレーター）をやめ、
 *     2F の通路 → 外の帯 x −175 を南へ → 南のエスカレーター（一般の南の線の終わりと同じ点）＝網の点で網に乗る。
 *     1F は網（外の道）で O39（南2）・O36（南1）へ。線は全部 2F＝then で分けない（O39 で止める形は Rev C で外した）。
 *  ■ westSouthGeneralStart＝「西南の午前・午後入場から」（Rev1082・Rev1083 のアーリーの線そのまま）
 *   1F の広場 ①（−290, 130）から入り、② で 2F へ上がり、館群ごとに決まった 2F の線を通ってエスカレーターで 1F へ降りる。
 *   ・西（西1〜4）: ② → 2F の西の線 → 西のエスカレーター（−312.5, −316.1）で 1F → コの字のエントランスの網の点。
 *   ・東（東1〜8）: ② → 2F の東の線（北コンコースを通る）→ 東のエスカレーター A（−555.7, −227）で 1F → 1F の網の点。
 *     東8 は Rev1083（ユーザー 2026-11-30「東の線を使う」）: 南の線でなく東の線でギャラリアへ降り、O60・O61 から入る。
 *   ・南（南1〜4）: ② → 2F の南の線（外の帯 x −175 を南へ → 直角に西へ）→ 南のエスカレーター（−191.98, −574）＝ 1F の網の点。
 *   どの館群にも当たらない館は南の線（今のデータでは該当 0）。
 *
 *  どちらも出発点の線は 1 本の線を階ごとに分ける（StartPath.then）＝ 1F は実線・2F／4F は点線、階の札（⇧・⇩）は
 *  floorTags が線の階から自動で出す（札の仕組みは足さない）。上る手段（階段・エスカレーター）は札に書かない。
 *  新しい道は作らない＝網にある既存の線だけ（交通規制）。座標はここに書かない（線の正典は部品\build_real.py の WALK
 *  → route_real.html → gen-route-network.mjs で生成）。どちらの線も網の辺にはしない（route_use: false）＝普段のルートは変わらない。
 *  通路の帯（roadBand）には出さない。
 */
                                                       
                                                          

/** ① 屋上（4F）→ コの字のエスカレーターで 2F → 2F の北コンコースとブリッジ → エスカレーター A（Rev C 統一の前は東の階段）。Rev1089 からアーリーの西・東の館への出発点の線。 */
export const EARLY_ROOF_WALK = 'K-4F-西屋上アーリー';
/** ② 南の館の 2F の通路 → 外の帯 x −175 を南へ → 南のエスカレーター（2F の線の終わり＝1F の網の点）。Rev1089 からアーリーの南の館への出発点の線（Rev C で斜めをやめた）。 */
export const EARLY_INDOOR_WALK = 'K-2F-南アーリー';
/** ルーターの中の名前（館・まとまり）。画面には出さない（画面の文言は i18n）。 */
export const EARLY_HALL = '西南アーリー';
/** 要望G: 1F の広場 ① → 2F へ上がる所 ②（どの館群も同じ）。 */
export const EARLY_PLAZA_WALK = 'K-1F-西南一般-広場';
/** 要望G: 館群ごとの線（2F の線 → エスカレーター → 1F の線）。down が無い線は 2F の線の終わりが 1F の網の点。 */
                                                                                                
export const EARLY_LINES              = [
  { key: '西', up: 'K-2F-西南一般-西', down: 'K-1F-西南一般-西', hall: /^西[1-4]$/ },
  { key: '東', up: 'K-2F-西南一般-東', down: 'K-1F-西南一般-東', hall: /^東[1-8]$/ },
  { key: '南', up: 'K-2F-西南一般-南', down: null, hall: /^南[1-4]$/ },
];
/** 要望G: 午前・午後の出発点の線の全部（小地図の枠に入れる＝広場は館の外）。 */
export const EARLY_G_WALKS           = [EARLY_PLAZA_WALK, ...EARLY_LINES.flatMap((l) => (l.down ? [l.up, l.down] : [l.up]))];
const WEST_LINE = EARLY_LINES.find((l) => l.key === '西') ;
const EAST_LINE = EARLY_LINES.find((l) => l.key === '東') ;
/** Rev1089: アーリーの出発点が使う線の全部（小地図の枠に入れる＝屋上の線は館の外）。西の館へは一般の西の線の終わりも通る。 */
export const EARLY_ROOF_SOUTH_WALKS           = [EARLY_ROOF_WALK, EARLY_INDOOR_WALK, WEST_LINE.up, ...(WEST_LINE.down ? [WEST_LINE.down] : [])];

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
                                                        
/** opt（Rev1082・北コンコース／ブリッジの札もこれで置く）:
 *    sizes＝札ごとの箱の大きさ（画面の px・[幅, 高さ]）。無ければ階の札の大きさ。
 *    placed＝先に置いた札（箱と引き出し線）＝重ならないよう避ける。返り値には入れない。
 *  要望G Rev C（8 の指示 2026-12-02「置く順を両方試す／2 回に分けて置く」）: 1 回目は前から順に置く（Rev1064 のまま）。
 *  1 回目で札どうし（箱・引き出し線）がぶつかった時だけ 2 回目＝札を 1 枚ずつ、ほかの札を全部置いた上で置き直し、点数が下がる時だけ入れ替える。
 *  ぶつからない時は 1 回目をそのまま返す（Rev C の前と同じ置き場所）。統一で ⇧（A）を先に置くと後ろの ⇩（SE）の行き場が無くなる行程があった。 */
export function placeFloorTags(ats      , unit        , S          , opt                                                       )              {
  const m = 3 * unit;
  const out              = [];
  const pre = opt?.placed ?? [];
  const dots = ats.map((c) => ({ c, r: 3 * unit }));
  const G = TAG_GAP_MAX_PX * unit, st = TAG_STEP_PX * unit;
  for (let i = 0; i < ats.length; i++) {
    const at = ats[i];
    const [wp, hp] = opt?.sizes?.[i] ?? [FLOOR_TAG_W_PX, FLOOR_TAG_H_PX];
    const w = wp * unit, h = hp * unit;
    let best                                         = null, bs = Infinity;
    for (let x = at[0] - w - G; x <= at[0] + G; x += st) {
      for (let y = at[1] - h - G; y <= at[1] + G; y += st) {
        const box         = { x, y, w, h };
        const lead           = [at, nearestOnBox(box, at)];
        const gap = Math.hypot(lead[1][0] - at[0], lead[1][1] - at[1]) / unit;
        if (gap < TAG_GAP_MIN_PX || gap > TAG_GAP_MAX_PX) continue;
        const s = tagScore(box, lead, S, pre.length ? [...pre, ...out] : out, dots.filter((q) => q.c !== at), m, unit) + gap * 0.05;
        if (s < bs) { bs = s; best = { box, lead }; }
      }
    }
    out.push(best ?? { box: { x: at[0] - w / 2, y: at[1] - h - 6 * unit, w, h }, lead: [at, at] });
  }
  if (!tagsCollide(out, pre, m)) return out;
  // 2 回目: ぶつかった時だけ、1 枚ずつ「ほかの札を全部置いた上」で置き直す（点数が下がる時だけ入れ替える）。
  for (let i = 0; i < ats.length; i++) {
    const at = ats[i], rest = [...pre, ...out.filter((_, j) => j !== i)], dts = dots.filter((q) => q.c !== at);
    const { w, h } = out[i].box;
    const cur = (b        , l          ) => tagScore(b, l, S, rest, dts, m, unit) + (Math.hypot(l[1][0] - at[0], l[1][1] - at[1]) / unit) * 0.05;
    let bs = cur(out[i].box, out[i].lead), best                   = null;
    for (let x = at[0] - w - G; x <= at[0] + G; x += st) {
      for (let y = at[1] - h - G; y <= at[1] + G; y += st) {
        const box         = { x, y, w, h };
        const lead           = [at, nearestOnBox(box, at)];
        const gap = Math.hypot(lead[1][0] - at[0], lead[1][1] - at[1]) / unit;
        if (gap < TAG_GAP_MIN_PX || gap > TAG_GAP_MAX_PX) continue;
        const s = cur(box, lead);
        if (s < bs) { bs = s; best = { box, lead }; }
      }
    }
    if (best) out[i] = best;
  }
  return out;
}

/** 札どうしがぶつかるか（箱の重なり＝余白 m 込み・引き出し線が別の札の箱を通る）。pre は先に置いた札（動かさない）。
 *  2026-12-08: floorTags.placeRouteTags（階の札とブリッジの札の置き直し）も使う。 */
export function tagsCollide(out             , pre             , m        )          {
  const all = [...pre, ...out];
  for (let i = pre.length; i < all.length; i++) {
    const b = all[i].box, g         = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m };
    for (let j = 0; j < all.length; j++) {
      if (j === i) continue;
      if (overlapArea(g, all[j].box) > 0 || segHitsBox(all[j].lead[0], all[j].lead[1], g) || segHitsBox(all[i].lead[0], all[i].lead[1], all[j].box)) return true;
    }
  }
  return false;
}

/** 箱の重なりの点数（0＝何とも重ならない）。m＝箱のまわりに空ける余白（m）。 */
export function tagScore(box        , lead          , S          , placed                                   , dots                        , m = 0, unit = 0)         {
  const g         = { x: box.x - m, y: box.y - m, w: box.w + 2 * m, h: box.h + 2 * m };
  const A = box.w * box.h;
  let s = 0;
  // 地図の外（少しでも出たら 1e6 を足す＝割合だけだと、ほんの少しはみ出す所がほかの札に重なる所より軽くなる・2026-12-08）
  s += 1e6 * (1 - overlapArea(box, S.vb) / A);
  if (box.x < S.vb.x || box.y < S.vb.y || box.x + box.w > S.vb.x + S.vb.w || box.y + box.h > S.vb.y + S.vb.h) s += 1e6;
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
  // 札の上に描く物（道路の札）＝ほかの札と同じ重さ
  for (const r of S.avoid ?? []) s += 1e3 * (overlapArea(g, r) / A);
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

const cp = (w      )       => w.map((p)     => [p[0], p[1]]);
const samePt = (a    , b    ) => a[0] === b[0] && a[1] === b[1];
// network.ts の nd と同じ升目（x・y を 2 倍して丸める）
const cell = (x        , y        ) => Math.round(x * 2) + ',' + Math.round(y * 2);
/** 線の最後の点を、その升目の網の点そのものにする（ルーターは 0.01 m 以内で重なる網の点にしかつながない）。G が無ければそのまま。 */
function snapLast(pts      , G        )          {
  if (!G) return true;
  const e = pts[pts.length - 1], want = cell(e[0], e[1]), n = G.N.find((q) => cell(q.x, q.y) === want);
  if (!n) return false;
  pts[pts.length - 1] = [n.x, n.y];
  return true;
}

/** 要望G（Rev1089 から「西南の午前・午後入場から」）: 広場 ① から出る出発点（主＝南の線・西1〜4 と東1〜8 へは alt でその館群の線）。
 *  どの線も 広場（1F）→ 2F の線 →（あれば）1F の線 を StartPath.then でつなぎ、最後の線の終わり（網の点）で網に乗る。
 *  網（buildGraph）は点を 0.5 m の升目で 1 つにまとめる＝最後の点は、G を渡された時はその升目の網の点そのものにする
 *  （ルーターは 0.01 m 以内で重なる網の点にしかつながない）。
 *  データが揃わない（別の会場・線が無い・線の端どうしがつながらない・終わりが網の点でない）時は null＝出発点を出さない。 */
export function westSouthGeneralStart(D            , G        )                   {
  const walk = D.net?.walk;
  const plaza = walk?.[EARLY_PLAZA_WALK];
  if (!walk || !plaza || plaza.length < 2) return null;
  const snap = (pts      ) => snapLast(pts, G);
  const p0 = plaza[0];
  const desk       = { h: EARLY_HALL, c: '', n: 0, x: p0[0], y: p0[1], g: EARLY_HALL };
  const lineOf = (l           )                   => {
    const up = walk[l.up], dn = l.down ? walk[l.down] : null;
    if (!up || up.length < 2 || (l.down && (!dn || dn.length < 2))) return null;
    const legs             = [{ pts: cp(up), lab: '2F の通路', ids: [l.up], floor: 2, kind: 'walk' }];
    if (dn && l.down) legs.push({ pts: cp(dn), lab: '1F', ids: [l.down], floor: 1, kind: 'walk' });
    const last = legs[legs.length - 1];
    last.at = 'node';
    if (!snap(last.pts)) return null;
    return { desk, pts: cp(plaza), ly: '', lab: '1F', ids: [EARLY_PLAZA_WALK], floor: 1, kind: 'walk', then: legs };
  };
  const paths = EARLY_LINES.map((l) => ({ l, sp: lineOf(l) }));
  if (paths.some((x) => !x.sp)) return null;
  const main = paths.find((x) => x.l.key === '南') .sp ;
  return {
    ...main,
    alt: paths.filter((x) => x.l.key !== '南').map((x) => ({ path: x.sp , use: (to      ) => x.l.hall.test(to.h) })),
  };
}

/** Rev1089: 「西南のアーリー入場から」（主＝南の館 2F の通路 ②・西1〜4 と東1〜8 へは alt で屋上 ①）。
 *  どの線も StartPath.then で階ごとに分け、最後の線の終わり（網の点）で網に乗る。
 *  線の区切り（4F→2F のエスカレーター・2F に降りた所）はデータから求める（座標は書かない）:
 *   ・4F→2F のエスカレーターの上＝屋上の線の点のうち、一般の西の線にも在る最初の点。2F に降りた所＝その次の点。
 *   ・② の線は区切らない（全部 2F・終わり＝南のエスカレーター＝網の点）。
 *  データが揃わない（別の会場・線が無い・区切りが見つからない・終わりが網の点でない）時は null＝出発点を出さない。 */
export function westSouthEarlyStart(D            , G        )                   {
  const walk = D.net?.walk;
  const roof = walk?.[EARLY_ROOF_WALK], sc = walk?.[EARLY_INDOOR_WALK];
  const up = walk?.[WEST_LINE.up], dn = WEST_LINE.down ? walk?.[WEST_LINE.down] : undefined;
  if (!walk || !roof || roof.length < 3 || !sc || sc.length < 2 || !up || !dn || dn.length < 2 || !WEST_LINE.down) return null;
  // 屋上の線の区切り
  const iEsc = roof.findIndex((p) => up.some((q) => samePt(p, q)));
  if (iEsc < 1 || iEsc + 1 >= roof.length - 1) return null;
  const iLand = iEsc + 1;
  const j = up.findIndex((q) => samePt(q, roof[iLand]));
  if (j < 0 || j >= up.length - 1) return null;
  // 東: 屋上 → 4F→2F → 屋上の線の終わり（エスカレーター A）＝網の点
  const eLast           = { pts: cp(roof.slice(iEsc)), lab: '2F', ids: [EARLY_ROOF_WALK], floor: 2, kind: 'walk', at: 'node' };
  // 西: 屋上 → 4F→2F → 2F に降りた所 → 一般の西の線の終わり（2F→1F）→ 1F の線 → 網の点
  const wLast           = { pts: cp(dn), lab: '1F', ids: [WEST_LINE.down], floor: 1, kind: 'walk', at: 'node' };
  // 南: 2F の通路 → 外の帯 x −175 を南へ → 南のエスカレーター＝網の点（1F は網で O39・O36 へ）
  const south            = { desk: { h: EARLY_HALL, c: '', n: 0, x: sc[0][0], y: sc[0][1], g: EARLY_HALL }, pts: cp(sc), ly: '', lab: '2F 南の館の通路', ids: [EARLY_INDOOR_WALK], floor: 2, kind: 'walk', at: 'node' };
  if (!snapLast(eLast.pts, G) || !snapLast(wLast.pts, G) || !snapLast(south.pts, G)) return null;
  const roofDesk       = { h: EARLY_HALL, c: '', n: 0, x: roof[0][0], y: roof[0][1], g: EARLY_HALL };
  const roofTop = (then            )            => ({ desk: roofDesk, pts: cp(roof.slice(0, iEsc + 1)), ly: '', lab: '4F 屋上', ids: [EARLY_ROOF_WALK], floor: 4, kind: 'walk', then });
  const east = roofTop([eLast]);
  const west = roofTop([
    { pts: cp(roof.slice(iEsc, iLand + 1)), lab: '2F', ids: [EARLY_ROOF_WALK], floor: 2, kind: 'walk' },
    { pts: cp(up.slice(j)), lab: '2F', ids: [WEST_LINE.up], floor: 2, kind: 'walk' },
    wLast,
  ]);
  return {
    ...south,
    alt: [
      { path: west, use: (to      ) => WEST_LINE.hall.test(to.h) },
      { path: east, use: (to      ) => EAST_LINE.hall.test(to.h) },
    ],
  };
}
