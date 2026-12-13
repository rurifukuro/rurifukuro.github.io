// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/hallGuide.ts sha1=8ee0bf1a09c431a7df76fbe6b65b9863579684fe
/**
 * 要望J（2026-12-02）: ホール間の道案内。出発（ホールの中心・場所・入場の線）→ 行き先のホールの、いちばん近い入口まで。
 *
 * - 道は巡回ルートと同じ router（legTo＝leg と同じ選び方）。行き先は「行き先のホールの、通れる出入口の点」と
 *   「西1 と西2 の間の中央通路（K-1F-西中央通路）のような、館群へ入る連絡路の点」のうち、重みでいちばん近いもの。
 * - 重みは回の既定（default.json）。日ごとの違いは見ない（画面に日の切り替えを出さない＝Claude 案・テイトさん了承）。
 * - 同じホール・同じ館群（中でつながっている）は道を引かない＝文だけ。
 * - 文は区間ごと（出口・道・約 m）。旧い LINK_JA の名前は出さない＝ここで言い方を決める。
 * - 何も保存しない（サークルリストにも足さない）。
 * Rev1163（テイトさん 2026-12-05「ホール間の道案内について、行先って今ホールまでしか選べないの？」「サークルまで選べるように」）:
 * - 行き先にサークルの机（場所）も選べる＝guideTo。ホールの行き先は hallGuide のまま（何も変えない）。
 * - 机の行き先は deskGuide＝巡回ルートと同じ addDesks＋leg（机 → 机・入場の線 → 机）で、机の前まで。
 *   道・つなぎの線は足さない（router.ts・plan.ts は変えない）。同じホール・同じ館群でも道を引く（Claude 案）。
 */
import { buildGraph, isOpenable, LINK_JA,                                                                      } from './network.js';
import { addDesks, leg as deskLeg, legTo, dijkstra, allowedHalls, bannedLinks, polylines,                                                                } from './router.js';
import { deskFor } from './desks.js';
import { eastQueueStart } from './eastQueue.js';
import { westSouthEarlyStart, westSouthGeneralStart } from './westSouthEarly.js';
import { WALK_SPEED_FAST, WALK_SPEED_SLOW } from './plan.js';

                                                                             
                        
                                  
                                                          
                                         

/** Rev1163: 行き先＝ホール（いちばん近い入口まで）か、サークルの机（机の前まで）。 */
                       
                                  
                                                           

/** 場所の見せ方（巡回ルートの buildStops と同じ「東2 ア-05」）。Rev1163 で StartPicker.tsx から移した（StartPicker は読み直して出す）。 */
export const spotLabel = (hall        , col        , n        ) => `${hall} ${col}-${String(n).padStart(2, '0')}`;

                      
                                                                                     
                                                                                             
                                                                                                                                           
                                                   
                                                                       
                                                            
                                                                                                                             
                                                                                            
                                 
                                  
                                                                                     
/** 言い方 1 つ＝キーと差し込み（差し込みは文字・数・入れ子の言い方）。 */
                                                                                     
/** 文字そのもの（ホール名など）か、言い方。 */
                                  
export const renderTxt = (tr    , x     , ja = false) => (typeof x === 'string' ? x : renderPhrase(tr, x, ja));
export function renderPhrase(tr    , ph        , ja = false)         {
  const p                                  = {};
  for (const [k, v] of Object.entries(ph.p ?? {})) p[k] = typeof v === 'object' ? renderPhrase(tr, v) : v;
  const out = tr(ph.k, p);
  return ja ? spaceJa(out) : out;
}
/** 日本語の文で、英数字のすぐ後ろに仮名・漢字が続く所へ半角スペースを入れる（「東1-Bまで」→「東1-B まで」）。 */
export const spaceJa = (t        ) => t.replace(/([A-Za-z0-9])(?=[\u3041-\u309f\u30a1-\u30fa\u30fc-\u30ff\u4e00-\u9fff])/g, (c) => `${c} `); // \u7f6e\u304d\u63db\u3048\u306f\u95a2\u6570\u3067\u66f8\u304f\uff1d\u6587\u5b57\u5217\u306e\u300c\u30c9\u30eb\u8a18\u53f7\uff0b\u6570\u5b57\u300d\u306f check-no-price-text \u304c\u91d1\u984d\u3068\u8aad\u3080\uff08Rev1141\u30fb\u52d5\u304d\u306f\u540c\u3058\uff09

                                                    
                         
                                      
                                                   
                                                     
                        
     
                                                                                                             
                                                                                         
    

