// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/atriumOutline.ts sha1=0587d856b7d2a43127486b795d32427192f22f53
/** route/atriumOutline.ts — 西1・西2 の四角（アトリウム＝吹き抜け）の 4 辺だけを描く層（2026-12-04 テイトさんの「一度OK」で確定＝太い帯・UI-G15 済み・Rev1138）
 *
 *  テイトさんの言葉（原文）「西だけど本当に道は作らず吹き抜けの四角作れない？」「やっぱりあった方わかりやすいと思うんだ」。
 *  🔴 道ではない＝通路網（routeNetwork）・帯の道のり（roadBandPolys）・ルートの計算・距離・赤い線には入れない。新しい道・つなぎの線は作らない。
 *     四角の中の帯は今までどおり hideAtriumSquare で隠す＝この層は hideAtriumSquare を通さない別の層（描く時だけ）。
 *  座標は roadBand.ts の ATRIUM_SQUARE そのもの（写さない）。
 */
                                    
import { ATRIUM_SQUARE, ROAD_COLOR, ROAD_WIDTH_M } from './roadBand.js';

/** 見た目の切替（ここ 1 か所）。
 *  'band'＝master 4983bef の c:K-アトリウム の 4 辺と同じ灰色の帯（ROAD_COLOR・ROAD_WIDTH_M＝8 m・濃さは各画面の帯と同じ）＝2026-12-04 テイトさんの「一度OK」で確定（太い帯）
 *  'thin'＝同じ色の細い線（ATRIUM_THIN_M）／'off'＝描かない（Rev1135 の見た目に戻る） */
                                                        
export const ATRIUM_OUTLINE_LOOK                    = 'band';
/** 'thin' の太さ（m）。 */
export const ATRIUM_THIN_M = 1.5;

/** 4 辺（閉じた線・通路網のメートル）。 */
export const ATRIUM_OUTLINE_PTS       = [
  [ATRIUM_SQUARE.x0, ATRIUM_SQUARE.y0],
  [ATRIUM_SQUARE.x1, ATRIUM_SQUARE.y0],
  [ATRIUM_SQUARE.x1, ATRIUM_SQUARE.y1],
  [ATRIUM_SQUARE.x0, ATRIUM_SQUARE.y1],
  [ATRIUM_SQUARE.x0, ATRIUM_SQUARE.y0],
];

/** 描く線の色と太さ（m）。'off' は null＝描かない。 */
export function atriumOutlineStroke(look                    = ATRIUM_OUTLINE_LOOK)                                           {
  if (look === 'off') return null;
  return { color: ROAD_COLOR, widthM: look === 'band' ? ROAD_WIDTH_M : ATRIUM_THIN_M };
}

/** 画面が使う 1 本（ATRIUM_OUTLINE_LOOK を変えれば全画面が揃って変わる）。 */
export const ATRIUM_OUTLINE = atriumOutlineStroke();
