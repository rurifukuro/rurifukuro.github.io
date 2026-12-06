#!/usr/bin/env node
/**
 * test-tour-engine.mjs — Web 版「巡回ルート」の計算部品の写し（public/torehan/route/tour-engine/）の検査
 *
 *  ① 写しだけで動く：回の一覧（EVENTS）が揃っている／その回の通路網で長さの表が作れる（アプリが無くても走る）
 *  ② 写しは元と同じ：gen-tour-engine.mjs --check が通る（アプリの写した版から作り直して 1 バイトも違わない）
 *  ③ 同じ答え：アプリの「写した版」の TypeScript（git show で取り出す）と、写しの JS が、
 *     決まった乱数の 30 組（C108／C109・日ごと）で同じ長さの表 M・同じ置けなかった机・同じ時間の目安を出す
 *  ④ 壁の列：EVENTS の wallCol がアプリの getWallColForEvent と同じ（アプリの hallCols.ts が写した版と同じ時だけ）
 *  ⑤ シャッター前：画面（tour.js）が使う TourCore.faceKind が、写しの机ファイルの種類 shutter をそのまま読み、
 *     回る時間の目安でシャッター前（40 分）として数えられる（アプリの buildStops と同じ見方。前は画面が shutter: false 固定だった）
 *  ②〜④はアプリ（TOREHAN_APP_DIR）がある時だけ。無ければ skip と出す。
 *  🔴 ②〜④は「今のアプリ」（TOREHAN_APP_REF・無ければ HEAD のコミット済みの版）と比べる。写した時の版（SOURCE.app_commit）とは比べない
 *     ＝アプリに直しがコミットされると赤になる（写し直しの合図）。前は写した時の版と比べていたので、アプリが進んでも緑のままだった。
 *
 *   node --test scripts/test-tour-engine.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'torehan', 'route', 'tour-engine');
const APP = process.env.TOREHAN_APP_DIR && fs.existsSync(path.join(process.env.TOREHAN_APP_DIR, 'src/utils/route/plan.ts')) ? process.env.TOREHAN_APP_DIR : null;
const SOURCE = JSON.parse(fs.readFileSync(path.join(OUT, 'SOURCE.json'), 'utf8'));
const APP_REF = process.env.TOREHAN_APP_REF || 'HEAD';
const APP_COMMIT = APP ? execFileSync('git', ['-C', APP, 'rev-parse', '--verify', APP_REF + '^{commit}'], { encoding: 'utf8' }).trim() : null;
const E = await import(pathToFileURL(path.join(OUT, 'index.js')).href);

// アプリの TS は拡張子なしで読み合う（./network）＝.ts を足して探す（アプリの check-route-engine.mjs と同じ）
registerHooks({
  resolve(spec, ctx, next) {
    if ((spec.startsWith('./') || spec.startsWith('../')) && ctx.parentURL?.startsWith('file:') && !/\.\w+$/.test(spec)) {
      const base = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
      for (const c of [base + '.ts', path.join(base, 'index.ts')]) if (fs.existsSync(c)) return next(pathToFileURL(c).href, ctx);
    }
    return next(spec, ctx);
  },
  // アプリは JSON を属性なしで読む（Metro）＝Node では type: json を足す
  load(url, ctx, next) {
    if (url.startsWith('file:') && url.endsWith('.json')) return next(url, { ...ctx, importAttributes: { ...ctx.importAttributes, type: 'json' } });
    return next(url, ctx);
  },
});

/** 決まった乱数（毎回同じ）。 */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
/** その回の机から k か所を選ぶ（日の館に限る・同じ机は選ばない）。wall はアプリと同じ「壁の列＝その列」。 */
function pickStops(net, ev, k, seed) {
  const r = rng(seed), all = [];
  for (const [hall, cols] of Object.entries(net.desks)) for (const [col, rows] of Object.entries(cols)) for (const q of rows) all.push({ hall, col, n: q[0] });
  const out = [], seen = new Set();
  while (out.length < k && seen.size < all.length) {
    const i = Math.floor(r() * all.length);
    if (seen.has(i)) continue;
    seen.add(i);
    const d = all[i];
    out.push({ id: 's' + out.length, hall: d.hall, col: d.col, n: d.n, star: false, wall: ev.wallCol[d.hall] === d.col, shutter: false });
  }
  // 地図に無い机も 1 つ混ぜる（置けなかった机の扱いも同じか）
  out.push({ id: 'nowhere', hall: Object.keys(net.desks)[0], col: 'ZZ', n: 999, star: false, wall: false, shutter: false });
  return out;
}
const runAll = (P) => { for (const f of P.rows) f(); return P; };
const plainM = (M) => M.map((row) => Array.from(row));

