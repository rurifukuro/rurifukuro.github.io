#!/usr/bin/env node
/**
 * test-tour-core.mjs — Web 版の巡回ルート（6-F）の計算だけの単体テスト
 *   ・public/torehan/route/tour-core.js（回る順番・回る時間の目安・取込 URL v=2）
 *   （一覧ファイルの生成器 gen-torehan-circle-list.mjs は 2026-11-30 に scripts/旧版/ へ移した＝入力が手入力になり要らない。その分のテストも外した）
 *   TOREHAN_APP_DIR（とれはんっ！のフォルダ）がある時は、アプリの estimateTime・parseLocation・isSelectableEvent と
 *   同じ答えになるかも数える（無ければその 3 つは skip と表示する）。
 *
 *   node --test scripts/test-tour-core.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { register } from 'node:module';

// アプリの .ts を拡張子なしの import のまま読むための hook（もとは一覧の生成器が読み込み時に登録していた＝生成器を旧版へ移したのでテスト側で登録する）。
register(pathToFileURL(path.join(import.meta.dirname, 'lib', 'ts-ext-hook.mjs')));

// ブラウザと同じく「普通の script」として読む（package.json が type: module なので require は使えない）。
const TOUR_SRC = path.join(import.meta.dirname, '..', 'public', 'torehan', 'route', 'tour-core.js');
const sandbox = {};
vm.runInNewContext(fs.readFileSync(TOUR_SRC, 'utf8'), sandbox, { filename: TOUR_SRC });
// 別の realm の配列・オブジェクトは deepStrictEqual で「型が違う」になる＝結果をこちらの realm へ写して比べる。
const T = Object.fromEntries(Object.entries(sandbox.TourCore).map(([k, v]) => [k, typeof v === 'function' ? (...a) => structuredClone(v(...a)) : structuredClone(v)]));
const APP = process.env.TOREHAN_APP_DIR && fs.existsSync(path.join(process.env.TOREHAN_APP_DIR, 'src/types/index.ts')) ? process.env.TOREHAN_APP_DIR : null;
const appImport = (rel) => import(pathToFileURL(path.join(APP, rel)).href);

/** 平面の点どうしの距離の表（テスト用）。 */
const euclid = (pts) => (i, j) => Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
/** 総当たりの答え（テストの基準）。 */
function bruteBest(n, leg, start, end) {
  let best = Infinity;
  const idx = [...Array(n).keys()];
  const rec = (cur, left) => {
    if (!left.length) {
      if (start !== undefined && cur[0] !== start) return;
      if (end !== undefined && cur[cur.length - 1] !== end) return;
      best = Math.min(best, T.orderLength(cur, leg));
      return;
    }
    for (const x of left) rec([...cur, x], left.filter((y) => y !== x));
  };
  rec([], idx);
  return best;
}

// ════════════════════════════════════════════════════════════════════════
//  回る順番
// ════════════════════════════════════════════════════════════════════════
test('並びを全部回す: 3 つ＝6 通り・5 つ＝120 通り・重なりなし', () => {
  for (const [n, want] of [[3, 6], [4, 24], [5, 120]]) {
    const seen = new Set();
    T.permute([...Array(n).keys()], (p) => { seen.add(p.join(',')); });
    assert.equal(seen.size, want);
  }
});

test('試す数: 両端固定＝3! = 6／開始だけ＝4! = 24／決めない＝5! = 120（§8-B）', () => {
  const leg = euclid([[0, 0], [10, 0], [20, 5], [5, 30], [40, 40]]);
  assert.equal(T.solveTour(5, leg, { start: 1, end: 2 }).tried, 6);
  assert.equal(T.solveTour(5, leg, { start: 1 }).tried, 24);
  assert.equal(T.solveTour(5, leg, { end: 4 }).tried, 24);
  assert.equal(T.solveTour(5, leg, {}).tried, 120);
});

test('いちばん短い順＝総当たりと同じ長さ（乱数の点 300 組）', () => {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let k = 0; k < 300; k++) {
    const n = 2 + (k % 4);
    const pts = Array.from({ length: n }, () => [rnd() * 500, rnd() * 300]);
    const leg = euclid(pts);
    const s = k % 3 === 0 ? undefined : 0;
    const e = k % 2 === 0 || n < 2 ? undefined : n - 1;
    const r = T.solveTour(n, leg, { start: s, end: e });
    assert.ok(r.ok);
    assert.ok(Math.abs(r.meters - bruteBest(n, leg, s, e)) < 1e-6);
    if (s !== undefined) assert.equal(r.order[0], s);
    if (e !== undefined) assert.equal(r.order[n - 1], e);
    assert.equal(new Set(r.order).size, n);
  }
});

test('lengths は試した並びの長さの昇順・先頭が答え・登録した順の長さも返す', () => {
  const leg = euclid([[0, 0], [300, 0], [100, 0], [200, 0], [400, 0]]);
  const r = T.solveTour(5, leg, { start: 0, end: 4 });
  assert.equal(r.lengths.length, 6);
  assert.deepEqual(r.order, [0, 2, 3, 1, 4]);
  assert.equal(r.meters, 400);
  assert.equal(r.lengths[0], 400);
  assert.ok(r.lengths.every((v, i, a) => i === 0 || a[i - 1] <= v));
  assert.equal(r.registeredMeters, 300 + 200 + 100 + 200); // 0→1→2→3→4
});