/** 入場の線が使える行き先か（巡回ルート RoutePlanModal と同じ決まり）。ホール間の道案内は guideEntryOk（C-9）。 */
export function entryApplies(entry            , toHall        )          {
  return entry === 'eastQueue' ? /^東[1-7]$/.test(toHall) : /^(東[1-8]|西[1-4]|南[1-4])$/.test(toHall);
}

/** C-9（2026-12-09 テイトさん「東の午前午後待機列から西南のホールを選ぶと、出発がリセットされる？」「通れるようにする、と言うかなんでこの挙動にしたの？」）:
 *  ホール間の道案内（HallGuideView）では、東の待機列から 東1〜8・西・南 のどこへも案内する（出発を消さない・候補から外さない）。
 *  ウェブ版 guide.js の entryOk（wip/torehan-route-web 275d66a）と同じ決まり。道は今の通路網だけ（hallGuide／deskGuide が返す物＝新しい道は作らない）。
 *  西南の 2 つの入場は entryApplies のまま。巡回ルートの東の待機列（RoutePlanModal・東1〜7）は別の話＝変えない。 */
const GUIDE_EAST_QUEUE_TO = /^(東[1-8]|西[1-4]|南[1-4])$/;
export function guideEntryOk(entry            , toHall        )          {
  return entry === 'eastQueue' ? GUIDE_EAST_QUEUE_TO.test(toHall) : entryApplies(entry, toHall);
}

/** 文の約 m＝10 m 単位（10 m より短くても「約 10 m」）。 */
export const aboutM = (m        ) => Math.max(10, Math.round(m / 10) * 10);
/** 歩く分（分速 80・60 m）＝整数の分・最低 1 分。 */
export const walkMin = (m        , speed        ) => Math.max(1, Math.round(m / speed));

const groupMap = (D                  ) => Object.fromEntries(D.groups.flatMap((g) => g.halls.map((h) => [h, g.key])))                          ;
/**
 * 館群の見せ方: 3 館以上の続き番号は「東1〜3」・2 館は「西1・西2」・1 館はその名前。
 * ホール名（東1 など）はどの言語でもそのまま。区切り（〜・・）だけ言語ごと＝言い方のキーで出す。
 */
export function groupName(key        )      {
  const hs = key.split('|');
  if (hs.length === 1) return hs[0];
  const m = hs.map((h) => /^(\D+)(\d+)$/.exec(h));
  const pre = m[0]?.[1];
  const nums = m.map((x) => (x && x[1] === pre ? Number(x[2]) : NaN));
  const seq = nums.every((v, i) => Number.isFinite(v) && (i === 0 || v === nums[i - 1] + 1));
  if (hs.length >= 3 && seq) return { k: 'hg_grp_range', p: { a: hs[0], b: nums[nums.length - 1] } };
  let out      = hs[0];
  for (const h of hs.slice(1)) out = { k: 'hg_grp_and', p: { a: out, b: h } };
  return out;
}

const GAL = 'K-ギャラリア', ATR = 'K-アトリウム';
/** 出入口 1 つの言い方。 */
export function doorPhrase(D                  , id        )         {
  const o = D.openings.find((q) => q.id === id);
  if (!o) {
    // 連絡路（館群へ入る joint）＝「西1 と西2 の間の中央通路」
    const k = D.links.find((q) => q.id === id);
    const g = k?.ends?.find((e) => e.startsWith('g:'))?.slice(2).split('|') ?? [];
    return g.length >= 2 ? { k: 'hg_door_corridor', p: { a: g[0], b: g[1] } } : { k: 'hg_door_hall', p: { h: g[0] ?? id } };
  }
  return openingPhrase(D, o);
}
/** 着いた入口の言い方（まとめと「着きます」の行）。ラベル付きのシャッターだけホール名から言う＝「東1 のシャッター 東1-B」（モック 4-A）。
 *  道順の行は doorPhrase のまま（「シャッター 東1-B を通って 東1 へ」）。 */
