// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/hallProjection.ts sha1=72c1e260310b3f12e1f0bdfe9b87a95ae2e9448a
/** route/hallProjection.ts — 通路網（メートル）→ 会場詳細マップ（配置図の page 座標）への変換（Rev1021）
 *
 *  巡回ルートの線を「サークル配置のマップ」（HallDetailMap）にも重ねるための純粋関数。
 *  その回の机（routeDesks/<回>.json の desks・メートル）と、配置図のマス（getHallPixelData・page 座標）は
 *  同じサークル（列＋番号）を指しているので、館ごとに両者の対応から 2 次元アフィン変換を最小二乗で当てる。
 *    - 館ごとに分ける理由: 配置図はホールごとに図面の縮尺・回転が違うことがある（1 本で当てると端で数 m ずれる）。
 *    - 対応が 3 点未満・一直線上しか無い館は変換を作らない（null）＝その館の線は描かない（推測で描かない）。
 *  線は 1 m ごとの点に刻んで変換し、館の四角（NET.halls）の外の点で切る＝館の外（ギャラリア・屋外）はこの地図には出さない。
 *  🔴 館の四角の中の線は、机からの距離にかかわらず全部実線で描く（Rev1027・不明点 12＝C・2026-11-25 ユーザー決定
 *     「これって要するにホール間移動の時の時に発生するってことだよね？ / であればCでいいと思うよ」）。
 *     以前（Rev1021〜1026）は机の並ぶ範囲の外で机から館ごとの距離（C108 西1＝7 m・西2＝16 m）より離れた点で線を切っていた
 *     （reachM／deskBox）＝ホール間の移動で館の端を通る区間が途切れて見えた。机から遠い所の位置のずれ（西1 で机から 8 m の所が
 *     平均約 1.7 m）はそのまま残る＝距離・時間の計算（通路網のメートル）には関係しない＝描く位置だけの話。
 *  RN／描画には依存しない（`npm run check:route-engine` と同じ方法で node から検査できる）。
 */
                                                      

/** X = a*x + b*y + c ／ Y = d*x + e*y + f */
                                                                      

export function applyAffine(A        , p    )     {
  return [A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5]];
}

/** 3×3 の連立方程式（正規方程式）を解く。特異なら null。 */
function solve3(M            , v          )                                  {
  const a = M.map((r, i) => [...r, v[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    if (Math.abs(a[piv][c]) < 1e-9) return null;
    [a[c], a[piv]] = [a[piv], a[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let k = c; k < 4; k++) a[r][k] -= f * a[c][k];
    }
  }
  return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]];
}

/** 対応点（src＝通路網 m／dst＝page）から最小二乗でアフィン変換を当てる。 */
export function fitAffine(pairs                        )                {
  if (pairs.length < 3) return null;
  // 数値を安定させるため src を重心まわりへ寄せてから解く
  let mx = 0, my = 0;
  for (const q of pairs) { mx += q.src[0]; my += q.src[1]; }
  mx /= pairs.length; my /= pairs.length;
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0;
  let bx = [0, 0, 0], by = [0, 0, 0];
  for (const q of pairs) {
    const x = q.src[0] - mx, y = q.src[1] - my;
    sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y;
    bx = [bx[0] + x * q.dst[0], bx[1] + y * q.dst[0], bx[2] + q.dst[0]];
    by = [by[0] + x * q.dst[1], by[1] + y * q.dst[1], by[2] + q.dst[1]];
  }
  // 一直線上に並んでいる（面積ゼロ）なら当てない
  const det = sxx * syy - sxy * sxy;
  if (det < 1e-6 * Math.max(1, sxx * syy)) return null;
  const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, pairs.length]];
  const X = solve3(M, bx), Y = solve3(M, by);
  if (!X || !Y) return null;
  // 重心ずらしを戻す: X = a(x-mx) + b(y-my) + c
  return [X[0], X[1], X[2] - X[0] * mx - X[1] * my, Y[0], Y[1], Y[2] - Y[0] * mx - Y[1] * my];
}

