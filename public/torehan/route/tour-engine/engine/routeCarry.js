// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/routeCarry.ts sha1=0e770fc29456b903b53ef836a14ab11fd838a563
/** routeCarry — 巡回ルートの「日ごとに残す状態」（Rev1028・不明点 11＝A）
 *
 *  RoutePlanModal から、React と端末の保存に触らない部分を切り出したもの（Node の検査 check:route-carry で読める）。
 *  ■ Carry＝日ごと（イベント|日）に残す状態。立ち寄り点は id（館|列|番号）で持つ＝計算し直しても番号がずれない。
 *  ■ restoreCarry＝Carry から画面の状態を作り直す（もう無いサークルは落とす・増えたサークルは自動の並びに足す）。
 *    中身は Rev1021〜1026 の監査を通った RoutePlanModal の復元をそのまま移した（並べ方は変えていない）。
 *  ■ sanitizeRouteState＝端末に保存した JSON を読む門。版（v）が違う・形が壊れている時は null＝捨てて一から作る。
 */
                                               
import { solveOrder } from './tour.js';
import {                                                    afterSkip, estimateTime, greedyOrder, orderMatrix, pickOrder, walkLength } from './plan.js';

                                    
// anchor＝出発が無い時に並びを作った所（第8回監査 A 重要-4＝計算し直しで同じ並びを作り直せるように持つ）
// scope＝この計算の「イベント|日」（Rev1028: 端末へ残す時は scopeRef でなくこれで決める＝日の切替の途中で別の日へ書かない）
                                                                                                                                              
/** Rev1021: 日ごとに残す状態（立ち寄り点の id＝館|列|番号で持つ＝計算し直しても番号がずれない）。 */
// trail＝Rev1041（未決 22＝A）: 回った順に、印を外したけれど元の位置を覚えている所も入れた並び（done の並びを含む）。
// 覚えている所が無い日は持たない（undefined＝done と同じ＝Rev1040 までの保存と同じ形）
// entry＝Rev1056（要望E）: 出発点「東の待機列」から入る日（サークルの出発 start とはどちらか 1 つ）。選んでいない日は持たない
//       Rev1057（要望F）: 'westSouthEarly'＝西南のアーリー入場から入る日
//       Rev1089（要望G）: 'westSouthGeneral'＝西南の午前・午後入場から入る日（広場から 2F の通路へ上がる線＝Rev1088 までのアーリーの線）
// （undefined＝Rev1055 までの保存と同じ形＝版は上げない）
                                                                        
/** 入る場所 → Prepared の出発点の番号。 */
export const entryIndex = (P          , e                          )                     =>
  e === 'eastQueue' ? P.queue : e === 'westSouthEarly' ? P.early : e === 'westSouthGeneral' ? P.general : undefined;
// ownSeen・ownDone＝Rev1171（自分で押した済みを回ったにする）: ownSeen＝もう「回った」へ写した押下（`<seq>:<id>`＝同じ押下で二度付けない）、
// ownDone＝この仕組みが付けた回った（済みを戻したら外す）。無い日は持たない（undefined＝Rev1170 までの保存と同じ形＝版は上げない）
                                                                                                                                                                                                                                                              

/** Rev1021: 回り方 3 本（欲張り全部・欲張り★先・厳選）。出発（start）を選んでいれば必ず 1 番目に置き、
 *  残りをそこからの最短で並べる（設計書 §8-D「出発＝今いる所／最初の 1 つ」）。 */
// origin＝Rev1056（要望E）: 出発のサークルが無い時に歩き始める所（東の待機列＝P.queue）。並びには入れない（1 番目は待機列から最短の所）。
// 厳選の「通り道から 30 m」は★どうしの道で決める（待機列の道の近くは足さない＝Claude 案 4）＝並びだけを待機列から解き直す
export function ordersWith(P          , start               , origin         )                                                      {
  if (start === null && origin !== undefined) {
    const pk = pickOrder(P);
    return { gAll: greedyOrder(P, 'all', origin), gStar: greedyOrder(P, 'starFirst', origin), pick: pk.length ? solveOrder(orderMatrix(P), pk, origin) : [] };
  }
  if (start === null) return { gAll: greedyOrder(P, 'all'), gStar: greedyOrder(P, 'starFirst'), pick: pickOrder(P) };
  const otherStar = P.stops.some((s, k) => s.star && k !== start);
  // 厳選は★が 1 つも無ければ出さない（★の無い出発を選んだだけで「厳選 1 か所」にしない）。
  // ★が出発だけの時は、出発とその近く（D 以内）を厳選にする（「★を付けると出ます」と誤って出さない）
  const pick = otherStar
    ? [start, ...pickOrder(P, start)]
    : P.stops[start].star ? [start, ...solveOrder(orderMatrix(P), pickOrder(P).filter((k) => k !== start), start)] : []; // 第4回監査 B-2: 残りは出発から最短
  return {
    gAll: [start, ...greedyOrder(P, 'all', start)],
    gStar: [start, ...greedyOrder(P, 'starFirst', start)],
    pick,
  };
}

