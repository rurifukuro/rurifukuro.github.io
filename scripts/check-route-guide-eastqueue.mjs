/**
 * check-route-guide-eastqueue.mjs — §34（2026-12-09 テイトさん「東の午前午後待機列から西南のホールを選ぶと、出発がリセットされる？」
 *   「ウェブ版だけ取り急ぎ直して」）。ホール間の道案内のタブ（guide.js）で：
 *   ① 出発「東の待機列から入場」を選んでから、行き先に 西1・西2・南1・南2（と前から通る 東1・東7）を選んでも、出発が残る・案内（長さ m）が出る
 *   ② 行き先を先に選んでも、出発の候補に「東の待機列から入場」が出る
 *   道は tour-engine（アプリの複製）の Guide.guideTo が返す物だけ＝この検査は道を作らない。
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = '10a9267';
// 今の回（データの中で一番新しいコミケ）の行き先に出るホール。東8 は今の回の選択肢に無い（出る回では同じ決まりで通る＝tour-engine の Guide.guideEntryOk・アプリ 1.0.34 から同じ物）
const HALLS = ['東1', '東7', '西1', '西2', '南1', '南2'];
const { STRINGS } = await import(pathToFileURL(path.join(ROOT, 'public/torehan/route/tour-engine/strings.js')).href);
const EQ = STRINGS.route_start_east_queue.ja;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 出発・行き先のカードの中の物を押す（文言で探す）。 */
const PRESS = `(card, sel, txt) => {
  const cs = [...document.querySelectorAll('#guideBody .card:not(.gsum):not(.gmap)')];
  const c = cs[card]; if (!c) return 'no-card';
  const b = [...c.querySelectorAll(sel)].find((x) => (x.matches('.grow') ? x.querySelector('.gtt').textContent : x.textContent).trim() === txt);
  if (!b) return 'no-button'; b.click(); return 'ok';
}`;
const READ = `(() => {
  const cs = [...document.querySelectorAll('#guideBody .card:not(.gsum):not(.gmap)')];
  const v = cs[0] ? cs[0].querySelector('.gl span') : null;
  const big = document.querySelector('#guideBody .gsum .gbig');
  const rows = cs[0] ? [...cs[0].querySelectorAll('.grow .gtt')].map((x) => x.textContent.trim()) : [];
  return JSON.stringify({ start: v ? v.textContent.trim() : '', big: big ? big.textContent.trim() : '', rows });
})()`;

async function toGuide(pg) {
  await pg.open({}, 1280); await sleep(1200);
  await pg.evalJs(`(() => { location.hash = '#guide'; return 1; })()`); await sleep(1500);
}

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const h of HALLS) {
      // ① 出発 → 行き先
      await toGuide(pg);
      const a = await pg.evalJs(`(${PRESS})(0, '.grow', ${JSON.stringify(EQ)})`); await sleep(400);
      if (a !== 'ok') { bad.push('①' + h + '：出発の「' + EQ + '」が押せない（' + a + '）'); continue; }
      const b = await pg.evalJs(`(${PRESS})(1, '.gchip', ${JSON.stringify(h)})`); await sleep(1500);
      if (b !== 'ok') { bad.push('①' + h + '：行き先の ' + h + ' が押せない（' + b + '）'); continue; }
      const r = JSON.parse(await pg.evalJs(READ));
      if (r.start !== EQ) bad.push('①' + h + '：行き先を選ぶと出発が消えた（出発の欄「' + r.start + '」）');
      else if (!/^\d+ m$/.test(r.big)) bad.push('①' + h + '：東の待機列からの案内が出ない（まとめ「' + r.big + '」）');
      // ② 行き先 → 出発の候補
      await toGuide(pg);
      const c = await pg.evalJs(`(${PRESS})(1, '.gchip', ${JSON.stringify(h)})`); await sleep(800);
      if (c !== 'ok') { bad.push('②' + h + '：行き先の ' + h + ' が押せない（' + c + '）'); continue; }
      const r2 = JSON.parse(await pg.evalJs(READ));
      if (!r2.rows.includes(EQ)) bad.push('②' + h + '：行き先が ' + h + ' の時、出発の候補に「' + EQ + '」が無い');
    }
    if (pg.errs.length) bad.push('ページのエラー：' + pg.errs[0]);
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
  else if (!code) console.log('OK：東の待機列から ' + HALLS.join('・') + ' を選んでも出発が残り、案内が出る／行き先を先に選んでも候補に出る');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
