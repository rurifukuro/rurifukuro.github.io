// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/components/hallMap/constants.ts sha1=d882b1b0bca4d8155090167e739b8e3bde7a8e24
/**
 * hallMap/constants.ts — HallDetailMap 描画定数・色ユーティリティ
 * (Rev194 (Phase 5): HallDetailMap.tsx からの純粋移動＝値・コメント無改変。ジェスチャコアは HallDetailMap.tsx に残置。)
 */

// ── Cell dimensions ──────────────────────────────────────────────
export const CELL_W = 26;
export const CELL_H = 24;
export const COL_GAP = 5;
export const ROW_GAP = 2;
/** ホール別アイル定義がない場合のフォールバック（N行ごとに通路） */
export const AISLE_EVERY = 10;
export const SIDE_W = 0;           // 行番号列は非表示（スポット番号はセル内に表示）
export const H_PAD = 10;           // グリッドの左右パディング
export const V_PAD = 10;           // グリッドの上パディング
export const AISLE_H = Math.round(CELL_H * 0.65);  // 通路幅: セル高さから自動計算（約15px）
/** 大通路・中央通路の共通サイズ = 2 × CELL_H */
export const MIDDLE_AISLE_SIZE = 2 * CELL_H;       // 48px
/** 大通路幅計算の基準列（マ）の groups[0] / groups[1] / groups[2] 行数 */
export const REF_G0 = 8;
export const REF_G1 = 8;
export const REF_G2 = 8;
export const FACILITY_STRIP_H = 32;  // 施設帯の高さ
export const NORTH_STRIP_GAP = 10;  // 北壁ストリップとグリッド間のギャップ
/** ピクセル座標方式の換算率（page_1.png 600dpi px → 描画px）
 *  群内ピッチ約73px を CELL_W(26) に対応させる
 *  Rev29: 東5/東6 は内部列もピクセル座標を取得したため、壁＋内部列を同一座標系で
 *  フルピクセル描画（PixelHall）。東4は従来どおり壁のみピクセル＋内部グリッド。 */
export const PX_SCALE = CELL_W / 73;

/**
 * Rev71: 16進カラーを ratio (0..1) ぶん黒方向に寄せて返すユーティリティ。
 * セル背景を theme.primary より一段濃くしてスポット白との視認差を確保するために導入。
 * 入力が #RGB / #RRGGBB 以外（rgba()やnamedColor）の場合は元の文字列をそのまま返す（フォールバック）。
 *   darken('#1E6FBF', 0.25) => 約 #176090 相当
 */
export function darken(hex        , ratio        )         {
  if (typeof hex !== 'string') return hex;
  let h = hex.trim();
  if (h.startsWith('#')) h = h.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(h)) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const k = Math.max(0, Math.min(1, 1 - ratio));
  const to2 = (v        ) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export const HALL_MAX_SPOTS                         = {
  '東1': 50, '東2': 50, '東3': 50,
  '東4': 66, '東5': 66, '東6': 66,  // パターン2: 内列最大66スポット
  '東7': 50, '東8': 50,
  '西1': 32, '西2': 32, '西3': 32, '西4': 32,
  '南1': 46, '南2': 46, // Rev48: 旧「南」(46)を南1/南2に分割。各内部最大sideSpots=23→westSpot最大46

  'その他': 20,
};

// REF_G0/G1/G2: 大通路横揃え計算の基準（マ列: groups[0]=8, groups[1]=8, groups[2]=8）
// topPad   = max(0, REF_G0 - groups[0])   × (CELL_H+ROW_GAP)  ← 大通路ライン水平揃え
// gapBefore = max(0, REF_G1 - groups[idx])   × (CELL_H+ROW_GAP)  ← 大通路前後ギャップ（bigAisleAfterGroup列のみ）
// gapAfter  = max(0, REF_G2 - groups[idx+1]) × (CELL_H+ROW_GAP)
