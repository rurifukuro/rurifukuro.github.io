#!/usr/bin/env node
/**
 * gen-torehan-circle-list.mjs — Web 版の巡回ルート（6-F）用「イベント・日ごとの読み取り専用のサークル一覧ファイル」を作る
 *
 *  設計書 §8-B「サークル DB の読み方」✅ 2026-11-23（原文「静的な一覧ファイル」）：
 *   イベント・日ごとの読み取り専用の一覧（配置・サークル名・サークル主だけ）をポータルに静的に置き、
 *   ブラウザが丸ごと読んで端末の中で検索する。検索語・選んだサークルはサーバーへ送らない。
 *
 *  ■ 書き出す回＝アプリの門をそのまま使う（イベントの集合を Web へ写さない）
 *     アプリの src/types/index.ts を読み、eventType 'cm'（コミケだけ・§9 の 25）∧ isSelectableEvent の回だけ。
 *     壁の列もアプリの getWallColForEvent（src/utils/hallLayout/hallCols.ts）から写す（時間の目安の 壁 20 分／島 5 分）。
 *  ■ 書き出す値＝館・列・番号・a/b・サークル名・サークル主だけ。twitter_id・お品書き・登録者は読まない・書かない。
 *  ■ 元の行の読み方（--source）
 *     json      : --input <file>（[{event_id, day, location, hall, circle_name, illustrator_name}, …]）
 *     synthetic : --rows <件数>（大きさを測るための仮の行。名前は「見本」＋決まった種の乱数の文字＝実データではない）
 *     supabase  : registered_circles を anon の読み取り（GET）だけで引く。URL とキーは環境変数から読む
 *                 （--url-env / --key-env で変数の名前を渡す。値は表示しない）。node --env-file=<.env> で渡す。
 *                 🔴 本番は読み取り専用。書き込み・RPC は呼ばない。
 *  ■ 出力
 *     --measure（既定）: 件数と大きさ（そのまま・gzip）だけを表示し、ファイルは書かない。
 *     --out <dir>       : <dir>/index.json と <dir>/<ev>-d<day>.json を書く。
 *     🔴 実データの出力はコミットしない（公開＝外へ出す操作＝許可制）。
 *
 *  使い方:
 *    node scripts/gen-torehan-circle-list.mjs --app "<とれはんっ！のフォルダ>" --source synthetic --rows 20000
 *    node --env-file=<.env> scripts/gen-torehan-circle-list.mjs --app "<…>" --source supabase --url-env <名前> --key-env <名前> --events C109
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register(pathToFileURL(path.join(import.meta.dirname, 'lib', 'ts-ext-hook.mjs')));

export const FORMAT_VERSION = 1;
/** 1 行の並び（ファイルの cols にも書く）。 */
export const COLS = ['hall', 'col', 'n', 'suffix', 'circle_name', 'illustrator_name'];
const MAX_NAME_CHARS = 120;

/** アプリの parseLocation（src/utils/hallLayout/parseLocation.ts）と同じ読み方。大文字・小文字はそのまま（A と a は別の列）。 */
export function parseLocation(loc) {
  if (!loc) return null;
  const s = String(loc).trim();
  const m = s.match(/^([A-Za-zぁ-んァ-ンア-ン]+)[-\s]?0*(\d+)(ab|a|b)?/u);
  if (m) return { col: m[1], spot: parseInt(m[2], 10), suffix: m[3] ?? '' };
  const m2 = s.match(/^(\d+)-0*(\d+)(ab|a|b)?/u);
  if (m2) return { col: m2[1], spot: parseInt(m2[2], 10), suffix: m2[3] ?? '' };
  return null;
}

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_CHARS);

/**
 * 元の行 → 回・日ごとの一覧。
 * @param rows    [{event_id, day, location, hall, circle_name, illustrator_name}]
 * @param events  書き出してよい回（大文字の id）
 * @param wallOf  (eventId) → { 館: 壁の列 }
 * @returns { files: Map<'C109|1', {ev, day, rows, wall}>, skipped: {event, day, location, hall, name, duplicate} }
 */
export function buildLists(rows, events, wallOf) {
  const allow = new Set(events);
  const files = new Map();
  const skipped = { event: 0, day: 0, location: 0, hall: 0, name: 0, duplicate: 0 };
  const seen = new Set();
  for (const r of rows) {
    const ev = String(r.event_id ?? '');
    if (!allow.has(ev)) { skipped.event++; continue; }
    const day = Number(r.day);
    if (!Number.isInteger(day) || day < 1 || day > 9) { skipped.day++; continue; }
    const p = parseLocation(r.location);
    if (!p) { skipped.location++; continue; }
    const hall = clean(r.hall);
    if (!hall) { skipped.hall++; continue; }
    const name = clean(r.circle_name);
    if (!name) { skipped.name++; continue; }
    const owner = clean(r.illustrator_name);
    const key = `${ev}|${day}`;
    const dedup = `${key}|${hall}|${p.col}|${p.spot}|${p.suffix}|${name}|${owner}`;
    if (seen.has(dedup)) { skipped.duplicate++; continue; }
    seen.add(dedup);
    if (!files.has(key)) files.set(key, { ev, day, rows: [], wall: wallOf(ev) });
    files.get(key).rows.push([hall, p.col, p.spot, p.suffix, name, owner]);
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  for (const f of files.values()) {
    f.rows.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]) || a[2] - b[2] || cmp(a[3], b[3]) || cmp(a[4], b[4]) || cmp(a[5], b[5]));
  }
  return { files, skipped };
}

