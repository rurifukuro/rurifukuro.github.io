#!/usr/bin/env node
/**
 * test-tour-engine.mjs — Web 版「巡回ルート」の計算部品の写し（public/torehan/route/tour-engine/）の検査
 *
 *  ① 写しだけで動く：回の一覧（EVENTS）が揃っている／その回の通路網で長さの表が作れる（アプリが無くても走る）
 *  ② 写しは元と同じ：gen-tour-engine.mjs --check が通る（アプリの写した版から作り直して 1 バイトも違わない）
 *  ③ 同じ答え：アプリの「写した版」の TypeScript（git show で取り出す）と、写しの JS が、
 *     決まった乱数の 30 組（C108／C109・日ごと）で同じ長さの表 M・同じ置けなかった机・同じ時間の目安を出す
 *  ④ 壁の列：EVENTS の wallCol がアプリの getWallColForEvent と同じ（アプリの hallCols.ts が写した版と同じ時だけ）
 *  ②〜④はアプリ（TOREHAN_APP_DIR）がある時だけ。無ければ skip と出す。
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

test('② 写しは元と同じ（gen-tour-engine.mjs --check）', { skip: !APP && 'TOREHAN_APP_DIR が無い' }, () => {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/gen-tour-engine.mjs'), '--check'], { encoding: 'utf8', env: { ...process.env, TOREHAN_APP_REF: SOURCE.app_commit }, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(out, /写しは元と同じ/);
});

/** アプリの「写した版」の TS を一時フォルダへ取り出す（作業ツリーの書きかけは使わない）。 */
function checkoutApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-engine-app-'));
  for (const p of Object.keys(SOURCE.sources)) {
    const b = execFileSync('git', ['-C', APP, 'show', `${SOURCE.app_commit}:${p}`], { maxBuffer: 1 << 28 });
    assert.equal(createHash('sha1').update(b).digest('hex'), SOURCE.sources[p], `${p} の sha1 が SOURCE.json と違う`);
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
const hallColsSame = APP && fs.existsSync(path.join(APP, HALLCOLS))
  && createHash('sha1').update(fs.readFileSync(path.join(APP, HALLCOLS))).digest('hex') === SOURCE.sources[HALLCOLS];
test('④ 壁の列はアプリの getWallColForEvent と同じ', { skip: !APP ? 'TOREHAN_APP_DIR が無い' : !hallColsSame && 'アプリの hallCols.ts が写した版から変わっている（写し直してから）' }, async () => {
  const { getWallColForEvent } = await import(pathToFileURL(path.join(APP, HALLCOLS)).href);
  for (const ev of E.EVENTS) assert.deepEqual(ev.wallCol, { ...getWallColForEvent(ev.id) }, `${ev.id} の壁の列が違う`);
});
