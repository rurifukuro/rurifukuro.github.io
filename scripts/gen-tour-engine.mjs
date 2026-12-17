#!/usr/bin/env node
/**
 * gen-tour-engine.mjs — Web 版「巡回ルート」の計算部品をアプリから写す（とれはんっ！ 6-F・Claude 案）
 *
 *  何をするか
 *   アプリ（とれはんっ！）の巡回ルートの計算（src/utils/route/*.ts）と、その計算が読むデータ
 *   （会場の形・回ごとの机・日ごとの通行止め・壁の列・開催日）を、ポータルの
 *   public/torehan/route/tour-engine/ へ写す。TypeScript は型だけを外す（Node の stripTypeScriptTypes）。
 *   中身の式は 1 文字も書き換えない＝アプリと同じ長さ・同じ机・同じ時間の目安になる（FACE-PARALLEL）。
 *
 *  🔴 写した先を手で直さない。直す時はアプリ側を直してから、これを流し直す。
 *     会場の形（routeNetwork.bigsight.json）は、アプリの scripts/gen-route-network.mjs の生成物をそのまま写す。
 *     ここでは作り直さない（作り直すのはアプリ側の生成器だけ）。
 *  🔴 どの元から写したかは tour-engine/SOURCE.json（元ファイルごとの sha1・アプリの HEAD）に残る。
 *     元が直されたら `node scripts/gen-tour-engine.mjs` で写し直す。
 *
 *  使い方
 *   node scripts/gen-tour-engine.mjs           … 写す（古い写しは消して置き換える）
 *   node scripts/gen-tour-engine.mjs --check   … 写しが元と同じかを数える（違えば終了コード 1）
 *   node scripts/gen-tour-engine.mjs --out=<フォルダ>   … 書き出し先・比べる先を変える（既定 public/torehan/route/tour-engine）
 *   アプリの場所: 環境変数 TOREHAN_APP_DIR（無ければ C:/wt_m15＝開発の今の場所・ブランチ try/m-e10n。
 *     とれはんっ！10 の 12-07 の指示「写し元は wt_m15 のコミット済みの HEAD。master へ入ったら master へ」）
 *   🔴 写す計算部品は、入口（ROOTS）から import を辿って集める（部品表を手で書かない＝アプリに部品が増えても止まらない）。
 *      アプリの src/utils/route/ の外を読む import が出たら止まる（写し方を決めてから足す）。
 *   🔴 写す元はアプリのコミット済みの版（既定 HEAD・TOREHAN_APP_REF で変えられる）。作業ツリーの書きかけは拾わない。
 *      --check も同じ版と比べる＝アプリに直しがコミットされると赤になる（写し直しの合図）。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_ARG = process.argv.find((a) => a.startsWith('--out='));
const OUT = OUT_ARG ? path.resolve(OUT_ARG.slice(6)) : path.join(ROOT, 'public', 'torehan', 'route', 'tour-engine');
const APP = process.env.TOREHAN_APP_DIR || 'C:/wt_m15';
const CHECK = process.argv.includes('--check');
const REF = process.env.TOREHAN_APP_REF || 'HEAD';

/**
 * 写す計算部品の入口。ここから import（型だけの import は外した後）を辿って、読まれる部品を全部写す。
 *  plan・desks・weights＝入口（index.js）が読む物／routeArrows＝進行方向の矢印（アプリの地図の矢印と同じ置き方）
 *  routeCarry（出発の点）・roadBand（灰色の帯・道路）・atriumOutline・hallProjection（会場の線を配置図へ写す）・floorTags（階の札）
 *  ＝アプリのルート案内の会場の地図を Web 版の紙の 1 枚目に同じ形で描くための部品（とれはんっ！10 の 12-07 f4c93bd2）
 */
