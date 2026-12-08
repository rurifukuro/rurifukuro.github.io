#!/usr/bin/env node
/**
 * gen-route-data.mjs — Web 版の「地図ルート」と「巡回ルート」が読むアプリのデータを、1 つの入口で写す（とれはんっ！10 の 12-07 の指示・Claude 案 1）
 *
 *  何をするか
 *   1) 地図（public/torehan/route/maps/）＝アプリの scripts/gen-route-map-data.cjs を、アプリの**コミット済みの版**の中身で動かして書き出す。
 *      アプリの作業ツリー（書きかけ）は読まない。アプリのファイルは 1 つも書き換えない（取り出し先は一時フォルダ）。
 *   2) 巡回ルートの計算部品（public/torehan/route/tour-engine/）＝scripts/gen-tour-engine.mjs を同じ版で流す。
 *   3) どの版から写したか（ブランチ・コミット・地図ファイルごとの sha1）を public/torehan/route/SOURCE.json に残す。
 *  🔴 Web 版だけの別の地図を持たない。写した先を手で直さない。直す時はアプリ側を直してから、これを流し直す。
 *
 *  使い方
 *   node scripts/gen-route-data.mjs                 … 写す（public/torehan/route の maps・tour-engine・SOURCE.json を置き換える）
 *   node scripts/gen-route-data.mjs --out=<フォルダ>  … 写す先を変える（同じ形で <フォルダ>/maps・tour-engine・SOURCE.json）
 *   node scripts/gen-route-data.mjs --check         … 一時フォルダへ作り直して、public の写しとバイト単位で比べる（違えば終了コード 1）
 *   node scripts/gen-route-data.mjs --check --against=<フォルダ>  … public の代わりに <フォルダ> と比べる（検査の自己試験用）
 *   アプリの場所: TOREHAN_APP_DIR（無ければ C:/wt_m15）／版: TOREHAN_APP_REF（無ければ HEAD）
 *   ブランチの印: TOREHAN_APP_BRANCH（REF にコミットを渡した時に、SOURCE.json へ残すブランチ名）
 *   ※ アプリの生成器は tsc を使う＝アプリの node_modules を読む（一時フォルダからジャンクションで指すだけ・書かない）。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const AGAINST = process.argv.find((a) => a.startsWith('--against='));
/* 比べる先（既定は public）。--against は検査の自己試験用（一時フォルダへ写した物と比べて緑になるか） */
const PUB = AGAINST ? path.resolve(AGAINST.slice(10)) : path.join(ROOT, 'public', 'torehan', 'route');
const CHECK = process.argv.includes('--check');
const OUT_ARG = process.argv.find((a) => a.startsWith('--out='));
const APP = process.env.TOREHAN_APP_DIR || 'C:/wt_m15';
const REF = process.env.TOREHAN_APP_REF || 'HEAD';
const MAP_GEN = 'scripts/gen-route-map-data.cjs';