export function goalPhrase(D                  , id        )         {
  const ph = doorPhrase(D, id);
  const o = D.openings.find((q) => q.id === id);
  return ph.k === 'hg_door_shutter' && o ? { k: 'hg_door_shutter_at', p: { h: o.hall, l: ph.p .l } } : ph;
}
function openingPhrase(D                  , o              )         {
  if (o.kind === 'entrance') {
    const k = D.links.find((q) => q.kind === 'concourse' && q.members?.includes(o.id));
    if (k?.id === GAL) return { k: 'hg_door_gal', p: { h: o.hall } };
    if (k?.id === ATR) return { k: 'hg_door_atr', p: { h: o.hall } };
    return { k: 'hg_door_hall', p: { h: o.hall } };
  }
  if (o.kind === 'shutter') {
    return !o.label || o.label.includes('写し') ? { k: 'hg_door_shutter_hall', p: { h: o.hall } } : { k: 'hg_door_shutter', p: { l: o.label } };
  }
  return { k: 'hg_door_hall', p: { h: o.hall } };
}

/** 出発の机（仮の机）と出発点の線。 */
function startOf(D                  , W              , s            , edition         )                                         {
  const gm = groupMap(D);
  if (s.kind === 'hall') {
    const r = D.halls[s.hall], g = gm[s.hall];
    if (!r || !g) return null;
    return { desk: { h: s.hall, c: '中心', n: 0, x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, g } };
  }
  if (s.kind === 'desk') { const d = deskFor(D, s.hall, s.col, s.n); return d ? { desk: d } : null; }
  const G = buildGraph(D, W);
  const sp = s.entry === 'eastQueue' ? eastQueueStart(D, edition ? { edition, G } : undefined)
    : s.entry === 'westSouthEarly' ? westSouthEarlyStart(D, G) : westSouthGeneralStart(D, G);
  return sp ? { sp } : null;
}
function startIds(sp                       , out = new Set        ())              {
  if (!sp) return out;
  for (const id of sp.ids) out.add(id);
  for (const t of sp.then ?? []) for (const id of t.ids) out.add(id);
  for (const a of sp.alt ? (Array.isArray(sp.alt) ? sp.alt : [sp.alt]) : []) startIds(a.path, out);
  return out;
}

/** その回で使える入場の線（線が網に引けるものだけ・並びは巡回ルートの出発と同じ）。 */
export function guideEntries(D                  , W              , edition         )               {
  return (['eastQueue', 'westSouthEarly', 'westSouthGeneral']         ).filter((entry) => startOf(D, W, { kind: 'entry', entry }, edition) !== null);
}

/** Rev1163: 出発 → 行き先（ホールは hallGuide をそのまま・机は deskGuide）。destLabel は机の行き先の字（deskGuide へそのまま渡す）。 */
export function guideTo(D                  , W              , transit                                    , start            , dest           , edition         , destLabel         )              {
  return dest.kind === 'hall' ? hallGuide(D, W, transit, start, dest.hall, edition) : deskGuide(D, W, transit, start, dest, edition, destLabel);
}

/** Rev1163: 出発 → サークルの机の前。巡回ルートと同じ addDesks＋leg（机どうし・入場の線の出発点 → 机）。新しい道は作らない。
 *  2026-12-07（テイトさん「ホール間の道案内のリストはaやbなどの配置の記載漏れてるね」）: destLabel＝文の最後の「{p} の前」に出す字
 *  （呼ぶ側が登録サークルの a・b・ab を付けた字＝StartPicker の deskText）。無い時は今までどおり spotLabel。道・机の key・doorId は変えない。 */