test('同じ長さの並びは辞書順で先のもの＝毎回同じ答え', () => {
  const leg = () => 100;
  const a = T.solveTour(5, leg, {});
  const b = T.solveTour(5, leg, {});
  assert.deepEqual(a.order, [0, 1, 2, 3, 4]);
  assert.deepEqual(a.order, b.order);
});

test('届かない区間: 避けられる時は避ける・どの並びも届かない時は unreachable', () => {
  const base = euclid([[0, 0], [10, 0], [20, 0], [30, 0], [40, 0]]);
  const cut = (i, j) => ((i === 1 && j === 2) || (i === 2 && j === 1) ? Infinity : base(i, j));
  const r = T.solveTour(5, cut, { start: 0, end: 4 });
  assert.ok(r.ok);
  assert.equal(r.lengths.length, 2); // 間の 1 と 2 が隣り合わない 0→1→3→2→4 と 0→2→3→1→4 だけが届く
  assert.deepEqual(r.order, [0, 1, 3, 2, 4]);
  assert.equal(r.meters, 60);
  assert.equal(r.registeredMeters, Infinity); // 登録した順（0→1→2→3→4）は届かない
  // 両端固定で間が 2 つなら、その 2 つは必ず隣り合う＝その区間が無ければ届かない
  assert.deepEqual(T.solveTour(4, cut, { start: 0, end: 3 }), { ok: false, reason: 'unreachable' });
  const island = (i, j) => (i === 3 || j === 3 ? null : base(i, j));
  assert.deepEqual(T.solveTour(4, island, {}), { ok: false, reason: 'unreachable' });
});

test('入力の検査: 1 つは count・上限なし（6・20・40 も解く）／範囲外の開始・終わり／開始＝終わり', () => {
  const leg = () => 1;
  assert.equal(T.solveTour(1, leg).reason, 'count');
  assert.equal(T.solveTour(2.5, leg).reason, 'count');
  assert.equal(T.solveTour(Infinity, leg).reason, 'count');
  for (const n of [6, 20, 40]) {
    const r = T.solveTour(n, leg, { start: 0, end: n - 1 });
    assert.equal(r.ok, true, `n=${n}`);
    assert.equal(r.order.length, n);
  }
  assert.equal(T.solveTour(5, leg, { start: 5 }).reason, 'start');
  assert.equal(T.solveTour(5, leg, { end: -1 }).reason, 'end');
  assert.equal(T.solveTour(5, leg, { start: 2, end: 2 }).reason, 'same-ends');
  assert.equal(T.MAX_STOPS, undefined); // 上限の定数そのものを無くした（2026-11-30 ユーザー決定）
});

test('区間の長さは 1 組 1 回だけ数える（a→b と b→a を共有）', () => {
  let calls = 0;
  const leg = (i, j) => { calls++; return Math.abs(i - j) * 10; };
  T.solveTour(5, leg, {});
  assert.equal(calls, 10); // 5C2
});

test('距離の表示は 10 m 単位（1,299 → 1,300・§8-B の見本）', () => {
  assert.equal(T.roundMeters10(1299), 1300);
  assert.equal(T.roundMeters10(1294), 1290);
  assert.equal(T.roundMeters10(1295), 1300);
  assert.equal(T.roundMeters10(0), 0);
});

// ════════════════════════════════════════════════════════════════════════
//  回る時間の目安
// ════════════════════════════════════════════════════════════════════════
test('round10: 0→0／0 より大きい時は最低 10 分／四捨五入', () => {
  assert.equal(T.round10(0), 0);
  assert.equal(T.round10(-3), 0);
  assert.equal(T.round10(0.1), 10);
  assert.equal(T.round10(14.99), 10);
  assert.equal(T.round10(15), 20);
  assert.equal(T.round10(64.9), 60);
  assert.equal(T.round10(65), 70);
});

test('§8-B の見本: 5 か所 1,299 m（壁 1・島 4）＝約 1 時間（両端が同じ＝1 つの値）', () => {
  const t = T.estimateTime(1299, ['island', 'island', 'wall', 'island', 'island']);
  assert.deepEqual(t.counts, { wall: 1, island: 4, shutter: 0 });
  assert.equal(t.queue, 40);
  assert.deepEqual(t.total, [60, 60]);
  assert.equal(t.single, true);
  assert.deepEqual(T.splitHM(t.total[0]), { h: 1, m: 0 });
});

test('分速 80〜60 m・壁 20／島 5／シャッター前 40 分（丸める前の合計で丸める）', () => {
  const t = T.estimateTime(2400, ['wall', 'shutter', 'island']);
  // 歩く 30〜40 分＋並ぶ 65 分 → 95→100／105→110
  assert.deepEqual(t.walk, [30, 40]);
  assert.equal(t.queue, 70);
  assert.deepEqual(t.total, [100, 110]);
  assert.equal(t.single, false);
});