/** いま選んでいるカード・回り方の自動の並び。 */
export const autoOrderOf = (pl             , s     , m            )           => {
  if (!pl) return [];
  if (s === 'pick') return pl.pick;
  return m === 'all' ? pl.gAll : pl.gStar;
};

/** Rev1021: 出発（start）を選んでいれば、いつも 1 番目に置く（スキップした時だけは他のスキップと同じ扱い）。 */
export const pinStart = (order          , start               , skipped             )           => {
  if (start === null || skipped.has(start) || order[0] === start || !order.includes(start)) return order;
  return [start, ...order.filter((k) => k !== start)];
};
/** 最後に回った所（except を除く）。無ければ -1。
 *  第14回監査 A 重要-1: 一覧の位置では決めない（スキップを戻した所・印を外してから回り直した所は ✓ の行より上に残る）。
 *  done は Set＝回った順に並ぶので、その最後が回った順で最後。保存（Carry.done）・取り消し（Snapshot）も順を保つ。
 *  外して付け直した時の位置は toggleDoneTrail が決める（Rev1041・未決 22＝A）。 */
export const lastDone = (done             , except = -1)         => {
  const a = [...done];
  for (let j = a.length - 1; j >= 0; j--) if (a[j] !== except) return a[j];
  return -1;
};
/** afterSkip へ渡す「最後に回った所」（無ければ undefined）。 */
export const visitedLast = (done             )                     => {
  const v = lastDone(done);
  return v >= 0 ? v : undefined;
};
/** trail（回った順＋外したけれど位置を覚えている所）を done に合わせて確かめる。
 *  done を全部・同じ順で含み、重複が無い時だけ trail を使う。それ以外（無い・古い保存・食い違い）は done の並びそのもの
 *  （＝覚えている所なし＝Rev1040 までと同じ）。 */
export function trailBase(done             , trail                               )           {
  const d = [...done];
  if (!trail || new Set(trail).size !== trail.length) return d;
  const inTrail = trail.filter((k) => done.has(k));
  if (inTrail.length !== d.length || inTrail.some((k, j) => k !== d[j])) return d;
  return trail.slice();
}
/** 回った印を付ける・外す（Rev1041・未決 22＝ユーザー決定 A）。
 *  ・外す: done から抜き、trail には残す（元の位置を覚える）。
 *  ・付け直す: 外してから今までに、ほかの所へ回った印を付けていなければ（＝まだ trail に残っていれば）元の位置へ戻す。
 *    「最後に回った所」は変わらない。
 *  ・ほかの所へ印を付けた時点で、覚えている所は全部忘れる（trail＝その時の done）。だから間にほかの所へ付けていたら、
 *    付け直した所は「最後に回った所」になる（Rev1040 までと同じ）。時間の区切りは使わない。
 *  起点（「ここから 約 N m」・配置図の線・並べ直し）はどれも done の並びの最後を見るので、ここで done の順を決めれば揃う。 */
export function toggleDoneTrail(done             , trail                               , i        )                                         {
  const base = trailBase(done, trail);
  if (done.has(i)) {
    const d = new Set(done);
    d.delete(i);
    return { done: d, trail: base };
  }
  const ord = base.includes(i) ? base.filter((k) => done.has(k) || k === i) : [...done, i];
  return { done: new Set(ord), trail: ord };
}
/** trail から k を落とす（もう付け直せない所＝一覧から外れた所）。 */
export const dropFromTrail = (trail                   , k        )           => trail.filter((x) => x !== k);

/** 歩く順＝回った所（回った順）→ まだの所（一覧の順）。全体の線と ⏱ の歩く距離はこの順で数える。
 *  第17回監査 A 重要-1: ✓ の行が今の行き先より下に残っている時（スキップした出発を戻した・印を外した）、
 *  一覧の順だと「今の行き先 → 回り終えた所」へ戻る線になり、最後に回った所 → 今の行き先の区間が無かった。
 *  番号の丸は一覧の番号のまま（overlayFor の num は order から）。 */