/** Liang–Barsky で線分を四角 [x0,y0,x1,y1] の内側へ切る。外なら null。 */
export function clipSeg(p    , q    , r                                  )                  {
  const x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]);
  const y0 = Math.min(r[1], r[3]), y1 = Math.max(r[1], r[3]);
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let t0 = 0, t1 = 1;
  const P = [-dx, dx, -dy, dy];
  const Q = [p[0] - x0, x1 - p[0], p[1] - y0, y1 - p[1]];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
    const t = Q[i] / P[i];
    if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[p[0] + t0 * dx, p[1] + t0 * dy], [p[0] + t1 * dx, p[1] + t1 * dy]];
}

/** 配置図のマス（中心の page 座標）。key は `${列}-${番号}`。 */
                                                                             

/** 館 hall の配置図のマスとその回の机を「同じ館・列＋番号」で突き合わせる（Rev1024: 机は回ごと＝配置図と完全一致。
 *  ほかの館の机は借りない＝desks.ts の deskFor と同じ考え方）。 */
export function pairsForHall(D                  , hall        , cells            )                         {
  const out                         = [];
  for (const c of cells) {
    const r = D.desks[hall]?.[c.col]?.find((q) => q[0] === c.spot);
    if (r) out.push({ src: [r[1], r[2]], dst: [c.x, c.y] });
  }
  return out;
}

/** 当てた変換の当たり具合（page 座標での平均・最大のずれ）。検査と開発時の確認用。 */
export function fitResidual(A        , pairs                        )                                {
  let s = 0, m = 0;
  for (const q of pairs) {
    const t = applyAffine(A, q.src);
    const e = Math.hypot(t[0] - q.dst[0], t[1] - q.dst[1]);
    s += e; if (e > m) m = e;
  }
  return { mean: pairs.length ? s / pairs.length : 0, max: m };
}

/** 館 1 つぶんの変換。A＝全体のアフィン、anchors＝机ごとの「アフィンでは足りないずれ」（局所補正用）。 */
                                 
               
                                         
            
                              
                                                        
                   
                                                            
                  
 

/** これより looErrM が大きい館は線を描かない（推測の線を出さない）。
 *  2026-11-24 実測: C108/C109 の南・西・東7・C108 東1〜3 は 0.02〜0.35 m／C109 東1〜3 は 7〜10 m
 *  （通路網の机が C108 の並びのまま＝C109 東の配置図と列ごとに食い違う）。 */
export const MAX_LOO_ERR_M = 1.5;
                                                        

/** 局所補正の効き方の目安（m）。机からこの距離あたりで、近くの机のずれと全体アフィンが半々になる。
 *  🔴 打ち切りの距離は置かない（2026-11-25 監査 B-1／C-4＝8 m で打ち切ると、そこで線が最大 2.8 m 段差になった。
 *     打ち切りなしのほうが机から 8 m 離れた所のずれも小さい＝西1 平均 3.10 m → 1.67 m）。 */
const LOCAL_R = 4;
const LOCAL_K = 6;

/** 対応点から館の変換を作る。3 点未満・一直線なら null。
 *  西ホールのように配置図が実寸の比率どおりでない館は、全体アフィンだけでは数 m ずれる（2026-11-24 実測＝
 *  C108 西1 平均 3.6 m）＝近くの机 LOCAL_K 個のずれを距離の 2 乗の逆数で混ぜて足す（机の真上ではほぼ 0 m）。 */
export function buildHallProjection(hall        , rect                                  , pairs                        )                        {
  const A = fitAffine(pairs);
  if (!A) return null;
  const anchors = pairs.map((q) => {
    const t = applyAffine(A, q.src);
    return { s: q.src, r: [q.dst[0] - t[0], q.dst[1] - t[1]]       };
  });
  const scale = Math.sqrt(Math.abs(A[0] * A[4] - A[1] * A[3])) || 1;
  let e = 0;
  for (const a of anchors) e += Math.hypot(a.r[0], a.r[1]);
  const H                 = { hall, rect, A, anchors, meanErrM: anchors.length ? e / anchors.length / scale : 0, looErrM: 0 };
  // 1 つ抜き（7 個おきに抜き取り検査＝館 1,000 机でも 150 回で済む）
  let le = 0, ln = 0;
  for (let i = 0; i < anchors.length; i += 7) {
    const H2 = { ...H, anchors: anchors.filter((_, j) => j !== i) };
    const t = projectPoint(H2, pairs[i].src);
    le += Math.hypot(t[0] - pairs[i].dst[0], t[1] - pairs[i].dst[1]) / scale; ln++;
  }
  H.looErrM = ln ? le / ln : 0;
  return H;
}

