// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/hallEdges.ts sha1=82d2fb1a42ce234b3fb2e703dddac7d68debe3ce
// route/hallEdges.ts — 回ごとに違う「館の四角の境目」（Rev1278）。
//
// 会場の形（館の四角・出入口・通路の線）は全部の回に共通＝`src/data/routeNetwork.bigsight.json`。
// ただし東1〜3 は 1 枚の続きの床で、館の境の線は配置図に印字されていない。列の割り方が回で違えば、境目の通路も違う。
// ここは「その回だけ、となり合う 2 館の境目の x をどこに置くか」だけを持つ。四角の外側の辺・出入口・通路の線は変えない。
//
// ■ C109（Rev1278・テイトさん 2026-12-14・とれはんっ！12 経由・原文「これはAでいいよ」「東3 に変える」）
//   東3＝ユ〜ハ／東2＝ノ〜セ／東1＝ス〜イ。根拠は公式の図の短い 48 台の列の組（「ハ・ノ」「セ・ス」）と、
//   館の間の太い柱がその組のそばにあること＝推定をテイトさんが採った物（公式の図に境目の線・列ごとの館名は無い）。
//   境目はテイトさんの前の言葉「館の境目は通路センターで密着させてね」に合わせ、両側の机の列の中心のまん中に置く:
//     東3｜東2 = (ハ −703.87 + ノ −699.21) / 2 = −701.54   （共通の線は −706.39 ＝ハの机に掛かる）
//     東2｜東1 = (セ −620.52 + ス −615.86) / 2 = −618.19   （共通の線は −616.03 ＝スの机に掛かる）
//   C108 とほかの回は共通の線のまま。机・通路の線・出入口は 1 つも動かさない。
//   見張り＝`npm run check:route-hall-rects`（C109 の机から同じ中点を測り直す・重なり 0・すきま 0・外側の辺は不動）。
//
// 🔴 ここは何も import しない（型だけ）。四角を読む所は ROUTE_VENUE を直に使わず、routeVenueFor(eventId)（data/routeEdition.ts）か
//   routeNetworkFor(eventId)（withDesks がここを通す）を使う。通路・出入口だけを読む所は ROUTE_VENUE のままで同じ。
                                            

/** west の館の右の辺（x1）と east の館の左の辺（x0）を、どちらも x（m）にする。 */
                                                                                    

export const HALL_EDGES                      = [
  { eventId: 'C109', west: '東3', east: '東2', x: -701.54 },
  { eventId: 'C109', west: '東2', east: '東1', x: -618.19 },
];

/** その回の会場の形。境目の決まりが無い回は venue をそのまま返す（同じ物）。 */
export function venueForEvent(venue            , eventId                           )             {
  const edges = HALL_EDGES.filter((q) => q.eventId === eventId);
  if (edges.length === 0) return venue;
  const halls = { ...venue.halls };
  for (const { west, east, x } of edges) {
    const w = halls[west], s = halls[east];
    if (!w || !s) continue;
    halls[west] = [w[0], w[1], x, w[3]];
    halls[east] = [x, s[1], s[2], s[3]];
  }
  return { ...venue, halls };
}