test('机の種類: 壁はその回の壁の列だけ・シャッター前は印がある時だけ（推測しない）', () => {
  const wall = { 東1: 'ア', 東7: 'A', 西1: 'あ', 南1: 'a' };
  assert.equal(T.deskKind('東1', 'ア', wall), 'wall');
  assert.equal(T.deskKind('東1', 'イ', wall), 'island');
  assert.equal(T.deskKind('南1', 'A', wall), 'island'); // 大文字・小文字は別の列
  assert.equal(T.deskKind('東7', 'A', wall), 'wall');
  assert.equal(T.deskKind('東2', 'ア', wall), 'island'); // 表に無い館
  assert.equal(T.deskKind('東1', 'イ', wall, true), 'shutter');
  assert.equal(T.deskKind('東1', 'イ', null), 'island');
});

test('アプリの estimateTime と同じ答え（TOREHAN_APP_DIR がある時）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const plan = await appImport('src/utils/route/plan.ts');
  assert.equal(plan.WALK_SPEED_FAST, T.WALK_SPEED_FAST);
  assert.equal(plan.WALK_SPEED_SLOW, T.WALK_SPEED_SLOW);
  assert.deepEqual({ ...plan.QUEUE_MIN }, T.QUEUE_MIN);
  let seed = 3;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  const KINDS = ['island', 'wall', 'shutter'];
  for (let k = 0; k < 2000; k++) {
    const m = rnd() * 6000;
    const kinds = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => KINDS[Math.floor(rnd() * 3)]);
    const stops = kinds.map((x, i) => ({ id: String(i), hall: '東1', col: 'ア', n: 1, star: false, wall: x === 'wall', shutter: x === 'shutter' }));
    const a = plan.estimateTime(m, stops);
    const w = T.estimateTime(m, kinds);
    assert.deepEqual([w.meters, w.walk, w.queue, w.total, w.counts], [a.meters, a.walk, a.queue, a.total, a.counts]);
  }
});

// ════════════════════════════════════════════════════════════════════════
//  取込 URL（v=2）
// ════════════════════════════════════════════════════════════════════════
const SAMPLE = {
  ev: 'C109', day: 1, ends: true,
  cells: [
    { hall: '東5', col: 'ト', n: 42 }, { hall: '東2', col: 'ナ', n: 20 }, { hall: '西2', col: 'あ', n: 66 },
    { hall: '西1', col: 'ね', n: 10 }, { hall: '南1', col: 'r', n: 12 },
  ],
};

test('§8-B の見本 URL を作る（フラグメント・名前なし・約 190 文字）', () => {
  const h = T.buildTourHash(SAMPLE);
  assert.equal(decodeURIComponent(h), '#v=2&ev=c109&day=1&c=東5-ト-42,東2-ナ-20,西2-あ-66,西1-ね-10,南1-r-12&ends=1');
  const full = 'https://rurifukuro.github.io/torehan/route/' + h;
  assert.ok(full.length <= 200, `長さ ${full.length}`);
  assert.equal(T.hasForbiddenWords(full), false);
  assert.equal(T.buildAppUrl(SAMPLE).startsWith('torehan://routeplan?v=2&ev=c109&day=1&c='), true);
  assert.equal(T.hasForbiddenWords(T.buildAppUrl(SAMPLE)), false);
});

test('サークル名・サークル主は URL に入らない（マスだけ）', () => {
  const withNames = { ...SAMPLE, cells: SAMPLE.cells.map((c, i) => ({ ...c, circle_name: `見本サークル${i}`, illustrator_name: `見本 ${i}郎` })) };
  const h = decodeURIComponent(T.buildTourHash(withNames));
  assert.ok(!/見本/.test(h));
  assert.deepEqual(h.slice(1).split('&').map((kv) => kv.split('=')[0]), ['v', 'ev', 'day', 'c', 'ends']);
});

test('作って読む＝元に戻る（フラグメント・URL まるごと・アプリの受け口・a/b つき）', () => {
  const plan = { ev: 'C108', day: 2, ends: false, cells: [{ hall: '東7', col: 'A', n: 1, suffix: 'a' }, { hall: '南1', col: 'a', n: 15, suffix: 'b' }] };
  for (const s of [T.buildTourHash(plan), 'https://rurifukuro.github.io/torehan/route/' + T.buildTourHash(plan), T.buildAppUrl(plan)]) {
    const r = T.parseTour(s, { events: ['C107', 'C108', 'C109'] });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.ev, 'C108');
    assert.equal(r.day, 2);
    assert.equal(r.ends, false);
    assert.deepEqual(r.cells, plan.cells);
  }
  const back = T.parseTour(T.buildTourHash(SAMPLE));
  assert.equal(back.ok, true);
  assert.equal(back.ends, true);
  assert.deepEqual(back.cells, SAMPLE.cells.map((c) => ({ ...c, suffix: '' })));
});

test('番号の 0 詰めは読めるが作る時は詰めない（東5-ト-042 → 42）', () => {
  const r = T.parseTour('#v=2&ev=c109&day=1&c=東5-ト-042,東2-ナ-20');
  assert.equal(r.ok, true);
  assert.equal(r.cells[0].n, 42);
});