/** 近くの机のずれを、距離の 2 乗の逆数で混ぜる（全体アフィンの重み 1/LOCAL_R² を足す＝遠いほど 0 へ寄る）。 */
function blend(near                         )     {
  let wx = 0, wy = 0, ws = 1 / (LOCAL_R * LOCAL_R);
  for (const n of near) {
    const w = 1 / (n.d2 + 0.01);
    wx += w * n.r[0]; wy += w * n.r[1]; ws += w;
  }
  return [wx / ws, wy / ws];
}

/** 1 点を page 座標へ（全体アフィン＋近くの机のずれ）。 */
export function projectPoint(H                , p    )     {
  const t = applyAffine(H.A, p);
  // 近い順に LOCAL_K 個（机は 1 館 1,000 個前後＝毎回なめても軽い）
  const near                          = [];
  for (const a of H.anchors) {
    const d2 = (a.s[0] - p[0]) ** 2 + (a.s[1] - p[1]) ** 2;
    if (near.length < LOCAL_K) { near.push({ d2, r: a.r }); near.sort((x, y) => x.d2 - y.d2); continue; }
    if (d2 < near[near.length - 1].d2) { near[near.length - 1] = { d2, r: a.r }; near.sort((x, y) => x.d2 - y.d2); }
  }
  if (!near.length) return t;
  const c = blend(near);
  return [t[0] + c[0], t[1] + c[1]];
}

/** 線分を刻む長さ（m）。 */
const SUBDIV_M = 1;

/** 点が館の矩形に入っているか。 */
function inRect(p    , r                                  , pad = 0)          {
  return p[0] >= Math.min(r[0], r[2]) - pad && p[0] <= Math.max(r[0], r[2]) + pad && p[1] >= Math.min(r[1], r[3]) - pad && p[1] <= Math.max(r[1], r[3]) + pad;
}
/** 館の四角のすぐ外（この距離まで）の点は、その館の変換で描く。
 *  🔴 2026-11-25 第10回監査 B 注意-1: 東7 の北壁 A19〜A34 の机は館の四角の 0.4 m 外＝線が机の手前で切れ、番号の丸と線の端が離れていた（A34 は約 53dp）。
 *     どの館にも入らない点だけに使う（館の中の点は今までどおり） */
const EDGE_PAD_M = 1;

/** ルートの線（通路網 m・階つき）を、1 m ごとの点に刻んで page 座標の線分へ変換する。
 *  点ごとに「今の館（入っていればそのまま）→ 無ければ矩形に入る館」の変換を使う。
 *  🔴 館の境目は前の点と次の点を館をまたいでつなぐ（2026-11-25 実測＝館ごとに切ると、東2→東1 の境目で
 *     2 つの館の変換が別々に外挿され、線が約 300 px 途切れて段差が付いた）。
 *     どの館にも入らない点（描けない館・館の外）で線を切る＝推測の線を出さない。 */
