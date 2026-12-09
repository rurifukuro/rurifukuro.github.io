#!/usr/bin/env node
// §27（2026-12-09）地図ルートで日を替えても、今見ているホールのままかの検査。
//   テイトさん：「あと日付を切り替えた時今見てるホールは固定にして欲しいかな」
// ■ 決め方（RouteCore.pickDayGroup）：① 同じタブ（key）がその日にあれば、それ ② 無ければ、今のホールを 1 つでも含むタブ
//   ③ それも無ければ、その日の先頭のタブ。同じタブのままなら拡大と位置もそのまま。ホールが替わったら全体を出す。
//   巡回ルートは会場全体の地図でホールのタブが無い＝当てる所が無い（まとめたタブを作る時に同じ決め方を当てる）。
// ■ 赤にする条件
//   ① pickDayGroup が ①〜③ の通りに選ばない（作り物のタブの並びで測る）
//   ② ページで、一番新しいコミケのどの日・どのホールからでも、日のタブを押すと、①〜③ で決まるタブにならない
//   ③ 同じ地図のまま日を替えた時（拡大してから）、地図の絵が変わる＝拡大と位置が戻ってしまう
//   ④ ページの読み込み・切り替えで例外が出た
// ■ 自己試験：この検査を入れる前の中身（git d5f9bfe＝日を替えると先頭のタブへ戻る）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-day-hall.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = 'd5f9bfe';
const PUB = path.join(ROOT, 'public');
const IDX = JSON.parse(fs.readFileSync(path.join(PUB, 'torehan', 'route', 'maps', 'index.json'), 'utf8'));
const LATEST = IDX.events.filter((e) => /^C\d+$/.test(e.id)).reduce((a, e) => (!a || +e.id.slice(1) > +a.id.slice(1) ? e : a), null);
const label = (k) => k.split('|').join('・');
// 検査の側の決め方（ページの物とは別に書く）
function want(fromKey, groups) {
  if (groups.some((g) => g.key === fromKey)) return fromKey;
  const hs = fromKey.split('|');
  const hit = groups.find((g) => g.key.split('|').some((h) => hs.includes(h)));
  return (hit || groups[0]).key;
}

function unitBad(dir) {
  const file = path.join(dir, 'torehan', 'route', 'route-core.js');
  const box = {}; box.window = box;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  const f = box.RouteCore && box.RouteCore.pickDayGroup;
  if (typeof f !== 'function') return ['① RouteCore.pickDayGroup が無い'];
  const G = (...ks) => ks.map((key) => ({ key }));
  const bad = [];
  const T = [
    ['西1|西2', G('東7', '西1|西2', '南1|南2'), '西1|西2'],
    ['東4|東5|東6', G('東7', '東1|東2|東3', '東5|東6'), '東5|東6'],
    ['東1|東2', G('東7', '東1|東2|東3'), '東1|東2|東3'],
    ['南3|南4', G('東7', '西1|西2'), '東7'],
    ['', G('東7', '西1|西2'), '東7'],
  ];
  for (const [from, gs, exp] of T) { const got = f(from, gs); if (got !== exp) bad.push('① ' + (from || '（なし）') + ' → ' + gs.map((g) => g.key).join('／') + ' で ' + got + '（正しくは ' + exp + '）'); }
  return bad;
}

async function measure(pub) {
  const bad = [];
  /* ③ は地図の絵を 1 画素も違わず比べる。GPU で描くと、同じ拡大・同じ位置でも枠線の色が 1 だけ違う回があった（12-09 測定：
     4 回に 1 回ほど、1 本の枠線〈2×37 画素〉が 212 と 213）。条件はゆるめず、描き方の揺れの無い software 描画で開く。 */
  const pg = await openRoutePage(pub, { flags: ['--disable-gpu', '--disable-accelerated-2d-canvas'] });
  try {
    for (const d of LATEST.days) for (const g of d.groups) {
      await pg.open({ 'torehan.route.view.v1': { ev: LATEST.id, day: d.day, gk: g.key } });
      let from = g.key;
      for (const d2 of LATEST.days) {
        if (d2.day === d.day) continue;
        const exp = want(from, d2.groups);
        const got = await pg.evalJs(`(async () => {
          const t = [...document.querySelectorAll('#dayTabs .tab')].find((b) => b.textContent.startsWith('${d2.day}日目'));
          t.click(); await new Promise((r) => setTimeout(r, 350));
          return [...document.querySelectorAll('#grpTabs .tab.on')].map((b) => b.textContent.trim().replace(/（\\d+）$/, '')).join('');
        })()`);
        if (got !== label(exp)) bad.push('② ' + d.day + '日目 ' + label(from) + ' → ' + d2.day + '日目 で「' + got + '」（正しくは「' + label(exp) + '」）');
        from = exp;
      }
      for (const x of pg.errs) bad.push('④ 例外 ' + x);
    }
    // ③ 同じ地図（同じファイル）のまま日を替える組を探して、拡大してから替える
    const pairs = [];
    for (const d of LATEST.days) for (const g of d.groups) for (const d2 of LATEST.days) {
      const g2 = d2.day !== d.day && d2.groups.find((x) => x.key === g.key);
      if (g2 && g2.file === g.file && !pairs.some((p) => p.gk === g.key)) pairs.push({ day: d.day, day2: d2.day, gk: g.key });
    }
    if (!pairs.length) bad.push('③ 測れる組（同じ地図のまま日を替える）がありません');
    for (const P of pairs) {
      await pg.open({ 'torehan.route.view.v1': { ev: LATEST.id, day: P.day, gk: P.gk } });
      const r = await pg.evalJs(`(async () => {
        const cv = document.getElementById('cv'), b = cv.getBoundingClientRect();
        for (let i = 0; i < 4; i++) { cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -240, clientX: b.left + b.width * 0.3, clientY: b.top + b.height * 0.4, bubbles: true, cancelable: true })); }
        await new Promise((r) => setTimeout(r, 300));
        const a = cv.toDataURL();
        [...document.querySelectorAll('#dayTabs .tab')].find((x) => x.textContent.startsWith('${P.day2}日目')).click();
        await new Promise((r) => setTimeout(r, 500));
        return { same: cv.toDataURL() === a };
      })()`);
      if (!r.same) bad.push('③ ' + P.day + '日目 → ' + P.day2 + '日目（' + label(P.gk) + '・同じ地図）で、拡大と位置が戻った');
      for (const x of pg.errs) bad.push('④ 例外 ' + x);
    }
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = [...unitBad(PUB), ...(await measure(PUB))];
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = [...unitBad(old.pub), ...(await measure(old.pub))]; } finally { old.cleanup(); }
  console.log('測った回 ' + LATEST.id + '（' + LATEST.days.length + ' 日・ホールのタブ ' + LATEST.days.reduce((n, d) => n + d.groups.length, 0) + '）');
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[selfBad.length - 1] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad.slice(0, 30)) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：日を替えても今見ているホールのまま（同じ地図なら拡大と位置もそのまま）');
} catch (e) { console.log('✖ ' + (e && e.message)); code = 1; }
process.exit(code);