export function deskGuide(D                  , W              , transit                                    , start            , dest                                          , edition         , destLabel         )              {
  if (!groupMap(D)[dest.hall] || !D.halls[dest.hall]) return { kind: 'miss', why: 'route' };
  const B = deskFor(D, dest.hall, dest.col, dest.n);
  if (!B) return { kind: 'miss', why: 'dest' };
  if (start.kind === 'desk' && start.hall === dest.hall && start.col === dest.col && start.n === dest.n) return { kind: 'sameSpot' };
  const st = startOf(D, W, start, edition);
  if (!st) return { kind: 'miss', why: 'start' };
  const G = buildGraph(D, W);
  // 机が 0 番・入場の出発点は机の後ろ（1 番）＝巡回ルートの plan.ts と同じ足し方
  const DG            = st.sp ? addDesks(G, [B], transit, st.sp) : addDesks(G, [st.desk , B], transit);
  const si = st.sp ? 1 : 0, bi = st.sp ? 0 : 1;
  const nAlt = st.sp?.alt ? (Array.isArray(st.sp.alt) ? st.sp.alt.length : 1) : 0;
  if (DG.deskNode[si] < 0 || (DG.alt?.filter((x) => x.i === si).length ?? 0) !== nAlt) return { kind: 'miss', why: 'start' };
  if (DG.deskNode[bi] < 0) return { kind: 'miss', why: 'dest' };
  const L = deskLeg(DG, si, bi, 'normal');
  if (!L) return { kind: 'miss', why: 'route' };
  const door         = { k: 'hg_door_desk', p: { p: destLabel || spotLabel(dest.hall, dest.col, dest.n) } };
  const { lines, notes } = describe(D, L, door, start, startIds(st.sp), dest.hall);
  return {
    kind: 'route', door, goal: door, doorId: `desk:${dest.hall}|${dest.col}|${dest.n}`, len: L.len, minFast: walkMin(L.len, WALK_SPEED_FAST), minSlow: walkMin(L.len, WALK_SPEED_SLOW),
    polys: polylines(L), lines, notes, leg: L,
  };
}