export const walkOf = (act          , done             )           => {
  const inAct = new Set(act);
  return [...[...done].filter((i) => inAct.has(i)), ...act.filter((i) => !done.has(i))];
};
/** 今の行き先＝まだ回っていない・スキップしていない最初の所（並びの位置）。無ければ -1。 */
export const currentPos = (work          , skipped             , done             ) =>
  work.findIndex((i) => !skipped.has(i) && !done.has(i));

/** Rev1053（要望C）: 配置図の帯で［回った］［スキップ］を押した後に線を出す所＝押した後の今の行き先（P.stops の番号）。
 *  無ければ -1＝線を消す（今の onUpdateHallMap(null) の経路）。 */
export function bannerFollowOf(work          , skipped             , done             )         {
  const cp = currentPos(work, skipped, done);
  return cp >= 0 ? work[cp] : -1;
}

/** Rev1156（2026-12-05 テイトさん「次に行く場所にするを選択した後次までのルート案内が出なくなってる」）:
 *  「次に行く所にする」で線を出した所（i）が、今もまだ次の行き先か。今の行き先そのもの、または今の行き先がまだ着いていない出発で
 *  i がその次（asNext が出発の次へ入れた形）なら true。戻す・自動の順に戻す・手で並べる・スキップを戻す・出発を変えるで
 *  i より前に行き先ができたら false＝配置図の線は今の行き先の区間（allInfo）へ作り直す（古い区間を残さない）。 */
export function isNextTarget(work          , skipped             , done             , start               , i        )          {
  const cp = currentPos(work, skipped, done);
  if (cp < 0) return false;
  if (work[cp] === i) return true;
  if (start === null || work[cp] !== start || i === start) return false;
  return work.slice(cp + 1).find((k) => !skipped.has(k) && !done.has(k)) === i;
}

/** 「ここから 約 N m」を測る所（P.stops の番号）。無ければ -1。
 *  第10回監査 A 重要-1: 「ここから」は今いる所＝最後に回った所から測る（スキップを戻した後に並びで 1 つ前の所から測っていた）。
 *  回った所が無い時だけ、並びで 1 つ前の所（スキップ以外）から。 */
export function fromHereOf(work          , skipped             , done             , origin = -1)         {
  const curPos = currentPos(work, skipped, done);
  if (curPos < 0) return -1;
  const cur = work[curPos];
  const ld = lastDone(done, cur);
  if (ld >= 0) return ld;
  const before = work.slice(0, curPos).filter((i) => !skipped.has(i));
  // Rev1056（要望E）: 待機列から入る日で、並びで前に何も無い時は待機列から
  return before.length ? before[before.length - 1] : origin;
}

/** ⏱ 回る時間（目安）の歩く順（Rev1039・未決 4・15＝ユーザー決定 A）。
 *  まだ回っていない所（スキップ以外・今の並びの順）だけを、「ここから 約 N m」と同じ起点（fromHereOf＝最後に回った所）から数える。
 *  回った所が無い日は起点なし（-1）＝今まで（出発 → 全部）と同じ。回った所どうしの区間・回った所の列の時間は数えない。
 *  全体の線と番号の丸は walkOf のまま（回った所 → まだの所）。 */
export function remainWalkOf(work          , skipped             , done             , origin = -1)                                    {
  return { from: fromHereOf(work, skipped, done, origin), order: work.filter((i) => !skipped.has(i) && !done.has(i)) };
}
/** ⏱ の中身（RoutePlanModal と check:route-carry ⑤ が同じ関数を使う）。まだの所が 0 件なら 0 m・0 分
 *  ＝全部スキップした時（立ち寄りが無い時）と同じ見え方。 */
export function estimateRemain(P          , work          , skipped             , done             , origin = -1)               {
  const { from, order } = remainWalkOf(work, skipped, done, origin);
  return estimateTime(walkLength(P, order, from >= 0 ? from : undefined), order.map((i) => P.stops[i]));
}

/** 「次に行く所にする」の線の起点（並び w の中で i の 1 つ前・スキップは飛ばす）。無ければ -1。
 *  第13回監査 A 重要-1: 回った所がある時は、カードの「ここから」と同じく最後に回った所から引く
 *  （まだ着いていない出発の次へ入れた時だけは出発から＝「出発の次に行く所にする（出発から）」）。 */
export function nextPrevOf(w          , sk             , done             , start               , i        )         {
  const act = w.filter((k) => !sk.has(k));
  const k = act.indexOf(i);
  const pk = k > 0 ? act[k - 1] : -1;
  const ld = lastDone(done, i);
  return ld < 0 || (pk >= 0 && pk === start && !done.has(pk)) ? pk : ld;
}

