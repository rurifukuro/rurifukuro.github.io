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
//   ④ （12-09 追加）名前に印の無い JSON（maps/index.json・SOURCE.json など）を { cache: 'no-cache' } 無しで fetch している
//      ＝古い index.json がブラウザに残ると新しい地図を探せない。no-cache は毎回サーバーに確かめて、変わっていなければ 304 で済む
//   ⑤ maps/ の地図の本体の名前が中身の sha256 の先頭 12 文字でない／index.json が指す地図が無い
//      ＝本体は名前が中身の印なので、no-cache が無くても古い物と混ざらない（この前提が崩れたら赤）
// 自己試験：今の index.html から印を 1 つ外すと赤／import map を外すと赤／入れる前の 7122f26 で赤。
//          route.js の maps/index.json の fetch から no-cache を外すと赤／地図の本体の中身を 1 文字変えると赤。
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
const MAPS = path.join(DIR, 'maps');
const jsTexts = () => Object.fromEntries(files.filter((f) => !f.includes('/')).map((f) => [f, fs.readFileSync(path.join(DIR, f), 'utf8')]));
const mapBytes = () => Object.fromEntries(fs.readdirSync(MAPS).filter((f) => f.endsWith('.json')).map((f) => [f, fs.readFileSync(path.join(MAPS, f))]));
function checkData(js, maps) {
  const bad = [];
  let n = 0;
  for (const [f, t] of Object.entries(js)) {
    for (const m of t.matchAll(/fetch\(\s*'([^']+\.json)'\s*(,\s*\{[^}]*\})?\s*\)/g)) {
      n++;
      if (!/cache:\s*'no-cache'/.test(m[2] || '')) bad.push("④ " + f + " の fetch('" + m[1] + "') に { cache: 'no-cache' } が無い");
    }
  }
  if (!n || !Object.values(js).some((t) => /fetch\(\s*'maps\/index\.json'/.test(t))) bad.push("④ fetch('maps/index.json') が見つからない（読み方が変わったら検査も直す）");
  for (const [f, b] of Object.entries(maps)) {
    if (f === 'index.json') continue;
    const want = crypto.createHash('sha256').update(b).digest('hex').slice(0, 12) + '.json';
    if (f !== want) bad.push('⑤ maps/' + f + ' の名前が中身の印（' + want + '）と合わない');
  }
  const idx = maps['index.json'];
  if (!idx) bad.push('⑤ maps/index.json が無い');
  else for (const m of idx.toString('utf8').matchAll(/"file":"([^"]+)"/g)) if (!maps[m[1]]) bad.push('⑤ index.json が指す maps/' + m[1] + ' が無い');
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
const JS = jsTexts(), MP = mapBytes();
const someMap = Object.keys(MP).find((f) => f !== 'index.json');
const dataTests = [
  ["route.js の maps/index.json の fetch から no-cache を外す", { ...JS, 'route.js': JS['route.js'].replace(/fetch\('maps\/index\.json', \{ cache: 'no-cache' \}\)/, "fetch('maps/index.json')") }, MP],
  ['地図の本体の中身を 1 文字変える', JS, { ...MP, [someMap]: Buffer.concat([MP[someMap], Buffer.from(' ')]) }],
];
for (const [name, js, mp] of dataTests) {
  const b = checkData(js, mp);
  if (!b.length) { console.log('自己試験 NG：' + name + 'でも緑（検査が効いていない）'); fail = 2; }
  else console.log('自己試験 OK：' + name + 'と ' + b.length + ' 件の赤（例：' + b[0] + '）');
}
for (const [name, html] of tests) {
  const b = check(html);
  if (!b.length) { console.log('自己試験 NG：' + name + 'でも緑（検査が効いていない）'); fail = 2; }
  else console.log('自己試験 OK：' + name + 'と ' + b.length + ' 件の赤（例：' + b[0] + '）');
}
const bad = [...check(now), ...checkData(JS, MP)];
if (bad.length) { console.log('✖ ' + bad.length + ' 件（直し方：node scripts/check-route-cachebust.mjs --fix）'); for (const b of bad.slice(0, 12)) console.log('  ' + b); process.exit(1); }
if (fail) process.exit(fail);
console.log('OK：route の JS ' + files.length + ' 本はすべて版の印 ?v=' + V + ' つきで読む（<script> と import map）・名前に印の無い JSON は no-cache・地図の本体 ' + (Object.keys(MP).length - 1) + ' 個は名前が中身の印');