export function projectPolylines(polys                              , halls                  )            {
  const out            = [];
  for (const pl of polys) {
    let h                        = null;
    let prev            = null;
    const visit = (p    ) => {
      if (!h || !inRect(p, h.rect)) h = halls.find((q) => inRect(p, q.rect)) ?? halls.find((q) => inRect(p, q.rect, EDGE_PAD_M)) ?? null;
      if (!h) { prev = null; return; }
      // 館の中の点は机からの距離で切らない＝全部実線（Rev1027・不明点 12＝C）
      const nx = projectPoint(h, p);
      if (prev && Math.hypot(nx[0] - prev[0], nx[1] - prev[1]) > 1e-6) out.push({ a: prev, b: nx, floor: pl.floor });
      prev = nx;
    };
    if (pl.p.length > 0) visit(pl.p[0]);
    for (let i = 0; i + 1 < pl.p.length; i++) {
      const a = pl.p[i], b = pl.p[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // 局所補正は線分の途中でも効く＝1 m ごとに刻んでから変換する（直線のまま変換すると西ホールで机からはみ出す）
      const n = Math.max(1, Math.ceil(L / SUBDIV_M));
      for (let k = 1; k <= n; k++) {
        const f = k / n;
        visit([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    }
  }
  return out;
}

/** Rev1054（要望B・2026-11-27「モックでOK」）: 配置図の館から出ていく／館へ入ってくる「館の外」の区間。
 *  kind＝'to'（表示中の館から出て行き先の館へ）／'from'（来た館から表示中の館へ）。
 *  hall＝行き先（to）・来た館（from）の館の名前（会場の館の四角＝ROUTE_VENUE.halls のキー）。分からなければ null。
 *  pts＝page 座標。to は館の中の最後の点から外へ・from は外から館の中の最初の点へ（どちらも進む向きの順）。 */
                                                                                   

/** ルートの線のうち、表示中の館（halls）から外へ出ていく区間と、外から入ってくる区間を、隣の館の変換で page 座標へ延ばす。
 *  🔴 projectPolylines（館の中の線）は変えない＝ここは外の点だけを別に作る（館の中の見え方は今までどおり）。
 *  - 点の刻み方と「どの館の点か」は projectPolylines と同じ（1 m ごと・館の四角→四角のすぐ外 EDGE_PAD_M）。
 *  - どの館にも入らない点が続く所を 1 本の「外の区間」とする。
 *      前が館・後ろが館でない＝出ていく（to）／前が館でない・後ろが館＝入ってくる（from）。
 *      前も後ろも表示中の館（いったん出て同じ館群へ戻る）・どちらも館でないは作らない＝今までどおり描かない。
 *  - 外の点は、つながっている側の館の変換で移す（机から遠いほど全体アフィンに寄る）。
 *  - 行き先・来た館は、区間の端の点が入っている会場の館の四角（venue）から取る。 */
export function projectOutsideRuns(polys                              , halls                  , venue                                                  )               {
  const S                                        = [];
  let h                        = null;
  const visit = (p    ) => {
    if (!h || !inRect(p, h.rect)) h = halls.find((q) => inRect(p, q.rect)) ?? halls.find((q) => inRect(p, q.rect, EDGE_PAD_M)) ?? null;
    S.push({ p, h });
  };
  for (const pl of polys) {
    if (pl.p.length > 0) visit(pl.p[0]);
    for (let i = 0; i + 1 < pl.p.length; i++) {
      const a = pl.p[i], b = pl.p[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(L / SUBDIV_M));
      for (let k = 1; k <= n; k++) {
        const f = k / n;
        visit([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    }
  }
  const shown = new Set(halls.map((q) => q.hall));
  const venueOf = (p    )                => {
    for (const pad of [0, EDGE_PAD_M]) for (const [k, r] of Object.entries(venue)) if (!shown.has(k) && inRect(p, r, pad)) return k;
    return null;
  };
  const out               = [];
  let i = 0;
  while (i < S.length) {
    if (S[i].h) { i++; continue; }
    let j = i;
    while (j + 1 < S.length && !S[j + 1].h) j++;
    const prev = i > 0 ? S[i - 1].h : null, next = j + 1 < S.length ? S[j + 1].h : null;
    if (prev && !next) {
      const H = prev;
      const pts = [S[i - 1], ...S.slice(i, j + 1)].map((q) => projectPoint(H, q.p));
      let name                = null;
      for (let k = j; k >= i && !name; k--) name = venueOf(S[k].p);
      out.push({ kind: 'to', hall: name, pts });
    } else if (next && !prev) {
      const H = next;
      const pts = [...S.slice(i, j + 1), S[j + 1]].map((q) => projectPoint(H, q.p));
      let name                = null;
      for (let k = i; k <= j && !name; k++) name = venueOf(S[k].p);
      out.push({ kind: 'from', hall: name, pts });
    }
    i = j + 1;
  }
  return out;
}