test('開けない URL（受け取った値は信用しない）', () => {
  const c = (n) => SAMPLE.cells.concat([{ hall: '東1', col: 'ア', n: 1 }, { hall: '東1', col: 'ア', n: 2 }]).slice(0, n).map(T.cellText).map(encodeURIComponent).join(',');
  const cases = [
    ['', 'empty'],
    [`#v=2&ev=c109&day=1&c=${c(1)}`, 'count-few'],
    [`#v=2&ev=c109&day=1&c=${c(3)}&name=x`, 'unknown-key'],
    [`#v=2&ev=c109&day=1&c=${c(3)}&code=ABC`, 'forbidden-key'],
    [`#v=2&ev=c109&day=1&c=${c(3)}&slug=x`, 'forbidden-key'],
    [`#v=2&ev=c109&day=1&c=${c(3)}&share=x`, 'forbidden-key'],
    [`#v=2&v=2&ev=c109&day=1&c=${c(3)}`, 'repeated-key'],
    [`#v=1&ev=c109&day=1&c=${c(3)}`, 'version'],
    [`#ev=c109&day=1&c=${c(3)}`, 'version'],
    [`#v=2&ev=ct158&day=1&c=${c(3)}`, 'event'],
    [`#v=2&ev=C109&day=1&c=${c(3)}`, 'event'], // 作る形は小文字だけ
    [`#v=2&ev=c109&day=0&c=${c(3)}`, 'day'],
    [`#v=2&ev=c109&day=01&c=${c(3)}`, 'day'],
    [`#v=2&ev=c109&day=10&c=${c(3)}`, 'day'],
    [`#v=2&ev=c109&day=1&c=${c(3)}&ends=2`, 'ends'],
    ['#v=2&ev=c109&day=1&c=東5-ト-42,東5-ト-42', 'duplicate'],
    ['#v=2&ev=c109&day=1&c=東5-ト-42,xx', 'cell'],
    ['#v=2&ev=c109&day=1&c=東5-ト-0,東2-ナ-20', 'cell'],
    ['#v=2&ev=c109&day=1&c=東5-ト-42,%E0%A4%A', 'cell'],
    ['#v=2&ev=c109&day=1&c=' + encodeURIComponent('東5-ト-42-1') + ',東2-ナ-20', 'cell'],
    ['#v=2&ev=c109&day=1&c=' + 'x'.repeat(8200), 'too-long'],
  ];
  for (const [s, reason] of cases) assert.equal(T.parseTour(s).reason, reason, s);
  // 上限なし：6 つ・7 つも開ける（旧 count-many は無くした）
  for (const k of [6, 7]) assert.equal(T.parseTour(`#v=2&ev=c109&day=1&c=${c(k)}`).ok, true, `c(${k})`);
  assert.equal(T.parseTour(`#v=2&ev=c110&day=1&c=${c(3)}`, { events: ['C109'] }).reason, 'event');
  assert.equal(T.parseTour(`#v=2&ev=c109&day=1&c=${c(3)}`, { halls: ['東5', '東2'] }).reason, 'hall');
});

test('作れない中身は例外（1 つ・重なり・回の形・日）・6 つは作れる', () => {
  assert.equal(T.parseTour(T.buildTourHash({ ...SAMPLE, cells: SAMPLE.cells.concat([{ hall: '東1', col: 'ア', n: 1 }]) })).cells.length, 6);
  assert.throws(() => T.buildTourHash({ ...SAMPLE, cells: SAMPLE.cells.slice(0, 1) }), /count-few/);
  assert.throws(() => T.buildTourHash({ ...SAMPLE, cells: [SAMPLE.cells[0], SAMPLE.cells[0]] }), /duplicate/);
  assert.throws(() => T.buildTourHash({ ...SAMPLE, ev: 'CT158' }), /ev/);
  assert.throws(() => T.buildTourHash({ ...SAMPLE, day: 0 }), /day/);
  assert.throws(() => T.buildTourHash({ ...SAMPLE, cells: [{ hall: '東-5', col: 'ト', n: 1 }, SAMPLE.cells[1]] }), /cell/);
});

test('禁じた語の検査そのものが効く（検出器の検査）', () => {
  assert.equal(T.hasForbiddenWords('https://x/?code=1'), true);
  assert.equal(T.hasForbiddenWords('https://x/#a=1&share=1'), true);
  assert.equal(T.hasForbiddenWords('torehan://routemap?x=1'), true);
  assert.equal(T.hasForbiddenWords('https://x/join/abc'), true);
  assert.equal(T.hasForbiddenWords('https://x/#v=2&c=1'), false);
});

// ════════════════════════════════════════════════════════════════════════
//  上限なし（2026-11-30 ユーザー決定）：間が 8 つ以上の時の解き方
// ════════════════════════════════════════════════════════════════════════
/** 間だけを全部並べる総当たり（テストの基準・T.permute を使わない）。 */
function bruteMid(n, leg, start, end) {
  const mid = [...Array(n).keys()].filter((i) => i !== start && i !== end);
  let best = Infinity;
  const used = new Array(mid.length).fill(false);
  const cur = [];
  const rec = () => {
    if (cur.length === mid.length) {
      const order = [...(start !== undefined ? [start] : []), ...cur, ...(end !== undefined ? [end] : [])];
      best = Math.min(best, T.orderLength(order, leg));
      return;
    }
    for (let i = 0; i < mid.length; i++) if (!used[i]) { used[i] = true; cur.push(mid[i]); rec(); cur.pop(); used[i] = false; }
  };
  rec();
  return best;
}
const lcg = (seed) => () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
const checkOrder = (r, n, s, e) => {
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.order.length, n);
  assert.equal(new Set(r.order).size, n);
  assert.ok(r.order.every((x) => x >= 0 && x < n && Math.floor(x) === x));
  if (s !== undefined) assert.equal(r.order[0], s);
  if (e !== undefined) assert.equal(r.order[n - 1], e);
};

