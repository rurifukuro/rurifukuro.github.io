// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/bendRules.ts sha1=669d7a21730543833c0b0a742ffac771c8a0e56a
/** route/bendRules.ts — 描く線の「意味のない折れ」の判定（Rev1117・要望G 段差の赤）
 *
 *  ここが判定の 1 か所＝検査（scripts/check-route-bends.mjs）と道の選び方（router.ts の leg・試算3）が同じものを使う。
 *  写しを作らない（写すと検出器と実装で赤の判定がずれる）。
 *
 *  守る点（条件 1: 消したりまとめたりしない点）＝描く線（router の appendStep／tidyRun）を使わずにここで数える（W26）:
 *    線の端（始点・終点の机の席・階の切り替え）／扉・シャッターの線（ids が O 番号・S-O、シャッターの枝 spur）の全部の点／
 *    札（tag）のある網の点（扉・つなぎ目・机）／線の種類（kind）か ids が変わる点（館の出入り口・ブリッジ・北コンコースの出入り口）。
 *    点の列は描く線と同じつなぎ方（次の線の最初の点は前の線の端に置き換わる）で作る。
 *  折れの分類（classify）: g＝'b'（赤）／'a'（守る点につながる＝数えるだけ）。
 *    spike＝行ってすぐ戻る・retrace＝0.3 m 以内の横ずれで 1 m 以上なぞり返す・step／bump＝前後がまっすぐ同じ向きの 15 m 未満の段差・寄り道。
 */
                                          
                                          

export const SPIKE_DOT = -0.94, RETRACE_DOT = -0.999, RETRACE_OFF_M = 0.3, RETRACE_MIN_M = 1;
/** 段差・寄り道を赤にする長さの上限（m）・帯の境（m）・守る点と同じ点とみなす距離（m）。 */
export const STEP_LIM_M = 15, BAND_M = 3, NEAR_M = 0.05;
export const STEP_PAR_DOT = 0.985, STEP_SIDE_DOT = 0.9;
const DOOR = /^(O\d+|S-O)/;

export const dot = (u    , v    ) => u[0] * v[0] + u[1] * v[1];
export const nearAny = (A      , q    ) => A.some((t) => Math.hypot(t[0] - q[0], t[1] - q[1]) < NEAR_M);

const ptsOf = (s      )       => (s.e.pts ? s.e.pts : [[s.a.x, s.a.y], [s.b.x, s.b.y]]);
const idk = (e      ) => (e.ids ?? []).slice().sort().join('+');
                                                                  
/** 守る点: 描く線と同じつなぎ方で階ごとの点の列を作り、守る点に印を付ける。A＝守る点の全部。 */
export function guard(L                    )                                {
  const runs             = [];
  let cur                  = null, prev              = null;
  for (const s of L.steps) {
    const p = ptsOf(s), door = s.e.kind === 'spur' || (s.e.ids ?? []).some((id) => DOOR.test(id));
    if (!cur || cur.floor !== s.e.floor) { cur = { floor: s.e.floor, p: [p[0]], f: [true] }; runs.push(cur); prev = null; }
    else if (prev && (prev.b.tag || s.a.tag || prev.e.kind !== s.e.kind || idk(prev.e) !== idk(s.e))) cur.f[cur.f.length - 1] = true;
    if (door) cur.f[cur.f.length - 1] = true;
    for (let i = 1; i < p.length; i++) { cur.p.push(p[i]); cur.f.push(door); }
    prev = s;
  }
  const A       = [];
  for (const r of runs) { r.f[r.f.length - 1] = true; r.p.forEach((q, i) => { if (r.f[i]) A.push(q); }); }
  return { runs, A };
}

                                                       
/** 区間: 同じ向きに続く点は 1 本にまとめる（守る点ではまとめない）。 */
export function segs(p      , A      )        {
  const s        = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-3) continue;
    const d     = [dx / l, dy / l], L = s[s.length - 1];
    if (L && !nearAny(A, L.b) && Math.abs(L.d[0] * d[1] - L.d[1] * d[0]) < 0.01 && dot(L.d, d) > 0) { L.b = b; L.l = Math.hypot(b[0] - L.a[0], b[1] - L.a[1]); continue; }
    s.push({ a, b, d, l });
  }
  return s;
}

                                                             
/** end＝段差（step）の線の終わりの点（検査 check-route-bends が「段差が直す前の道の上に在るか」を見る・L01）。 */
                                                                                  