/** 出発 → 行き先のホール。 */
export function hallGuide(D                  , W              , transit                                    , start            , toHall        , edition         )              {
  const gm = groupMap(D), toGroup = gm[toHall];
  if (!toGroup || !D.halls[toHall]) return { kind: 'miss', why: 'route' };
  if (start.kind !== 'entry') {
    if (start.hall === toHall) return { kind: 'sameHall', hall: toHall };
    if (gm[start.hall] === toGroup) return { kind: 'sameGroup', group: groupName(toGroup), hall: toHall };
  }
  const st = startOf(D, W, start, edition);
  if (!st) return { kind: 'miss', why: 'start' };
  const G = buildGraph(D, W);
  const DG            = st.sp ? addDesks(G, [], transit, st.sp) : addDesks(G, [st.desk ], transit);
  const nAlt = st.sp?.alt ? (Array.isArray(st.sp.alt) ? st.sp.alt.length : 1) : 0;
  if (DG.deskNode[0] < 0 || (DG.alt?.filter((x) => x.i === 0).length ?? 0) !== nAlt) return { kind: 'miss', why: 'start' };
  const A = DG.desks[0];
  const r = D.halls[toHall];
  const B0       = { h: toHall, c: '口', n: 0, x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2, g: toGroup };

  // 行き先の点＝行き先のホールの通れる出入口・行き先の館群へ入る連絡路（joint）の点
  const closed = new Set(W.closures);
  const want = new Map                (); // 点の tag → 出入口 id
  for (const o of D.openings) if (o.hall === toHall && isOpenable(o) && !closed.has(o.id)) want.set(o.id, o.id);
  const tgt                              = [];
  for (let k = 0; k < DG.N.length; k++) { const tg = DG.N[k].tag; if (tg && want.has(tg)) tgt.push({ k, id: tg }); }
  for (const lk of D.links) {
    if (lk.kind !== 'joint' || !lk.route_use || closed.has(lk.id) || D.net.disabled_links.includes(lk.id)) continue;
    const ei = lk.ends?.indexOf('g:' + toGroup) ?? -1, w = D.net.walk[lk.id];
    if (ei < 0 || !w || w.length < 2) continue;
    const E = ei === 0 ? w[0] : w[w.length - 1];
    if (!E) continue;
    for (let k = 0; k < G.N.length; k++) if (G.N[k].tag === 'joint' && Math.hypot(G.N[k].x - E[0], G.N[k].y - E[1]) < 0.3) tgt.push({ k, id: lk.id });
  }
  if (!tgt.length) return { kind: 'miss', why: 'route' };
  // 重みでいちばん近い点（出発点の替え＝alt も見る）
  const ok = allowedHalls(A, toHall, toGroup, 'normal');
  const gw = new Set([DG.transit[A.h], DG.transit[toHall]].filter(Boolean)            );
  const ban = bannedLinks(A.h, toHall);
  const alts = DG.alt?.filter((x) => x.i === 0 && x.use(B0)) ?? [];
  let best                                               = null;
  for (const s of alts.length ? alts.map((x) => x.s) : [DG.deskNode[0]]) {
    const res = dijkstra(DG, s, ok, gw, 'normal', new Set(tgt.map((q) => q.k)), ban);
    for (const q of tgt) if (res.dd[q.k] < Infinity && (!best || res.dd[q.k] < best.dd - 1e-9)) best = { ...q, dd: res.dd[q.k] };
  }
  if (!best) return { kind: 'miss', why: 'route' };
  const B       = { ...B0, x: DG.N[best.k].x, y: DG.N[best.k].y };
  const leg = legTo(DG, 0, best.k, B, 'normal');
  if (!leg) return { kind: 'miss', why: 'route' };
  const door = doorPhrase(D, best.id);
  const { lines, notes } = describe(D, leg, door, start, startIds(st.sp));
  return {
    kind: 'route', door, goal: goalPhrase(D, best.id), doorId: best.id, len: leg.len, minFast: walkMin(leg.len, WALK_SPEED_FAST), minSlow: walkMin(leg.len, WALK_SPEED_SLOW),
    polys: polylines(leg), lines, notes, leg,
  };
}

/* ---- 区間の文 ---- */
                                                                                                                   
                                                                                                             

const stepLen = (s      ) => {
  const p = s.e.pts;
  if (!p) return Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
  let t = 0;
  for (let i = 1; i < p.length; i++) t += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return t;
};

/** P1208-10 ①（2026-12-08 テイトさん: K-2F-東西 の最後の 5.15 m は「1F へ降りる所」）: 降りる所の線 → その 2F の線。 */
const WALK_DESCENT                         = { 'K-1F-東西-降りる所': 'K-2F-東西' };