test('解き方の切り替え: 間 7 まで＝全部試す／13 まで＝厳密／14 から＝近似（両端固定・片方・決めない）', () => {
  const rnd = lcg(11);
  const pts = Array.from({ length: 20 }, () => [rnd() * 500, rnd() * 300]);
  const leg = euclid(pts);
  const want = (mid) => (mid <= T.PERMUTE_MAX ? 'all' : mid <= T.EXACT_MAX ? 'exact' : 'approx');
  assert.equal(T.PERMUTE_MAX, 7);
  assert.equal(T.EXACT_MAX, 13);
  for (const n of [7, 8, 9, 10, 13, 14, 15, 16, 20]) {
    for (const [o, fixed] of [[{ start: 0, end: n - 1 }, 2], [{ start: 0 }, 1], [{ end: n - 1 }, 1], [{}, 0]]) {
      const r = T.solveTour(n, leg, o);
      checkOrder(r, n, o.start, o.end);
      assert.equal(r.method, want(n - fixed), `n=${n} ${JSON.stringify(o)}`);
      if (r.method === 'all') { assert.ok(r.tried > 0); assert.ok(Array.isArray(r.lengths)); }
      else { assert.equal(r.tried, null); assert.equal(r.lengths, null); }
      assert.ok(Math.abs(r.meters - T.orderLength(r.order, leg)) < 1e-6);
    }
  }
});

test('厳密（間 8〜9）＝総当たりと同じ長さ（乱数の点・両端固定／開始だけ／終わりだけ／決めない）', () => {
  const rnd = lcg(29);
  let k = 0;
  for (const [n, mk] of [[10, (n) => ({ start: 0, end: n - 1 })], [10, (n) => ({ start: 3, end: 7 })], [9, () => ({ start: 2 })], [9, (n) => ({ end: n - 1 })], [9, () => ({})], [10, (n) => ({ start: 0, end: n - 1 })], [11, () => ({ start: 5, end: 1 })]]) {
    const pts = Array.from({ length: n }, () => [rnd() * 500, rnd() * 300]);
    const leg = euclid(pts);
    const o = mk(n);
    const r = T.solveTour(n, leg, o);
    checkOrder(r, n, o.start, o.end);
    assert.equal(r.method, 'exact');
    assert.ok(Math.abs(r.meters - bruteMid(n, leg, o.start, o.end)) < 1e-6, `case ${k} n=${n}`);
    k++;
  }
});

test('近似（間 14 以上）: 形は正しい・厳密より短くはならない・厳密の 1.15 倍以内（乱数の点）', () => {
  const rnd = lcg(53);
  let worst = 1;
  for (let k = 0; k < 12; k++) {
    const n = 16 + (k % 3); // 間 14〜16（Held-Karp を直接呼んで基準にできる大きさ）
    const pts = Array.from({ length: n }, () => [rnd() * 500, rnd() * 300]);
    const leg = euclid(pts);
    const r = T.solveTour(n, leg, { start: 0, end: n - 1 });
    checkOrder(r, n, 0, n - 1);
    assert.equal(r.method, 'approx');
    const mid = [...Array(n).keys()].slice(1, n - 1);
    const ex = T.orderLength([0, ...T.heldKarp(leg, mid, 0, n - 1), n - 1], leg);
    assert.ok(r.meters >= ex - 1e-6, `k=${k}`);
    worst = Math.max(worst, r.meters / ex);
  }
  // 2026-11-30 実測：この 12 組でいちばん離れた比は 1.111（アプリ tour.ts の近似と同じ解き方＝下のテストで突き合わせ）
  assert.ok(worst <= 1.15, `いちばん離れた比 ${worst}`);
});

