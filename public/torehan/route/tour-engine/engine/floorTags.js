// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/floorTags.ts sha1=7be2a6ff35db5beeeab2b2156e29a3b7a23a0490
/**
 * floorTags — 会場の小地図（RoutePlanModal）で、ルートの線の階が変わる所に置く札と、通る 2F の通路の名前の札。
 * Rev1072（モック 1・✅ 2026-11-28 ユーザー「この形で OK」）。
 * Rev1080: 2F の通路の札を公式の呼称の「北コンコース」「ブリッジ」の 2 枚に分けた
 *   （ユーザー 2026-11-29・とれはんっ！7 経由「空中通路について公式の呼称に合わせよう／ブリッジと北コンコースにしておいて」）。
 *
 * 札の決め方（Claude 案のまま）:
 *   - 1 区間（Leg）の道を前から歩き、隣どうしの道の階が違う所に札を 1 枚置く。
 *     置く点＝後ろの道の最初の点（＝階段・エスカレーターの点。道の点は歩く向きにそろっている）。
 *     上がる時は「⇧ 1F→2F」、下りる時は「⇩ 2F→1F」（階の数字は道の floor から作る）。
 *   - 場所を手で並べない＝ほかに上り下りが増えても札が付く。
 *   - 西南の午前・午後入場（要望G・Rev1088 までのアーリー）も同じ自動の札だけ＝広場 ①→② は 1F、② から 2F の通路（西・東・南の線）なので ② に「⇧ 1F→2F」、
 *     2F の線の終わり（西・東はエスカレーター、南は 2F→1F のエスカレーターの点）に「⇩ 2F→1F」が付く。
 *     何で上がるか（階段・エスカレーター）は札に書かない（道の floor だけから作る）。
 *   - Rev1089（要望G・ユーザー「一度OK」）: 西南のアーリー入場は屋上（4F）と南の館 2F の通路の線から＝この 2 本の線にも自動の札を置く
 *     （西・東＝屋上のエスカレーターで「⇩ 4F→2F」・2F の線の終わりで「⇩ 2F→1F」／南＝南の館 2F の通路の終わりで「⇩ 2F→1F」）。
 *     Rev1081〜Rev1088 はこの 2 本をサークルのルートに使わなかったので札を置かなかった。
 *     Rev1072〜Rev1080 の ① 専用の 2 枚の札・② の南2 ホールの中のエスカレーターの札は戻さない（自動の札だけ）。
 *   - 同じ札が近く（DEDUP_M 以内）に重なったら 1 枚にする。
 *   - 2F の通路の名前の札＝区間が 2F の通路（kind 'walk'・Rev1089 からアーリーの屋上の線の 2F の部分も数える）で北コンコース・ブリッジの札の点を通る時だけ、
 *     その点に 1 枚ずつ（SKYWALK_NAME_LABELS）。エントランスプラザと南の外の 2F の通路には札を置かない。
 *     要望G（とれはんっ！7 経由）: 北コンコースの札の点は 2 つ＝(−370.6, −205)（K-2F-東西・K-2F-南東 が共有する区間）と
 *     (−361, −221)（西南の入場の東の線と K-2F-南東 が通る区間）。同じ線が両方を通れば 2 枚とも出る。
 *     要望G Rev C（問 3・ユーザー「気を付けてね」）: 1-A で K-2F-東西 が (−400, −205)→(−290, −205) を通らなくなったので、
 *     1 つ目の点を 1-A の c→NW の区間の上 (−393.15, −214.11) へ移した。
 *     要望G ⑥（ユーザー決定「推奨で」＝Claude 案①）: 西南の入場の線が区画の中を 30 m 以上通るのに札が無かったので 2 点を足した＝
 *     北コンコース (−383.01, −228.84)（西の線が北コンコース2F を通る部分の真ん中）と
 *     ブリッジ (−498.53, −178.2)（東の線が連絡ブリッジ2F を通る部分の真ん中）。今ある点は残す。
 *     要望G Rev C ⑤（テイトさん「案2：消す」）: 線が通らなくなったブリッジの 1 つ目 (−505.25, −190.8) は表から外した。
 *   Rev1082（ユーザー 2026-11-29・とれはんっ！7 経由「あと念のためだけど北コンコースの札はルートに重ならないように注意して」）:
 *     北コンコース・ブリッジの札は、線の向きに回して点の真上に置くのをやめ、階の札と同じ「箱＋引き出し線」にした（Claude 案）＝
 *     箱は placeFloorTags で線・丸・ホール名・階の札と重ならない所に置き、引き出し線の根元（点）は区域の中の線の上のまま
 *     （＝札がその区域を指す）。札の箱は区域（北コンコース2F は約 91×52 m）より大きい＝箱を区域の中に収めることはできない。
 *     同じ種類の札は 1 枚だけ描く（skywalkTagsShown・SKYWALK_NAME_LABELS の前のもの）＝西の線は北コンコースの点を 2 つ通るため。
 *     skywalkLabels の返り値は変えない（scripts/check-route-early-start.mjs ⑥⑨ がそのまま数える）。
 *     箱と線が重ならないことは scripts/check-route-early-start.mjs ⑫ が数える。
 *
 * React Native に触れない＝scripts/check-route-floor-tags.mjs がこの関数をそのまま数える。
 */
                                            
                                    
