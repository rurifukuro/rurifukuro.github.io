/**
 * check-route-start-top.mjs — §30-A（テイトさん 12-09「道案内開始をサークル登録の上に持ってくる」）。
 *   ① 出発地点（#startSel とその見出し「出発地点」）が「サークルを登録」のカードより上（並びの順も画面の位置も）＝PC 1280px・スマホ 375px
 *   ② 出発地点の選ぶ欄は 48px 以上・選べる物が 1 つ以上
 *   ③ 「最後に出発地点へ戻る」は地図のすぐ下の 1 行（#mapRow）のまま（s27_28 で決めた置き場所を崩さない）
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = '4354a9d';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const w of [1280, 375]) {
      await pg.open({}, w);
      await sleep(1200);
      const r = JSON.parse(await pg.evalJs(`(() => {
        const sel = document.getElementById('startSel');
        const reg = [...document.querySelectorAll('.card h3')].find((h) => h.textContent.trim() === 'サークルを登録');
        if (!sel || !reg) return JSON.stringify({ miss: !sel ? 'startSel' : 'サークルを登録' });
        const lab = document.querySelector('label[for="startSel"]');
        const regCard = reg.closest('.card');
        const before = !!(sel.compareDocumentPosition(regCard) & Node.DOCUMENT_POSITION_FOLLOWING) && !regCard.contains(sel);
        const s = sel.getBoundingClientRect(), l = lab ? lab.getBoundingClientRect() : null, c = regCard.getBoundingClientRect();
        const bk = document.getElementById('backChk');
        return JSON.stringify({ before, selB: s.bottom, labT: l ? l.top : null, labTxt: lab ? lab.textContent.trim() : '', regT: c.top, h: s.height, n: sel.options.length,
          bkInRow: !!(bk && bk.closest('#mapRow')) });
      })()`));
      const tag = '（' + w + 'px）';
      if (r.miss) { bad.push('①' + tag + r.miss + ' が無い'); continue; }
      if (!r.before) bad.push('①' + tag + '出発地点が「サークルを登録」のカードより後ろ（並びの順）');
      if (!(r.selB <= r.regT)) bad.push('①' + tag + '出発地点（下端 ' + Math.round(r.selB) + 'px）が「サークルを登録」（上端 ' + Math.round(r.regT) + 'px）より上に無い');
      if (r.labTxt !== '出発地点') bad.push('①' + tag + '見出し「出発地点」が無い（' + r.labTxt + '）');
      if (r.h < 48) bad.push('②' + tag + '出発地点の欄が 48px 未満（' + r.h + '）');
      if (r.n < 1) bad.push('②' + tag + '出発地点に選べる物が無い');
      if (!r.bkInRow) bad.push('③' + tag + '「最後に出発地点へ戻る」が地図のすぐ下の 1 行に無い');
    }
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
  else if (!code) console.log('OK：出発地点は「サークルを登録」の上（PC・スマホ）・48px 以上・「最後に出発地点へ戻る」は地図のすぐ下のまま');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
