#!/usr/bin/env node
// §27（2026-12-09）ルートのページの「アプリなら、もっと便利に」の、巡回ルートの行の下の赤い 1 行の検査。
//   テイトさん：「混雑を回避可能な事を赤字で追記必要」「アプリ版に人を流すため、だからアプリ版は回避できるよてことを書いてという事」
//   ウェブ版に混雑の回避は入れない＝この行は「アプリ版なら」と書く。
// ■ 赤にする条件
//   ① 巡回ルートの行（🧭）の中に、混雑を避ける事を書いた 1 行（#appAvoid）が無い／「アプリ版」の語が無い
//   ② その行の文字が赤でない（R が G・B より 0x40 以上大きくない）
//   ③ その行の文字と下地（近い先祖の背景）の明るさの比が 4.5 未満
//   ④ その行に OS やストアの名前（iPhone・iOS・Android・App Store・Google Play）が入っている
//   ⑤ ページの読み込みで例外が出た
// ■ 自己試験：この行を入れる前の中身（git b65e92f）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-app-avoid.mjs
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = 'b65e92f';
const PUB = path.join(ROOT, 'public');

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const w of [375, 1280]) {
      await pg.open({}, w);
      const r = await pg.evalJs(`(() => {
        const li = [...document.querySelectorAll('.appc .feats li')].find((x) => /巡回ルート/.test(x.querySelector('b') ? x.querySelector('b').textContent : ''));
        if (!li) return { err: '巡回ルートの行が無い' };
        const a = li.querySelector('#appAvoid');
        if (!a) return { err: '巡回ルートの行に #appAvoid が無い' };
        const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
        let bg = null;
        for (let e = a; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.99)) { bg = c; break; } }
        return { text: a.textContent.trim(), fg: rgb(getComputedStyle(a).color), bg };
      })()`);
      if (r.err) { bad.push('① ' + w + 'px ' + r.err); continue; }
      if (!/アプリ版/.test(r.text) || !/混雑/.test(r.text)) bad.push('① ' + w + 'px 文言「' + r.text + '」に「アプリ版」「混雑」が無い');
      const [R, G, B] = r.fg;
      if (!(R - G >= 0x40 && R - B >= 0x40)) bad.push('② ' + w + 'px 文字の色 rgb(' + r.fg.join(',') + ') が赤でない');
      const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      if (!r.bg) bad.push('③ ' + w + 'px 下地の色が取れない');
      else { const a = lum(r.fg), b = lum(r.bg); const cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (cr < 4.5) bad.push('③ ' + w + 'px 明るさの比 ' + cr.toFixed(2)); }
      if (/iPhone|iOS|Android|App\s*Store|Google\s*Play/i.test(r.text)) bad.push('④ ' + w + 'px OS やストアの名前が入っている「' + r.text + '」');
      for (const x of pg.errs) bad.push('⑤ 例外 ' + x);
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
  if (!selfBad.length) { console.log('✖ 自己試験：入れる前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：入れる前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：巡回ルートの行の下に、アプリ版なら混雑を避けられる事を赤で 1 行（明るさの比 4.5 以上・OS やストアの名前なし）');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
