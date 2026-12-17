// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/floorShapes.ts sha1=e237a0755a071e714256a0c70f013af0ba1e5003
/**
 * Rev1096（要望G）: ホールの地図（HallDetailMap）で 2F・4F の札を押した時に、机の代わりに出す床の形。
 *
 *   - 形の数字（頂点・名前の置き場・色・太さ）は src/data/floorShapes.bigsight.json だけに置く＝ここにも描く層にも書かない
 *     （check:floor-shapes が「HallDetailMap と描く層に座標の数字が無い」ことも数える）。
 *   - 🔴 写し方は階ごとに違う（データの floors.<階>.draw・理由は why）＝そろえない（とれはんっ！8 経由の「ア」・Rev1098）。
 *       vertex（4F）＝「頂点だけ」を館の写像（hallProjectionFor＝ルートの線と同じ）で page 座標へ写して直線で結ぶ（2F のモックの (d)）。
 *       step1m（2F）＝辺を 1 m 以下ごとに区切った点を 1 つずつ写して結ぶ（2F のモックの (a)＝西1 と西2 の写像の境目で辺が曲がる）。
 *     check:floor-shapes が階ごとの写し方を数える＝「4F にそろえる」「2F にそろえる」は赤になる。
 *   - halls がある階（2F＝西1・西2）はその館の写像だけで写す。1 つも無ければ出さない（東・南の 2F に西の形を出さない）。
 *   - screens＝どの画面に出す形か（hall＝ホールの地図・venue＝詳細マップ）。projectFloorShapes が写すのは hall の形だけ。
 *     venue の形は写さない（詳細マップは m のまま描く）＝venueFloorShapes が venue（線の太さ・点線・名前＝m 単位）と一緒に返す（Rev1100）。
 *   - どの館の写像を使うかは点ごとに「館の四角まで一番近い館」（中なら 0・同じなら halls の先＝西1）。
 *     西1 と西2 の写像は境目（x = -285.5 m）で数十 px ずれる＝モックと同じ選び方にそろえた。
 *   - 名前は label.via があればその館の写像で写す（境目にかかる名前がモックの位置から跳ばないように）。
 *   - React Native に依存しない（check:floor-shapes が node から同じ関数を呼ぶ）。
 */
import DATA from '../data/floorShapes.bigsight.js';
import { projectPoint,                     } from './hallProjection.js';
                                    
                                       

/**
 * データの i18n.key に使ってよい文言のキー（tsc が src/i18n に在るかを数える・
 * check:floor-shapes がデータの key がこの中にあるかを数える）。名前を変える時はデータの key か訳を直す。
 */
export const FLOOR_SHAPE_LABEL_KEYS = [
  'route_floor_shape_hall',
  'route_floor_shape_walkway',
  'route_floor_shape_void',
  'route_floor_shape_below',
  'route_floor_shape_diagonal',
  'modal_bigsite_rooftop',
  'route_floor_shape_entrance_plaza',
]                                   ;
                                                                         

                                  
               
                 
                
                          
                                            
 
                                                                                                      
/**
 * 詳細マップ（VenueDetailMap）での描き方。どれも m（詳細マップの座標と同じ）＝端末の幅に関わらずモックと同じ見え方。
 * 塗り・縁の色は style のものを使う（色を 2 か所に持たない）。label の文言は i18n。
 */
                                  
                
                          
                                         
                 
                                                                  
 
/** hall＝ホールの地図（HallDetailMap）／venue＝詳細マップ（VenueDetailMap） */
                                                
                                
              
               
                              
                                                      
                                                 
                         
                               
                          
                                                                            
                          
            
                
 
/** 名前つきの形（ホールの地図に出せる形） */
                                                                                                                        
                                   
                                                       
                            
                                   
              
                                     
                   
                                               
                        
                          
 
                                                                                                                          

export const FLOOR_SHAPES = DATA                              ;