import { placeFloorTags, tagsCollide,                               } from './westSouthEarly.js';

                           

/** 同じ札を 1 枚にする距離（通路網のメートル）。 */
export const FLOOR_TAG_DEDUP_M = 20;

/** 階の札の文字（言語に依らない＝i18n にしない。前からある「⇩ 4F→2F」と同じ書き方）。 */
export function floorTagLabel(from        , to        )         {
  return `${to > from ? '⇧' : '⇩'} ${from}F→${to}F`;
}

/** 区間の並びから、階が変わる所の札（自動）。_D は Rev1081 から使わない（呼び出し側の形はそのまま）。 */
export function routeFloorTags(legs       , _D            )                              {
  const out                              = [];
  const push = (at    , label        ) => {
    if (out.some((o) => o.label === label && Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < FLOOR_TAG_DEDUP_M)) return;
    out.push({ at: [at[0], at[1]], label });
  };
  for (const L of legs) {
    for (let i = 0; i < L.steps.length; i++) {
      const s = L.steps[i];
      if (i === 0) continue;
      const p = L.steps[i - 1];
      if (p.e.floor === s.e.floor) continue;
      push(s.e.pts ? s.e.pts[0] : [s.a.x, s.a.y], floorTagLabel(p.e.floor, s.e.floor));
    }
  }
  return out;
}

/** 2F の通路の名前の札（Rev1080）。公式の呼称＝東京ビッグサイトの区域名（docs/route_survey/rot.bigsight.json の
 *  「北コンコース2F」「連絡ブリッジ2F」）。札の文字は i18n の key（ja「北コンコース」「ブリッジ」）。
 *  置く点（Claude 案）＝その区域の中で、2F の線（K-2F-東西・K-2F-南東 の 2 本が共有する区間）のいちばん長いまっすぐな所の真ん中。
 *    北コンコース＝(−400, −205)→(−290, −205) のうち区域の中の 58.7 m の真ん中／ブリッジ＝(−543, −215)→(−467.5, −166.6) の真ん中。
 *    要望G Rev C: 北コンコースの 1 つ目は 1-A の c→NW の区間の上 (−393.15, −214.11) へ移した。ブリッジの 1 つ目 (−505.25, −190.8) は
 *    統一で通る線が無くなった（線から約 5.7 m）＝テイトさん「案2：消す」で表から外した（2026-12-02・要望G ノート 128）。
 *    ブリッジの札は (−498.53, −178.2) の 1 つだけ＝画面は前と同じ（どちらの地図も札 1 枚）。
 *    表の点はどれも、どこかの行程の線が通る＝scripts/check-route-early-start.mjs ⑥ が数える（線の通らない点は赤）。
 *  区域の中に在るかは scripts/check-route-early-start.mjs ⑥ が区域の多角形で数える。 */
                                                                            