/** 画面の状態 → 残す形（id で持つ）。 */
export function carryOf(L   
                                                                                                        
                                                                                                                       
                                                                    
 )        {
  const id = (k        ) => L.P.stops[k].id;
  // Rev1041: 覚えている所がある時だけ trail を残す（無い時は持たない＝Rev1040 までと同じ形）
  const tr = trailBase(L.done, L.trail);
  // Rev1171: 写した押下（seen）と、この仕組みが付けた回った（ownDone＝今も回ったの所だけ）。無い時は持たない
  const seen = L.seen ? [...L.seen].filter(([k]) => k >= 0 && k < L.P.stops.length).map(([k, tag]) => `${tag}:${id(k)}`) : [];
  const od = L.ownDone ? [...L.ownDone].filter((k) => L.done.has(k)).map(id) : [];
  return {
    start: L.start === null ? null : id(L.start),
    anchor: L.plan?.anchor != null ? id(L.plan.anchor) : null,
    work: L.work.map(id), auto: L.auto.map(id), manual: L.manual,
    skipped: [...L.skipped].map(id), done: [...L.done].map(id),
    ...(tr.length > L.done.size ? { trail: tr.map(id) } : {}),
    ...(L.entry && L.start === null ? { entry: L.entry } : {}), // Rev1056: サークルの出発を選んだ日は待機列を持たない
    ...(seen.length ? { ownSeen: seen } : {}),
    ...(od.length ? { ownDone: od } : {}),
    sel: L.sel, mode: L.mode,
  };
}

                        
                                                               
                                                                           
                                                                         
                                                                                                     
                                                                                                                           
  

/** 残した状態（c）から画面の状態を作り直す。c が無ければ欲張り（全部）の最短。
 *  reorderOnSkip＝「スキップしたら並べ直す」のトグル（日ごとには残さない・画面の今の値）。 */