/** 折れの分類。g＝'b'（赤）／'a'（守る点につながる＝数えるだけ）。 */
export function classify(p      , A      )         {
  const s = segs(p, A), out         = [], used = new Set        ();
  const pa = (q    ) => nearAny(A, q);
  for (let i = 0; i + 1 < s.length; i++) if (dot(s[i].d, s[i + 1].d) < SPIKE_DOT) out.push({ k: 'spike', g: pa(s[i].b) ? 'a' : 'b', at: s[i].b, len: Math.min(s[i].l, s[i + 1].l) });
  for (let i = 0; i < s.length; i++) for (let j = i + 2; j < s.length; j++) {
    if (dot(s[i].d, s[j].d) > RETRACE_DOT) continue;
    const off = Math.abs((s[j].a[0] - s[i].a[0]) * s[i].d[1] - (s[j].a[1] - s[i].a[1]) * s[i].d[0]);
    if (off > RETRACE_OFF_M) continue;
    const pr = (q    ) => dot([q[0] - s[i].a[0], q[1] - s[i].a[1]], s[i].d);
    const lo = Math.max(0, Math.min(pr(s[j].a), pr(s[j].b))), hi = Math.min(s[i].l, Math.max(pr(s[j].a), pr(s[j].b)));
    if (hi - lo < RETRACE_MIN_M) continue;
    let g            = pa(s[i].b) || pa(s[j].a) ? 'a' : 'b';
    for (let k = i + 1; k < j && g === 'b'; k++) if (pa(s[k].a) || pa(s[k].b)) g = 'a';
    out.push({ k: 'retrace', g, at: [s[i].a[0] + s[i].d[0] * lo, s[i].a[1] + s[i].d[1] * lo], len: hi - lo });
  }
  const step = (i        ) => i >= 1 && i + 1 < s.length && s[i].l < STEP_LIM_M && dot(s[i - 1].d, s[i + 1].d) > STEP_PAR_DOT && Math.abs(dot(s[i].d, s[i - 1].d)) < STEP_SIDE_DOT;
  const att = (lo        , hi        ) => {
    for (let k = lo; k <= hi; k++) if (pa(s[k].a) || pa(s[k].b)) return true;
    return (lo >= 1 && pa(s[lo - 1].a)) || (hi + 1 < s.length && pa(s[hi + 1].b));
  };
  for (let i = 1; i + 3 < s.length; i++) if (!used.has(i) && step(i) && step(i + 2) && s[i + 1].l < STEP_LIM_M && dot(s[i].d, s[i + 2].d) < SPIKE_DOT && dot(s[i - 1].d, s[i + 3].d) > STEP_PAR_DOT) {
    out.push({ k: 'bump', g: att(i, i + 2) ? 'a' : 'b', at: s[i].a, len: s[i].l + s[i + 1].l + s[i + 2].l });
    used.add(i); used.add(i + 2);
  }
  for (let i = 1; i + 1 < s.length; i++) if (!used.has(i) && step(i)) out.push({ k: 'step', g: att(i, i) ? 'a' : 'b', at: s[i].a, end: s[i].b, len: s[i].l });
  return out;
}
/** 帯: step／bump は長さで <3 と 3-15 に分ける（描く線の仕上げ ア-3 が直すのは <3 だけ）。 */
export const band = (x      ) => (x.k === 'step' || x.k === 'bump' ? `${x.k}${x.len < BAND_M ? '<3' : '3-15'}` : x.k);

/** 1 本の leg の赤（g='b' の折れ＋守る点の消失 lost）。polys＝ルート画面の線・over＝配置図の線（どちらも描く線そのもの）。
 *  each の 3 つ目＝その折れが在る線（階を見る。lost の時は無い）。
 *  返り値＝赤の帯ごとの数（例 { 'step3-15': 2, lost: 1 }）。検査と router の試算3 が同じ数え方を使う。 */
export function redBands                       (A      , polys     , over     , each                                                                                 )                         {
  const n                         = {};
  const drawn = polys.flatMap((r) => r.p);
  for (const q of A) if (!nearAny(drawn, q)) { n.lost = (n.lost ?? 0) + 1; each?.({ k: 'lost', g: 'b', at: q, len: null }, 'lost'); }
  for (const set of [polys, over]) {
    const A2 = A.concat(set.flatMap((r) => (r.p.length ? [r.p[0], r.p[r.p.length - 1]] : [])));
    for (const r of set) for (const x of classify(r.p, A2)) {
      const k = band(x);
      if (x.g === 'b') n[k] = (n[k] ?? 0) + 1;
      each?.(x, k, r);
    }
  }
  return n;
}
