/*
 * route-weights.js — 地図ルートの「重み」を 1 か所にまとめたもの（とれはんっ！ Rev844）。
 *
 * ここだけ書き換えれば、ルートの引き方が変わります（ページの他のファイルは触らなくてよい）。
 * 今の値はすべて **Claude 案の初期値** です。テイトさんの経験則で調整する前提で置いています
 * （2026-11-08「あとで私の経験則によるルートの重み付けなどを行います」）。
 *
 * 数字の意味:
 *   tierUrgency   … 重要度ごとの「早く回りたい度」。0 なら距離だけで順番を決める。
 *                   ルートの良し悪し＝「歩く距離」＋ Σ（早く回りたい度 × そのサークルに着くまでに歩いた距離）。
 *                   金を 2 にすると「金のサークルへ 1m 遅れて着く」のを「2m 余計に歩く」のと同じだけ嫌う。
 *   wideAisle     … 広い通路を好む強さ。0 で最短距離だけ。大きいほど島の間の細い通路を避けて大通りを歩く。
 *   wideAisleCap  … 「十分広い」とみなす通路の半幅（px）。これ以上広い所はどこも同じ扱い。
 *   outsideHall   … ホールの外（ホールとホールの間の連絡通路など）を歩く時の割増し（1 で割増し無し）。
 *   gridPx        … 経路を探す格子の細かさ（px）。小さいほど正確で遅い。通路の最小幅（約 38px）より十分小さく。
 *   spaceMeters   … 机 1 つ分（1 スペース）の長さ（m）。距離の目安（約○m）の換算に使う。
 *   maxStops      … 1 つの地図で回るサークルの上限（アプリの書き込み上限 200 本に収めるため）。
 *   twoOptRounds  … 順番を磨く回数の上限（大きいほど良い順番・遅い）。
 *   routeColor    … 線の色（アプリに取り込んだ後もこの色）。
 *   routeWidth    … 線の太さ（地図の px）。
 *   labelSize     … 番号の文字の大きさ（地図の px）。
 *   tierColor     … 番号の文字色（重要度ごと）。
 */
window.ROUTE_WEIGHTS = {
  tierUrgency: { none: 0, bronze: 0.3, silver: 1.0, gold: 2.0 },
  wideAisle: 3,
  wideAisleCap: 40,
  outsideHall: 1.5,
  gridPx: 10,
  spaceMeters: 0.9,
  maxStops: 150,
  twoOptRounds: 30,
  routeColor: '#FF2D87',
  routeWidth: 5,
  labelSize: 22,
  tierColor: { none: '#111111', bronze: '#FF9500', silver: '#FFFFFF', gold: '#FFD60A' },
};