export function restoreCarry(P          , W               , c                   , reorderOnSkip         , scope         )           {
  const idx = new Map(P.stops.map((st, k) => [st.id, k]                    ));
  const map = (ids          ) => ids.map((x) => idx.get(x)).filter((k)              => k !== undefined);
  const st = c?.start != null ? (idx.get(c.start) ?? null) : null;
  // 第8回監査 A 重要-4: 出発が無くて今の行き先から並べ直した日は、同じ所から作り直す
  // （おまかせの最短で作り直すと厳選の通り道が変わり、何も変えていないのに今の行き先・スキップした所が消える）
  let anc = st === null && c?.anchor != null ? (idx.get(c.anchor) ?? null) : null;
  // Rev1056（要望E）・Rev1057（要望F）: 待機列・アーリー入場から入る日＝出発のサークルが無く、この網でその出発点が作れた時だけ
  const origin = st === null ? entryIndex(P, c?.entry) : undefined;
  // Rev1094（A-1）: 作れない日（網・通行止めで出発点が無い日）も、選んだ出発点は消さずに持つ＝保存にも残り、作れる日に戻ると又使う。
  // 作れない日の並び・画面は今までどおり「おまかせ」（origin が無い）。前は origin が無いと null にして、保存で黙って消えていた
  const entry               = st === null ? (c?.entry ?? null) : null;
  let pl       = { P, ...ordersWith(P, st ?? anc, origin), W, anchor: anc, scope };
  if (!c) return { plan: pl, start: null, sel: 'greedy', mode: 'all', work: pl.gAll.slice(), manual: false, skipped: new Set(), done: new Set(), trail: [], seen: new Map(), ownDone: new Set(), entry: null };
  // Rev1171: 写した押下は今の立ち寄り点に残る所だけ。この仕組みが付けた回ったは、回ったのまま残った所だけ（下で done と突き合わせる）
  const seen0 = new Map                ();
  for (const x of c.ownSeen ?? []) {
    const j = x.indexOf(':');
    const k = j > 0 ? idx.get(x.slice(j + 1)) : undefined;
    if (k !== undefined) seen0.set(k, x.slice(0, j));
  }
  const own0 = map(c.ownDone ?? []);
  const rawSk = new Set(map(c.skipped));
  const rawDone = new Set(map(c.done));
  const cur0 = map(c.work).find((k) => !rawSk.has(k) && !rawDone.has(k));
  const derive = (p      ) => {
    const s2      = c.sel === 'pick' && p.pick.length ? 'pick' : 'greedy';
    const auto0 = autoOrderOf(p, s2, c.mode);
    const in0 = new Set(auto0);
    // 第8回監査 A 重要-3: 回った所は、自動の並びから外れても（厳選の通り道が変わった・★を外した）今日のサークルに残っている限り
    // 印ごと先頭に残す（回った所が次の行き先に戻る・✓が消えるのを防ぐ）。已購にした所は立ち寄りから外れるのでここには来ない
    // 第15回監査 A 重要-1: 今の行き先（並びで最初のまだ回っていない・スキップしていない所）も同じ＝厳選の通り道が変わって
    // 自動の並びから外れても一覧から黙って消さない（Rev1032 B でも残す＝並びの位置を守るのではなく、一覧から消さないだけ）
    const keepDone = map(c.work).filter((k) => (rawDone.has(k) || k === cur0) && !in0.has(k));
    const autoOrder = keepDone.concat(auto0);
    // 第4回監査 B-3: ★の付け外しで自動の並びが変わった時は「同じ」にしない（★を先にで新しい★が前に来ない、を防ぐ）
    const autoSame = c.auto.length === autoOrder.length && map(c.auto).every((k, j) => k === autoOrder[j]);
    return { s2, autoOrder, autoSame };
  };
  let d = derive(pl);
  // Rev1032（不明点 23＝B）: 出発が無くて今の行き先から並べ直した日（anchor）でも、マップの変更で自動の並びが変わったら
  // 開き直しと同じく一から作り直す（今の行き先を先頭に残さない）。何も変わっていない時だけ同じ所から作り直す（第8回監査 A 重要-4）
  if (anc !== null && !d.autoSame) {
    anc = null;
    pl = { P, ...ordersWith(P, null, origin), W, anchor: null, scope };
    d = derive(pl);
  }
  const { s2, autoOrder, autoSame } = d;
  // 第7回監査 A 重要-1: 並びから抜けた所の印（スキップ）が見えないまま残らないよう、今の並びに入っている所の印だけを引き継ぐ
  const inOrd = new Set(autoOrder);
  const sk = new Set([...rawSk].filter((k) => inOrd.has(k)));
  const doneIds = map(c.done).filter((k) => inOrd.has(k));
  let w = autoOrder.slice();
  const saved = map(c.work);
  // 第5回監査 A 重要-1: 出発を已購にすると立ち寄りから外れて出発が消える（st が null）。
  // おまかせ（自動の順）に戻すと次の行き先が遠くへ飛ぶ＝並びで出発の次だった所を 1 番目にして、そこから最短で並べ直す
  // （手で並べた日・回った所がある日は下の分岐がそれぞれの並びを残す）
  // Rev1032（B）: 外した守り＝第6回監査 A 重要-1・2 の「出発の無い日に自動の並びが変わったら今の行き先（並びの 1 番目）から並べ直す」
  // ＝出発の無い日は開き直しと同じく一から並べ直す（今の行き先も入れ替わってよい＝ユーザー決定）。
  // 出発そのものが消えた日（この分岐）は一番初めの出発の扱い（不明点 2）なので残す
  // Rev1046（2026-11-26 ユーザー決定「A」）: ただし出発をスキップしていた日は、もう出発を離れている＝一番初めの出発の話ではない。
  // この分岐を通さず、下で一から作り直す（今の行き先も入れ替わってよい＝16・17・19・23 の B と同じ）
  const startWasSkipped = c.start != null && c.skipped.includes(c.start);
  if (st === null && !c.manual && doneIds.length === 0 && c.start != null && !startWasSkipped) {
    // 第8回監査 A 重要-3: 並びから外れたスキップの所・回った所を次の行き先にしない（印を捨てる前の集合で見る）
    const next = saved.find((k) => !rawSk.has(k) && !rawDone.has(k));
    if (next !== undefined) {
      const pl2       = { P, ...ordersWith(P, next), W, anchor: next, scope };
      const s3      = c.sel === 'pick' && pl2.pick.length ? 'pick' : 'greedy';
      let w2 = autoOrderOf(pl2, s3, c.mode).slice();
      // 第8回自己再現: スキップの印は作り直した並び（w2）で見る＝前の並びに無かったスキップの所も印ごと残す
      const sk2 = new Set([...rawSk].filter((k) => w2.includes(k)));
      if (reorderOnSkip) w2 = w2.filter((k) => !sk2.has(k)).concat(w2.filter((k) => sk2.has(k)));
      // Rev1041: 回った所が無い日の並べ直し＝覚えている所（外した所）は今の並びに残っている所だけ持ち越す
      const tr2 = map(c.trail ?? []).filter((k) => w2.includes(k));
      return { plan: pl2, start: null, sel: s3, mode: c.mode, work: w2, manual: false, skipped: sk2, done: new Set(), trail: trailBase(new Set(), tr2), seen: seen0, ownDone: new Set(), entry: null };
    }
  }
  // Rev1032（不明点 19＝B）: 外した守り＝第13回監査 A 重要-2 の「出発をスキップしていてまだどこも回っていない日に、
  // マップ側で已購・★・追加・已購の解除をした時は今の行き先を動かさずその後ろだけを並べ直す」。
  // ＝出発から作り直した自動の並び（★を先にでは★の所が前）をそのまま使う（スキップした出発は印ごと残る・トグル ON なら下へ）
  const same = saved.length === autoOrder.length && new Set(saved).size === saved.length && saved.every((k) => autoOrder.includes(k))
    && (autoSame || c.manual || doneIds.length > 0); // 手の順・回った所がある日は今の並びを残す
  if (same) {
    w = saved; // 飛ばした後に組み直した並び・トグルを変えた後の並びも、そのまま戻す
  } else if (c.manual) {
    const kept = map(c.work).filter((k) => autoOrder.includes(k));
    w = kept.concat(autoOrder.filter((k) => !kept.includes(k)));
  } else if (doneIds.length) {
    // 第3回監査 B-1: 回った所がある日にサークルが増減した時は、回った所までの並びを残し、
    // 残り（足した所を含む）だけを今いる所から最短で並べ直す（一から作り直して次の行き先が遠くへ飛ぶのを防ぐ）
    const dn = new Set(doneIds);
    const kept = saved.filter((k, j) => autoOrder.includes(k) && saved.indexOf(k) === j);
    const base = kept.concat(autoOrder.filter((k) => !kept.includes(k)));
    const reSk = reorderOnSkip ? sk : new Set        ();
    const pos = currentPos(base, reSk, dn);
    let at = pos < 0 ? base.length : pos;
    if (at === 0 && st !== null && base[0] === st && !reSk.has(st)) at = 1;
    w = afterSkip(P, base, at, reSk, dn, true, at > 0 ? base[at - 1] : origin, visitedLast(dn), s2 === 'greedy' && c.mode === 'starFirst').order;
  } else if (reorderOnSkip) {
    w = w.filter((k) => !sk.has(k)).concat(w.filter((k) => sk.has(k)));
  }
  // Rev1041: 覚えている所も、回った所と同じく今の並びに入っている所だけ持ち越す（done と食い違えば done の並びに戻す）
  const dn0 = new Set(doneIds);
  const trail = trailBase(dn0, map(c.trail ?? []).filter((k) => inOrd.has(k)));
  return { plan: pl, start: st, sel: s2, mode: c.mode, work: pinStart(w, st, sk), manual: c.manual, skipped: sk, done: dn0, trail, seen: seen0, ownDone: new Set(own0.filter((k) => dn0.has(k))), entry };
}

