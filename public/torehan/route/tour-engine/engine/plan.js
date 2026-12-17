// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/plan.ts sha1=1144be70d495f63f2de29beb0def15f00e42fad3
/** route/plan.ts — 巡回ルートの組み立て（Rev1012）
 *
 *  設計書 §8-D・§9 の 11〜26 とモック ㉑〜㉖：
 *   ・欲張り（全部回る）: (b) 全部まとめて（既定） / (a) ★を先に → 残り
 *   ・厳選（★＋通り道から 30 m）: ★だけを最短に並べ、★の道から 30 m 以内の★以外を、いちばん安い位置へ差し込む
 *   ・回る時間（目安）＝歩く（分速 80〜60 m）＋並ぶ・買う（壁 20 分・島 5 分・シャッター前 40 分）。10 分単位で四捨五入
 *   ・手で並べた順＝自動の順より何 m 長いか
 *   ・スキップ: トグル オフ＝順番はそのまま／オン＝今いる所から残りを自動の順に（スキップした所は下へ）
 *  画面の文言は i18n（ここは数だけを返す）。
 */
import {                                                    buildGraph } from './network.js';
import {                                                      addDesks, distanceRows, leg, legCost, polylines } from './router.js';
import { eastQueueStart } from './eastQueue.js';
import { westSouthEarlyStart, westSouthGeneralStart } from './westSouthEarly.js';
import { deskFor } from './desks.js';
import {              cheapestInsert, orderLength, solveOrder } from './tour.js';

                            
                              
             
               
              
            
                
                        
                
                                                                                               
                    
                                                                                                
                  
 

                           
                
                                
                     
                                 
                        
            
                                                                                              
                                                                                     
             
                                       
                       
                                                                                       
                                             
                 
                                                                               
                                                                             
                                                                     
                 
                                                                            
                                                                                         
                   
 

/** 出発点の選び方。eastQueue＝東の待機列から入る（Rev1056 要望E・ビッグサイトの東だけ）。
 *  westSouthEarly＝西南のアーリー入場から（Rev1057 要望F・ビッグサイトだけ）。
 *  westSouthGeneral＝西南の午前・午後入場から（Rev1089・ビッグサイトだけ）。いくつ true でも、その数だけ机を足す。 */
                              
                                                                            
                                                                                                                 
                   
 

/** 開発12（R2-F1）: 出発点の行を分ける幅（行き先の数）。1 つの row で呼ぶ leg の数＝画面が固まる長さの上限。 */
const START_ROW_CHUNK = 8;

/** 机を置いて、長さの表を作る準備をする（表はまだ空＝rows を順に呼ぶ）。 */
export function prepare(D                  , W              , stops             , transit                         , opts              )           {
  const placed              = [], desks         = [], unplaced              = [];
  for (const s of stops) {
    const d = deskFor(D, s.hall, s.col, s.n);
    if (d) { placed.push(s); desks.push(d); } else unplaced.push(s);
  }
  const DG = addDesks(buildGraph(D, W), desks, transit);
  const ok              = [], okDesk         = [];
  // 通路網につながらなかった机も「場所が分からない」へ
  DG.deskNode.forEach((v, i) => { if (v < 0) unplaced.push(placed[i]); else { ok.push(placed[i]); okDesk.push(desks[i]); } });
  const DG2 = ok.length === placed.length ? DG : addDesks(buildGraph(D, W), okDesk, transit);
  // 出発点を後ろに足す。机どうしの表は足さない時と同じ（出発点の点は行き止まり）。
  // 出発点の行は出発点から測り直す（表は j > i を対称に写す＝一方通行の道があると向きで長さが違う・F は行き先で出る点も変わる）。
  const want                                                          = [];
  if (opts?.eastQueue) {
    // Rev1075 要望H: 左右に分かれる回だけ、館の中の通路の線（回ごと）を見て、シャッターから入る線を作る
    const sp = eastQueueStart(D, opts.edition ? { edition: opts.edition, G: buildGraph(D, W) } : undefined);
    if (sp) want.push({ key: 'queue', sp });
  }
  // Rev1089: アーリーは屋上（西・東の館へ）と南の館 2F の通路（南の館へ）から。線の終わりを網の点に合わせるので網を渡す
  if (opts?.westSouthEarly) { const sp = westSouthEarlyStart(D, buildGraph(D, W)); if (sp) want.push({ key: 'early', sp }); }
  // 要望G（Rev1089 から午前・午後）: 広場の出発点から西・東・南の線へ
  if (opts?.westSouthGeneral) { const sp = westSouthGeneralStart(D, buildGraph(D, W)); if (sp) want.push({ key: 'general', sp }); }
  // つながらない出発点は落として作り直す（番号は ok.length から詰める）
  let DG3                   = null;
  for (let tries = 0; tries < 3 && want.length; tries++) {
    const G3 = addDesks(buildGraph(D, W), okDesk, transit, want.map((w) => w.sp));
    // F は東へ行く時の点（alt）もつながっていないと出さない（片方だけで測ると東の長さが違う）
    //   Rev1075 要望H: alt が何本かある時（東の待機列のシャッター）は全部つながっていないと出さない
    const nAlt = (sp           ) => (sp.alt ? (Array.isArray(sp.alt) ? sp.alt.length : 1) : 0);
    const bad = want.findIndex((w, k) => G3.deskNode[ok.length + k] < 0 || (G3.alt?.filter((x) => x.i === ok.length + k).length ?? 0) !== nAlt(w.sp));
    if (bad < 0) { DG3 = G3; break; }
    want.splice(bad, 1);
  }
  if (!DG3) {
    const { M, C, rows } = distanceRows(DG2);
    return { DG: DG2, stops: ok, unplaced, M, C, rows };
  }
  const G3 = DG3, n = ok.length, { M, C, rows } = distanceRows(G3);
  const out           = { DG: G3, stops: ok, unplaced, M, C, rows };
  // 開発12（R2-F1）: 出発点の行は leg を n 回呼ぶ＝1 つの row にまとめると画面（RoutePlanModal の 12 ms ずつ）でも途中で止められず
  //   長く固まる。行き先 j を START_ROW_CHUNK 件ずつの row に分けて足す（同じ leg を同じ順で呼ぶ＝表の値は今と同じ）。
  want.forEach((w, k) => {
    const q = n + k;
    for (let j0 = 0; j0 < n; j0 += START_ROW_CHUNK) {
      const j1 = Math.min(n, j0 + START_ROW_CHUNK);
      rows.push(() => {
        for (let j = j0; j < j1; j++) { const L = leg(G3, q, j); M[q][j] = L ? L.len : Infinity; C[q][j] = L ? legCost(L) : Infinity; }
      });
    }
    out[w.key] = q;
  });
  return out;
}

