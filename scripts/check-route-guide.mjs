// §27（C-11・2026-12-09）ホール間の道案内のタブの検査。
// アプリの巡回ルート画面の 2 つ目のタブ（HallGuideView・StartPicker）を、ウェブ版の地図ルートのページに写したかを見る：
//   ・タブ「ホール間の道案内」（アプリの hg_title の文言）と #guide の画面・guide.js を読んでいる
//   ・タブの切り替え（tour.js）が #guide を知っている
//   ・guide.js が使う文言のキーが全部アプリの写し（tour-engine/strings.js）にある＝ここで文言を作っていない
//   ・道はアプリの写し（Guide.guideTo）が返す線だけを描く＝新しい道を作らない
//   ・縦の並びがアプリと同じ（リセット→出発→行き先→まとめ→地図→道順→下の注意）
//   ・押せる物はどれも 44 px 以上（tap-target を 0 行のままにする）
// 自己試験：直す前（§27 の 2 つ目のコミット 58a1a0d）の中身に当てると赤になることを毎回確かめる（W38）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const R = 'public/torehan/route/';
const FILES = ['index.html', 'tour.js', 'guide.js'];
const { STRINGS } = await import(pathToFileURL(path.join(ROOT, R, 'tour-engine/strings.js')).href);

function check(src) {
  const bad = [];
  const h = src['index.html'], tj = src['tour.js'], g = src['guide.js'];
  const title = STRINGS.hg_title && STRINGS.hg_title.ja;
  if (!title) bad.push('strings.js に hg_title が無い');
  if (!h.includes('data-mode="guide" aria-selected="false">' + title + '</button>')) bad.push('index.html にタブ「' + title + '」（data-mode="guide"）が無い');
  if (!/<main id="guide" hidden>\s*<div id="guideBody"><\/div>/.test(h)) bad.push('index.html に <main id="guide"> が無い');
  // 3c505be から JS は版の印つき（src="guide.js?v=…"）で読む。印の有無は check-route-cachebust が見る
  if (!/<script type="module" src="guide[.]js(?:[?]v=[0-9a-f]+)?"><[/]script>/.test(h)) bad.push('index.html が guide.js を読んでいない');
  if (!tj.includes("location.hash === '#guide' ? 'guide'")) bad.push('tour.js のタブの切り替えが #guide を知らない');
  if (!tj.includes("$('guide').hidden = mode !== 'guide'")) bad.push('tour.js が #guide を出し入れしていない');
  if (!tj.includes("new CustomEvent('torehan:mode'")) bad.push('tour.js がタブの切り替えを guide.js に知らせていない');
  if (!g) { bad.push('guide.js が無い'); return bad; }
  // 文言はアプリの写しだけ
  const keys = new Set();
  for (const m of g.matchAll(/\bt\('([a-z0-9_]+)'/g)) keys.add(m[1]);
  for (const m of g.matchAll(/'((?:route|hg|pick_sec|map)_[a-z0-9_]+)'/g)) keys.add(m[1]);
  for (const k of keys) if (!STRINGS[k]) bad.push('guide.js の文言 ' + k + ' がアプリの写しに無い（ここで文言を作っている）');
  if (keys.size < 30) bad.push('guide.js の文言のキーが少なすぎる（' + keys.size + '）');
  // 道はアプリの写しの答えだけ
  for (const s of ['G.guideTo(V.net, V.pk.weights, V.pk.transit, V.start, V.dest, V.ev.id, destLabel)', 'lines: route.polys', 'G.guideEntries(V.net, V.pk.weights, V.ev.id)', 'G.guideEntryOk(', 'E.defaultWeightsFor(ev.id)', "import { drawVenue } from './sheet-venue.js'"]) if (!g.includes(s)) bad.push('guide.js に「' + s + '」が無い');
  if (/VENUE\.paths\.push|\.pts\.push|net\.edges|addEdge/.test(g)) bad.push('guide.js が道を足している');
  // 出発と行き先の組はアプリ 1.0.34 の Guide.guideEntryOk（中で entryApplies・東待機列の行き先）だけ＝自前の表・正規表現を持たない
  if (/EAST_QUEUE|\^\(東\[1-8\]/.test(g)) bad.push('guide.js が出発と行き先の組を自前で決めている（G.guideEntryOk を使う）');
  // 並び（狭い画面）
  if (!g.includes('root.append(rr, sc, dc, sum);')) bad.push('guide.js の縦の並びがアプリ（リセット→出発→行き先→まとめ）と違う');
  // 44 px
  const css = (h.match(/\/\* ── ホール間の道案内（#guide）[\s\S]*?#guide \.glay\{[^}]*\}/) || [''])[0];
  for (const c of ['gout', 'grow', 'gchip', 'gwide']) if (!new RegExp('#guide [.]' + c + '[{][^}]*min-height:44px').test(css)) bad.push('#guide .' + c + ' が 44 px 未満');
  return bad;
}

const read = (f) => fs.readFileSync(path.join(ROOT, R, f), 'utf8').replace(/\r\n/g, '\n');
const gitShow = (f) => { try { return execFileSync('git', ['-C', ROOT, 'show', '58a1a0d:' + R + f], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n'); } catch { return ''; } };
const now = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const old = Object.fromEntries(FILES.map((f) => [f, gitShow(f)]));
let fail = 0;
const selfBad = check(old);
if (!selfBad.length) { console.log('自己試験 NG：直す前の中身でも緑になった（検査が効いていない）'); fail++; }
else console.log('自己試験 OK：直す前の中身では ' + selfBad.length + ' 件の赤');
// アプリの作業場所がある時：写しの文言がアプリの map.json と同じか
const appDir = process.env.TOREHAN_APP_DIR;
const mj = appDir && path.join(appDir, 'src/i18n/map.json');
if (mj && fs.existsSync(mj)) {
  const m = JSON.parse(fs.readFileSync(mj, 'utf8'));
  let n = 0;
  for (const k of [...now['guide.js'].matchAll(/\bt\('([a-z0-9_]+)'/g)].map((x) => x[1])) {
    n++;
    if (!m[k] || m[k].ja !== STRINGS[k].ja) { console.log('NG アプリの ' + k + ' と写しが違う'); fail++; }
  }
  console.log('アプリの文言と照合：' + n + ' 件');
} else console.log('アプリの作業場所が無いので、アプリの文言との照合は飛ばした（TOREHAN_APP_DIR）');
const bad = check(now);
for (const b of bad) console.log('NG ' + b);
fail += bad.length;
console.log(fail ? '赤：' + fail + ' 件' : 'OK：ホール間の道案内のタブ（' + FILES.join('・') + '）');
process.exit(fail ? 1 : 0);