test('① 写しだけで動く：回の一覧と長さの表', async () => {
  assert.ok(E.EVENTS.length >= 1, '回が 1 つも無い');
  for (const ev of E.EVENTS) {
    assert.match(ev.id, /^C\d+$/);
    assert.equal(ev.dates.length >= ev.days.length, true, `${ev.id} の開催日と日が合わない`);
    assert.ok(ev.halls.length >= 1 && Object.keys(ev.wallCol).length >= 1, `${ev.id} の館か壁の列が無い`);
    const net = await E.networkFor(ev.id);
    assert.ok(net && net.desks, `${ev.id} の通路網が作れない`);
    for (const day of ev.days) {
      const W = E.weightsFor(ev.id, day);
      assert.ok(W && W.weights, `${ev.id} ${day} 日目の通行止めが無い`);
      const P = runAll(E.prepare(net, W.weights, pickStops(net, ev, 6, 7 + day), W.transit, { edition: ev.id }));
      assert.equal(P.stops.length + P.unplaced.length, 7);
      assert.ok(P.unplaced.some((s) => s.id === 'nowhere'), '地図に無い机が置けてしまった');
      for (let i = 0; i < P.stops.length; i++) for (let j = 0; j < P.stops.length; j++) {
        const m = P.M[i][j];
        assert.ok(i === j ? m === 0 : m > 0, `${ev.id} ${day} 日目 M[${i}][${j}]=${m}`);
      }
    }
  }
  assert.equal(await E.networkFor('C1'), null, '写していない回で通路網を返した');
});

test('② 写しは今のアプリと同じ（gen-tour-engine.mjs --check）', { skip: !APP && 'TOREHAN_APP_DIR が無い' }, () => {
  let out;
  try { out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/gen-tour-engine.mjs'), '--check'], { encoding: 'utf8', env: { ...process.env, TOREHAN_APP_REF: APP_COMMIT }, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { assert.fail(`写しがアプリ ${APP_COMMIT.slice(0, 7)} と違う（写し直す）:\n` + String(e.stderr || e.message)); }
  assert.match(out, /写しは元と同じ/);
});

/** 今のアプリ（APP_COMMIT＝コミット済みの版）の TS を一時フォルダへ取り出す（作業ツリーの書きかけは使わない）。
 *  元ファイルの sha1 が写した時（SOURCE.json）と違えば赤＝写しが古い。 */
function checkoutApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-engine-app-'));
  for (const p of Object.keys(SOURCE.sources)) {
    const b = execFileSync('git', ['-C', APP, 'show', `${APP_COMMIT}:${p}`], { maxBuffer: 1 << 28 });
    assert.equal(createHash('sha1').update(b).digest('hex'), SOURCE.sources[p], `${p} がアプリ ${APP_COMMIT.slice(0, 7)} と写した時（SOURCE.json）で違う＝写し直す`);
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), b);
  }
  return dir;
}

