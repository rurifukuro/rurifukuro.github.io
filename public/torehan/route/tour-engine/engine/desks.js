// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/desks.ts sha1=7239690b9480757984c8adad3d77e09b28c1d2f1
/** route/desks.ts — サークルの場所（館・配置）→ その回の机（Rev1012・Rev1024 で回ごと・完全一致だけに）
 *
 *  机は回ごとのファイル `src/data/routeDesks/<回>.json`（scripts/gen-route-desks.mjs がアプリの配置図＝hallLayout の全日から作る）。
 *  会場の形（館・出入口・通路）は `routeNetwork.bigsight.json` に共通で 1 つ＝withDesks で合わせて RouteNetworkData にする。
 *
 *  deskFor は「同じ館・同じ列・同じ番号」の机だけを返す。無ければ null＝画面は「場所が分からない」に出して、ルートには入れない。
 *  🔴 Rev1024 で消したもの（戻さない）:
 *     ・同じまとまりのほかの館の机を借りる（C109 の東2 ス列〈当時の割り方・Rev1278 から東1〉 → C108 の東1 の机）
 *     ・同じ列の番号がいちばん近い机で代わりにする（C109 の東3 ヒ49〜）
 *     ＝どちらも回の食い違い（C108 の机で C109 を引いた）の穴埋めだった。回ごとの机なら配置図の全位置が完全一致する
 *       （検査 `npm run check:route-edition` の②が 0 件を数える）。代わりを残すと、データの抜けが別の机への線として黙って出る。
 *  🔴 館の中心へ置くような推測もしない（違う館の中を通るルートを作ってしまう）。
 */
import { venueForEvent } from './hallEdges.js';
                                                                              
                                     

/** 机の種類（Rev1029・不明点 13）。island＝島／wall＝壁（前は館の内側）／shutter＝通れないシャッターの前（前は館の外）。 */
                                                          
/** 机の前の向き 1 件＝[番号, 向き x, 向き y（長さ 1）, 種類]。並びは desks と同じ。 */
                                                                    

/** 回ごとの机ファイル（`src/data/routeDesks/<回>.json`・schema 3）。机の 1 件は [番号, x(m), y(m)]、前の向きと種類は face、
 *  館の中の通路の線は aisles（Rev1034・不明点 9＝館 → [x0, y0, x1, y1] の線。scripts/route-aisles.mjs が机から作り、
 *  docs/route_aisles/ に手の線がある館はそちらを使う。水平・垂直のほかに、東7 だけ斜めの線がある〔1214-n14〕）。
 *  検査 `npm run check:route-edition` の⑥が、全部の机に向きがちょうど 1 つあることと向きの正しさを数える。
 *  通路の線が机を通らないこと・机へ前から入ることは `npm run check:route-aisles` が数える。 */
                                
         
                   
                  
                   
                           
                                                                                                         
                                           
       
                 
    
                        
                                                        
                                                             
 

/** 会場の形＋その回の机（Rev1034: 机の前の向きと館の中の通路の線も渡す＝buildGraph が館の中の線を通路の線に差し替える）。
 *  Rev1278: 館の四角の境目も、机と同じ回の物にする（C109 の東1〜3）。 */
export function withDesks(venue            , file               )                   {
  return { ...venueForEvent(venue, file.meta?.event), desks: file.desks, face: file.face, aisles: file.aisles };
}

const GROUP_CACHE = new WeakMap                                          ();
function groupOf(D                  ) {
  let g = GROUP_CACHE.get(D);
  if (!g) { g = {}; for (const x of D.groups) for (const h of x.halls) g[h] = x.key; GROUP_CACHE.set(D, g); }
  return g;
}

export function deskFor(D                  , hall        , col        , n        )              {
  const g = groupOf(D)[hall];
  if (!g || !col || !Number.isFinite(n)) return null;
  const r = D.desks[hall]?.[col]?.find((q) => q[0] === n);
  return r ? { h: hall, c: col, n, x: r[1], y: r[2], g } : null;
}
