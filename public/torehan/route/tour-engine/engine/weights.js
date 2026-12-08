// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/weights.ts sha1=de2287922d91a9cf53274ee47614db780ed1635c
/** route/weights.ts — ルート用ファイル（docs/route_weights）の形と、計算用の重みへの変換（Rev1012） */
                                              

                                   
            
                
                     
                  
                                      
                                            
                                             
                                                                       
                                                         
                                                                      
                                                             
                                                               
                                                     
 

                                                                                                                        

                                
                         
                                                        
                     
                        
                                  
 

/** イベントと日（1 始まり）のファイルを選ぶ。イベントのファイルが無ければ null（ルートを出さない）。 */
export function pickWeights(T              , eventId        , day        )                       {
  const e = T[eventId];
  if (!e || !e.default) return null;
  const f = e.days[String(day)] ?? null;
  return toPicked(f ?? e.default, !f);
}

/** 要望J（ホール間の道案内）: 日を問わない default.json だけを選ぶ（通行止めは全日分＝日の UI は出さない）。
 *  イベントのファイルが無ければ null。日別のファイルは見ない。 */
export function pickDefaultWeights(T              , eventId        )                       {
  const e = T[eventId];
  if (!e || !e.default) return null;
  return toPicked(e.default, true);
}

function toPicked(file                  , isDefault         )                {
  return {
    file,
    isDefault,
    weights: {
      closures: file.closures.map((c) => c.id),
      oneway: file.oneway.map((o) => ({ id: o.id, dir: o.dir })),
      weights: Object.fromEntries(Object.entries(file.weights).map(([k, v]) => [k, v.x])),
    },
    transit: Object.fromEntries(file.transit_exceptions.map((t) => [t.hall, t.via])),
  };
}

/** L08: 選んだファイルの避けるジャンル（表示名）。呼ぶ側が loadRouteCongestionInput（src/services/routeCongestionInput.ts）へ渡す。 */
export function avoidGenreLabels(p                      )           {
  return (p?.file.avoid_genres ?? []).map((a) => a.label);
}
