// §27（C-9・2026-12-09）ウェブ版のルートのページの言語の検査。
// アプリの 6 言語の文言の写し（tour-engine/strings.js）だけでページを訳しているかを見る：
//   ・index.html に言語の選び方（#langSel）があり、i18n.js を読んでいる
//   ・言語・言語の名前はアプリの写し（LANGS・LANG_LABELS）から＝i18n.js の中に文言を書かない（コメントを除いて日本語・ハングル・漢字・アクセント付きの文字が無い）
//   ・ホール間の道案内（guide.js）にも言語を渡す（setGuideLang）
//   ・言語の選び方は 44 px 以上（tap-target を 0 行のままにする）
//   ・写しの訳の数（アプリの作業場所がある時は、アプリの map.json・index.ts と同じか）
// 自己試験：直す前（§27 の 4 つ目のコミット afb0064）の中身に当てると赤になることを毎回確かめる（W38）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const R = 'public/torehan/route/';
const FILES = ['index.html', 'i18n.js', 'tour-engine/strings.js', 'tour-engine/index.js'];
const BASE_SHA = 'afb0064';

function check(src) {
  const bad = [];
  const h = src['index.html'], j = src['i18n.js'], st = src['tour-engine/strings.js'], ix = src['tour-engine/index.js'];
  if (!/<select id="langSel"><\/select>/.test(h)) bad.push('index.html に言語の選び方（#langSel）が無い');
  if (!h.includes('<script type="module" src="i18n.js"></script>')) bad.push('index.html が i18n.js を読んでいない');
  if (!/[.]mtabs [.]lsel select[{][^}]*min-height:44px[^}]*min-width:44px/.test(h)) bad.push('index.html：言語の選び方が 44 px 未満');
  if (!/export const LANG_LABELS = /.test(st)) bad.push('strings.js に言語の名前（LANG_LABELS）の写しが無い');
  if (!ix.includes('export { STRINGS, LANGS, LANG_LABELS } from')) bad.push('tour-engine/index.js が LANG_LABELS を出していない');
  if (!j) { bad.push('i18n.js が無い'); return bad; }
  if (!j.includes("import { STRINGS, LANGS, LANG_LABELS } from './tour-engine/index.js';")) bad.push('i18n.js がアプリの写しの文言を読んでいない');
  if (!j.includes('setGuideLang(l);')) bad.push('i18n.js がホール間の道案内に言語を渡していない');
  if (!j.includes('o.textContent = LANG_LABELS[l] || l;')) bad.push('i18n.js が言語の名前をアプリの写しから出していない');
  const code = j.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u00c0-\u017f]/.test(code)) bad.push('i18n.js のコードに文言がある（ここで文言を作っている）');
  return bad;
}

const read = (f) => { try { return fs.readFileSync(path.join(ROOT, R, f), 'utf8').replace(/\r\n/g, '\n'); } catch { return ''; } };
const gitShow = (f) => { try { return execFileSync('git', ['-C', ROOT, 'show', BASE_SHA + ':' + R + f], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n'); } catch { return ''; } };
const now = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const old = Object.fromEntries(FILES.map((f) => [f, gitShow(f)]));
let fail = 0;
const selfBad = check(old);
if (!selfBad.length) { console.log('自己試験 NG：直す前の中身でも緑になった（検査が効いていない）'); fail++; }
else console.log('自己試験 OK：直す前の中身では ' + selfBad.length + ' 件の赤');
const { STRINGS, LANGS, LANG_LABELS } = await import(pathToFileURL(path.join(ROOT, R, 'tour-engine/strings.js')).href);
const missing = {};
for (const k of Object.keys(STRINGS)) for (const l of LANGS) if (!STRINGS[k][l]) (missing[l] = missing[l] || []).push(k);
console.log('写しの文言 ' + Object.keys(STRINGS).length + ' 件 × ' + LANGS.length + ' 言語・訳の無いもの：' + (Object.keys(missing).length ? JSON.stringify(Object.fromEntries(Object.entries(missing).map(([l, v]) => [l, v.length]))) : '0'));
const appDir = process.env.TOREHAN_APP_DIR;
const mj = appDir && path.join(appDir, 'src/i18n/map.json');
if (mj && fs.existsSync(mj)) {
  const m = JSON.parse(fs.readFileSync(mj, 'utf8'));
  let n = 0;
  for (const k of Object.keys(STRINGS)) for (const l of LANGS) { n++; if ((m[k] && m[k][l] || undefined) !== STRINGS[k][l]) { console.log('NG アプリの ' + k + '.' + l + ' と写しが違う'); fail++; } }
  const ts = fs.readFileSync(path.join(appDir, 'src/i18n/index.ts'), 'utf8');
  for (const l of LANGS) if (!ts.includes("{ code: '" + l + "', label: '" + LANG_LABELS[l] + "' }")) { console.log('NG アプリの言語の名前 ' + l + ' と写しが違う'); fail++; }
  console.log('アプリの文言と照合：' + n + ' 件');
} else console.log('アプリの作業場所が無いので、アプリの文言との照合は飛ばした（TOREHAN_APP_DIR）');
const bad = check(now);
for (const b of bad) console.log('NG ' + b);
fail += bad.length;
console.log(fail ? '赤：' + fail + ' 件' : 'OK：ルートのページの言語（' + FILES.join('・') + '）');
process.exit(fail ? 1 : 0);
