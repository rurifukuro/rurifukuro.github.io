#!/usr/bin/env node
// まとめたタブ（2026-12-09・調整役の指示＝モックを作らず本物で実装し、テイトさんがパネルで見る）の検査。
// ■ 赤にする条件
//   ① 上の切り替え「サークルDB｜ルート」が無い：サークルDB は /torehan/circle-db/ へのリンク・ルートは今のページ（aria-current="page"）
//   ② 切り替えの 2 つの高さか幅が 48px 未満
//   ③ PC（1280px）で、ページを下へ 600px 送ると左の地図（.mapbox）が画面の上から外れる（上端が 0 未満か 40px より下）
//   ④ ページの読み込みで例外が出た
// ■ 自己試験：まとめたタブを入れる前の中身（git 10e44ed）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-merged.mjs
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = '10e44ed';
const PUB = path.join(ROOT, 'public');

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const w of [375, 1280]) {
      await pg.open({}, w);
      const r = await pg.evalJs(`(() => {
        const nav = document.getElementById('dbSwitch');
        if (!nav) return { err: '切り替え #dbSwitch が無い' };
        const a = nav.querySelector('a[href="/torehan/circle-db/"]');
        const cur = nav.querySelector('[aria-current="page"]');
        const box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
        return { a: a ? [a.textContent.trim(), ...box(a)] : null, cur: cur ? [cur.textContent.trim(), ...box(cur)] : null };
      })()`);
      if (r.err) bad.push('① ' + w + 'px ' + r.err);
      else if (!r.a || r.a[0] !== 'サークルDB') bad.push('① ' + w + 'px サークルDB のリンクが無い');
      if (!r.err && (!r.cur || r.cur[0] !== 'ルート')) bad.push('① ' + w + 'px 「ルート」が今のページになっていない');
      if (!r.err) for (const x of [r.a, r.cur]) if (x && (x[1] < 48 || x[2] < 48)) bad.push('② ' + w + 'px 「' + x[0] + '」が ' + x[1] + '×' + x[2] + 'px');
      if (w === 1280) {
        const t = await pg.evalJs(`(async () => {
          document.body.style.minHeight = '3000px';
          window.scrollTo(0, 600); await new Promise((r) => setTimeout(r, 120));
          const m = document.querySelector('#plan .mapbox'); if (!m) return null;
          return Math.round(m.getBoundingClientRect().top);
        })()`);
        if (t == null) bad.push('③ 地図（#plan .mapbox）が無い');
        else if (t < 0 || t > 40) bad.push('③ 下へ 600px 送ると地図の上端が ' + t + 'px（左の地図がそのままになっていない）');
      }
      for (const x of pg.errs) bad.push('④ 例外 ' + x);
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
  else if (!code) console.log('OK：上の切り替え「サークルDB｜ルート」（48px 以上）・PC は下へ送っても左の地図はそのまま');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