// 近似の答えのすぐ近く（区間を逆にする／1〜3 か所を別の所へ移す・逆向きも）に、もっと短い並びが残っていないこと。
// 長さはテスト側の orderLength で数え直す（改善の中の差分の数え方とは別に）＝終わりや開始を見落とす誤りを捕まえる。
test('近似: 答えの近くにもっと短い並びが残っていない（逆にする・1〜3 か所を移す／両端固定・開始だけ・終わりだけ・決めない）', () => {
  const rnd = lcg(71);
  const shapes = [(n) => ({ start: 0, end: n - 1 }), (n) => ({ start: 4, end: 9 }), () => ({ start: 0 }), (n) => ({ end: n - 1 }), () => ({})];
  let checked = 0;
  for (let k = 0; k < 40; k++) {
    const n = 16 + (k % 13);
    const pts = Array.from({ length: n }, () => [rnd() * 500, rnd() * 300]);
    const leg = euclid(pts);
    const o = shapes[k % shapes.length](n);
    const r = T.solveTour(n, leg, o);
    checkOrder(r, n, o.start, o.end);
    assert.equal(r.method, 'approx');
    const L = T.orderLength(r.order, leg);
    const lo = o.start === undefined ? 0 : 1, hi = o.end === undefined ? n - 1 : n - 2;
    const shorter = (cand, what) => assert.ok(T.orderLength(cand, leg) >= L - 1e-6, `k=${k} ${JSON.stringify(o)} ${what}`);
    for (let i = lo; i <= hi; i++) for (let j = i + 1; j <= hi; j++) {
      const c = r.order.slice();
      for (let a = i, b = j; a < b; a++, b--) [c[a], c[b]] = [c[b], c[a]];
      shorter(c, `逆 ${i}..${j}`);
      checked++;
    }
    for (let len = 1; len <= 3; len++) for (let i = lo; i + len - 1 <= hi; i++) {
      const seg = r.order.slice(i, i + len);
      const rest = r.order.slice(0, i).concat(r.order.slice(i + len));
      const top = rest.length - (o.end === undefined ? 0 : 1);
      for (let p = lo; p <= top; p++) {
        if (p === i) continue;
        for (const s of [seg, seg.slice().reverse()]) {
          shorter(rest.slice(0, p).concat(s, rest.slice(p)), `移す ${i}+${len}→${p}`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 10000, `数えた並び ${checked}`);
});

test('近似はアプリ tour.ts の solveOrder（開始だけ固定）と同じ長さ（TOREHAN_APP_DIR がある時・乱数 200 組）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const app = await appImport('src/utils/route/tour.ts');
  assert.equal(app.EXACT_MAX, T.EXACT_MAX);
  const rnd = lcg(53);
  for (let k = 0; k < 200; k++) {
    const n = 16 + (k % 15);
    const pts = Array.from({ length: n }, () => [rnd() * 500, rnd() * 300]);
    const M = pts.map((a) => pts.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
    const leg = (i, j) => M[i][j];
    const mine = T.solveTour(n, leg, { start: 0 });
    assert.equal(mine.method, 'approx');
    const ao = app.solveOrder(M, [...Array(n).keys()].slice(1), 0);
    assert.ok(Math.abs(T.orderLength([0, ...ao], leg) - mine.meters) < 1e-6, `k=${k}`);
  }
});

test('近似: 一直線に並んだ 40 か所は端から端へ（並べ替えた入力でも一番短い）', () => {
  const rnd = lcg(5);
  const xs = Array.from({ length: 40 }, (_, i) => i * 10);
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  const leg = (i, j) => Math.abs(xs[i] - xs[j]);
  const s = xs.indexOf(0), e = xs.indexOf(390);
  const r = T.solveTour(40, leg, { start: s, end: e });
  checkOrder(r, 40, s, e);
  assert.equal(r.method, 'approx');
  assert.equal(r.meters, 390);
  const free = T.solveTour(40, leg, {});
  assert.equal(free.meters, 390);
});

test('上限なしでも届かない区間: 避けられる時は避ける・離れ小島は unreachable（厳密・近似とも）', () => {
  const line = (i, j) => Math.abs(i - j) * 10;
  for (const n of [10, 20]) {
    const cut = (i, j) => ((i === 3 && j === 4) || (i === 4 && j === 3) ? Infinity : line(i, j));
    const r = T.solveTour(n, cut, { start: 0, end: n - 1 });
    checkOrder(r, n, 0, n - 1);
    assert.ok(isFinite(r.meters), `n=${n}`);
    for (let i = 1; i < n; i++) assert.ok(isFinite(cut(r.order[i - 1], r.order[i])));
    const island = (i, j) => (i === 5 || j === 5 ? null : line(i, j));
    assert.deepEqual(T.solveTour(n, island, { start: 0, end: n - 1 }), { ok: false, reason: 'unreachable' }, `n=${n}`);
    assert.deepEqual(T.solveTour(n, island, {}), { ok: false, reason: 'unreachable' }, `n=${n}`);
  }
});

test('URL: 40 か所も作って読める・約 300 か所まで入る・入りきらない時は作らない（too-long）', () => {
  const cells = (k) => Array.from({ length: k }, (_, i) => ({ hall: '東' + (1 + (i % 7)), col: 'アイウエオカキクケコ'[Math.floor(i / 7) % 10], n: 1 + Math.floor(i / 70), suffix: '' }));
  for (const k of [40, 300]) {
    const plan = { ev: 'C109', day: 1, ends: true, cells: cells(k) };
    const r = T.parseTour(T.buildTourHash(plan));
    assert.equal(r.ok, true, `k=${k} ${r.reason}`);
    assert.deepEqual(r.cells, plan.cells);
    assert.equal(T.parseTour(T.buildAppUrl(plan)).ok, true);
  }
  assert.throws(() => T.buildTourHash({ ev: 'C109', day: 1, cells: cells(400) }), /too-long/);
});

// ════════════════════════════════════════════════════════════════════════
//  入力 2 つ（サークル配置・サークル名）
// ════════════════════════════════════════════════════════════════════════
const HALLS = ['東1', '東2', '東5', '東7', '西1', '西2', '南1'];
const ON_MAP = new Set(['東5-ト-42', '東5-ト-42a', '東7-A-1', '南1-a-15', '東5-3-25', '西2-あ-66', '東1-ア-10']);
const OPTS = { halls: HALLS, hasCell: (c) => ON_MAP.has(`${c.hall}-${c.col}-${c.n}${c.suffix}`) };

test('配置の読み方: 空白・ダッシュ・全角・0 詰め・長音のゆれを読む（列の大文字・小文字は分ける）', () => {
  const cases = [
    ['東5 ト-42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東5ト42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東5-ト-42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['  東5  ト - 042 ', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東５　ト－４２ａ', { hall: '東5', col: 'ト', n: 42, suffix: 'a' }],
    ['東5 トー42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東5 ト―42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東5 ﾄ-42', { hall: '東5', col: 'ト', n: 42, suffix: '' }],
    ['東7 A-01', { hall: '東7', col: 'A', n: 1, suffix: '' }],
    ['南1 a-15', { hall: '南1', col: 'a', n: 15, suffix: '' }],
    ['東5 3-25', { hall: '東5', col: '3', n: 25, suffix: '' }],
    ['西2あ66', { hall: '西2', col: 'あ', n: 66, suffix: '' }],
  ];
  for (const [s, cell] of cases) {
    const r = T.readEntry(s, '', OPTS);
    assert.equal(r.ok, true, `${s} → ${JSON.stringify(r)}`);
    assert.deepEqual(r.entry.cell, cell, s);
  }
  // 東7「A」と南1「a」は別の列（大文字に寄せない）
  assert.equal(T.readEntry('南1 A-15', '', OPTS).reason, 'not-on-map');
});

test('配置を読まない時: 空・館が違う・形が違う・後ろに余り・番号 0・マップに無い', () => {
  const cases = [
    ['', 'place-empty'], ['   ', 'place-empty'], [null, 'place-empty'],
    ['東9 ア-10', 'hall'], ['ア-10', 'hall'], ['東 ア-10', 'hall'],
    ['東5 ト-42 おまけ', 'cell'], ['東5 ト-42c', 'cell'], ['東5 ト', 'cell'], ['東5 42', 'cell'], ['東5 ト-0', 'cell'], ['東5 ト-12345', 'cell'],
    ['東1 ア-99', 'not-on-map'],
  ];
  for (const [s, reason] of cases) assert.equal(T.readEntry(s, '見本', OPTS).reason, reason, String(s));
  // hasCell が無い時はマップの検査をしない（形だけ）
  assert.equal(T.readEntry('東1 ア-99', '', { halls: HALLS }).ok, true);
});

test('サークル名: なくても可・制御文字と見えない記号を外す・空白をまとめる・40 字で切る（絵文字を割らない）', () => {
  const name = (s) => T.readEntry('東5 ト-42', s, OPTS).entry.name;
  assert.equal(name(''), '');
  assert.equal(name(undefined), '');
  assert.equal(name('  見本\nサークル\u0000G  '), '見本 サークルG');
  assert.equal(name('見本‮サークル​'), '見本サークル');
  assert.equal(T.NAME_MAX, 40);
  assert.equal(name('あ'.repeat(50)), 'あ'.repeat(40));
  assert.equal(name('😀'.repeat(41)), '😀'.repeat(40));
});

test('一覧に足す: 同じ配置は足さない（どこにあるかを返す）・元の一覧は変えない・a と b は別', () => {
  const a = T.readEntry('東5 ト-42', '見本サークルA', OPTS).entry;
  const b = T.readEntry('西2 あ-66', '', OPTS).entry;
  let list = [];
  list = T.addEntry(list, a).list;
  list = T.addEntry(list, b).list;
  assert.equal(list.length, 2);
  const again = T.readEntry('東5ト042', '別の名前', OPTS).entry;
  assert.deepEqual(T.addEntry(list, again), { ok: false, reason: 'duplicate', index: 0 });
  assert.equal(list.length, 2);
  const half = T.readEntry('東5 ト-42a', '', OPTS).entry;
  assert.equal(T.addEntry(list, half).ok, true);
});

test('入れた一覧 → URL: 名前は落ちる（端末の中だけ）・配置だけが戻る', () => {
  const list = ['東5 ト-42', '西2 あ-66', '東7 A-01'].map((s, i) => T.readEntry(s, `見本サークル${i}`, OPTS).entry);
  const plan = T.entriesToPlan(list, 'C109', 1, true);
  const h = T.buildTourHash(plan);
  assert.ok(!/見本/.test(decodeURIComponent(h)));
  assert.equal(T.hasForbiddenWords(h), false);
  const r = T.parseTour(h, { events: ['C109'], halls: HALLS });
  assert.equal(r.ok, true);
  assert.deepEqual(r.cells, list.map((e) => e.cell));
});

test('配置の読み方がアプリの parseLocation と同じ列・番号・a/b になる（TOREHAN_APP_DIR がある時）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const m = await appImport('src/utils/hallLayout/parseLocation.ts');
  const samples = ['A-12', 'ユ42', 'ユ-42', 'A-01a', 'a-15', '3-25', '12-08b', 'と-3ab', 'ア 7', 'ト-042', 'あ66a'];
  for (const s of samples) {
    const app = m.parseLocation(s);
    assert.ok(app, s);
    const r = T.readEntry('東1 ' + s, '', { halls: ['東1'] });
    assert.equal(r.ok, true, s);
    assert.deepEqual({ col: r.entry.cell.col, spot: r.entry.cell.n, suffix: r.entry.cell.suffix }, { col: app.col, spot: app.spot, suffix: app.suffix }, s);
  }
});

test('書き出す回はアプリの門（コミケ ∧ isSelectableEvent）と同じ（TOREHAN_APP_DIR がある時）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const types = await appImport('src/types/index.ts');
  const ids = types.EVENTS.filter((e) => e.eventType === 'cm' && types.isSelectableEvent(e)).map((e) => e.id);
  assert.ok(ids.length > 0);
  assert.ok(ids.every((id) => /^C\d+$/.test(id)));
  assert.ok(!ids.includes('CT158')); // COMITIA には出さない（§9 の 25）
  for (const id of ids) assert.equal(T.parseTour(`#v=2&ev=${id.toLowerCase()}&day=1&c=東1-ア-1,東1-ア-2`, { events: ids }).ok, true);
});

// ════════════════════════════════════════════════════════════════════════
//  ★を全部先（route-core.js の starFirstOrder・2026-12-06 アプリ plan.ts の greedyOrder 'starFirst' と同じにした）
// ════════════════════════════════════════════════════════════════════════
const CORE_SRC = path.join(import.meta.dirname, '..', 'public', 'torehan', 'route', 'route-core.js');
const coreBox = { TourCore: sandbox.TourCore };
vm.runInNewContext(fs.readFileSync(CORE_SRC, 'utf8'), coreBox, { filename: CORE_SRC });
const starFirst = (M, star, back) => structuredClone(coreBox.RouteCore.starFirstOrder(M, star, back));

/** 乱数の点で長さの表（0＝出発地点）と★を作る。 */
function starCase(seed, n, starP) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pts = Array.from({ length: n + 1 }, () => [rnd() * 100, rnd() * 100]);
  const M = pts.map((a) => pts.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])));
  const star = [false, ...Array.from({ length: n }, () => rnd() < starP)];
  return { M, star };
}
const lenFrom = (M, seq) => { let t = 0; for (let i = 1; i < seq.length; i++) t += M[seq[i - 1]][seq[i]]; return t; };
/** nodes を from から回る一番短い長さ（end があれば end まで）＝総当たり。 */
function bruteSeg(M, nodes, from, end) {
  let best = Infinity;
  const rec = (cur, left) => {
    if (!left.length) { best = Math.min(best, lenFrom(M, end === undefined ? [from, ...cur] : [from, ...cur, end])); return; }
    for (const x of left) rec([...cur, x], left.filter((y) => y !== x));
  };
  rec([], nodes);
  return best;
}