// ── Rev1171（2026-12-06 テイトさん「済みや全購入を押したサークルは自動的に、ルート案内の回ったを押した扱いにして欲しい」）──
/** その机が「自分で押した済み」か＝机のサークルが全部済みで、全部この端末で自分が押した（routeOwnDone）時だけ。
 *  戻り値＝押下の印（机の中で一番新しい seq の文字列＝回った順に並べる）。どれか 1 つでも未訪問・相手が押した済みなら null
 *  （同じ机の複数サークルは全部済みになってから 1 回だけ回ったにする＝未決 5）。 */
export function ownTagOf(ids                   , visited                         , seqOf                                    )                {
  if (!ids.length) return null;
  let max = -Infinity;
  for (const id of ids) {
    if (!visited(id)) return null;
    const q = seqOf(id);
    if (q === undefined) return null;
    if (q > max) max = q;
  }
  return String(max);
}
/** 立ち寄り点に残す済みの机（キー＝館|列|番号 → 押下の印）。rows＝その日のサークル全部（場所の分かるもの・済みも含む）。
 *  残すのは「自分で押した済み」の机で、しかも残した並び（routeKeys＝保存した work の id）に入っていた所だけ
 *  ＝ルートを作る前から済みだった所は今までどおり入れない（未決 1）。 */
export function ownKeptDesks(
  rows                                                              , seqOf                                    , routeKeys                     ,
)                      {
  const by = new Map                                                 ();
  for (const r of rows) {
    if (!routeKeys.has(r.key)) continue;
    const a = by.get(r.key);
    if (a) a.push(r); else by.set(r.key, [r]);
  }
  const out = new Map                ();
  for (const [key, a] of by) {
    const vis = new Map(a.map((r) => [r.id, r.visited]         ));
    const tag = ownTagOf(a.map((r) => r.id), (id) => vis.get(id) === true, seqOf);
    if (tag !== null) out.set(key, tag);
  }
  return out;
}
                                                                                                                                                                             