function classify(D                  , s      , sIds             , head         )                                         {
  const e = s.e, ids = e.ids ?? [];
  // 入場の線は道の頭にしか出ない＝頭の続きだけ見る（同じ外の通路を後でまた通っても入場の線にしない）
  if (head && ids.some((id) => sIds.has(id))) return { t: 'start', key: 'start' };
  const lk = (id        ) => D.links.find((q) => q.id === id);
  if (e.kind === 'walk') return { t: 'walk', key: 'walk:' + ids[0], lid: ids[0] };
  if (e.kind === 'spur') return { t: 'spur', key: 'spur:' + ids[0] };
  if (e.kind === 'interior') {
    // 大通路の層の中の線（入場の線がギャラリアの上で終わる時など）は、その大通路として数える
    if (e.lab === ATR) return { t: 'atr', key: 'atr' };
    if (e.lab === GAL) return { t: 'gal', key: 'gal' };
    const j = ids.map(lk).find((k) => k?.kind === 'joint');
    if (j) return { t: 'corr', key: 'corr:' + j.id, lid: j.id };
    return { t: 'in', key: 'in:' + e.lab };
  }
  if (e.kind === 'concourse') {
    if (e.lab === LINK_JA[ATR] || ids.includes(ATR)) return { t: 'atr', key: 'atr' };
    if (e.lab === LINK_JA[GAL] || ids.includes(GAL)) return { t: 'gal', key: 'gal' };
    const w = ids.map(lk).find((k) => k?.kind === 'walkway');
    if (w) return { t: 'walk', key: 'walk:' + w.id, lid: w.id };
    return { t: 'con', key: 'con:' + e.lab };
  }
  // outside
  for (const id of ids) {
    // P1208-10 ①: 2F の線から 1F へ降りる所（網では別の線）は、その 2F の線の続きとして数える＝文は前と同じ「階段 → 2F → 階段」の 1 行
    const up = WALK_DESCENT[id];
    if (up) return { t: 'walk', key: 'walk:' + up, lid: up };
    const k = lk(id);
    if (k?.kind === 'joint') return k.ends?.some((x) => x.startsWith('g:')) ? { t: 'corr', key: 'corr:' + k.id, lid: k.id } : { t: 'road', key: 'road:' + k.id, lid: k.id };
    if (k?.kind === 'portal') return { t: 'portal', key: 'portal:' + k.id, lid: k.id };
    if (k?.kind === 'walkway') return { t: 'walk', key: 'walk:' + k.id, lid: k.id };
  }
  const P = D.paths.find((q) => ids.includes(q.id));
  if (P?.group) return { t: 'path', key: 'path:' + P.group };
  return { t: 'out', key: 'out' };
}

const dirKey = (a    , b    )           => (b[0] - a[0] > 0 ? 'hg_dir_w' : 'hg_dir_e'); // 東の館ほど x が小さい

