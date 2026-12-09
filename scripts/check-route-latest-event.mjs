#!/usr/bin/env node
// §27（2026-12-09）ルートのページで選べる回は「データの中で一番新しいコミケ 1 回だけ」かの検査。
//   テイトさん：「イベントアプリ版と同じ物選べるのはおかしい、コミケだけです」「最初から最新のコミケだけ選べるようにする」
// ■ 一番新しいコミケ＝maps/index.json の回のうち、id が C＋番号で、番号が一番大きい物（今は C109）。手で書かない。
// ■ 赤にする条件
//   ① RouteCore.latestComiket が、番号の大小で選ばない（C99 と C100・次の回 C110 を足した時・コミケが無い時）
//   ② ページに回を選ぶ箱がある（どこかの select に、回の名前の選択肢がある）
//   ③ 地図ルート（#evHead）・巡回ルート（#tEvHead）の見出しが、一番新しいコミケの名前と日付でない
//   ④ 日のタブ（#dayTabs・#tDays）の数・日付が、一番新しいコミケと違う
//   ⑤ 保存した表示・巡回ルートの保存に古い回（C108）・コミケ以外の回（VG12）・壊れた値が入っていても、一番新しいコミケで開かない
//   ⑥ 一番新しいコミケの保存（2 日目・西1・西2）は、そのまま 2 日目・西1・西2 で開かない
//   ⑦ ページの読み込みで例外が出た
// ■ 自己試験：この検査を入れる前の中身（git 3d5ef19＝回を選ぶ箱がある）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-latest-event.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = '3d5ef19'; // 回を選ぶ箱があった最後の版
const PUB = path.join(ROOT, 'public');
const IDX = JSON.parse(fs.readFileSync(path.join(PUB, 'torehan', 'route', 'maps', 'index.json'), 'utf8'));
const cms = IDX.events.filter((e) => /^C\d+$/.test(e.id));
const LATEST = cms.reduce((a, e) => (!a || +e.id.slice(1) > +a.id.slice(1) ? e : a), null);
if (!LATEST) { console.log('✖ maps/index.json にコミケの回がありません'); process.exit(1); }
const evName = (e) => e.type + ' ' + e.label;
const md = (iso) => { const [, m, d] = iso.split('-'); return Number(m) + '/' + Number(d); };
const dates = LATEST.days.map((d) => d.date);
const HEAD = evName(LATEST) + '（' + md(dates[0]) + (dates.length > 1 ? '〜' + md(dates[dates.length - 1]) : '') + '）';

function unitBad(dir) {
  const bad = [];
  const file = path.join(dir, 'torehan', 'route', 'route-core.js');
  const box = {}; box.window = box;
  try { vm.runInNewContext(fs.readFileSync(file, 'utf8'), box, { filename: file }); } catch (e) { return ['① route-core.js が読めない：' + e.message]; }
  const f = box.RouteCore && box.RouteCore.latestComiket;
  if (typeof f !== 'function') return ['① RouteCore.latestComiket が無い'];
  const ids = (l) => { const r = f(l.map((id) => ({ id }))); return r ? r.id : null; };
  if (f(IDX.events).id !== LATEST.id) bad.push('① データの回から ' + LATEST.id + ' を選ばない');
  if (ids(['C99', 'C100', 'C98']) !== 'C100') bad.push('① 番号の大小で選ばない（C99 と C100）');
  if (ids([...IDX.events.map((e) => e.id), 'C' + (+LATEST.id.slice(1) + 1)]) !== 'C' + (+LATEST.id.slice(1) + 1)) bad.push('① 次の回を足しても切り替わらない');
  if (ids(['VG12', 'CT158', 'C108x']) !== null) bad.push('① コミケが無い時に null でない');
  return bad;
}