/** 自分で押した済みを「回った」へ写す（回ったを押したのと同じ toggleDoneTrail を通す＝回った順・起点・線が揃う）。
 *  eligible＝今「自分で押した済み」の立ち寄り点 → 押下の印。seen＝もう写した押下。ownDone＝この仕組みが付けた回った。
 *  ・新しい押下（並びに入っていて seen に無い印）: 押した順に回ったを付ける（もう回ったなら付けない）。スキップの印は外す（Claude 案）。
 *  ・押下が消えた（済み → 未訪問・全購入の取り消し）: この仕組みが付けた回ったなら外す（行き先に戻る＝未決 2）。手で付けた回ったは触らない。
 *  ・この仕組みが付けた回ったを手で外した所は、同じ押下ではもう付け直さない（seen に残る）。
 *  何も変わらない時は null。 */
export function applyOwnDone(s   
                                                                                                             
                                                                  
 , eligible                             )                    {
  let done = new Set(s.done);
  let trail = trailBase(done, s.trail);
  const skipped = new Set(s.skipped);
  const seen = new Map(s.seen);
  const ownDone = new Set([...s.ownDone].filter((k) => done.has(k)));
  let changed = ownDone.size !== s.ownDone.size;
  const marked           = [];
  const unmarked           = [];
  for (const [k, tag] of s.seen) {
    if (eligible.get(k) === tag) continue;
    seen.delete(k);
    changed = true;
    if (!ownDone.has(k)) continue;
    ownDone.delete(k);
    if (!done.has(k)) continue;
    const t = toggleDoneTrail(done, trail, k);
    done = t.done; trail = t.trail;
    unmarked.push(k);
  }
  const inWork = new Set(s.work);
  const fresh = [...eligible].filter(([k, tag]) => inWork.has(k) && seen.get(k) !== tag)
    .sort((a, b) => Number(a[1]) - Number(b[1]) || a[0] - b[0]);
  for (const [k, tag] of fresh) {
    seen.set(k, tag);
    changed = true;
    if (done.has(k)) continue; // 先に回ったを押していた＝そのまま（手で付けた回った）
    const t = toggleDoneTrail(done, trail, k);
    done = t.done; trail = t.trail;
    skipped.delete(k);
    ownDone.add(k);
    marked.push(k);
  }
  return changed ? { done, trail, skipped, seen, ownDone, marked, unmarked } : null;
}
/** applyOwnDone で回ったを外した所のうち、今の自動の並び（auto）に無い所は並びからも外す
 *  ＝ルート画面で回ったの印を外した時（RoutePlanModal.toggleDone・第11回監査 A 重要-1）と同じ扱い。 */
export function ownUnmarkedOut(work                   , o            , auto                   , start               )                                                                                  {
  let w = work.slice();
  const skipped = new Set(o.skipped);
  let trail = o.trail;
  let st = start;
  for (const k of o.unmarked) {
    if (o.done.has(k) || auto.includes(k)) continue;
    skipped.delete(k);
    if (k === st) st = null;
    w = w.filter((x) => x !== k);
    trail = dropFromTrail(trail, k);
  }
  return { work: w, skipped, trail, start: st };
}

/** J（2026-12-08 テイトさん「ルート案内の回ったボタンを押したとき、リスト側のサークルリスト側の済みになるようにして」）:
 *  ルート画面の［回った］（toggleDone）を押した時に、一覧の済みを変えるサークル＝その机のサークル（ids＝a・b が別のサークルなら全部）。
 *  on（回ったにした）＝まだ済みでない所だけ（済み・全購入の所はそのまま）。
 *  off（回ったを外した）＝済みで、ルートの［回った］が済みにした所だけ（一覧・マップで自分で押した済みは戻さない）。
 *  スキップはここを通らない（済みにしない）。済み → 回った（applyOwnDone）は、書いた後に読み直しても回ったの付け外しをしない
 *  （済みにした所は既に回った＝seen に覚えるだけ・戻した所は ownDone に無い＝回ったは外さない）。 */
export function routeVisitTargets(ids                   , on         , visitedOf                         , routeMadeOf                         )           {
  return on ? ids.filter((id) => !visitedOf(id)) : ids.filter((id) => visitedOf(id) && routeMadeOf(id));
}

