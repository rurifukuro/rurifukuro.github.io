// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/components/hallMap/routeScreenSize.ts sha1=e830377fada8ba204a823264af021b9a2679af43
/**
 * Rev1043（未決 24＝B・2026-11-26 ユーザー決定）: 配置図を縮めても、巡回ルートの線と番号の丸を見えるままにする。
 *
 * 見え方の正＝モック `_assistant_images/bigsite_route/mock_未決24_縮めても線と丸を保つ_B_ライト.png` の右側「B」。
 *   - 線: 今の倍率で割り、画面の上でいつも同じ太さ＝細い線（ルート全体）2px・太い線（選んだ 1 区間）4px。
 *   - 番号の丸: 画面の上の直径＝max(18 × 倍率, 10px)（18＝1 倍の時の直径＝2 × stopRadius）。
 *     番号の文字も丸に合わせて小さくし、10px の丸で 7px。縁の太さは画面の上で今と同じ（1.5px）。色は変えない。
 *   - 1 倍の時は今と 1px も変わらない。指で広げた時（倍率 1 より上）も今のまま＝変わるのは縮めた時だけ。
 *
 * 倍率（zoom）＝HallDetailMap の reanimated の scale（画面 px ÷ キャンバス px）。返す値はすべてキャンバス px
 * （RouteOverlayLayer はキャンバスの中に描く＝地図と一緒に倍率が掛かる）。
 * 番号の丸の半径の正典は routeGateBand.stopRadius のまま（scripts/check-route-stop-place.mjs と同じ値を読む）。
 * React Native に触れない＝scripts/check-route-screen-size.mjs がこの関数をそのまま数える。
 */
import { stopRadius } from './routeGateBand.js';

/** 画面の上の線の太さ（px）。 */
export const ROUTE_THIN_SCREEN_PX = 2;
export const ROUTE_THICK_SCREEN_PX = 4;
/** 画面の上の番号の丸の直径の下限（px）。 */
export const STOP_MIN_DIAMETER_SCREEN_PX = 10;
/** 画面の上の番号の文字の大きさの下限（px）＝10px の丸で 7px。 */
export const STOP_MIN_FONT_SCREEN_PX = 7;

                                 
                              
               
                                 
                
                           
            
                             
                 
                             
               
 

/** 倍率で割る時に使う倍率。1 より上（広げた時）と読めない値は 1＝今のまま。 */
export function shrinkZoom(zoom        )         {
  return Number.isFinite(zoom) && zoom > 0 ? Math.min(zoom, 1) : 1;
}

/** 線・番号の丸の大きさ（キャンバス px）。scale＝RouteOverlayLayer の scale（マス 1 つの横幅）・zoom＝地図の倍率。
 *  画面の上で数える式を 1 つにまとめ、最後に倍率で割ってキャンバス px へ戻す。z＝1 で Rev1021 からの式と同じ値になる。 */
export function routeDrawSizes(scale        , zoom        )                 {
  const z = shrinkZoom(zoom);
  // 1 倍の時の大きさ（Rev1021 からの式・キャンバス px）
  const thin0 = Math.max(2, scale * 0.07);
  const thick0 = Math.max(4, scale * 0.14);
  const r0 = stopRadius(scale);
  // 画面の上の大きさ（px）
  const thinS = Math.max(thin0 * z, ROUTE_THIN_SCREEN_PX);
  const thickS = Math.max(thick0 * z, ROUTE_THICK_SCREEN_PX);
  const rS = Math.max(r0 * z, STOP_MIN_DIAMETER_SCREEN_PX / 2);
  const borderS = Math.max(1.5, rS * 0.16);
  const fontS = Math.max(rS * 1.05, STOP_MIN_FONT_SCREEN_PX);
  if (z === 1) {
    // 1 倍は今と同じ値を返す（割り算の丸め誤差も入れない）
    return { thin: thin0, thick: thick0, r: r0, border: Math.max(1.5, r0 * 0.16), font: r0 * 1.05 };
  }
  return { thin: thinS / z, thick: thickS / z, r: rS / z, border: borderS / z, font: fontS / z };
}

/** 倍率を JS へ知らせる時の丸め（UI スレッドから React へ渡す値の刻み）。1/1000。 */
export function quantizeZoom(zoom        )         {
  return Math.round(zoom * 1000) / 1000;
}