/** 1 ファイルの中身（JSON 文字列）。生成日時は入れない＝同じ元なら同じバイト列。 */
export function fileJson(f) {
  const halls = [...new Set(f.rows.map((r) => r[0]))].sort();
  const wall = {};
  for (const h of halls) if (f.wall && f.wall[h]) wall[h] = f.wall[h];
  return JSON.stringify({ v: FORMAT_VERSION, ev: f.ev, day: f.day, cols: COLS, wall, rows: f.rows });
}

export const fileName = (f) => `${f.ev.toLowerCase()}-d${f.day}.json`;

/** 大きさを測る（そのまま・gzip）。 */
export function measure(json) {
  const buf = Buffer.from(json, 'utf8');
  return { bytes: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length, sha1: crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12) };
}

/** 大きさを測るための仮の行（実データではない・決まった種＝毎回同じ）。館・列は C109 の東・西・南に近い形だけ。 */
export function syntheticRows(n, ev, day) {
  const halls = [['東1', 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロ'], ['西1', 'あいうえおかきくけこさしすせそたちつてとなにぬねの'], ['南1', 'abcdefghijklmnopqrst']];
  // 名前は決まった種の乱数で 3〜10 文字のかな・漢字・英字を混ぜる＝規則的な名前より gzip が縮まない（悲観側の見積もり）
  let seed = 109;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  const POOL = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんアイウエオカキクケコサシスセソタチツテトナニヌネノ月星夜空海花猫犬鳥雪風光影黒白紅蒼abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const word = (a, b) => { let w = ''; const L = a + Math.floor(rnd() * (b - a + 1)); for (let k = 0; k < L; k++) w += POOL[Math.floor(rnd() * POOL.length)]; return w; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const [h, cols] = halls[i % halls.length];
    const col = [...cols][Math.floor(i / 3) % [...cols].length];
    out.push({ event_id: ev, day, location: `${col}-${String((i % 60) + 1).padStart(2, '0')}${i % 2 ? 'a' : 'b'}`, hall: h, circle_name: `見本${word(3, 10)}`, illustrator_name: `見本${word(2, 8)}` });
  }
  return out;
}

/** registered_circles を anon の GET で引く（読み取りだけ）。値は表示しない。 */
async function fetchSupabase(url, key, events) {
  const cols = 'event_id,day,location,hall,circle_name,illustrator_name';
  const out = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const q = `${url.replace(/\/$/, '')}/rest/v1/registered_circles?select=${cols}&event_id=in.(${events.map(encodeURIComponent).join(',')})&order=id.asc`;
    const res = await fetch(q, { method: 'GET', headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items' } });
    if (!res.ok && res.status !== 206) throw new Error(`registered_circles の読み取りに失敗しました（HTTP ${res.status}）`);
    const page = await res.json();
    out.push(...page);
    if (page.length < PAGE) break;
  }
  return out;
}

function argOf(argv, name, dflt) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : dflt;
}

async function main(argv) {
  const appDir = argOf(argv, '--app', process.env.TOREHAN_APP_DIR);
  if (!appDir) throw new Error('--app にとれはんっ！のフォルダを渡してください');
  const types = await import(pathToFileURL(path.join(appDir, 'src/types/index.ts')).href);
  const hallCols = await import(pathToFileURL(path.join(appDir, 'src/utils/hallLayout/hallCols.ts')).href);
  let events = types.EVENTS.filter((e) => e.eventType === 'cm' && types.isSelectableEvent(e)).map((e) => e.id);
  const only = argOf(argv, '--events');
  if (only) {
    const want = only.split(',').map((s) => s.trim().toUpperCase());
    const outside = want.filter((x) => !events.includes(x));
    if (outside.length) throw new Error(`選べるコミケの回ではありません: ${outside.join(',')}（選べる回: ${events.join(',')}）`);
    events = want;
  }
  const source = argOf(argv, '--source', 'json');
  let rows;
  if (source === 'json') rows = JSON.parse(fs.readFileSync(argOf(argv, '--input') ?? '', 'utf8'));
  else if (source === 'synthetic') rows = syntheticRows(Number(argOf(argv, '--rows', '20000')), events[events.length - 1], 1);
  else if (source === 'supabase') {
    const ue = argOf(argv, '--url-env'), ke = argOf(argv, '--key-env');
    if (!ue || !ke || !process.env[ue] || !process.env[ke]) throw new Error('--url-env / --key-env の環境変数が空です（値は表示しません）');
    rows = await fetchSupabase(process.env[ue], process.env[ke], events);
  } else throw new Error(`--source は json / synthetic / supabase のどれかです: ${source}`);

  const { files, skipped } = buildLists(rows, events, (ev) => hallCols.getWallColForEvent(ev));
  const outDir = argOf(argv, '--out');
  const index = { v: FORMAT_VERSION, files: [] };
  console.log(`書き出す回: ${events.join(', ')}（コミケ ∧ アプリの isSelectableEvent）／元の行 ${rows.length} 件`);
  console.log(`外した行: ${Object.entries(skipped).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  for (const f of [...files.values()].sort((a, b) => (a.ev + a.day < b.ev + b.day ? -1 : 1))) {
    const json = fileJson(f);
    const m = measure(json);
    index.files.push({ ev: f.ev, day: f.day, file: fileName(f), count: f.rows.length, sha1: m.sha1 });
    console.log(`  ${fileName(f)}  ${f.rows.length} 件  ${(m.bytes / 1024).toFixed(1)} KB（gzip ${(m.gzip / 1024).toFixed(1)} KB）`);
    if (outDir) { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, fileName(f)), json); }
  }
  if (outDir) { fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index)); console.log(`書いた先: ${outDir}`); }
  else console.log('（--measure: ファイルは書いていません。書く時は --out <dir>）');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