const ROOTS = ['plan', 'desks', 'weights', 'routeArrows', 'routeCarry', 'roadBand', 'atriumOutline', 'hallProjection', 'floorTags', 'westSouthEarly', 'hallGuide', 'westDetour', 'floorShapes'];
// §27 C-11：hallGuide＝アプリの「ホール間の道案内」の計算（HallGuideView が読む物）。Web 版のホール案内のタブはこれだけで道を出す
// §39（2026-12-17・アプリ 1.0.34 e42f995d へ追い付かせる）：westDetour＝西の迂回スイッチ（HallGuideView の westDetourWeights・usesWestAisleSouth）、
//   floorShapes＝4F・屋上の行き先の地図の 4F の形（HallGuideView の floorShapeDefs(4)）。どちらもアプリの HallGuideView が読む物。
/** 計算部品が読んでよいアプリのデータ（src/data/ の JSON）。ここに無い JSON を読む部品が出たら止まる（写し方を決めてから足す）。
 *  写した先＝data/<名前>.js（export default <JSON>）。部品の import は '../data/<名前>.js' へ書き換える（中身の式は変えない）。 */
const DATA_JSON = { '../../data/floorShapes.bigsight.json': 'floorShapes.bigsight' };
/** §39：アプリの配置図の部品（src/components/hallMap/）のうち、線の計算だけの物。入口から './x' の import を辿る（この中の外は型だけ＝外すと消える）。
 *  routeRetraceOffset＝往復する線を進む向きの右へずらす（Rev1302・HallDetailMap → RouteOverlayLayer）。Web は塊の配置図（drawBlock）で使う。 */
const HALLMAP_ROOTS = ['routeRetraceOffset'];
const SRC = {
  venue: 'src/data/routeNetwork.bigsight.json',
  desksDir: 'src/data/routeDesks',
  weights: 'src/data/routeWeights.generated.ts',
  hallCols: 'src/utils/hallLayout/hallCols.ts',
  schedule: 'src/config/eventSchedule.generated.ts',
};

