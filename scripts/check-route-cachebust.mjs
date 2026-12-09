#!/usr/bin/env node
// ルート案内(web)：古い JS がブラウザに残っても壊れないように、読み込みに版の印（?v=）を付けているかを数える。
// 12-09 調整役の実測：ブラウザに覚えられた古い route-core.js と新しい tour.js が混ざり
// 「window.RouteCore.latestComiket is not a function（tour.js:19）」でページが空になった。GitHub Pages もしばらく覚えさせる。
// 印は「route/*.js と tour-engine/** の中身（改行は LF にそろえる）の sha1 の先頭 10 文字」。
// 中身を変えたのに印を替え忘れると赤になる。`node scripts/check-route-cachebust.mjs --fix` で index.html を書き直す。
// 赤になるもの：
//   ① index.html の route の <script src> に ?v=<印> が無い／印が中身と合わない
//   ② import map（<script type="importmap">）に、モジュールの各ファイル（tour.js・sheet-venue.js・guide.js・tour-engine/**）の ?v=<印> が無い
//   ③ import map が、最初の type="module" より後にある
// 自己試験：今の index.html から印を 1 つ外すと赤／import map を外すと赤／入れる前の 7122f26 で赤。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const R = 'public/torehan/route/';
const DIR = path.join(ROOT, R);
const walk = (d) => fs.readdirSync(path.join(DIR, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + e.name + '/') : e.name.endsWith('.js') ? [d + e.name] : []));
const files = [...fs.readdirSync(DIR).filter((f) => f.endsWith('.js')), ...walk('tour-engine/')].sort();
const h = crypto.createHash('sha1');
for (const f of files) h.update(f + '\0' + fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n') + '\0');
const V = h.digest('hex').slice(0, 10);
const scriptRe = /<script\b([^>]*)\bsrc="([^"]+)"([^>]*)><\/script>/g;
const classic = (html) => [...html.matchAll(scriptRe)].filter((m) => !/^(\/|https?:)/.test(m[2]) && !/type="module"/.test(m[1] + m[3])).map((m) => m[2].split('?')[0]);
const modules = (html) => files.filter((f) => !classic(html).includes(f));

function check(html) {
  const bad = [];
  for (const m of html.matchAll(scriptRe)) {
    const src = m[2];
    if (/^(\/|https?:)/.test(src)) continue;
    if (src !== src.split('?')[0] + '?v=' + V) bad.push('① <script src="' + src + '"> に ?v=' + V + ' が無い');
  }
  const im = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  if (!im) { bad.push('② import map が無い'); return bad; }
  let map = {};
  try { map = JSON.parse(im[1]).imports || {}; } catch (e) { bad.push('② import map が JSON でない：' + e.message); return bad; }
  for (const f of modules(html)) if (map['./' + f] !== './' + f + '?v=' + V) bad.push('② import map に ./' + f + '?v=' + V + ' が無い');
  const firstMod = html.search(/<script type="module"/);
  if (firstMod >= 0 && im.index > firstMod) bad.push('③ import map が最初の type="module" より後');
  return bad;
}
function fix(html) {
  html = html.replace(scriptRe, (all, a, src, b) => (/^(\/|https?:)/.test(src) ? all : '<script' + a + 'src="' + src.split('?')[0] + '?v=' + V + '"' + b + '></script>'));
  html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '');
  const map = { imports: Object.fromEntries(modules(html).map((f) => ['./' + f, './' + f + '?v=' + V])) };
  const tag = '<!-- 版の印（scripts/check-route-cachebust.mjs --fix が書く。手で直さない）：古い JS がブラウザに残っても混ざらないように -->\n<script type="importmap">' + JSON.stringify(map, null, 1) + '</script>\n';
  const at = html.search(/<script\b[^>]*\bsrc="(?!\/|https?:)/);
  return html.slice(0, at) + tag + html.slice(at);
}

const P = path.join(DIR, 'index.html');
let now = fs.readFileSync(P, 'utf8');
if (process.argv.includes('--fix')) { const nl = now.includes('\r\n'); let x = fix(now.replace(/\r\n/g, '\n')); if (nl) x = x.replace(/\n/g, '\r\n'); fs.writeFileSync(P + '.t', x); fs.renameSync(P + '.t', P); now = x; console.log('index.html に印 ' + V + ' を書いた'); }
now = now.replace(/\r\n/g, '\n');
let fail = 0;
const tests = [
  ['印を 1 つ外す', now.replace(/(src="route\.js)\?v=[0-9a-f]+/, '$1')],
  ['import map を外す', now.replace(/<script type="importmap">[\s\S]*?<\/script>/, '')],
  ['入れる前の 7122f26', execFileSync('git', ['-C', ROOT, 'show', '7122f26:' + R + 'index.html'], { encoding: 'utf8' }).replace(/\r\n/g, '\n')],
];
for (const [name, html] of tests) {
  const b = check(html);
  if (!b.length) { console.log('自己試験 NG：' + name + 'でも緑（検査が効いていない）'); fail = 2; }
  else console.log('自己試験 OK：' + name + 'と ' + b.length + ' 件の赤（例：' + b[0] + '）');
}
const bad = check(now);
if (bad.length) { console.log('✖ ' + bad.length + ' 件（直し方：node scripts/check-route-cachebust.mjs --fix）'); for (const b of bad.slice(0, 12)) console.log('  ' + b); process.exit(1); }
if (fail) process.exit(fail);
console.log('OK：route の JS ' + files.length + ' 本はすべて版の印 ?v=' + V + ' つきで読む（<script> と import map）');
