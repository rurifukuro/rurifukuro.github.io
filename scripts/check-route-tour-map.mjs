// §27（ウ-3・2026-12-09）巡回ルートの地図と線・印刷・PDF の検査。
// 巡回ルートの答えに、地図ルートと同じ描き方で地図と線を出し、印刷と PDF も地図ルートの作り方を使い回しているかを見る：
//   ・地図＝sheet-venue.js の drawVenue（地図ルートの紙の 1 枚目と同じ）。線＝アプリの計算部品の通路（Plan.routeLegs → Router.polylines）だけ＝新しい道を作らない
//   ・印刷と PDF＝route.js の printSheet・makePdf を window.RoutePaper で使い回す（別の作り方を作らない）
//   ・紙の 2 枚目から＝回る順の一覧（地図ルートの一覧の紙と同じ行の形 .lr）
//   ・地図ルートの PDF のボタンはクリックの event を src と取り違えない
//   ・押せる物はどれも 44 px 以上（tap-target を 0 行のままにする）
// 自己試験：直す前（§27 の 3 つ目のコミット 97d7517）の中身に当てると赤になることを毎回確かめる（W38）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const R = 'public/torehan/route/';
const FILES = ['index.html', 'tour.js', 'route.js'];
const BASE_SHA = '97d7517';

function check(src) {
  const bad = [];
  const h = src['index.html'], tj = src['tour.js'], rj = src['route.js'];
  const need = (s, f, t, why) => { if (!t.includes(s)) bad.push(f + '：' + why); };
  need("import { drawVenue, venueBox, venuePinStyle } from './sheet-venue.js';", 'tour.js', tj, '地図ルートの描き方（drawVenue）を読んでいない');
  need('const cv = drawVenue(R.vR,', 'tour.js', tj, '画面の地図を drawVenue で描いていない');
  need('venueDraw: (px, type, q, box) => drawVenue(R.vR,', 'tour.js', tj, '紙の地図を drawVenue で描いていない');
  need('Plan.routeLegs(P, order)', 'tour.js', tj, '線をアプリの計算部品の区間（Plan.routeLegs）から作っていない');
  need('legsR.flatMap((L) => Router.polylines(L))', 'tour.js', tj, '線をアプリの計算部品の通路（Router.polylines）から作っていない');
  need('if (R.vR) box.appendChild(mapCard(R));', 'tour.js', tj, '答えに地図を出していない');
  need('if (R.vR) box.appendChild(paperRow(R));', 'tour.js', tj, '答えに印刷・PDF のボタンを出していない');
  need('RP.pdf(src(pdf))', 'tour.js', tj, 'PDF を地図ルートの作り方（RoutePaper.pdf）で作っていない');
  need('RP.print(src(prn))', 'tour.js', tj, '印刷を地図ルートの作り方（RoutePaper.print）で出していない');
  if (/\.pts\.push|net\.edges|addEdge|VENUE\.paths\.push|lines\.push\(/.test(tj || '')) bad.push('tour.js が道を足している');
  if (/jsPDF|window\.print\(/.test(tj || '')) bad.push('tour.js が印刷・PDF を別に作っている');
  need('window.RoutePaper = { print: function (src) { printSheet(src); }, pdf: function (src) { makePdf(src); }', 'route.js', rj, '紙の作り方を巡回ルートに渡していない（window.RoutePaper）');
  need('function buildListPages(M, host, san, pdf)', 'route.js', rj, '回る順の一覧の紙が無い');
  need('if (M.listRows) { var lp = buildListPages(M, host, san, opt.pdf);', 'route.js', rj, '紙を組む時に回る順の一覧を足していない');
  need("var lr = lc.appendChild(el('div', 'lr'));", 'route.js', rj, '一覧の行が地図ルートの一覧の紙と同じ形（.lr）でない');
  need('ev = M.evLabel ||', 'route.js', rj, '1 枚目の見出しが巡回ルートの回・日を出せない');
  if ((rj || '').includes("addEventListener('click', makePdf)")) bad.push('route.js：PDF のボタンがクリックの event を makePdf の src に渡す');
  if ((rj.match(/src = src && src\.model \? src : null;/g) || []).length !== 2) bad.push('route.js：printSheet・makePdf が src を確かめていない');
  // 11cce07 から #tour の規則は「:is(#tour,.tsc) .tpp{…}」とまとめて書く＝先頭の #id が :is(…) の中にある形も同じ規則として読む
  const px44 = (sel) => { const m = sel.match(/^#([\w-]+) (.+)$/); const rest = m ? m[2].replace(/[.]/g, '[.]') : '';
    return new RegExp(sel.replace(/[.]/g, '[.]') + '[{][^}]*min-height:44px').test(h)
      || (!!m && new RegExp(':is[(][^)]*#' + m[1] + '[,)][^)]*[)] ' + rest + '[{][^}]*min-height:44px').test(h)); };
  if (!px44('#tour .tpp')) bad.push('index.html：印刷・PDF のボタン（#tour .tpp）が 44 px 未満');
  return bad;
}

const read = (f) => fs.readFileSync(path.join(ROOT, R, f), 'utf8').replace(/\r\n/g, '\n');
const gitShow = (f) => { try { return execFileSync('git', ['-C', ROOT, 'show', BASE_SHA + ':' + R + f], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n'); } catch { return ''; } };
const now = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const old = Object.fromEntries(FILES.map((f) => [f, gitShow(f)]));
let fail = 0;
const selfBad = check(old);
if (!selfBad.length) { console.log('自己試験 NG：直す前の中身でも緑になった（検査が効いていない）'); fail++; }
else console.log('自己試験 OK：直す前の中身では ' + selfBad.length + ' 件の赤');
const bad = check(now);
for (const b of bad) console.log('NG ' + b);
fail += bad.length;
console.log(fail ? '赤：' + fail + ' 件' : 'OK：巡回ルートの地図と線・印刷・PDF（' + FILES.join('・') + '）');
process.exit(fail ? 1 : 0);
