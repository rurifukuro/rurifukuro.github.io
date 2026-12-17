// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ src/utils/route/westDetour.ts sha1=fa71be2398c8838e424afaaa8bcd51396c661651
/** westDetour — ホール間の道案内の「迂回の道にする」スイッチ（2026-12-15 開発15・モック③・テイトさん「一度この形でOK」）。
 *
 *  西1 と西2 の間の中央通路（K-1F-西中央通路）は、ふだん通れる（Rev1122・テイトさん「基本的に通れるでいいよ、私からの指示が無い限りこれは変えないでOK」）。
 *  回によっては「西2 のシャッターから出ろ」の指示が出る（テイトさん「まぁ回によっては西2-Dシャッターから出ろって指示があるんだけどね」）ので、
 *  その時に利用者が押すスイッチ。既定は切・時刻で自動に切り替えない・「何時まで」は書かない（12 の決定）。
 *
 *  線は閉じない・新しい道は作らない。オンの時だけ、既にある線に一方通行を 2 本足す（W.oneway へ足すだけ＝routeWeights は変えない）:
 *    - K-1F-西中央通路 を reverse（南 → 西の向きだけ通れる＝南向きに通らない）
 *    - P-西1西2-1（西1 側の屋外）を forward（南向きに通らない）
 *  これで南向きの道は アトリウム → 西2 の中 → 西2 の右のシャッター（O34）→ 外 を通る。帰り（南 → 西・東）は変わらない。
 *  スイッチを出すのは、道が中央通路を南向き（線の点の順＝fwd）に通る時だけ（それ以外の道では押しても変わらない）。 */
                                              
                                    

export const WEST_CENTER_AISLE = 'K-1F-西中央通路';
const DETOUR_ONEWAY                         = [
  { id: WEST_CENTER_AISLE, dir: 'reverse' },
  { id: 'P-西1西2-1', dir: 'forward' },
];

/** 迂回オンの重み（オフの時は渡した W をそのまま返す）。 */
export function westDetourWeights(W              , on         )               {
  return on ? { ...W, oneway: [...W.oneway, ...DETOUR_ONEWAY] } : W;
}

/** この道が西の中央通路を南向きに通るか（＝スイッチを出す道か）。
 *  見るのは外の線（kind 'outside'＝一方通行がかかる線）だけ。館の中の短いつなぎ（interior）も同じ id を持つが、
 *  向きは館の中の線の向きで、一方通行もかからない（南1 → 西3 は北向きに通るのに interior だけ fwd になる＝2026-12-15 実測）。 */
export function usesWestAisleSouth(leg                        )          {
  return !!leg?.steps.some((s) => s.e.kind === 'outside' && (s.e.ids ?? []).includes(WEST_CENTER_AISLE) && s.e.fwd);
}