export const SKYWALK_NAME_LABELS                                                                                               = [
  // 要望G Rev C: 1-A の c→NW の区間の上（NC_W (−383.01, −228.84) から 17.9 m）
  { kind: 'north_concourse', key: 'route_2f_north_concourse', area: '北コンコース2F', at: [-393.15, -214.11] },
  // 要望G: 2 つ目の北コンコースの札（西南の入場の東の線と K-2F-南東 が通る y −221 の区間）
  { kind: 'north_concourse', key: 'route_2f_north_concourse', area: '北コンコース2F', at: [-361, -221] },
  // 要望G ⑥: 西南の入場の西の線（西1・西2）が北コンコース2F を通る部分の真ん中
  { kind: 'north_concourse', key: 'route_2f_north_concourse', area: '北コンコース2F', at: [-383.01, -228.84] },
  // 要望G ⑥: 西南の入場の東の線（東1〜8）が連絡ブリッジ2F を通る部分の真ん中
  { kind: 'bridge', key: 'route_2f_bridge', area: '連絡ブリッジ2F', at: [-498.53, -178.2] },
];
/** 札の点が線の上と見なす距離（通路網のメートル）。 */
export const SKYWALK_ON_LINE_M = 0.5;

                                                                                                            

/** 線の向き（度・文字が逆さにならないよう -90〜90 に収める）。 */
function lineDeg(a    , b    )         {
  let deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (deg > 90) deg -= 180;
  else if (deg < -90) deg += 180;
  return deg;
}

/** 点 p から線分 ab までの距離。 */
function distSeg(p    , a    , b    )         {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t));
}

/** 線 lines のどれかが札の点を通る時だけ、その名前の札（点と線の向き）。会場の詳細マップ（VenueDetailMap）もこれを使う。 */
export function skywalkNameLabels(lines        )                 {
  const out                 = [];
  for (const n of SKYWALK_NAME_LABELS) {
    let best                                    = null;
    for (const p of lines) for (let i = 0; i + 1 < p.length; i++) {
      const d = distSeg(n.at, p[i], p[i + 1]);
      if (d <= SKYWALK_ON_LINE_M && (!best || d < best.d)) best = { d, deg: lineDeg(p[i], p[i + 1]) };
    }
    if (best) out.push({ kind: n.kind, key: n.key, at: [n.at[0], n.at[1]], deg: best.deg });
  }
  return out;
}

/** 線 pts の長さの割合 f の点と、その所の線の向き（度・文字が逆さにならないよう -90〜90 に収める）。 */
export function pointAlong(pts      , f        )                                 {
  if (pts.length < 2) return null;
  const seg           = [];
  let tot = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(d); tot += d; }
  if (!(tot > 0)) return null;
  let want = Math.max(0, Math.min(1, f)) * tot;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const t = seg[i] > 0 ? Math.min(1, want / seg[i]) : 0;
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      return { at: [ax + (bx - ax) * t, ay + (by - ay) * t], deg: lineDeg(pts[i], pts[i + 1]) };
    }
    want -= seg[i];
  }
  return null;
}

/** 区間の並びが実際に通る 2F の通路の名前の札（置く点と向き）。
 *  西南の入場の線（要望G・広場→2F の通路）も、Rev1089 からのアーリーの屋上・南の館 2F の通路の線の 2F の部分も数える。
 *  線の一部しか通らない区間でも、通った所に札の点が在る時だけ出す（線まるごとでは数えない）。 */
export function skywalkLabels(legs       , D            )                 {
  const lines         = [];
  for (const L of legs) for (const s of L.steps) {
    if (s.e.kind !== 'walk' || s.e.floor !== 2) continue;
    const p = s.e.pts ?? D.net?.walk?.[s.e.ids[0]];
    if (p && p.length >= 2) lines.push(p);
  }
  return skywalkNameLabels(lines);
}

/** Rev1082: 北コンコース・ブリッジの札の箱の大きさ（画面の px・[幅, 高さ]）。文字 9 px・全角 1 字＝9 px・半角＝0.62 字・左右の余白 12 px。 */
export const SKYWALK_TAG_FONT_PX = 9;
export function skywalkTagSizePx(label        )                   {
  return [[...label].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 1 : 0.62), 0) * SKYWALK_TAG_FONT_PX + 12, 14];
}

/** Rev1082: 描く札＝種類（北コンコース・ブリッジ）ごとに 1 枚（SKYWALK_NAME_LABELS の前のもの）。 */
export function skywalkTagsShown(labels                )                 {
  const seen = new Set        ();
  return labels.filter((s) => (seen.has(s.kind) ? false : (seen.add(s.kind), true)));
}

/** Rev1082: 北コンコース・ブリッジの札の箱と引き出し線＝階の札と同じ placeFloorTags（線・丸・ホール名と、先に置いた階の札 placed を避ける）。
 *  texts＝札の文字（shown と同じ順）。小地図（RoutePlanModal）と scripts/check-route-early-start.mjs ⑫ が同じこの関数を使う。 */