const CASES = [
  { name: '保存なし', ls: {} },
  { name: '古い回 C108 の保存', ls: { 'torehan.route.view.v1': { ev: 'C108', day: 2, gk: '東7' }, 'torehan.tour.v1': { ev: 'C108', day: 2, lists: {} } } },
  { name: 'コミケ以外 VG12 の保存', ls: { 'torehan.route.view.v1': { ev: 'VG12', day: 1, gk: '第一展示場' } } },
  { name: '壊れた保存', ls: { 'torehan.route.view.v1': '{xx', 'torehan.tour.v1': '{xx' } },
  { name: '一番新しいコミケの保存', ls: { 'torehan.route.view.v1': { ev: LATEST.id, day: 2, gk: '西1|西2' } }, keep: { day: 2, gk: '西1・西2' } },
];

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    const tourKey = await pg.evalJs(`(async () => { const r = await fetch('tour.js'); const s = await r.text(); const m = /STORE_KEY\\s*=\\s*'([^']+)'/.exec(s); return m ? m[1] : ''; })()`).catch(() => '');
    for (const C of CASES) {
      const ls = {};
      for (const [k, v] of Object.entries(C.ls)) ls[k === 'torehan.tour.v1' && tourKey ? tourKey : k] = v;
      for (const w of [375, 1280]) {
        await pg.open(ls, w);
        const r = await pg.evalJs(`(() => {
          const names = ${JSON.stringify(IDX.events.map(evName))};
          const sel = [...document.querySelectorAll('select')].filter((s) => [...s.options].some((o) => names.some((n) => o.textContent.includes(n))));
          const tx = (id) => { const e = document.getElementById(id); return e ? e.textContent.trim() : null; };
          const tabs = (id) => [...document.querySelectorAll('#' + id + ' .tab')].map((t) => t.textContent.trim());
          const on = (id) => [...document.querySelectorAll('#' + id + ' .tab.on')].map((t) => t.textContent.trim().replace(/（\\d+）$/, ''));
          return { sel: sel.map((s) => (s.id || '?') + '（' + s.options.length + ' 件）'), head: tx('evHead'), thead: tx('tEvHead'), days: tabs('dayTabs'), tdays: tabs('tDays'), onDay: on('dayTabs'), onGrp: on('grpTabs') };
        })()`);
        const at = C.name + '・幅 ' + w + '：';
        if (r.sel.length) bad.push(at + '② 回を選ぶ箱がある ' + r.sel.join('・'));
        if (r.head !== HEAD) bad.push(at + '③ 地図ルートの見出しが「' + r.head + '」（正しくは「' + HEAD + '」）');
        if (!r.thead || !r.thead.startsWith(evName(LATEST))) bad.push(at + '③ 巡回ルートの見出しが「' + r.thead + '」');
        const wantDays = LATEST.days.map((d) => d.day + '日目（' + md(d.date) + '）');
        if (JSON.stringify(r.days) !== JSON.stringify(wantDays)) bad.push(at + '④⑤ 地図ルートの日のタブが ' + r.days.join('・'));
        if (r.tdays.length !== LATEST.days.length || !r.tdays.every((t, i) => t.includes(md(LATEST.days[i].date)))) bad.push(at + '④⑤ 巡回ルートの日のタブが ' + r.tdays.join('・'));
        if (C.keep && (r.onDay[0] !== wantDays[C.keep.day - 1] || r.onGrp[0] !== C.keep.gk)) bad.push(at + '⑥ 保存した日・ホールで開かない（' + r.onDay.join('') + '・' + r.onGrp.join('') + '）');
        for (const x of pg.errs) bad.push(at + '⑦ 例外 ' + x);
      }
    }
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = [...unitBad(PUB), ...(await measure(PUB))];
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = [...unitBad(old.pub), ...(await measure(old.pub))]; } finally { old.cleanup(); }
  console.log('一番新しいコミケ＝' + LATEST.id + '（' + HEAD + '）・保存の組 ' + CASES.length + '・幅 2');
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad.slice(0, 30)) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：選べるのは一番新しいコミケ 1 回だけ（' + LATEST.id + '・見出しで出す・古い保存は最新へ戻る）');
} catch (e) { console.log('✖ ' + (e && e.message)); code = 1; }
process.exit(code);
