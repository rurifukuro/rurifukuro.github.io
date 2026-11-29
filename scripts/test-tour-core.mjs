#!/usr/bin/env node
/**
 * test-tour-core.mjs — Web 版の巡回ルート（6-F）の計算だけの単体テスト
 *   ・public/torehan/route/tour-core.js（回る順番・回る時間の目安・取込 URL v=2）
 *   ・scripts/gen-torehan-circle-list.mjs（一覧ファイルの組み立て）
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
import { buildLists, fileJson, fileName, parseLocation, COLS, syntheticRows } from './gen-torehan-circle-list.mjs';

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

test('入力の検査: 1 つ・6 つは count／範囲外の開始・終わり／開始＝終わり', () => {
  const leg = () => 1;
  assert.equal(T.solveTour(1, leg).reason, 'count');
  assert.equal(T.solveTour(6, leg).reason, 'count');
  assert.equal(T.solveTour(5, leg, { start: 5 }).reason, 'start');
  assert.equal(T.solveTour(5, leg, { end: -1 }).reason, 'end');
  assert.equal(T.solveTour(5, leg, { start: 2, end: 2 }).reason, 'same-ends');
  assert.equal(T.MAX_STOPS, 5);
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
    [`#v=2&ev=c109&day=1&c=${c(6)}`, 'count-many'], // 6 つ以上は開けない（Web は 5 つまで＝作れない値）
    [`#v=2&ev=c109&day=1&c=${c(7)}`, 'count-many'],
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
    ['#v=2&ev=c109&day=1&c=' + 'x'.repeat(1100), 'too-long'],
  ];
  for (const [s, reason] of cases) assert.equal(T.parseTour(s).reason, reason, s);
  assert.equal(T.parseTour(`#v=2&ev=c110&day=1&c=${c(3)}`, { events: ['C109'] }).reason, 'event');
  assert.equal(T.parseTour(`#v=2&ev=c109&day=1&c=${c(3)}`, { halls: ['東5', '東2'] }).reason, 'hall');
});

test('作れない中身は例外（6 つ・1 つ・重なり・回の形・日）', () => {
  assert.throws(() => T.buildTourHash({ ...SAMPLE, cells: SAMPLE.cells.concat([{ hall: '東1', col: 'ア', n: 1 }]) }), /count-many/);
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
//  一覧ファイルの組み立て
// ════════════════════════════════════════════════════════════════════════
test('一覧: 選べる回だけ・館と配置が読める行だけ・重なりは 1 つ・6 列だけ（twitter_id は書かない）', () => {
  const rows = [
    { event_id: 'C109', day: 1, location: 'ト-42a', hall: '東5', circle_name: '見本B', illustrator_name: '見本 二郎', twitter_id: 'secret_handle' },
    { event_id: 'C109', day: 1, location: 'ト-42a', hall: '東5', circle_name: '見本B', illustrator_name: '見本 二郎' },
    { event_id: 'C109', day: 1, location: 'ア01', hall: '東1', circle_name: '見本A', illustrator_name: '' },
    { event_id: 'C109', day: 2, location: 'r-12', hall: '南1', circle_name: '見本C', illustrator_name: '見本 三郎' },
    { event_id: 'CT158', day: 1, location: 'あ-1', hall: '東1', circle_name: '見本D', illustrator_name: '' },
    { event_id: 'C109', day: 1, location: '', hall: '東1', circle_name: '見本E', illustrator_name: '' },
    { event_id: 'C109', day: 1, location: 'イ-2', hall: '', circle_name: '見本F', illustrator_name: '' },
    { event_id: 'C109', day: 1, location: 'イ-3', hall: '東1', circle_name: '  ', illustrator_name: '' },
    { event_id: 'C109', day: 0, location: 'イ-4', hall: '東1', circle_name: '見本G', illustrator_name: '' },
  ];
  const { files, skipped } = buildLists(rows, ['C107', 'C108', 'C109'], () => ({ 東1: 'ア', 東5: 'ア', 南1: 'a' }));
  assert.deepEqual(skipped, { event: 1, day: 1, location: 1, hall: 1, name: 1, duplicate: 1 });
  const d1 = files.get('C109|1');
  assert.deepEqual(d1.rows, [['東1', 'ア', 1, '', '見本A', ''], ['東5', 'ト', 42, 'a', '見本B', '見本 二郎']]);
  assert.equal(fileName(d1), 'c109-d1.json');
  const j = fileJson(d1);
  assert.ok(!j.includes('secret_handle'));
  const parsed = JSON.parse(j);
  assert.deepEqual(parsed.cols, COLS);
  assert.deepEqual(parsed.wall, { 東1: 'ア', 東5: 'ア' }); // その日の館の分だけ
  assert.ok(parsed.rows.every((r) => r.length === 6));
  assert.equal(fileJson(d1), j); // 同じ元なら同じバイト列
  assert.deepEqual(files.get('C109|2').rows, [['南1', 'r', 12, '', '見本C', '見本 三郎']]);
});

test('一覧: 名前の制御文字・連続空白を詰め、長すぎる名前は 120 文字で切る', () => {
  const { files } = buildLists([{ event_id: 'C109', day: 1, location: 'ア-1', hall: '東1', circle_name: 'a\u0000b\n  c' + 'x'.repeat(200), illustrator_name: '\t見本\t' }], ['C109'], () => ({}));
  const r = files.get('C109|1').rows[0];
  assert.equal(r[4].startsWith('a b c'), true);
  assert.equal(r[4].length, 120);
  assert.equal(r[5], '見本');
});

test('仮の行は毎回同じ（大きさの測り直しが同じ数になる）', () => {
  assert.deepEqual(syntheticRows(50, 'C109', 1), syntheticRows(50, 'C109', 1));
  assert.equal(new Set(syntheticRows(2000, 'C109', 1).map((r) => r.circle_name)).size, 2000);
});

test('配置の読み方がアプリの parseLocation と同じ（TOREHAN_APP_DIR がある時）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const m = await appImport('src/utils/hallLayout/parseLocation.ts');
  const samples = ['A-12', 'ユ42', 'ユ-42', 'A-01a', 'a-15', '3-25', '12-08b', 'と-3ab', 'ア 7', '', 'xx', '-1', 'ト-042', ' ナ-20 ', 'あ66a', 'Ａ-1'];
  for (const s of samples) assert.deepEqual(parseLocation(s), m.parseLocation(s), s);
});

test('書き出す回はアプリの門（コミケ ∧ isSelectableEvent）と同じ（TOREHAN_APP_DIR がある時）', { skip: APP ? false : 'TOREHAN_APP_DIR が無い' }, async () => {
  const types = await appImport('src/types/index.ts');
  const ids = types.EVENTS.filter((e) => e.eventType === 'cm' && types.isSelectableEvent(e)).map((e) => e.id);
  assert.ok(ids.length > 0);
  assert.ok(ids.every((id) => /^C\d+$/.test(id)));
  assert.ok(!ids.includes('CT158')); // COMITIA には出さない（§9 の 25）
  for (const id of ids) assert.equal(T.parseTour(`#v=2&ev=${id.toLowerCase()}&day=1&c=東1-ア-1,東1-ア-2`, { events: ids }).ok, true);
});