const die = (m) => { console.error('✖ ' + m); process.exit(2); };
const sha1 = (b) => createHash('sha1').update(b).digest('hex');
const rel = (p) => p.split(path.sep).join('/');
const sources = {}; // 元の相対パス → sha1
/** 写す元はアプリのコミット済みの版だけ（作業ツリーの書きかけは拾わない）。REF の既定は HEAD。 */
const git = (args, enc = 'utf8') => execFileSync('git', ['-C', APP, ...args], { encoding: enc, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
let COMMIT;
try { COMMIT = git(['rev-parse', '--verify', REF + '^{commit}']).trim(); }
catch { die(`アプリの ${REF} が読めません（TOREHAN_APP_DIR・TOREHAN_APP_REF を確かめる）`); }
function readApp(p) {
  let b;
  try { b = git(['show', `${COMMIT}:${p}`], 'buffer'); }
  catch { die(`アプリの ${COMMIT.slice(0, 7)} に ${p} がありません`); }
  sources[p] = sha1(b);
  return b.toString('utf8');
}
const listApp = (dir) => git(['ls-tree', '--name-only', COMMIT, dir + '/']).split('\n').map((x) => x.trim()).filter(Boolean).map((x) => x.slice(dir.length + 1));
function strip(ts, where) {
  const prev = process.emitWarning;
  process.emitWarning = () => {}; // 「実験的な機能」の警告を出さない
  try { return stripTypeScriptTypes(ts, { mode: 'strip' }); }
  catch (e) { die(where + ' の型を外せません: ' + e.message); }
  finally { process.emitWarning = prev; }
}
const banner = (from) => `// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。元: とれはんっ！ ${from} sha1=${sources[from]}\n`;

const files = {}; // 出力の相対パス → 中身

// ── 1) 計算部品（入口から import を辿る） ───────────────────────────────────
const routeDir = new Set(listApp('src/utils/route').filter((f) => /^[A-Za-z0-9_]+\.ts$/.test(f)).map((f) => f.slice(0, -3)));
const ENGINE = [];
const queue = [...ROOTS];
while (queue.length) {
  const name = queue.shift();
  if (ENGINE.includes(name)) continue;
  if (!routeDir.has(name)) die(`アプリの ${COMMIT.slice(0, 7)} の src/utils/route/ に ${name}.ts がありません`);
  ENGINE.push(name);
  const from = `src/utils/route/${name}.ts`;
  let js = strip(readApp(from), from);
  /* 型を外した後に残った import／export … from だけを辿る（import type は型を外すと消える） */
  js = js.replace(/(\bfrom\s+)(['"])([^'"]+)\2/g, (m, f, q, spec) => {
    if (DATA_JSON[spec]) {
      const dn = DATA_JSON[spec], dfrom = 'src/data/' + dn + '.json';
      if (!files[`data/${dn}.js`]) files[`data/${dn}.js`] = (() => { const raw = readApp(dfrom); return banner(dfrom) + 'export default ' + JSON.stringify(JSON.parse(raw)) + ';\n'; })();
      return `${f}${q}../data/${dn}.js${q}`;
    }
    const hit = spec.match(/^\.\/([A-Za-z0-9_]+)$/);
    if (!hit) die(`${from} がアプリの src/utils/route/ の外（${spec}）を読んでいます（写し方を決めてから足す）`);
    if (!ENGINE.includes(hit[1]) && !queue.includes(hit[1])) queue.push(hit[1]);
    return `${f}${q}./${hit[1]}.js${q}`;
  });
  if (/^\s*import\s*\(|\bimport\s*\(/m.test(js)) die(`${from} に import() があります（辿れない）`);
  if (/^\s*import\s+['"]/m.test(js)) die(`${from} に from の無い import があります`);
  if (/require\(/.test(js)) die(`${from} に require が残りました`);
  files[`engine/${name}.js`] = banner(from) + js;
}
ENGINE.sort();
// §39：配置図の線の計算（src/components/hallMap/）＝engine/hallMap/<名前>.js。部品の一覧には 'hallMap/<名前>' で載せる
const hallMapDir = new Set(listApp('src/components/hallMap').filter((f) => /^[A-Za-z0-9_]+\.ts$/.test(f)).map((f) => f.slice(0, -3)));
const HALLMAP = [];
const hq = [...HALLMAP_ROOTS];
while (hq.length) {
  const name = hq.shift();
  if (HALLMAP.includes(name)) continue;
  if (!hallMapDir.has(name)) die(`アプリの ${COMMIT.slice(0, 7)} の src/components/hallMap/ に ${name}.ts がありません`);
  HALLMAP.push(name);
  const from = `src/components/hallMap/${name}.ts`;
  let js = strip(readApp(from), from);
  js = js.replace(/(\bfrom\s+)(['"])([^'"]+)\2/g, (m, f, q, spec) => {
    const hit = spec.match(/^\.\/([A-Za-z0-9_]+)$/);
    if (!hit) die(`${from} がアプリの src/components/hallMap/ の外（${spec}）を読んでいます（写し方を決めてから足す）`);
    if (!HALLMAP.includes(hit[1]) && !hq.includes(hit[1])) hq.push(hit[1]);
    return `${f}${q}./${hit[1]}.js${q}`;
  });
  if (/\bimport\s*\(/m.test(js)) die(`${from} に import() があります（辿れない）`);
  if (/^\s*import\s+['"]/m.test(js)) die(`${from} に from の無い import があります`);
  if (/require\(/.test(js)) die(`${from} に require が残りました`);
  files[`engine/hallMap/${name}.js`] = banner(from) + js;
}
for (const n of HALLMAP.sort()) ENGINE.push('hallMap/' + n);

// ── 2) 回（机ファイルがあり、通行止めのファイルもある回だけ＝アプリの availability と同じ） ──
const weightsTs = readApp(SRC.weights);
const weightsJs = strip(weightsTs, SRC.weights).replace(/^\s*import\s*\{\s*\}\s*from\s*['"][^'"]+['"];?\s*$/m, '');
if (/^\s*import\s/m.test(weightsJs)) die(SRC.weights + ' に import が残りました');
files['data/weights.js'] = banner(SRC.weights) + weightsJs;
const W = await import('data:text/javascript;base64,' + Buffer.from(weightsJs).toString('base64'));
if (!W.ROUTE_WEIGHTS) die(SRC.weights + ' に ROUTE_WEIGHTS がありません');

const hallCols = readApp(SRC.hallCols).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const schedule = readApp(SRC.schedule);
function wallColFor(ev) {
  const body = hallCols.match(/export function getWallColForEvent\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
  if (!body) die('hallCols.ts に getWallColForEvent がありません');
  const hit = body[1].match(new RegExp(`if \\(eventId === '${ev}'\\) return ([A-Za-z0-9_]+);`));
  const def = body[1].match(/\n\s*return ([A-Za-z0-9_]+);\s*$/);
  const name = hit ? hit[1] : def ? def[1] : die('getWallColForEvent の形が変わりました');
  return constObj(name, 0);
}
function constObj(name, depth) {
  if (depth > 4) die('壁の列の表の参照が深すぎます: ' + name);
  const m = hallCols.match(new RegExp(`export const ${name}: Record<string, string> = (\\{[^}]*\\});`));
  if (!m) die(`hallCols.ts の ${name} が「Record<string, string> = { … };」の形ではありません`);
  const t = m[1].slice(1, -1).trim();
  const sp = t.match(/^\.\.\.([A-Za-z0-9_]+)$/);
  if (sp) return constObj(sp[1], depth + 1);
  const out = {};
  const rest = t.replace(/'([^'\\]+)'\s*:\s*'([^'\\]*)'/g, (x, k, v) => { out[k] = v; return ''; });
  if (rest.replace(/[\s,]/g, '') !== '') die(`hallCols.ts の ${name} に読めない書き方があります: ${rest.trim().slice(0, 60)}`);
  return out;
}
function datesFor(ev) {
  const m = schedule.match(new RegExp(`^\\s*${ev}:\\s*\\[([^\\]]*)\\]`, 'm'));
  if (!m) die(`eventSchedule.generated.ts に ${ev} の開催日がありません`);
  const d = [...m[1].matchAll(/'(\d{4}-\d{2}-\d{2})'/g)].map((x) => x[1]);
  if (!d.length) die(`${ev} の開催日が読めません`);
  return d;
}
function eventName(ev) {
  if (/^C\d{2,4}$/.test(ev)) return { type: 'コミックマーケット', label: ev };
  return die(`${ev} の表示名の決め方がありません（gen-tour-engine.mjs の eventName に足す）`);
}

const deskFiles = listApp(SRC.desksDir).filter((f) => /^[A-Za-z0-9]+\.json$/.test(f)).sort();
const events = [];
for (const f of deskFiles) {
  const ev = f.replace(/\.json$/, '');
  const from = `${SRC.desksDir}/${f}`;
  const raw = readApp(from);
  const D = JSON.parse(raw);
  if (D?.meta?.event !== ev) die(`${from} の meta.event が ${D?.meta?.event} です（回が違う机は使わない）`);
  const wt = W.ROUTE_WEIGHTS[ev];
  if (!wt || !wt.default) { console.log(`・${ev} は通行止めのファイルが無いので写さない（アプリでもルートを出さない）`); continue; }
  const dates = datesFor(ev);
  const days = D.meta.days;
  if (!Array.isArray(days) || days.some((d) => !(d >= 1 && d <= dates.length))) die(`${ev} の机の日（${days}）が開催日（${dates.length} 日）と合いません`);
  files[`data/desks-${ev}.js`] = banner(from) + 'export default ' + JSON.stringify(D) + ';\n';
  const wallCol = wallColFor(ev);
  events.push({ id: ev, ...eventName(ev), dates, days, halls: Object.keys(D.desks), wallCol, deskSha1: D.meta.sha1 });
}
if (!events.length) die('写せる回がありません');

// ── 3) 会場の形（生成物をそのまま） ─────────────────────────────────────────
const venueRaw = readApp(SRC.venue);
const venue = JSON.parse(venueRaw);
if (!venue?.meta?.sha1) die(SRC.venue + ' に meta.sha1 がありません（生成物ではない？）');
files['data/venue.js'] = banner(SRC.venue) + 'export default ' + JSON.stringify(venue) + ';\n';

// ── 4) 入口（ページはここだけを読む） ───────────────────────────────────────
// ── §27（C-11・C-9）：アプリの文言（src/i18n/map.json）を写す＝ルート・道案内・選ぶ部品の見出し。
//   日本語に無い文言は作らない。訳の無い言語は値を入れない（ページは日本語に戻す）。
const I18N_PICK = /^(route_|hg_|pick_sec_)/;
const I18N_EXTRA = ['map_reset'];
const LANGS = ['ja', 'en', 'zh', 'zh-Hant', 'ko', 'fr'];
const mapJson = JSON.parse(readApp('src/i18n/map.json'));
const STRINGS = {};
for (const k of Object.keys(mapJson).sort()) {
  if (!I18N_PICK.test(k) && !I18N_EXTRA.includes(k)) continue;
  const v = mapJson[k];
  if (!v || typeof v.ja !== 'string') continue;
  STRINGS[k] = Object.fromEntries(LANGS.filter((l) => typeof v[l] === 'string' && v[l] !== '').map((l) => [l, v[l]]));
}
files['strings.js'] = `// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。アプリ src/i18n/map.json の写し（route_・hg_・pick_sec_・map_reset）。
export const LANGS = ${JSON.stringify(LANGS)};
export const STRINGS = ${JSON.stringify(STRINGS, null, 1)};
`;

files['index.js'] = `// 自動生成（scripts/gen-tour-engine.mjs）— 手で直さない。ページ（tour.js）はここだけを読む。
import { withDesks, deskFor } from './engine/desks.js';
import { prepare, estimateTime, QUEUE_MIN, WALK_SPEED_FAST, WALK_SPEED_SLOW } from './engine/plan.js';
import { pickWeights, pickDefaultWeights } from './engine/weights.js';
import { ROUTE_WEIGHTS } from './data/weights.js';
import VENUE from './data/venue.js';

/** 巡回ルートを出せる回（机ファイルと通行止めのファイルがある回＝アプリと同じ）。wallCol＝アプリの getWallColForEvent。 */
export const EVENTS = ${JSON.stringify(events, null, 2)};

const nets = {};
/** その回の通路網（会場の形＋その回の机）＝アプリの routeNetworkFor と同じ。別の回の机は使わない。 */
export async function networkFor(ev) {
  if (!EVENTS.some((e) => e.id === ev)) return null;
  if (!nets[ev]) {
    const m = await import('./data/desks-' + ev + '.js');
    if (!m.default || !m.default.meta || m.default.meta.event !== ev) return null;
    nets[ev] = withDesks(VENUE, m.default);
  }
  return nets[ev];
}
/** その回・その日の通行止めと重み＝アプリの routeWeightsFor と同じ（日のファイルが無ければ default）。 */
export function weightsFor(ev, day) { return pickWeights(ROUTE_WEIGHTS, ev, day); }
/** ホール間の道案内の重み＝アプリの routeDefaultWeightsFor と同じ（日を問わない default だけ）。 */
export function defaultWeightsFor(ev) { return pickDefaultWeights(ROUTE_WEIGHTS, ev); }

export { deskFor, prepare, estimateTime, QUEUE_MIN, WALK_SPEED_FAST, WALK_SPEED_SLOW, VENUE };
/** アプリのルート案内の会場の地図と線（紙の 1 枚目・塊の図）＝アプリと同じ部品をそのまま渡す。 */
export { withDesks, pickWeights };
export * as Plan from './engine/plan.js';
export * as Router from './engine/router.js';
export * as Carry from './engine/routeCarry.js';
export * as Band from './engine/roadBand.js';
export * as Atrium from './engine/atriumOutline.js';
export * as Arrows from './engine/routeArrows.js';
export * as Proj from './engine/hallProjection.js';
export * as Floor from './engine/floorTags.js';
export * as Early from './engine/westSouthEarly.js';
export * as Guide from './engine/hallGuide.js';
/** §39（アプリ 1.0.34）：西の迂回スイッチ・4F の形（ホール間の道案内）・往復する線のずらし（塊の配置図）。 */
export * as Detour from './engine/westDetour.js';
export * as Shapes from './engine/floorShapes.js';
export * as Retrace from './engine/hallMap/routeRetraceOffset.js';
export { STRINGS, LANGS } from './strings.js';
`;

// ── 5) どの元から写したか ───────────────────────────────────────────────────
const head = COMMIT, headDate = git(['log', '-1', '--format=%cI', COMMIT]).trim();
/* 写した時のブランチ（REF がブランチ名ならその名前・HEAD なら今のブランチ。--check では比べない＝印） */
let branch = process.env.TOREHAN_APP_BRANCH || REF;
try { if (!process.env.TOREHAN_APP_BRANCH && REF === 'HEAD') branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(); } catch { branch = '(不明)'; }
const srcSorted = Object.fromEntries(Object.keys(sources).sort().map((k) => [k, sources[k]]));
const record = {
  what: 'Web 版「巡回ルート」の計算部品の写し。手で直さない＝scripts/gen-tour-engine.mjs の生成物',
  engine: ENGINE,
  venue_sha1: venue.meta.sha1,
  desks_sha1: Object.fromEntries(events.map((e) => [e.id, e.deskSha1])),
  sources: srcSorted,
};
// アプリのコミットは「写した時」の印＝--check では比べない（元ファイルの sha1 で比べる）
const sourceJson = (h, d) => JSON.stringify({ ...record, app_branch: branch, app_commit: h, app_commit_date: d }, null, 2) + '\n';

// ── 書く／比べる ───────────────────────────────────────────────────────────
function listOut(dir, base = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listOut(path.join(dir, e.name), base + e.name + '/') : [base + e.name]);
}
const want = Object.keys(files).concat('SOURCE.json').sort();
if (CHECK) {
  const have = listOut(OUT).sort();
  const bad = [];
  for (const f of want) if (!have.includes(f)) bad.push('無い: ' + f);
  for (const f of have) if (!want.includes(f)) bad.push('余分: ' + f);
  for (const [f, c] of Object.entries(files)) {
    const p = path.join(OUT, f);
    if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') !== c) bad.push('元と違う: ' + f);
  }
  const sp = path.join(OUT, 'SOURCE.json');
  if (fs.existsSync(sp)) {
    const s = JSON.parse(fs.readFileSync(sp, 'utf8'));
    if (JSON.stringify(s.sources) !== JSON.stringify(srcSorted)) bad.push('SOURCE.json の元の sha1 が今のアプリと違う');
    if (s.venue_sha1 !== venue.meta.sha1) bad.push('SOURCE.json の会場の sha1 が今のアプリと違う');
    if (JSON.stringify(s.engine) !== JSON.stringify(ENGINE)) bad.push('SOURCE.json の計算部品の一覧が今のアプリと違う');
    if (s.app_commit !== head) console.log(`・写した時のアプリは ${String(s.app_commit).slice(0, 7)}、今は ${head.slice(0, 7)}（元ファイルが同じなら問題なし）`);
  }
  if (bad.length) { console.error(`✖ 写しが元（アプリ ${branch} ${head.slice(0, 7)}）と合いません（node scripts/gen-tour-engine.mjs で写し直す）`); for (const b of bad) console.error('  ' + b); process.exit(1); }
  console.log(`✓ 写しは元と同じ（${want.length} ファイル・回 ${events.map((e) => e.id).join('／')}・アプリ ${branch} ${head.slice(0, 7)}・会場 sha1 ${venue.meta.sha1.slice(0, 12)}）`);
} else {
  files['SOURCE.json'] = sourceJson(head, headDate);
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of listOut(OUT)) if (!want.includes(f)) fs.rmSync(path.join(OUT, f));
  for (const [f, c] of Object.entries(files)) {
    const p = path.join(OUT, f);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, c);
    fs.renameSync(tmp, p);
  }
  console.log(`✓ 写しました（${want.length} ファイル → ${rel(path.relative(ROOT, OUT))}・回 ${events.map((e) => e.id).join('／')}・アプリ ${branch} ${head.slice(0, 7)}・部品 ${ENGINE.join('／')}・会場 sha1 ${venue.meta.sha1.slice(0, 12)}）`);
}
