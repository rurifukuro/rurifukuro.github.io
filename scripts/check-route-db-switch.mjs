/**
 * check-route-db-switch.mjs — §35（テイトさん 12-09「サークルDBとの切替できないの？／それだけは対応しないとまずい」）。
 *   ① ルート（public/torehan/route/index.html）に切り替え「サークルDB｜ルート」があり、サークルDB（/torehan/circle-db/）を指す
 *      ＝ルートの側は「ルート」が今いるページの印（aria-current）
 *   ② サークルDB（public/torehan/circle-db/index.html）にも切り替えがあり、ルート（/torehan/route/）を指す
 *      ＝サークルDBの側は「サークルDB」が今いるページの印
 *   ③ 切り替えの置き場所＝どちらも <header> のすぐ下
 *   ④ リンク先のファイル（circle-db/index.html・route/index.html）がこの枝の中に実在する（404 にならない）
 *   ⑤ サークルDBの 6 言語（ja・en・zh・zh-Hant・ko・fr）すべてに切り替えの文言（swDb・swRoute・swAria）がある
 *   自己試験：切り替えを足す前の中身（BEFORE＝275d66a）では赤になること。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './route-browser-harness.mjs';

const BEFORE = '275d66a';
const ROUTE = 'public/torehan/route/index.html';
const DB = 'public/torehan/circle-db/index.html';

const nowFile = (rel) => (fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : null);
const oldFile = (rel) => { try { return execFileSync('git', ['show', `${BEFORE}:${rel}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }); } catch { return null; } };

function measure(read, exists) {
  const bad = [];
  const route = read(ROUTE), db = read(DB);
  const nav = (html, id) => { const m = html && html.match(new RegExp(String.raw`<nav[^>]*id="${id}"[^>]*>([\s\S]*?)</nav>`)); return m ? m[1] : null; };
  const afterHeader = (html) => { const m = html.match(/<\/header>[\s\S]{0,600}?<nav[^>]*id="dbSwitch"/); return !!m && !/<(main|section|div|header)\b/.test(m[0].replace(/<\/header>/, '').replace(/<nav[\s\S]*$/, '').replace(/<!--[\s\S]*?-->/g, '')); };
  // ①
  const rn = route && nav(route, 'dbSwitch');
  if (!rn) bad.push('① ルートのページに切り替え（#dbSwitch）が無い');
  else {
    if (!/<a[^>]*href="\/torehan\/circle-db\/"/.test(rn)) bad.push('① ルート側の切り替えがサークルDB（/torehan/circle-db/）を指していない');
    if (!/<span[^>]*aria-current="page"[^>]*>[^<]*ルート/.test(rn)) bad.push('① ルート側で「ルート」が今いるページの印になっていない');
  }
  // ②
  const dn = db && nav(db, 'dbSwitch');
  if (!db) bad.push('② サークルDBのページ（circle-db/index.html）がこの枝に無い');
  else if (!dn) bad.push('② サークルDBのページに切り替え（#dbSwitch）が無い');
  else {
    if (!/<a[^>]*href="\/torehan\/route\/"/.test(dn)) bad.push('② サークルDB側の切り替えがルート（/torehan/route/）を指していない');
    if (!/<span[^>]*aria-current="page"[^>]*>[^<]*サークルDB/.test(dn)) bad.push('② サークルDB側で「サークルDB」が今いるページの印になっていない');
  }
  // ③
  if (route && rn && !afterHeader(route)) bad.push('③ ルート側の切り替えが <header> のすぐ下に無い');
  if (db && dn && !afterHeader(db)) bad.push('③ サークルDB側の切り替えが <header> のすぐ下に無い');
  // ④
  if (!exists('public/torehan/circle-db/index.html')) bad.push('④ 切り替えの行き先 /torehan/circle-db/ のファイルがこの枝に無い（押すと 404）');
  if (!exists('public/torehan/route/index.html')) bad.push('④ 切り替えの行き先 /torehan/route/ のファイルがこの枝に無い');
  // ⑤
  if (db) for (const lang of ['ja', 'en', 'zh', "'zh-Hant'", 'ko', 'fr']) {
    const m = db.match(new RegExp(String.raw`\n\s{4}${lang}: \{([\s\S]*?)\n\s{4}\},?\r?\n`));
    if (!m) { bad.push(`⑤ 言語 ${lang} の文言表が見つからない`); continue; }
    for (const k of ['swDb', 'swRoute', 'swAria']) if (!new RegExp(String.raw`\b${k}:\s*'`).test(m[1])) bad.push(`⑤ 言語 ${lang} に切り替えの文言 ${k} が無い`);
  }
  return bad;
}

const now = measure(nowFile, (rel) => fs.existsSync(path.join(ROOT, rel)));
const old = measure(oldFile, (rel) => oldFile(rel) != null);
let code = 0;
if (old.length === 0) { console.log(`✖ 自己試験が赤になりません：切り替えを足す前（${BEFORE}）でも合格してしまう＝この検査は見張りになっていません`); code = 2; }
else console.log(`自己試験 OK：足す前の中身（${BEFORE}）では ${old.length} 件の赤（例：${old[0]}）`);
if (now.length) { for (const b of now) console.log('✖ ' + b); code = code || 1; }
else console.log('OK：ルートとサークルDBの両方の上部（ヘッダーのすぐ下）に「サークルDB｜ルート」があり、互いを指し、行き先のファイルが枝の中にあり、サークルDBの 6 言語すべてに文言がある');
process.exit(code);
