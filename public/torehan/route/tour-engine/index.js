// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。ページ（tour.js）はここだけを読む。
import { withDesks, deskFor } from './engine/desks.js';
import { prepare, estimateTime, QUEUE_MIN, WALK_SPEED_FAST, WALK_SPEED_SLOW } from './engine/plan.js';
import { pickWeights, pickDefaultWeights } from './engine/weights.js';
import { ROUTE_WEIGHTS } from './data/weights.js';
import VENUE from './data/venue.js';

/** 巡回ルートを出せる回（机ファイルと通行止めのファイルがある回＝アプリと同じ）。wallCol＝アプリの getWallColForEvent。 */
export const EVENTS = [
  {
    "id": "C108",
    "type": "コミックマーケット",
    "label": "C108",
    "dates": [
      "2026-08-15",
      "2026-08-16"
    ],
    "days": [
      1,
      2
    ],
    "halls": [
      "東1",
      "東2",
      "東3",
      "東7",
      "西1",
      "西2",
      "南1",
      "南2"
    ],
    "wallCol": {
      "東7": "A",
      "西1": "め",
      "西2": "あ",
      "南1": "a",
      "南2": "a",
      "東3": "ア",
      "東2": "ア",
      "東1": "ア"
    },
    "deskSha1": "27d56290105218dec692bae8d0c21f213cb6af02"
  },
  {
    "id": "C109",
    "type": "コミックマーケット",
    "label": "C109",
    "dates": [
      "2026-12-29",
      "2026-12-30",
      "2026-12-31"
    ],
    "days": [
      1,
      2,
      3
    ],
    "halls": [
      "東1",
      "東2",
      "東3",
      "東7",
      "西1",
      "西2",
      "南1",
      "南2"
    ],
    "wallCol": {
      "東7": "A",
      "西1": "め",
      "西2": "あ",
      "南1": "a",
      "南2": "a",
      "東3": "ア",
      "東2": "ア",
      "東1": "ア"
    },
    "deskSha1": "bdc99dfa9d250a2fd5d6c8d18d814a3ab6c1c9e1"
  }
];

const nets = {};
/** その回の通路網（会場の形＋その回の机）＝アプリの routeNetworkFor と同じ。別の回の机は使わない。 */
export async function networkFor(ev) {
  if (!EVENTS.some((e) => e.id === ev)) return null;
  if (!nets[ev]) {
    const m = await import('./data/desks-' + ev + '.js');
    if (!m.default || !m.default.meta || m.default.meta.event !== ev) return null;
    nets[ev] = withDesks(VENUE, m.default);
  }
  return nets[ev];
}
/** その回・その日の通行止めと重み＝アプリの routeWeightsFor と同じ（日のファイルが無ければ default）。 */
export function weightsFor(ev, day) { return pickWeights(ROUTE_WEIGHTS, ev, day); }
/** ホール間の道案内の重み＝アプリの routeDefaultWeightsFor と同じ（日を問わない default だけ）。 */
export function defaultWeightsFor(ev) { return pickDefaultWeights(ROUTE_WEIGHTS, ev); }

export { deskFor, prepare, estimateTime, QUEUE_MIN, WALK_SPEED_FAST, WALK_SPEED_SLOW, VENUE };
/** アプリのルート案内の会場の地図と線（紙の 1 枚目・塊の図）＝アプリと同じ部品をそのまま渡す。 */
export { withDesks, pickWeights };
export * as Plan from './engine/plan.js';
export * as Router from './engine/router.js';
export * as Carry from './engine/routeCarry.js';
export * as Band from './engine/roadBand.js';
export * as Atrium from './engine/atriumOutline.js';
export * as Arrows from './engine/routeArrows.js';
export * as Proj from './engine/hallProjection.js';
export * as Floor from './engine/floorTags.js';
export * as Early from './engine/westSouthEarly.js';
export * as Guide from './engine/hallGuide.js';
/** §39（アプリ 1.0.34）：西の迂回スイッチ・4F の形（ホール間の道案内）・往復する線のずらし（塊の配置図）。 */
export * as Detour from './engine/westDetour.js';
export * as Shapes from './engine/floorShapes.js';
export * as Retrace from './engine/hallMap/routeRetraceOffset.js';
export { STRINGS, LANGS } from './strings.js';