const die = (m) => { console.error('✖ ' + m); process.exit(2); };
const sha1 = (b) => createHash('sha1').update(b).digest('hex');
const git = (args, opt = {}) => execFileSync('git', ['-C', APP, ...args], { maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'], ...opt });

let COMMIT;
try { COMMIT = git(['rev-parse', '--verify', REF + '^{commit}']).toString().trim(); }
catch { die(`アプリの ${REF} が読めません（TOREHAN_APP_DIR・TOREHAN_APP_REF を確かめる）`); }
let BRANCH = process.env.TOREHAN_APP_BRANCH || REF;
try { if (!process.env.TOREHAN_APP_BRANCH && REF === 'HEAD') BRANCH = git(['rev-parse', '--abbrev-ref', 'HEAD']).toString().trim(); } catch { BRANCH = '(不明)'; }
const COMMIT_DATE = git(['log', '-1', '--format=%cI', COMMIT]).toString().trim();
if (!fs.existsSync(path.join(APP, 'node_modules', 'typescript', 'bin', 'tsc'))) die(`アプリの node_modules に typescript がありません（${APP}）`);

/** アプリのコミット済みの版から、地図の生成器が要るファイル（src の .ts/.tsx/.js/.json と生成器）を一時フォルダへ取り出す。 */
function extractApp(dest) {
  const ls = git(['ls-tree', '-r', '-z', COMMIT, '--', 'src', MAP_GEN]).toString('utf8').split('\0').filter(Boolean)
    .map((l) => { const [meta, p] = l.split('\t'); const [, type, sha] = meta.split(' '); return { type, sha, p }; })
    .filter((o) => o.type === 'blob' && (o.p === MAP_GEN || /\.(ts|tsx|js|cjs|mjs|json)$/.test(o.p)));
  if (!ls.some((o) => o.p === MAP_GEN)) die(`アプリの ${COMMIT.slice(0, 7)} に ${MAP_GEN} がありません`);
  const out = git(['cat-file', '--batch'], { input: ls.map((o) => o.sha).join('\n') + '\n' });
  let i = 0;
  for (const o of ls) {
    const nl = out.indexOf(10, i);
    const head = out.subarray(i, nl).toString().split(' ');
    if (head[0] !== o.sha || head[1] !== 'blob') die(`git cat-file の答えが合いません（${o.p}）`);
    const size = Number(head[2]);
    const f = path.join(dest, o.p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, out.subarray(nl + 1, nl + 1 + size));
    i = nl + 1 + size + 1;
  }
  fs.symlinkSync(path.join(APP, 'node_modules'), path.join(dest, 'node_modules'), 'junction');
  return { files: ls.length, genSha1: sha1(fs.readFileSync(path.join(dest, MAP_GEN))) };
}

/** C-8: アプリの地図の生成器は、訳を持つ回（labelKey）の回名を空で書き出す。同じ版のアプリの日本語の訳を入れる（地図の中身は触らない）。 */
function fillEventLabels(work, mapsTmp) {
  const f = path.join(mapsTmp, 'index.json');
  const idx = JSON.parse(fs.readFileSync(f, 'utf8'));
  const empty = idx.events.filter((e) => !e.label);
  if (!empty.length) return;
  const types = fs.readFileSync(path.join(work, 'src', 'types', 'index.ts'), 'utf8');
  const strings = JSON.parse(fs.readFileSync(path.join(work, 'src', 'i18n', 'strings.json'), 'utf8'));
  for (const e of empty) {
    const m = types.match(new RegExp("id: '" + e.id + "',[^}\n]*labelKey: '([^']+)'"));
    const ja = m && strings[m[1]] && strings[m[1]].ja;
    if (!ja) die(`回名が引けません: ${e.id}`);
    e.label = ja;
  }
  fs.writeFileSync(f, JSON.stringify(idx));
}

const listFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort() : []);

/** <to>/maps・<to>/tour-engine・<to>/SOURCE.json を作る。 */
function build(to) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'route-data-app-'));
  const mapsTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'route-data-maps-'));
  try {
    const ex = extractApp(work);
    try {
      execFileSync(process.execPath, [path.join(work, MAP_GEN), mapsTmp], { cwd: work, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { die('アプリの地図の生成器が止まりました: ' + String(e.stderr || e.message).slice(0, 400)); }
    const made = listFiles(mapsTmp);
    if (!made.includes('index.json')) die('地図の生成器が index.json を書きませんでした');
    fillEventLabels(work, mapsTmp);
    const mapsDir = path.join(to, 'maps');
    fs.mkdirSync(mapsDir, { recursive: true });
    for (const f of listFiles(mapsDir)) if (f.endsWith('.json') && !made.includes(f)) fs.rmSync(path.join(mapsDir, f));
    const maps = {};
    for (const f of made) {
      const b = fs.readFileSync(path.join(mapsTmp, f));
      maps[f] = sha1(b);
      const tmp = path.join(mapsDir, f + '.tmp');
      fs.writeFileSync(tmp, b);
      fs.renameSync(tmp, path.join(mapsDir, f));
    }
    const te = execFileSync(process.execPath, [path.join(HERE, 'gen-tour-engine.mjs'), '--out=' + path.join(to, 'tour-engine')], {
      encoding: 'utf8', env: { ...process.env, TOREHAN_APP_DIR: APP, TOREHAN_APP_REF: COMMIT, TOREHAN_APP_BRANCH: BRANCH }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const idx = JSON.parse(fs.readFileSync(path.join(mapsDir, 'index.json'), 'utf8'));
    const record = {
      what: 'Web 版の地図ルート（maps）と巡回ルート（tour-engine）が読むアプリのデータの写し。手で直さない＝scripts/gen-route-data.mjs の生成物',
      app_branch: BRANCH,
      app_commit: COMMIT,
      app_commit_date: COMMIT_DATE,
      map_generator: { path: MAP_GEN, sha1: ex.genSha1 },
      map_events: idx.events.map((e) => e.id),
      maps,
      tour_engine: 'tour-engine/SOURCE.json',
    };
    fs.writeFileSync(path.join(to, 'SOURCE.json'), JSON.stringify(record, null, 2) + '\n');
    return { record, te: te.trim() };
  } finally {
    fs.rmSync(path.join(work, 'node_modules'), { force: true, recursive: false });
    fs.rmSync(work, { recursive: true, force: true });
    fs.rmSync(mapsTmp, { recursive: true, force: true });
  }
}

const DATE_BAD = 'SOURCE.json に写した版の日付（app_commit_date）が無い＝紙の出どころを書けない';
/** SOURCE.json の中身で赤になる物（--check の本番の判定と自己試験が同じ物を通る） */
function recordBad(s, record) {
  const out = [];
  if (JSON.stringify(s.maps) !== JSON.stringify(record.maps)) out.push('SOURCE.json の地図の sha1 が今のアプリと違う');
  if (!s.map_generator || s.map_generator.sha1 !== record.map_generator.sha1) out.push('SOURCE.json の地図の生成器の sha1 が今のアプリと違う');
  /* 2026-12-09（B-7）：紙の下の「出どころ」は SOURCE.json の app_commit_date の日付を「アプリの YYYY-MM-DD の版の写し」と刷る。
     日付が無い・形が違うと紙は「アプリと同じ」と言えない＝赤（刷った表記は check:route-sheet の ⑨ が数える） */
  if (!/^\d{4}-\d{2}-\d{2}T/.test(String(s.app_commit_date || ''))) out.push(DATE_BAD);
  return out;
}

if (CHECK) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'route-data-check-'));
  try {
    const { record } = build(tmp);
    const bad = [];
    const want = listFiles(path.join(tmp, 'maps')), have = listFiles(path.join(PUB, 'maps')).filter((f) => f.endsWith('.json'));
    for (const f of want) {
      if (!have.includes(f)) { bad.push('地図が無い: maps/' + f); continue; }
      if (!fs.readFileSync(path.join(tmp, 'maps', f)).equals(fs.readFileSync(path.join(PUB, 'maps', f)))) bad.push('地図が元と違う: maps/' + f);
    }
    for (const f of have) if (!want.includes(f)) bad.push('地図が余分: maps/' + f);
    /* 巡回ルートの部品は gen-tour-engine.mjs --check で比べる（同じ版） */
    try {
      execFileSync(process.execPath, [path.join(HERE, 'gen-tour-engine.mjs'), '--check', '--out=' + path.join(PUB, 'tour-engine')], {
        encoding: 'utf8', env: { ...process.env, TOREHAN_APP_DIR: APP, TOREHAN_APP_REF: COMMIT, TOREHAN_APP_BRANCH: BRANCH }, stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) { for (const l of String(e.stderr || '').split('\n').filter((x) => /^\s+\S/.test(x))) bad.push('巡回ルート:' + l.trim()); if (!bad.some((b) => b.startsWith('巡回ルート'))) bad.push('巡回ルート: gen-tour-engine.mjs --check が赤'); }
    /* 出どころの記録（ブランチ・コミットは印＝比べない。地図の中身と生成器の sha1 を比べる） */
    const sp = path.join(PUB, 'SOURCE.json');
    if (!fs.existsSync(sp)) bad.push('出どころの記録が無い: SOURCE.json');
    else {
      const s = JSON.parse(fs.readFileSync(sp, 'utf8'));
      bad.push(...recordBad(s, record));
    }
    /* 日付の形の自己試験：壊した日付の記録で赤が出ること・正しい形では出ないこと */
    const BROKEN = [undefined, '', '2026-12-08', '2026/12/08T15:19:35+09:00', '12-08T15:19', '昨日'];
    for (const v of BROKEN) {
      if (!recordBad({ ...record, app_commit_date: v }, record).includes(DATE_BAD)) bad.push(`自己試験：日付の形の赤が出ません（${String(v)}）＝この検査が壊れています`);
    }
    if (recordBad({ ...record, app_commit_date: '2026-12-08T15:19:35+09:00' }, record).length) bad.push('自己試験：正しい記録が赤になりました＝この検査が壊れています');
    if (bad.length) {
      console.error(`✖ Web 版の地図・巡回ルートの写しが、アプリ ${BRANCH} ${COMMIT.slice(0, 7)} と合いません（${bad.length} 件・node scripts/gen-route-data.mjs で写し直す）`);
      for (const b of bad.slice(0, 40)) console.error('  ' + b);
      if (bad.length > 40) console.error(`  ほか ${bad.length - 40} 件`);
      process.exit(1);
    }
    console.log(`✓ 写しはアプリ ${BRANCH} ${COMMIT.slice(0, 7)} と同じ（地図 ${want.length} ファイル・回 ${record.map_events.join('／')}・巡回ルートの部品も同じ・日付の形の自己試験 ${BROKEN.length} 通りとも赤）`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
} else {
  const to = OUT_ARG ? path.resolve(OUT_ARG.slice(6)) : PUB;
  const { record, te } = build(to);
  console.log(`✓ 地図 ${Object.keys(record.maps).length} ファイル（回 ${record.map_events.join('／')}）→ ${path.join(to, 'maps')}`);
  console.log(te);
  console.log(`✓ 出どころ：アプリ ${BRANCH} ${COMMIT.slice(0, 7)}（${COMMIT_DATE}）→ ${path.join(to, 'SOURCE.json')}`);
}
