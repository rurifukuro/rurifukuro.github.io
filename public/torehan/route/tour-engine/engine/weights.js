// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/weights.ts sha1=10c310bbb56943e083b8d17ad31d0ae9d5e08e07
/** route/weights.ts — ルート用ファイル（docs/route_weights）の形と、計算用の重みへの変換（Rev1012） */
                                              

                                   
            
                
                     
                  
                                      
                                            
                                             
                                                                       
                                                         
                                                                      
 

                                                                                                                        

                                
                         
                                                        
                     
                        
                                  
 

/** イベントと日（1 始まり）のファイルを選ぶ。イベントのファイルが無ければ null（ルートを出さない）。 */
export function pickWeights(T              , eventId        , day        )                       {
  const e = T[eventId];
  if (!e || !e.default) return null;
  const f = e.days[String(day)] ?? null;
  const file = f ?? e.default;
  return {
    file,
    isDefault: !f,
    weights: {
      closures: file.closures.map((c) => c.id),
      oneway: file.oneway.map((o) => ({ id: o.id, dir: o.dir })),
      weights: Object.fromEntries(Object.entries(file.weights).map(([k, v]) => [k, v.x])),
    },
    transit: Object.fromEntries(file.transit_exceptions.map((t) => [t.hall, t.via])),
  };
}