test('★を全部先: ★が全部先・★の組と残りの組がそれぞれ総当たりと同じ長さ（乱数 200 組・戻る／戻らない）', () => {
  for (let c = 0; c < 200; c++) {
    const n = 1 + (c % 8), back = c % 2 === 1;
    const { M, star } = starCase(101 + c, n, 0.4);
    const o = starFirst(M, star, back);
    assert.deepEqual([...o].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i + 1), `c=${c} 全部 1 回ずつ`);
    const ns = o.filter((k) => star[k]).length;
    assert.ok(o.slice(0, ns).every((k) => star[k]) && o.slice(ns).every((k) => !star[k]), `c=${c} ★が先`);
    const st = o.slice(0, ns), rest = o.slice(ns);
    const lastStar = ns ? st[ns - 1] : 0;
    const stEnd = back && !rest.length ? 0 : undefined;
    assert.ok(Math.abs(lenFrom(M, [0, ...st, ...(stEnd === 0 ? [0] : [])]) - bruteSeg(M, st, 0, stEnd)) < 1e-6, `c=${c} ★の組`);
    if (rest.length) {
      const reEnd = back ? 0 : undefined;
      assert.ok(Math.abs(lenFrom(M, [lastStar, ...rest, ...(reEnd === 0 ? [0] : [])]) - bruteSeg(M, rest, lastStar, reEnd)) < 1e-6, `c=${c} 残りの組`);
    }
  }
});

