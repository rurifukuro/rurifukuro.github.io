/**
 * check-route-map-sticky.mjs — §30-C（テイトさん 12-09「スクロールした時のマップの固定位置がちょっとおかしい、上のヘッダー部にマップの上が隠れてしまってる」）。
 *   PC（901px 以上）で下へ送って地図が止まった時：
 *     ① 地図（.mapcol）の上端がヘッダー（sticky）の下端より下（ヘッダーに隠れない）
 *     ② 地図の下端（.mapcol＝地図＋下の 1 行）が下の固定バー（#bar）の上端より上（バーに隠れない）
 *     ③ ヘッダーの高さが変わっても（折り返し等で +40px）①② のまま（決め打ちの数で止めていない）
 *   スマホ（375px）は地図を止めない（今まで通り）＝地図が止まっていないことだけ見る。
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = '3d7512a';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const [w, h, grow] of [[1280, 900, 0], [1000, 720, 0], [1280, 900, 40]]) {
      await pg.open({}, w, h);
      await sleep(1200);
      const r = JSON.parse(await pg.evalJs(`(async () => {
        const hd = document.querySelector('header');
        if (${grow}) { hd.style.paddingBottom = '${grow}px'; await new Promise((r) => setTimeout(r, 300)); }
        window.scrollTo(0, 1200); await new Promise((r) => setTimeout(r, 400));
        const a = hd.getBoundingClientRect(), m = document.querySelector('#plan .lay .mapcol').getBoundingClientRect(), b = document.getElementById('bar').getBoundingClientRect();
        return JSON.stringify({ hb: a.bottom, mt: m.top, mb: m.bottom, bt: b.top, sy: scrollY, pos: getComputedStyle(document.querySelector('#plan .lay .mapcol')).position });
      })()`));
      const tag = w + 'px' + (grow ? '・ヘッダー +' + grow + 'px' : '');
      if (r.pos !== 'sticky') { bad.push('（' + tag + '）地図が止まらない（position=' + r.pos + '）'); continue; }
      if (r.mt < r.hb - 0.5) bad.push('①（' + tag + '）地図の上端 ' + Math.round(r.mt) + 'px がヘッダーの下端 ' + Math.round(r.hb) + 'px より上＝ヘッダーに隠れる');
      if (r.mb > r.bt + 0.5) bad.push('②（' + tag + '）地図の下端 ' + Math.round(r.mb) + 'px が下のバーの上端 ' + Math.round(r.bt) + 'px より下＝バーに隠れる');
    }
    await pg.open({}, 375, 812);
    await sleep(1200);
    const p = await pg.evalJs(`getComputedStyle(document.querySelector('#plan .lay .mapcol')).position`);
    if (p === 'sticky' || p === 'fixed') bad.push('（375px）スマホで地図が止まる（' + p + '）＝今まで通りではない');
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = await measure(PUB);
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = await measure(old.pub); } finally { old.cleanup(); }
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：PC で止まった地図はヘッダーの下・下のバーの上（ヘッダーの高さが変わっても同じ）・スマホは止めない');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