function describe(D                  , L     , door        , start            , sIds             , toDesk         )                                            {
  // 1) 区間にまとめる
  const runs        = [];
  let head = sIds.size > 0;
  for (const s of L.steps) {
    const c = classify(D, s, sIds, head), m = stepLen(s);
    if (c.t !== 'start') head = false;
    const last = runs[runs.length - 1];
    if (last && last.key === c.key) { last.m += m; last.b = [s.b.x, s.b.y]; last.nodeB = s.b.tag; continue; }
    runs.push({ t: c.t, key: c.key, m, a: [s.a.x, s.a.y], b: [s.b.x, s.b.y], nodeA: s.a.tag, nodeB: s.b.tag, lid: c.lid });
  }
  const notes             = [];
  const used = new Set(runs.map((r) => r.lid).filter(Boolean));
  if (used.has('K-1F-西東') || used.has('K-1F-西東-東1')) notes.push('hg_note_w2e');
  if (used.has('K-2F-東西')) notes.push('hg_note_e2w');

  // 2) 短いつなぎ（連絡路の点・シャッターの枝・portal）は隣の区間へ入れる。出入口は区間の境の点の tag から。
                                                                     
  const items         = [];
  const opDoor = (tag         ) => (tag && D.openings.some((o) => o.id === tag) ? doorPhrase(D, tag) : undefined);
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const prev = items[items.length - 1];
    if ((r.t === 'corr' || r.t === 'spur' || r.t === 'portal') && prev) {
      prev.m += r.m;
      if (prev.r.t === 'in' && !prev.exit) prev.exit = r.t === 'corr' ? doorPhrase(D, r.lid ) : opDoor(r.nodeA) ?? opDoor(prev.r.nodeB);
      continue;
    }
    // 入場の線が出入口から館へ少し入って終わる所（シャッターから入る線）は、入場の線の続きとして数える
    if (prev?.r.t === 'start' && r.t === 'in' && r.m < 10) { prev.m += r.m; continue; }
    const it       = { r, m: r.m };
    if (r.t === 'in') {
      it.exit = opDoor(r.nodeB);
      if (i > 0) it.entry = opDoor(r.nodeA);
    }
    // 頭のつなぎ（出発がつなぎから始まる）は次の区間へ
    if (items.length === 0 && i > 0) it.m += runs.slice(0, i).reduce((a, q) => a + q.m, 0);
    items.push(it);
  }
  if (!items.length) return { lines: [], notes };

  // 3) 文にする
  const lines              = [];
  let down = false;
  const opHall = (tag         ) => (tag ? D.openings.find((o) => o.id === tag)?.hall : undefined);
  const hallOfRun = (r     )      => {
    if (start.kind !== 'entry' && items[0].r === r) return start.hall;
    return opHall(r.nodeA) ?? opHall(r.nodeB) ?? groupName(r.key.slice(3));
  };
  const entryName         = { k: start.kind === 'entry' ? (start.entry === 'eastQueue' ? 'route_queue_name' : start.entry === 'westSouthEarly' ? 'route_early_name' : 'route_general_name') : 'route_queue_name' };
  items.forEach((it, i) => {
    const r = it.r, last = i === items.length - 1;
    let ph        ;
    const d = { k: dirKey(r.a, r.b) }          ;
    switch (r.t) {
      case 'in':
        // 入る所が出入口でない（2F から下りて連絡路の点から館群へ入る時など＝Rev1125 の 17 本）は、入る所を言わない
        //   ＝「{h} の中を通って、{exit}から出る」（hg_l_start_in と同じ言い方）。着く入口の名前で埋めない（Rev1130）。
        //   検査＝npm run check:route-hall-guide-door（入る所・出る所に着く入口の名前が出たら赤）。
        // Rev1163: 行き先が机の時、最後の館の中は「{h} の中を通って、{机の前}まで」（入る所が出入口でない・出発の館の中だけの時）。
        //   ホールの行き先では toDesk が無い＝前と同じ文。
        //   出発の館から同じ館群の別の館の机へ行く時は、館群の名前（「東1〜3」）で言う＝出発の館だけの名前にしない（Claude 案）。
        ph = toDesk && last && (i === 0 || !it.entry) ? { k: 'hg_l_in_to', p: { h: i === 0 && start.kind !== 'entry' && start.hall !== toDesk ? groupName(r.key.slice(3)) : hallOfRun(r), goal: door } }
          : i === 0 || (!last && !it.entry) ? { k: 'hg_l_start_in', p: { h: hallOfRun(r), exit: it.exit ?? door } }
          : last ? { k: 'hg_l_end_in', p: { entry: it.entry ?? door, h: hallOfRun(r), goal: door } }
            : { k: 'hg_l_mid_in', p: { entry: it.entry , h: hallOfRun(r), exit: it.exit ?? door } };
        break;
      case 'gal': ph = last ? { k: 'hg_l_gal_to', p: { d, goal: door } } : { k: 'hg_l_gal', p: { d } }; break;
      case 'atr': ph = last ? { k: 'hg_l_atr_to', p: { goal: door } } : { k: 'hg_l_atr' }; break;
      case 'walk':
        if (r.lid === 'K-2F-南東') ph = { k: dirKey(r.a, r.b) === 'hg_dir_e' ? 'hg_l_walk_se_fwd' : 'hg_l_walk_se_rev' };
        else ph = { k: 'hg_l_walk_ew', p: { d } };
        break;
      case 'road': ph = last ? { k: 'hg_l_road_to', p: { d, goal: door } } : { k: 'hg_l_road', p: { d } }; break;
      case 'path': ph = last ? { k: 'hg_l_path_to', p: { g: groupName(r.key.slice(5)), goal: door } } : { k: 'hg_l_path', p: { g: groupName(r.key.slice(5)) } }; break;
      case 'start': ph = last ? { k: 'hg_l_entry_to', p: { o: entryName, goal: door } } : { k: 'hg_l_entry', p: { o: entryName } }; break;
      default: ph = last ? { k: 'hg_l_out_to', p: { goal: door } } : { k: 'hg_l_out' };
    }
    const goesDown = r.t === 'walk' && ph.k !== 'hg_l_walk_se_rev'; // 南2 の東の外の階段へ下りる向きは文の中で下りる
    if (down) ph = { k: 'hg_down', p: { rest: ph } };
    // 2F へ上がる区間の次は「1F へ下り、…」
    down = goesDown;
    lines.push({ ph, m: aboutM(it.m) });
  });
  return { lines, notes };
}
