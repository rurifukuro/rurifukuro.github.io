// §27（D-5・C-10・2026-12-09）回る順の選び方の検査。
// アプリ RoutePlanModal の「欲張りの回り方（全部まとめて／★を先に）」と「欲張り／厳選（★＋30 m）」が、
// ウェブ版の地図ルート（#mOrder）と巡回ルート（#tOrder）の両方に、アプリの route_ の文言のまま入っていて、
// 計算（route-core・sheet-venue・tour）がその選び方を使っているかを見る。
// 自己試験：直す前（git の §27 より前のコミット b35532a）の中身に当てると赤になることを毎回確かめる（W38）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const R = 'public/torehan/route/';
const FILES = ['index.html', 'route.js', 'route-core.js', 'sheet-venue.js', 'tour.js', 'order-ui.js'];
// アプリの文言（[[star]]＝★・{m}＝PICK_NEAR_M＝30）。アプリの作業場所がある時は map.json と同じかも見る
const KEYS = { route_greedy_how: '欲張りの回り方', route_seg_all: '全部まとめて', route_seg_star: '★を先に',
  // §32（テイトさん 12-09「ルート案内なんでアプリみたいに最短とかないの？」）：アプリと同じ、見出しの下の回り方の説明
  route_greedy_how_all: '全部をまとめて、自動の順で回る（既定）', route_greedy_how_star: '★を先に全部回ってから、残り',
  route_card_greedy: '欲張り（全部回る）', route_card_pick: '厳選（★＋通り道から 30 m）', route_no_star: '★を付けると出ます' };

function check(src) {
  const bad = [];
  for (const id of ['mOrder', 'tOrder']) {
    const i = src['index.html'].indexOf('id="' + id + '"');
    if (i < 0) { bad.push('index.html に #' + id + ' が無い'); continue; }
    const blk = src['index.html'].slice(i, src['index.html'].indexOf('</div>\n        </div>', i) + 1 || i + 1500);
    for (const [k, v] of Object.entries(KEYS)) if (!blk.includes(v)) bad.push('#' + id + ' に ' + k + '「' + v + '」が無い');
    for (const a of ['data-omode="all"', 'data-omode="starFirst"', 'data-osel="greedy"', 'data-osel="pick"', 'data-nostar']) if (!blk.includes(a)) bad.push('#' + id + ' に ' + a + ' が無い');
  }
  const need = [
    ['route.js', 'setProg, howOf(cs.stops))', '地図ルートの画面の計算に選び方を渡していない'],
    ['route.js', 'withRoute, howOf(entries))', '地図ルートの紙（PDF・印刷）の計算に選び方を渡していない'],
    ['route-core.js', 'how ? orderBy(G, nodes, M, star, back, how)', 'route-core が選び方を使っていない'],
    ['route-core.js', 'var PICK_NEAR_M = 30;', 'route-core の厳選の幅がアプリの 30 m でない'],
    ['sheet-venue.js', "E.Plan.pickOrder(P)", '紙の計算に厳選が無い'],
    ['sheet-venue.js', "how.mode === 'starFirst' ? 'starFirst' : 'all'", '紙の計算に★を先にが無い'],
    ['tour.js', 'Plan.pickOrder(P, st)', '巡回ルートに厳選が無い'],
    ['tour.js', "Plan.greedyOrder(P, 'starFirst', st)", '巡回ルートに★を先にが無い'],
    ['tour.js', "star: g.some((i) => !!a[i].star)", '巡回ルートの★が計算に入っていない'],
    ['tour.js', 'TC.solveTour(idx.length, (x, y) => P.M[x][y], { start: st, end: en })', '巡回ルートの既定（いちばん短い順・出発と終わり D-6）が無い'],
    ['order-ui.js', "x.hidden = x.getAttribute('data-ohow') !== md", '回り方の説明（全部をまとめて…／★を先に全部…）を今の回り方に合わせて出していない'],
    ['index.html', '<script src="order-ui.js?v=', 'order-ui.js を読んでいない（12-09〜 版の印 ?v= つき＝check:route-cachebust）'],
  ];
  for (const [f, s, why] of need) if (!src[f].includes(s)) bad.push(f + '：' + why);
  if (!src['route.js'].includes('最後に出発地点へ戻る') && !src['index.html'].includes('最後に出発地点へ戻る')) bad.push('D-6「最後に出発地点へ戻る」が消えた');
  return bad;
}

const now = Object.fromEntries(FILES.map((f) => [f, fs.readFileSync(path.join(ROOT, R, f), 'utf8').replace(/\r\n/g, '\n')]));
const old = Object.fromEntries(FILES.map((f) => [f, (() => { try { return execFileSync('git', ['-C', ROOT, 'show', 'b35532a:' + R + f], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } })().replace(/\r\n/g, '\n')]));
let fail = 0;
const selfBad = check(old);
if (!selfBad.length) { console.log('自己試験 NG：直す前の中身でも緑になった（検査が効いていない）'); fail++; }
else console.log('自己試験 OK：直す前の中身では ' + selfBad.length + ' 件の赤');
// アプリの文言と同じか（アプリの作業場所がある時）
const appDir = process.env.TOREHAN_APP_DIR;
const mj = appDir && path.join(appDir, 'src/i18n/map.json');
if (mj && fs.existsSync(mj)) {
  const m = JSON.parse(fs.readFileSync(mj, 'utf8'));
  for (const [k, v] of Object.entries(KEYS)) {
    const a = m[k] && String(m[k].ja).replace(/\[\[star\]\]/g, '★').replace('{m}', '30');
    if (a !== v) { console.log('NG アプリの ' + k + ' は「' + a + '」・この検査は「' + v + '」'); fail++; }
  }
  console.log('アプリの文言と照合：' + Object.keys(KEYS).length + ' 件');
} else console.log('アプリの作業場所が無いので、アプリの文言との照合は飛ばした（TOREHAN_APP_DIR）');
const bad = check(now);
for (const b of bad) console.log('NG ' + b);
fail += bad.length;
console.log(fail ? '赤 ' + fail + ' 件' : 'OK 回る順の選び方（地図ルート・巡回ルート・紙）');
process.exit(fail ? 1 : 0);