export function placeSkywalkTags(shown                , texts          , unit        , S          , placed             )              {
  if (!shown.length) return [];
  return placeFloorTags(shown.map((s) => s.at), unit, S, { sizes: texts.map(skywalkTagSizePx), placed });
}

/** 2026-12-08（テイトさん「道路の札がブリッジの札と重なってるね」の直し）: 階の札と北コンコース・ブリッジの札をまとめて置く。
 *  1 回目＝今までと同じ（階の札を置いて、ブリッジの札はその階の札を避けて置く）。
 *  ブリッジの札が階の札とぶつかった時だけ（tagsCollide）、階の札をブリッジの札を避けて置き直し、ブリッジの札をその上で置き直す。
 *  置き直しても札どうしがぶつかる時は 1 回目のまま。ぶつからない時は 1 回目をそのまま返す（今までと同じ置き場所）。
 *  道路の札（S.avoid）で階の札の置き場所が動くと、ブリッジの札の置き場所が無くなる行程があった（西南の入場→東1・幅 320・英語）。
 *  小地図（RoutePlanModal）・道案内（HallGuideView）・scripts/check-route-early-start.mjs／check-route-guide-tags.mjs が同じこの関数を使う。 */
export function placeRouteTags(floorAts      , shown                , texts          , unit        , S          )                                           {
  return skyFirstIfRoad(placeRouteTagsJoint(floorAts, shown, texts, unit, S), floorAts, shown, texts, unit, S);
}

/** 上の 1 回目と置き直し（2026-12-08）。道路の札に掛かる時の置き直し（skyFirstIfRoad）は placeRouteTags が足す。 */
function placeRouteTagsJoint(floorAts      , shown                , texts          , unit        , S          )                                           {
  const floor = floorAts.length ? placeFloorTags(floorAts, unit, S) : [];
  const sky = placeSkywalkTags(shown, texts, unit, S, floor);
  const m = 3 * unit;
  if (!floor.length || !sky.length || !tagsCollide(sky, floor, m)) return { floor, sky };
  const floor2 = placeFloorTags(floorAts, unit, S, { placed: sky });
  const sky2 = placeSkywalkTags(shown, texts, unit, S, floor2);
  const ok = !tagsCollide(sky2, floor2, m) && (tagsCollide(floor, [], m) || !tagsCollide(floor2, [], m));
  return ok ? { floor: floor2, sky: sky2 } : { floor, sky };
}

/** 札の箱が道路の札（S.avoid）に掛かるか（箱どうしの重なり）。 */
function hitsRoad(r                                          , S          )          {
  const av = S.avoid ?? [];
  return [...r.floor, ...r.sky].some(({ box: b }) => av.some((a) => Math.min(b.x + b.w, a.x + a.w) > Math.max(b.x, a.x) && Math.min(b.y + b.h, a.y + a.h) > Math.max(b.y, a.y)));
}

/** 2026-12-15（合わせ・Rev1287・12 の依頼「札の置き場所をずらして重ならないようにする」）: 上で置いた札が道路の札に掛かる時だけ、
 *  置く順を逆にして（北コンコース・ブリッジの札を先に置き、階の札はそれを避けて置く）試し、札どうしがぶつからず道路の札にも掛からない時だけそれを使う。
 *  道路の札に掛からない時は上の置き場所をそのまま返す（今までと同じ置き場所）。
 *  正典の机（Rev1283）で 東7・西1 の真ん中の机が動き、「次まで」の図の範囲が変わった 東7→西1（幅 320・フランス語）で、
 *  階の札を先に置くと「Concourse Nord」の札の行き場が道路の札の上しか残らなかった（scripts/check-route-early-start.mjs ⑫-B）。 */
function skyFirstIfRoad(r                                          , floorAts      , shown                , texts          , unit        , S          )                                           {
  if (!r.sky.length || !hitsRoad(r, S)) return r;
  const sky3 = placeSkywalkTags(shown, texts, unit, S, []);
  const floor3 = floorAts.length ? placeFloorTags(floorAts, unit, S, { placed: sky3 }) : [];
  const alt = { floor: floor3, sky: sky3 };
  return !tagsCollide(sky3, floor3, 3 * unit) && !tagsCollide(sky3, [], 3 * unit) && !hitsRoad(alt, S) ? alt : r;
}
