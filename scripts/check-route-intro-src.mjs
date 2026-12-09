/**
 * check-route-intro-src.mjs — §36（テイトさん 12-09「直して」）。
 *   ルート／サークルDB から紹介ページ（/torehan/）へ行くリンクに、送客元の印 ?src= を付ける。
 *   付けないと、紹介ページで押したストアが portal に数えられ、ツールからの流入が消える。
 *   ① 静的な href：ルートの 3 リンク（アプリを入手／アプリのページへ／について）＝?src=routemap、
 *      サークルDBの 2 リンク（t_getapp／f_about）＝?src=circledb（JS が動かなくても既定値は付く）
 *   ② 実際に開く：?src が無ければ既定値（routemap／circledb）のまま、?src=xyz なら xyz、
 *      余計な文字（空白・記号）は落とし、40 字で切る（ストアのリンクの ct と同じ整え方）
 *   自己試験：①は直す前（BEFORE＝0b066e4）では赤になること。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, openRoutePage } from './route-browser-harness.mjs';

const BEFORE = '0b066e4';
const ROUTE = 'public/torehan/route/index.html';
const DB = 'public/torehan/circle-db/index.html';
const WANT = [
  [ROUTE, 3, 'routemap', 'ルート'],
  [DB, 2, 'circledb', 'サークルDB'],
];
const nowFile = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const oldFile = (rel) => execFileSync('git', ['show', `${BEFORE}:${rel}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

function staticBad(read) {
  const bad = [];
  for (const [rel, n, ct, name] of WANT) {
    const html = read(rel);
    const as = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((t) => /href="\/torehan\/(\?[^"]*)?"/.test(t));
    const ok = as.filter((t) => new RegExp(String.raw`href="/torehan/\?src=${ct}"`).test(t) && /\bdata-intro\b/.test(t));
    if (ok.length !== n) bad.push(`① ${name}のページ：紹介ページへのリンクのうち ?src=${ct} が付いているのは ${ok.length} 本（${n} 本のはず・紹介ページへは全部で ${as.length} 本）`);
  }
  return bad;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const introHrefs = (pg) => pg.evalJs(`JSON.stringify([...document.querySelectorAll('a[data-intro]')].map(a=>a.getAttribute('href')))`).then(JSON.parse);

async function liveBad() {
  const bad = [];
  const pg = await openRoutePage(path.join(ROOT, 'public'));
  try {
    await pg.open({}, 1280);
    const origin = pg.BASE.replace('/torehan/route/', '');
    const cases = [
      ['', 'routemap', 3, '/torehan/route/', 'ルート'],
      ['?src=xyz', 'xyz', 3, '/torehan/route/', 'ルート'],
      ['?src=a%20b%3Cc%3E_d-e', 'abc_d-e', 3, '/torehan/route/', 'ルート'],
      ['?src=' + 'a'.repeat(50), 'a'.repeat(40), 3, '/torehan/route/', 'ルート'],
      ['', 'circledb', 2, '/torehan/circle-db/', 'サークルDB'],
      ['?src=xyz', 'xyz', 2, '/torehan/circle-db/', 'サークルDB'],
    ];
    for (const [q, ct, n, p, name] of cases) {
      await pg.cmd('Page.navigate', { url: origin + p + q });
      for (let i = 0; i < 40; i++) { await sleep(250); const ok = await pg.evalJs(`document.readyState==='complete' && document.querySelectorAll('a[data-intro]').length>0`).catch(() => false); if (ok) break; }
      await sleep(600);
      const hs = await introHrefs(pg);
      const want = '/torehan/?src=' + ct;
      const good = hs.filter((h) => h === want).length;
      if (hs.length !== n || good !== n) bad.push(`② ${name}のページを ${p + q} で開くと、紹介ページへのリンクが ${want} になっているのは ${good}/${hs.length} 本（${n} 本のはず）：${hs.join(' , ')}`);
    }
  } finally { pg.close(); }
  return bad;
}

let code = 0;
const old = staticBad(oldFile);
if (old.length === 0) { console.log(`✖ 自己試験が赤になりません：直す前（${BEFORE}）でも合格してしまう＝この検査は見張りになっていません`); code = 1; }
else console.log(`自己試験 OK：直す前の中身（${BEFORE}）では ${old.length} 件の赤（例：${old[0]}）`);
const bad = [...staticBad(nowFile), ...(await liveBad())];
if (bad.length) { for (const b of bad) console.log('✖ ' + b); code = code || 1; }
else console.log('OK：ルート 3 本・サークルDB 2 本の紹介ページへのリンクに送客元の印が付く（既定は routemap／circledb・?src=xyz なら xyz・記号は落ち・40 字まで）');
process.exit(code);