/** 長さの表を全部作る（テスト・検査用。画面は rows を少しずつ呼ぶ）。 */
export function prepareSync(D                  , W              , stops             , transit                         , opts              )           {
  const P = prepare(D, W, stops, transit, opts);
  for (const r of P.rows) r();
  return P;
}

/** L15: 並べる時に使う表＝費用 C（混雑回避オンの時は倍率込み）。無い時は M。 */
export const orderMatrix = (P                           )         => P.C ?? P.M;

                                             
const range = (n        ) => Array.from({ length: n }, (_, i) => i);

/** 欲張り（全部回る）。start＝今いる所の stop 番号（無ければ決めない）。 */
export function greedyOrder(P          , mode            , start         )           {
  const all = range(P.stops.length).filter((i) => i !== start), X = orderMatrix(P);
  if (mode === 'all') return solveOrder(X, all, start);
  const star = all.filter((i) => P.stops[i].star), rest = all.filter((i) => !P.stops[i].star);
  const a = solveOrder(X, star, start);
  const from = a.length ? a[a.length - 1] : start;
  return a.concat(solveOrder(X, rest, from));
}

/** 厳選の「通り道から」の距離（m）。 */
export const PICK_NEAR_M = 30;

function segDist(p    , a    , b    ) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** 並びの道（机どうしの最短の線）を返す。 */
export function routeLegs(P          , order          , start         )        {
  const seq = start === undefined ? order : [start, ...order];
  const out        = [];
  for (let i = 1; i < seq.length; i++) { const L = leg(P.DG, seq[i - 1], seq[i]); if (L) out.push(L); }
  return out;
}

/** 厳選（★＋通り道から 30 m）。★が無い時は空。 */
export function pickOrder(P          , start         , nearM = PICK_NEAR_M)           {
  const all = range(P.stops.length).filter((i) => i !== start);
  const star = all.filter((i) => P.stops[i].star);
  if (!star.length) return [];
  const X = orderMatrix(P);
  let order = solveOrder(X, star, start);
  const lines         = routeLegs(P, order, start).flatMap((L) => polylines(L).map((q) => q.p));
  if (!lines.length) {
    const d = P.DG.desks[order[0]];
    lines.push([[d.x, d.y], [d.x, d.y]]);
  }
  const cand                             = [];
  for (const i of all) {
    if (P.stops[i].star) continue;
    const dk = P.DG.desks[i], p     = [dk.x, dk.y];
    let m = Infinity;
    for (const ln of lines) for (let k = 1; k < ln.length; k++) m = Math.min(m, segDist(p, ln[k - 1], ln[k]));
    if (m <= nearM) cand.push({ i, d: m });
  }
  cand.sort((a, b) => a.d - b.d || a.i - b.i);
  for (const c of cand) order = cheapestInsert(X, order, c.i, start);
  return order;
}

/** 並びの歩く長さ（m）。 */
export const walkLength = (P          , order          , start         ) => orderLength(P.M, order, start);

/** 手で並べた順が、自動の順より何 m 長いか（0 未満は 0）。 */
export function manualExtra(P          , manual          , auto          , start         )         {
  return Math.max(0, Math.round(walkLength(P, manual, start) - walkLength(P, auto, start)));
}