/** Rev1148（要望M 8y (a)・2026-12-05 テイトさん「後から星付けても厳選ルート然りルート再計算されないのでこれは修正」）:
 *  開いたまま★を付け外しした時の作り直し＝閉じて開き直した時と同じ（restoreCarry に今の状態を渡す）を、
 *  距離の下ごしらえ（prepare）をやり直さずに通す。prepare は★を使わない（机の置き場所は館・列・番号だけ）＝
 *  距離の表はそのまま、立ち寄り点の★だけを今の★にした P で並びを作り直す。
 *  ＝回った所は回ったまま・守るのは一番初めの出発だけ（Rev1032）・手で並べた順は残す・スキップの印は自動の並びに残る所だけ。
 *  stars＝P.stops と同じ番号の今の★。1 つも変わっていなければ null（作り直さない）。
 *  P.stops の中身（RouteStop）は書き換えない（画面の built.stops と同じ物）＝変わった所だけ写しを作る。 */
export function restarCarry(
  L                               , W               , stars                    , reorderOnSkip         , scope         ,
)                  {
  const P = L.P;
  if (stars.length !== P.stops.length || P.stops.every((x, i) => x.star === stars[i])) return null;
  const P2           = { ...P, stops: P.stops.map((x, i) => (x.star === stars[i] ? x : { ...x, star: stars[i] })) };
  return restoreCarry(P2, W, carryOf(L), reorderOnSkip, scope);
}

// ── Rev1028: 端末に残す形（版つき） ──
/** 残す形の版。形を変えたら上げる（古い版は読まずに捨てる＝一から作る）。 */
export const ROUTE_STATE_VERSION = 1;
/** 1 日に残す立ち寄り点の上限（壊れた・とても大きい保存を読まない）。 */
const MAX_IDS = 5000;
const MAX_ID_LEN = 200;

/** 残す JSON（savedAt＝保存した時刻 ms。今は読まない＝古い日の掃除を足す時のため）。 */
export function serializeRouteState(c       , savedAt        )         {
  return JSON.stringify({ v: ROUTE_STATE_VERSION, savedAt, carry: c });
}

const isIdList = (a         )                =>
  Array.isArray(a) && a.length <= MAX_IDS && a.every((x) => typeof x === 'string' && x.length > 0 && x.length <= MAX_ID_LEN);
const isIdOrNull = (x         )                     =>
  x === null || (typeof x === 'string' && x.length > 0 && x.length <= MAX_ID_LEN);

/** 端末から読んだ値（JSON.parse 済み）→ Carry。版が違う・形が壊れている時は null（一部だけ使うことはしない）。 */
export function sanitizeRouteState(raw         )               {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw                           ;
  if (r.v !== ROUTE_STATE_VERSION) return null;
  const c = r.carry                                              ;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  if (!isIdOrNull(c.start)) return null;
  if (c.anchor !== undefined && !isIdOrNull(c.anchor)) return null;
  if (!isIdList(c.work) || !isIdList(c.auto) || !isIdList(c.skipped) || !isIdList(c.done)) return null;
  if (c.trail !== undefined && !isIdList(c.trail)) return null; // Rev1041: 無い＝Rev1040 までの保存（そのまま読む）
  if (c.entry !== undefined && c.entry !== 'eastQueue' && c.entry !== 'westSouthEarly' && c.entry !== 'westSouthGeneral') return null; // Rev1056: 無い＝Rev1055 までの保存（そのまま読む）・Rev1057 で westSouthEarly・Rev1089 で westSouthGeneral
  if (c.ownSeen !== undefined && !isIdList(c.ownSeen)) return null; // Rev1171: 無い＝Rev1170 までの保存（そのまま読む）
  if (c.ownDone !== undefined && !isIdList(c.ownDone)) return null;
  if (typeof c.manual !== 'boolean') return null;
  if (c.sel !== 'greedy' && c.sel !== 'pick') return null;
  if (c.mode !== 'all' && c.mode !== 'starFirst') return null;
  return {
    start: c.start, anchor: (c.anchor                             ) ?? null,
    work: c.work.slice(), auto: c.auto.slice(), manual: c.manual,
    skipped: c.skipped.slice(), done: c.done.slice(),
    ...(c.trail !== undefined ? { trail: (c.trail            ).slice() } : {}),
    ...(c.entry !== undefined ? { entry: c.entry          } : {}),
    ...(c.ownSeen !== undefined ? { ownSeen: (c.ownSeen            ).slice() } : {}),
    ...(c.ownDone !== undefined ? { ownDone: (c.ownDone            ).slice() } : {}),
    sel: c.sel, mode: c.mode,
  };
}
