#!/usr/bin/env node
// §27（2026-12-09）ルート案内のホールのタブの並びの検査＝東→西→南、同じ棟の中は番号の小さい順。
//   テイトさん：「アプリ版みたいに東→西→南にして、あと各ホールは数字順に並べる」
//   アプリの一覧（src/screens/ListScreen.tsx の HALL_ORDER：東1→8、西1→2、南）と同じ向き。
// ■ 赤にする条件
//   ① RouteCore.hallGroupOrder が、作り物のタブの並びを東→西→南・番号順に並べない
//      （東・西・南でない館は後ろに元の並びのまま／番号の無い館は同じ棟の番号の後ろ）
//   ② ページ（地図ルート）で、一番新しいコミケのどの日も、ホールのタブが東→西→南・番号順でない
//   ③ 並べ替えで、保存してあった「選んでいるタブ」（key）が別のタブに替わる
//   ④ 巡回ルートの館の並び（tour-engine の halls）が東→西→南・番号順でない（巡回ルートにホールのタブは無いが、入力の案内に並びが出る）
//   ⑤ ページの読み込みで例外が出た
//   紙（印刷・PDF）は地図ルートと同じ並び（同じ index の groups）を使う＝② で一緒に測れる。
// ■ 自己試験：この検査を入れる前の中身（git 37ae6cd＝index.json のまま 東7｜西｜南｜東1〜3）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-hall-order.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = '37ae6cd';
const PUB = path.join(ROOT, 'public');
const IDX = JSON.parse(fs.readFileSync(path.join(PUB, 'torehan', 'route', 'maps', 'index.json'), 'utf8'));
const LATEST = IDX.events.filter((e) => /^C\d+$/.test(e.id)).reduce((a, e) => (!a || +e.id.slice(1) > +a.id.slice(1) ? e : a), null);
const label = (k) => k.split('|').join('・');
// 検査の側の並べ方（ページの物とは別に書く）：館 1 つの順位＝[棟（東0 西1 南2 それ以外3）, 番号（無ければ大）]
const rank = (h) => { const m = /^(\D*?)(\d+)?$/.exec(h) || []; const a = ['東', '西', '南'].indexOf(m[1]); return [a < 0 ? 3 : a, m[2] ? +m[2] : 1e6]; };
const keyRank = (k) => k.split('|').map(rank).sort((x, y) => x[0] - y[0] || x[1] - y[1])[0];
const inOrder = (keys) => keys.every((k, i) => { if (!i) return true; const a = keyRank(keys[i - 1]), b = keyRank(k); return a[0] < b[0] || (a[0] === b[0] && (a[0] === 3 || a[1] <= b[1])); });

function unitBad(dir) {
  const file = path.join(dir, 'torehan', 'route', 'route-core.js');
  const box = {}; box.window = box;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  const f = box.RouteCore && box.RouteCore.hallGroupOrder;
  if (typeof f !== 'function') return ['① RouteCore.hallGroupOrder が無い'];
  const G = (...ks) => ks.map((key) => ({ key }));
  const bad = [];
  const T = [
    [G('東7', '西1|西2', '南1|南2', '東1|東2|東3'), '東1|東2|東3,東7,西1|西2,南1|南2'],
    [G('南', '南2', '西10', '西2', '東8', '東10'), '東8,東10,西2,西10,南2,南'],
    [G('第一展示場', '東2', '展示ホールB', '西1'), '東2,西1,第一展示場,展示ホールB'],
    [G('西3|西4', '東4|東5|東6', '西1|西2'), '東4|東5|東6,西1|西2,西3|西4'],
  ];
  for (const [gs, exp] of T) {
    const src = gs.map((g) => g.key).join(',');
    const got = f(gs).map((g) => g.key).join(',');
    if (got !== exp) bad.push('① ' + src + ' → ' + got + '（正しくは ' + exp + '）');
    if (gs.map((g) => g.key).join(',') !== src) bad.push('① 元の配列を書き換えた（' + src + '）');
  }
  return bad;
}

async function tourBad(dir) {
  const mod = await import(pathToFileURL(path.join(dir, 'torehan', 'route', 'tour-engine', 'index.js')).href + '?t=' + Date.now());
  const bad = [];
  for (const e of mod.EVENTS) if (!inOrder(e.halls)) bad.push('④ 巡回ルート ' + e.id + ' の館の並び ' + e.halls.join('・'));
  return bad;
}

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const d of LATEST.days) {
      for (const g of d.groups) {
        await pg.open({ 'torehan.route.view.v1': { ev: LATEST.id, day: d.day, gk: g.key } });
        const r = await pg.evalJs(`({
          all: [...document.querySelectorAll('#grpTabs .tab')].map((b) => b.textContent.trim().replace(/（\\d+）$/, '')),
          on: [...document.querySelectorAll('#grpTabs .tab.on')].map((b) => b.textContent.trim().replace(/（\\d+）$/, '')).join('')
        })`);
        const keys = r.all.map((t) => t.split('・').join('|'));
        if (g === d.groups[0] && !inOrder(keys)) bad.push('② ' + d.day + '日目 のタブ ' + r.all.join('｜'));
        if (r.on !== label(g.key)) bad.push('③ ' + d.day + '日目 「' + label(g.key) + '」を保存して開くと「' + r.on + '」');
        for (const x of pg.errs) bad.push('⑤ 例外 ' + x);
      }
    }
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = [...unitBad(PUB), ...(await tourBad(PUB)), ...(await measure(PUB))];
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = [...unitBad(old.pub), ...(await tourBad(old.pub)), ...(await measure(old.pub))]; } finally { old.cleanup(); }
  console.log('測った回 ' + LATEST.id + '（' + LATEST.days.length + ' 日）');
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[selfBad.length - 1] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad.slice(0, 30)) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：ホールのタブは東→西→南・番号順（地図ルート・紙・巡回ルートの館の並び。選んでいるタブは key のまま）');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