test('★を全部先: 14 か所から（近似）も★が先・全部 1 回ずつ／届かない区間（Infinity）があっても欠けない', () => {
  for (const [n, p] of [[20, 0.8], [30, 0.3], [16, 1]]) {
    const { M, star } = starCase(n * 7, n, p);
    M[1][2] = M[2][1] = Infinity;
    const o = starFirst(M, star, false);
    assert.deepEqual([...o].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i + 1));
    const ns = o.filter((k) => star[k]).length;
    assert.ok(o.slice(0, ns).every((k) => star[k]));
  }
  assert.deepEqual(starFirst([[0]], [false], true), []);
});

test('★を全部先: アプリ plan.ts の greedyOrder(\'starFirst\') と同じ並び（TOREHAN_APP_DIR がある時・戻らない形）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const plan = await appImport('src/utils/route/plan.ts');
  let same = 0;
  for (let c = 0; c < 120; c++) {
    const n = 2 + (c % 18);
    const { M, star } = starCase(500 + c, n, 0.35);
    const P = { stops: star.map((s) => ({ star: s })), M };
    assert.deepEqual(starFirst(M, star, false), plan.greedyOrder(P, 'starFirst', 0), `c=${c} n=${n}`);
    same++;
  }
  assert.equal(same, 120);
});