/**
 * 手で並べた順と自動の順の差（m・符号つき）。正＝手の順が長い・負＝手の順が短い（回避オンで並びを費用 C で決めた時に起きる）。
 * 丸めは長い側と短い側で同じ＝差の大きさを四捨五入してから符号を戻す（+10.5→11・−10.5→−11）。丸めて 0 なら 0（−0 にしない）。
 * 長い側は manualExtra と同じ値（0a755d67・テイトさん「短いと出す」）。
 */
export function manualDiff(P          , manual          , auto          , start         )         {
  const d = walkLength(P, manual, start) - walkLength(P, auto, start);
  const r = Math.round(Math.abs(d));
  return r === 0 ? 0 : d < 0 ? -r : r;
}

/* ── 回る時間（目安） ── */
export const WALK_SPEED_FAST = 80;
export const WALK_SPEED_SLOW = 60;
export const QUEUE_MIN = { wall: 20, island: 5, shutter: 40 }         ;

/** 10 分単位の四捨五入（モック ㉒ と同じ。0 より大きい時は最低 10 分＝Claude 案）。 */
export const round10 = (min        ) => (min <= 0 ? 0 : Math.max(10, Math.floor(min / 10 + 0.5) * 10));

                               
                 
                         
                
                          
                                                            
 

/** 歩く m と回るサークルから、回る時間（分・10 分単位）を出す。丸める前の合計で丸める。
 *  Rev1181（L18）: 並ぶ時間は机ごとではなくスペースの組ごと（stop.groups・無い時は 1）＝a と b が別の組の壁の机は 20 分 × 2。 */
export function estimateTime(meters        , stops             )               {
  const counts = { wall: 0, island: 0, shutter: 0 };
  for (const s of stops) {
    const g = s.groups !== undefined && s.groups > 0 ? s.groups : 1;
    if (s.shutter) counts.shutter += g; else if (s.wall) counts.wall += g; else counts.island += g;
  }
  const q = counts.wall * QUEUE_MIN.wall + counts.island * QUEUE_MIN.island + counts.shutter * QUEUE_MIN.shutter;
  const wf = meters / WALK_SPEED_FAST, ws = meters / WALK_SPEED_SLOW;
  return {
    meters: Math.round(meters),
    walk: [round10(wf), round10(ws)],
    queue: round10(q),
    total: [round10(wf + q), round10(ws + q)],
    counts,
  };
}

/** 「1 時間 30 分」の形に分ける。 */
export const splitHM = (min        ) => ({ h: Math.floor(min / 60), m: min % 60 });

/* ── スキップ ── */
                                                                  

/** cur 番目（並びの位置）の stop をスキップした後の並び。
 *  ・reorder オフ＝順番はそのまま（スキップした所は印だけ＝並びは変えない）
 *  ・reorder オン＝cur より後のまだの所を、cur の直前に回った所（無ければ決めない）から最短に。スキップした所は下へ。
 *  done＝回り終えた／スキップした stop 番号（並びの位置ではない）。
 *  fromHint＝cur の前が全部スキップで「直前に回った所」が無い時に、そこから並べる所（Rev1021 第6回監査 A 重要-3＝出発をスキップしても出発から並べる）。
 *  starFirst＝「★を先に」を選んでいる時は、並べ直す残りも★の所を先に、その後に残り（第18回監査 A 重要-1＝greedyOrder の starFirst と同じ並べ方）。 */
export function afterSkip(P          , order          , cur        , skipped             , done             , reorder         , fromHint         , lastVisited         , starFirst = false)             {
  if (!reorder) return { order: order.slice(), reordered: 0 };
  const head = order.slice(0, cur).filter((i) => !skipped.has(i));
  const tail = order.slice(cur).filter((i) => !skipped.has(i) && !done.has(i));
  const tailDone = order.slice(cur).filter((i) => !skipped.has(i) && done.has(i));
  // 第8回監査 A 重要-2: 並べ直す所の直前（今の行き先より後ろに回った所があればその最後）から並べる
  // ＝回った所の後ろを端を決めない最短で解いて、今いる所（回った所）から遠くへ飛ぶのを防ぐ
  const pre = head.concat(tailDone);
  // 第14回監査 A 重要-1: 最後に回った所（lastVisited＝回った順で最後）が分かる時は、並びで前にある ✓ の位置ではなくそこから並べる。
  // ただし前に残した「まだ回っていない所」があれば、そこへ先に行くのでその最後から（✓ の行より上に戻したスキップの出発など）
  const preTodo = pre.filter((i) => !done.has(i));
  const from = lastVisited !== undefined
    ? (preTodo.length ? preTodo[preTodo.length - 1] : lastVisited)
    : (pre.length ? pre[pre.length - 1] : fromHint);
  let re          ;
  const X = orderMatrix(P);
  if (starFirst) {
    const a = solveOrder(X, tail.filter((i) => P.stops[i].star), from);
    re = a.concat(solveOrder(X, tail.filter((i) => !P.stops[i].star), a.length ? a[a.length - 1] : from));
  } else re = solveOrder(X, tail, from);
  const sk = order.filter((i) => skipped.has(i));
  return { order: head.concat(tailDone, re, sk), reordered: re.length };
}