/** その階の形（描く順）。無い階は空。 */
export function floorShapeDefs(floor        , data                  = FLOOR_SHAPES)                  {
  return data.floors[String(floor)]?.shapes ?? [];
}

/** 点から館の四角までの距離（m・中なら 0）。 */
function rectDist(p    , r                                  )         {
  const x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]), y0 = Math.min(r[1], r[3]), y1 = Math.max(r[1], r[3]);
  return Math.hypot(Math.max(x0 - p[0], 0, p[0] - x1), Math.max(y0 - p[1], 0, p[1] - y1));
}

/** 頂点を写す館＝館の四角まで一番近い館（同じ距離なら先の館）。 */
export function pickHallFor(p    , halls                  )                        {
  let best                        = null, bd = Infinity;
  for (const h of halls) {
    const d = rectDist(p, h.rect);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

                                      
                            
                                      
            
                      
            
                                               
                    
 

/** 外接四角の角（左上・右上・右下・左下）に一番近い頂点どうしを結ぶ × 印。 */
function crossOf(pts      )             {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const near = (c    ) => pts.reduce((b, p) => (Math.hypot(p[0] - c[0], p[1] - c[1]) < Math.hypot(b[0] - c[0], b[1] - c[1]) ? p : b), pts[0]);
  const c = [near([x0, y0]), near([x1, y0]), near([x1, y1]), near([x0, y1])];
  return [[c[0], c[2]], [c[1], c[3]]];
}

/** step1m＝閉じた多角形の辺を 1 m 以下ごとに区切った点（最初の点から・最後の点は最初へ戻らない＝描く側が閉じる）。 */
export function densify1m(pts      )       {
  const out       = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  return out;
}

/** hall に出せる形か（screens に hall・名前と文言がある）。 */
function isHallShape(def               )                              {
  return def.screens.includes('hall') && !!def.label && !!def.i18n;
}

                                  
                                                  
                                          
                    
 

/** 詳細マップに出す形（screens に venue と venue の描き方がある形・描く順）。m のまま（写さない）。 */
export function venueFloorShapes(floor        , data                  = FLOOR_SHAPES)                    {
  const out                    = [];
  for (const def of floorShapeDefs(floor, data)) {
    if (!def.screens.includes('venue') || !def.venue) continue;
    out.push({ def: def                          , cross: def.style.cross ? crossOf(def.pts) : [] });
  }
  return out;
}

/** 詳細マップでこの階の時に 1F の点線の四角を出さない館。 */
export function venueHiddenHalls(floor        , data                  = FLOOR_SHAPES)           {
  return data.floors[String(floor)]?.venueHides ?? [];
}

/**
 * その階の形（ホールの地図に出す形だけ）を page 座標へ写す。写像が 1 つも無ければ空（推測の形を出さない）。
 * 写し方は階の draw（vertex＝頂点だけ／step1m＝1 m ごと）。halls がある階はその館の写像だけを使う。
 */
export function projectFloorShapes(floor        , halls                  , data                  = FLOOR_SHAPES)                        {
  const fl = data.floors[String(floor)];
  if (!fl || (fl.draw !== 'vertex' && fl.draw !== 'step1m')) return [];
  const use = fl.halls ? halls.filter((h) => fl.halls .includes(h.hall)) : halls;
  if (use.length === 0) return [];
  halls = use;
  const out                        = [];
  for (const def of fl.shapes) {
    if (!isHallShape(def)) continue;
    const src = fl.draw === 'step1m' ? densify1m(def.pts) : def.pts;
    const pts = src.map((p) => projectPoint(pickHallFor(p, halls) , p));
    const vh = def.label.via ? halls.find((h) => h.hall === def.label.via) ?? null : null;
    const label = projectPoint(vh ?? pickHallFor(def.label.at, halls) , def.label.at);
    out.push({ def, pts, label, cross: def.style.cross ? crossOf(pts) : [] });
  }
  return out;
}