test('③ 同じ答え：アプリの TS と写しの JS（30 組）', { skip: !APP && 'TOREHAN_APP_DIR が無い' }, async () => {
  const dir = checkoutApp();
  try {
    const imp = (p) => import(pathToFileURL(path.join(dir, p)).href);
    const plan = await imp('src/utils/route/plan.ts');
    const desks = await imp('src/utils/route/desks.ts');
    const wts = await imp('src/utils/route/weights.ts');
    const RW = (await imp('src/data/routeWeights.generated.ts')).ROUTE_WEIGHTS;
    const venue = JSON.parse(fs.readFileSync(path.join(dir, 'src/data/routeNetwork.bigsight.json'), 'utf8'));
    let n = 0;
    for (const ev of E.EVENTS) {
      const deskFile = JSON.parse(fs.readFileSync(path.join(dir, `src/data/routeDesks/${ev.id}.json`), 'utf8'));
      const appNet = desks.withDesks(venue, deskFile);
      const webNet = await E.networkFor(ev.id);
      for (const day of ev.days) {
        const aW = wts.pickWeights(RW, ev.id, day), wW = E.weightsFor(ev.id, day);
        assert.deepEqual(wW.weights, aW.weights, `${ev.id} ${day} 日目の通行止めが違う`);
        for (let k = 0; k < 6; k++, n++) {
          const stops = pickStops(webNet, ev, 3 + k * 3, 1000 + n);
          const A = runAll(plan.prepare(appNet, aW.weights, stops, aW.transit, { edition: ev.id }));
          const B = runAll(E.prepare(webNet, wW.weights, stops, wW.transit, { edition: ev.id }));
          assert.deepEqual(B.stops.map((s) => s.id), A.stops.map((s) => s.id), `${ev.id} ${day} 日目 組 ${n}：置けた机が違う`);
          assert.deepEqual(B.unplaced.map((s) => s.id), A.unplaced.map((s) => s.id));
          assert.deepEqual(plainM(B.M), plainM(A.M), `${ev.id} ${day} 日目 組 ${n}：長さの表が違う`);
          const m = B.M[0][B.stops.length - 1] || 0;
          assert.deepEqual(E.estimateTime(m, B.stops), plan.estimateTime(m, A.stops));
        }
      }
    }
    assert.ok(n >= 30, `組が ${n} しかない`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

const HALLCOLS = 'src/utils/hallLayout/hallCols.ts';
/** 今のアプリ（APP_COMMIT）の src の .ts/.json を一時フォルダへ取り出す（hallCols.ts が読む物ごと）。
 *  前は作業ツリーの hallCols.ts を sha1 で比べていたが、Windows（core.autocrlf）では改行が CRLF になって必ず合わず、毎回 skip だった。 */
function checkoutSrc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-engine-src-'));
  const ls = execFileSync('git', ['-C', APP, 'ls-tree', '-r', '-z', APP_COMMIT, '--', 'src'], { maxBuffer: 1 << 28 }).toString('utf8').split('\0').filter(Boolean)
    .map((l) => { const [meta, p] = l.split('\t'); const [, type, sha] = meta.split(' '); return { type, sha, p }; })
    .filter((o) => o.type === 'blob' && /\.(ts|tsx|json)$/.test(o.p));
  const out = execFileSync('git', ['-C', APP, 'cat-file', '--batch'], { input: ls.map((o) => o.sha).join('\n') + '\n', maxBuffer: 1 << 30 });
  let i = 0;
  for (const o of ls) {
    const nl = out.indexOf(10, i);
    const size = Number(out.subarray(i, nl).toString().split(' ')[2]);
    fs.mkdirSync(path.dirname(path.join(dir, o.p)), { recursive: true });
    fs.writeFileSync(path.join(dir, o.p), out.subarray(nl + 1, nl + 1 + size));
    i = nl + 1 + size + 1;
  }
  return dir;
}
test('④ 壁の列は今のアプリの getWallColForEvent と同じ', { skip: !APP && 'TOREHAN_APP_DIR が無い' }, async () => {
  const dir = checkoutSrc();
  try {
    const { getWallColForEvent } = await import(pathToFileURL(path.join(dir, HALLCOLS)).href);
    for (const ev of E.EVENTS) assert.deepEqual(ev.wallCol, { ...getWallColForEvent(ev.id) }, `${ev.id} の壁の列が違う`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('⑤ シャッター前：机ファイルの種類 shutter を画面の faceKind が読み、時間の目安で数える', async () => {
  const vm = await import('node:vm');
  const TOUR_SRC = path.join(ROOT, 'public', 'torehan', 'route', 'tour-core.js');
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(TOUR_SRC, 'utf8'), box, { filename: TOUR_SRC });
  const TC = box.window.TourCore || box.TourCore;
  assert.ok(TC && typeof TC.faceKind === 'function', 'tour-core.js に faceKind が無い');
  let total = 0;
  for (const ev of E.EVENTS) {
    const net = await E.networkFor(ev.id);
    const sh = [];
    for (const [hall, cols] of Object.entries(net.face || {})) for (const [col, rows] of Object.entries(cols)) for (const q of rows) if (q[3] === 'shutter') sh.push({ hall, col, n: q[0] });
    for (const d of sh) assert.equal(TC.faceKind(net.face, d.hall, d.col, d.n), 'shutter', `${ev.id} ${d.hall} ${d.col}-${d.n}`);
    if (!sh.length) continue;
    total += sh.length;
    const stops = sh.slice(0, 3).map((d, i) => ({ id: 's' + i, ...d, star: false, wall: ev.wallCol[d.hall] === d.col, shutter: TC.faceKind(net.face, d.hall, d.col, d.n) === 'shutter' }));
    const t = E.estimateTime(100, stops);
    assert.equal(t.counts.shutter, stops.length, `${ev.id} のシャッター前が数えられていない`);
    assert.equal(t.queue >= stops.length * E.QUEUE_MIN.shutter - 10, true);
  }
  assert.ok(total > 0, '写しの机ファイルにシャッター前の机が 1 つも無い（検査が空回りしている）');
  // 机ファイルに無い所・館の無い所は ''（推測しない）
  assert.equal(TC.faceKind({}, '東1', 'ア', 1), '');
  assert.equal(TC.faceKind(null, '東1', 'ア', 1), '');
  assert.equal(TC.faceKind({ 東1: { ア: [[2, 0, 1, 'wall']] } }, '東1', 'ア', 1), '');
  assert.equal(TC.faceKind({ 東1: { ア: [[1, 0, 1, 'wall']] } }, '東1', 'ア', 1), 'wall');
});
