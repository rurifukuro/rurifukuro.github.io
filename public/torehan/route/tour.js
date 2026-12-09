/*
 * tour.js — 地図ルートのページの「巡回ルート」タブ（#tour）
 * ---------------------------------------------------------------------------
 *  ■ 何をするか（モック v11 ⑭A「一度 OK」・Claude 案の作り）
 *    回るサークルを「サークル配置」と「サークル名（なくても可）」の 2 つで入れる → 出発と終わりを選ぶ（決めなくても可）
 *    → 回る順番・合計の距離（約 ○○ m）・時間の目安を出す。件数の上限は無い。
 *  ■ 計算
 *    ・長さの表 M ＝ tour-engine/（アプリの計算部品の写し・scripts/gen-tour-engine.mjs が作る・手で直さない）
 *    ・並べ方 ＝ tour-core.js（window.TourCore）の solveTour
 *  ■ 守ること
 *    ・入れた配置と名前はこの端末の中だけ（localStorage）。どこにも送らない（fetch しない）。
 *    ・登録者数（人数・件数）は出さない（ユーザー指示「絶対にルート上では表示しないこと」）。
 *    ・入れた文字は textContent だけで出す（innerHTML に入れない）。
 *  ■ 地図と線（§27 ウ-3）：地図ルートの紙の 1 枚目と同じ描き方（sheet-venue.js の drawVenue）。印刷・PDF は地図ルートの作り方（route.js の RoutePaper）を使い回す
 */
import { EVENTS as ALL_EVENTS, networkFor, weightsFor, deskFor, prepare, estimateTime, Plan, Router, Floor, QUEUE_MIN, WALK_SPEED_FAST, WALK_SPEED_SLOW } from './tour-engine/index.js';
// §27（2026-12-09）：選べる回＝データの中で一番新しいコミケ 1 回だけ（地図ルートと同じ RouteCore.latestComiket）。
// 前に入れた回の一覧は消さない（ALL_EVENTS で読み直して保存し直す）。
const LATEST = window.RouteCore && window.RouteCore.latestComiket(ALL_EVENTS);
const EVENTS = LATEST ? [LATEST] : [];
import { drawVenue, venueBox, venuePinStyle } from './sheet-venue.js';

const TC = window.TourCore;
const $ = (id) => document.getElementById(id);
const STORE_KEY = 'torehan.tour.v1';
const params = new URLSearchParams(location.search);

// ── タブ（地図ルート｜巡回ルート）─────────────────────────────────────────
// 中継（?share=）のページではタブを出さない（route.js が中継を出す）
const relay = params.has('share');
if (relay) $('modeTabs').hidden = true;

// §27（C-11）：3 つ目のタブ「ホール間の道案内」（#guide・guide.js）
// まとめたタブ（12-09）：地図ルートと巡回ルートは 1 つの「ルート」。#tour は「ルート」を開く（前のリンクも生かす）。
const modeOf = () => (location.hash === '#guide' ? 'guide' : 'plan');
function showMode() {
  if (relay) return;
  const mode = modeOf();
  $('tour').hidden = mode !== 'plan';
  $('guide').hidden = mode !== 'guide';
  $('plan').hidden = mode !== 'plan';
  $('bar').hidden = mode !== 'plan';
  document.body.classList.toggle('tourmode', mode === 'guide');
  for (const b of document.querySelectorAll('#modeTabs .tab')) {
    const on = b.dataset.mode === mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  window.dispatchEvent(new CustomEvent('torehan:mode', { detail: mode }));
}
for (const b of document.querySelectorAll('#modeTabs .tab')) {
  b.addEventListener('click', () => {
    const want = b.dataset.mode === 'plan' ? '' : '#' + b.dataset.mode;
    if (location.hash !== want) history.replaceState(null, '', location.pathname + location.search + want);
    showMode();
  });
}
window.addEventListener('hashchange', showMode);
showMode();

// ── 状態 ─────────────────────────────────────────────────────────────────
const S = {
  ev: null,          // EVENTS の 1 件
  day: 1,
  net: null,         // その回の通路網（読み込み中は null）
  lists: {},         // { C109: [{cell, name}] } ＝回ごとの一覧
  order: { sel: 'greedy', mode: 'all' }, // §27（D-5・C-10）回る順の選び方（アプリと同じ・既定は 欲張り・全部まとめて）
  start: '',         // 出発（アプリの呼び方）＝一覧の配置の文字（cellText）。'' は決めない
  end: '',
  busy: null,        // 計算中 { cancel }
  result: null,      // 出した答え（sig で古いか見る）
};

function load() {
  try {
    const j = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (j && typeof j === 'object' && j.lists && typeof j.lists === 'object') {
      for (const ev of ALL_EVENTS) {
        const a = j.lists[ev.id];
        if (!Array.isArray(a)) continue;
        // 読み直す（壊れた値・形の違う値は捨てる）
        const ok = [];
        for (const e of a) {
          if (!e || !e.cell) continue;
          const r = TC.readEntry(placeText(e.cell), String(e.name || ''), { halls: ev.halls });
          if (r.ok && r.entry.cell.suffix === (e.cell.suffix || '')) { const ad = TC.addEntry(ok, r.entry); if (ad.ok) { if (e.star === true) r.entry.star = true; ok.push(r.entry); } } // §27：★も読み直す
        }
        S.lists[ev.id] = ok;
      }
      if (typeof j.ev === 'string') S.ev = EVENTS.find((e) => e.id === j.ev) || null;
      if (Number.isInteger(j.day)) S.day = j.day;
    }
  } catch (e) { /* 読めなければ空から */ }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ev: S.ev && S.ev.id, day: S.day, lists: S.lists })); } catch (e) { /* 保存できなくても使える */ }
}
const list = () => S.lists[S.ev.id] || (S.lists[S.ev.id] = []);

// ── 表示の文字 ─────────────────────────────────────────────────────────
/** 画面の配置（例 東5 ト-42a）。入力欄にそのまま戻しても読める形。 */
function deskOf(c) { return c.hall + '|' + c.col + '|' + c.n; }
function placeText(c) { return c.hall + ' ' + c.col + '-' + String(c.n).padStart(2, '0') + (c.suffix || ''); }
const key = (c) => TC.cellText(c);
function evName(ev) { return ev.type + ' ' + ev.label; }
function md(iso) { const [, m, d] = iso.split('-'); return Number(m) + '/' + Number(d); }
function hm(min) {
  const t = TC.splitHM(min);
  return t.h ? (t.h + ' 時間' + (t.m ? ' ' + t.m + ' 分' : '')) : (t.m + ' 分');
}
const fmtM = (m) => TC.roundMeters10(m).toLocaleString('ja-JP');
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

// ── 回と日 ───────────────────────────────────────────────────────────────
function pickDefaultEvent() {
  // 終わっていない回のうち一番近いもの。全部終わっていれば最後の回
  const today = new Date(); const t = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  return EVENTS.find((e) => e.dates[e.dates.length - 1] >= t) || EVENTS[EVENTS.length - 1];
}
function buildEvents() {
  // §27（12-09）：回は選ばせない＝回の名前と日付を見出しで出す
  const ds = S.ev.dates || [];
  $('tEvHead').textContent = evName(S.ev) + (ds.length ? '（' + md(ds[0]) + (ds.length > 1 ? '〜' + md(ds[ds.length - 1]) : '') + '）' : '');
}
function buildDays() {
  const box = $('tDays'); box.textContent = '';
  for (const d of S.ev.days) {
    const b = el('button', 'tab' + (d === S.day ? ' on' : ''), d + ' 日目' + (S.ev.dates[d - 1] ? ' ' + md(S.ev.dates[d - 1]) : ''));
    b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', d === S.day ? 'true' : 'false');
    b.addEventListener('click', () => { if (S.day === d) return; S.day = d; save(); buildDays(); clearErr(); renderResult(); });
    box.appendChild(b);
  }
}
async function setEvent(ev) {
  cancelCalc();
  S.ev = ev; if (!ev.days.includes(S.day)) S.day = ev.days[0];
  S.start = ''; S.end = ''; S.result = null;
  save(); buildDays(); clearErr();
  S.net = null; $('tAdd').disabled = true; $('tLoad').hidden = false;
  renderList(); renderResult();
  try {
    const net = await networkFor(ev.id);
    if (S.ev !== ev) return;
    S.net = net;
  } catch (e) { S.net = null; }
  $('tLoad').hidden = true;
  if (!S.net) { showErr('この回の会場のデータを読み込めませんでした。ページを読み込み直してください。'); return; }
  $('tAdd').disabled = false;
  if (window.__routePlan) syncFromPlan(window.__routePlan);
}

// まとめたタブ（12-09）：回るサークルは地図の上で入れた物（route.js）＝ここでは入れない。日も地図側に合わせる。
function syncFromPlan(d) {
  if (!d || !S.ev || d.ev !== S.ev.id || !S.net) return;
  const net = S.net;
  let a = [];
  for (const c of d.circles) {
    const r = TC.readEntry(c.place, c.name || '', { halls: S.ev.halls, hasCell: (x) => !!deskFor(net, x.hall, x.col, x.n) });
    if (!r.ok) continue;
    const ad = TC.addEntry(a, Object.assign({}, r.entry, { star: !!c.star, visited: !!c.visited }));
    if (ad.ok) a = ad.list;
  }
  // 回る順の選び方は 1 か所（#tOrder）。地図ルート側に覚えている物があれば合わせ、無ければこちらの物を渡す
  const nrm = (v) => ({ sel: v && v.sel === 'pick' ? 'pick' : 'greedy', mode: v && v.mode === 'starFirst' ? 'starFirst' : 'all' });
  const ordSame = !d.order || JSON.stringify(nrm(d.order)) === JSON.stringify(nrm(S.order));
  if (!ordSame) { S.order = nrm(d.order); S.result = null; }
  else if (!d.order && S.order) window.dispatchEvent(new CustomEvent('torehan:order', { detail: nrm(S.order) }));
  const sig = (e) => key(e.cell) + (e.star ? '*' : '') + (e.visited ? '+' : '') + (e.name || '');
  const same = ordSame && JSON.stringify(a.map(sig)) === JSON.stringify(list().map(sig));
  if (same && S.day === d.day) return;
  S.day = d.day; S.lists[S.ev.id] = a;
  save(); renderList(); renderResult();
}
window.addEventListener('torehan:plan', (e) => syncFromPlan(e.detail));

// ── 入れる ───────────────────────────────────────────────────────────────
function showErr(msg) { const e = $('tErr'); e.textContent = msg; e.hidden = false; }
function clearErr() { $('tErr').hidden = true; }
function addOne() {
  if (!S.net) return;
  const net = S.net;
  const r = TC.readEntry($('tPlace').value, $('tName').value, {
    halls: S.ev.halls,
    hasCell: (c) => !!deskFor(net, c.hall, c.col, c.n),
  });
  if (!r.ok) {
    const msg = {
      'place-empty': 'サークル配置を入れてください。',
      'hall': '館が読めません。' + S.ev.halls.join('・') + ' のどれかから入れてください。',
      'cell': '列と番号が読めません。例：西2 れ-12',
      // 机はその回の机ファイル全体で探す（日ごとではない）＝「N 日目」とは書かない。
      'not-on-map': 'この配置は ' + evName(S.ev) + ' の配置図に見つかりません。館・列・番号を確かめてください。',
    }[r.reason] || '読めませんでした。';
    showErr(msg); $('tPlace').focus(); return;
  }
  const ad = TC.addEntry(list(), r.entry);
  if (!ad.ok) {
    const had = list()[ad.index];
    showErr('この配置はもう入っています（' + (had.name || '名前なし') + '）。');
    $('tPlace').focus(); return;
  }
  S.lists[S.ev.id] = ad.list;
  save(); clearErr();
  $('tPlace').value = ''; $('tName').value = '';
  $('tPlace').focus();
  renderList(); renderResult();
}
function removeAt(i) {
  const a = list().slice(); const [gone] = a.splice(i, 1);
  S.lists[S.ev.id] = a;
  if (gone && key(gone.cell) === S.start) S.start = '';
  if (gone && key(gone.cell) === S.end) S.end = '';
  save(); renderList(); renderResult();
}

// ── 一覧・出発と終わり ─────────────────────────────────────────────────
function renderList() {
  const a = list();
  $('tCount').textContent = '回るサークル ' + a.length + ' か所';
  const ul = $('tList'); ul.textContent = '';
  $('tEmpty').hidden = a.length > 0;
  a.forEach((e, i) => {
    const li = el('li');
    li.appendChild(el('span', 'loc', placeText(e.cell)));
    const nm = el('span', 'nm' + (e.name ? '' : ' none'), e.name || '（名前なし）');
    if (key(e.cell) === S.start) nm.appendChild(el('span', 'tag st', '出発'));
    if (key(e.cell) === S.end) nm.appendChild(el('span', 'tag en', '終わり'));
    li.appendChild(nm);
    const sb = el('button', 'x', e.star ? '★' : '☆'); sb.type = 'button'; // §27：★（アプリの★と同じ。厳選と★を先にで使う）
    sb.setAttribute('aria-pressed', e.star ? 'true' : 'false'); sb.setAttribute('aria-label', placeText(e.cell) + ' ★');
    sb.addEventListener('click', () => { e.star = !e.star; save(); S.result = null; renderList(); });
    li.appendChild(sb);
    const x = el('button', 'x', '✕'); x.type = 'button';
    x.setAttribute('aria-label', placeText(e.cell) + ' を外す');
    x.addEventListener('click', () => removeAt(i));
    li.appendChild(x);
    ul.appendChild(li);
  });
  paintOrder(a.some((e) => e.star));
  for (const [id, cur] of [['tStart', S.start], ['tEnd', S.end]]) {
    const sel = $(id); sel.textContent = '';
    const none = el('option', null, '決めない'); none.value = ''; sel.appendChild(none);
    for (const e of a) { const o = el('option', null, placeText(e.cell) + (e.name ? '　' + e.name : '')); o.value = key(e.cell); sel.appendChild(o); }
    sel.value = cur;
  }
  $('tGo').disabled = a.length < TC.MIN_STOPS || !!S.busy;
  $('tGoH').hidden = a.length >= TC.MIN_STOPS;
}
function onEnds() {
  S.start = $('tStart').value; S.end = $('tEnd').value;
  renderList(); clearErr(); renderResult();
}

// ── 計算 ─────────────────────────────────────────────────────────────────
/** 答えが今の入力と合っているか（違えば「出し直せます」を出す）。 */
function sigNow() { return JSON.stringify([S.ev.id, S.day, list().map((e) => key(e.cell) + (e.star ? '*' : '')), S.start, S.end, S.order]); }
// まとめたタブ（12-09）：選び方はここ 1 か所。選んだ物は地図ルート（route.js の plan.order）にも渡す。
const paintOrder = window.RouteOrderUI.bind($('tOrder'), () => S.order, (v) => { S.order = v; S.result = null; renderList(); window.dispatchEvent(new CustomEvent('torehan:order', { detail: v })); });

function cancelCalc() { if (S.busy) { S.busy.cancel(); S.busy = null; } $('tBusy').hidden = true; }

function calc() {
  clearErr();
  const a = list();
  if (a.length < TC.MIN_STOPS) { showErr('回るサークルを 2 か所以上入れてください。'); return; }
  if (S.start && S.start === S.end) { showErr('出発と終わりは別のサークルにしてください。'); return; }
  if (!S.net) return;
  const ev = S.ev, day = S.day, net = S.net, sig = sigNow();
  // シャッター前の机＝その回の机ファイルの前の向きの種類が 'shutter'（アプリの RoutePlanModal の buildStops と同じ見方）。
  const face = net.face;
  // 同じ机（館・列・番号が同じ a と b）は 1 か所にまとめる（アプリの buildStops と同じ見方）。desks[i]＝その机の一覧の位置。
  const byDesk = new Map();
  a.forEach((e, i) => { const k = deskOf(e.cell); if (!byDesk.has(k)) byDesk.set(k, []); byDesk.get(k).push(i); });
  const desks = [...byDesk.values()];
  const deskAt = (k) => { const e = a.find((x) => key(x.cell) === k); return e ? deskOf(e.cell) : ''; };
  if (S.start && S.end && deskAt(S.start) === deskAt(S.end)) { showErr('出発と終わりは別のサークルにしてください。'); return; }
  const stops = desks.map((g, i) => { const c = a[g[0]].cell; return { id: 'e' + i, hall: c.hall, col: c.col, n: c.n, star: g.some((i) => !!a[i].star), wall: ev.wallCol[c.hall] === c.col,
    shutter: TC.faceKind(face, c.hall, c.col, c.n) === 'shutter' }; });
  const W = weightsFor(ev.id, day);
  let P;
  try { P = prepare(net, W.weights, stops, W.transit, { edition: ev.id }); } catch (e) { showErr('計算できませんでした。ページを読み込み直してください。'); return; }

  let stopped = false, i = 0;
  S.busy = { cancel() { stopped = true; } };
  $('tGo').disabled = true; $('tBusy').hidden = false; $('tBar').style.width = '0%';
  const total = P.rows.length;
  const step = () => {
    if (stopped) return;
    const t0 = performance.now();
    while (i < total && performance.now() - t0 < 30) P.rows[i++]();
    $('tBar').style.width = (total ? Math.round(i / total * 100) : 100) + '%';
    if (i < total) { setTimeout(step, 0); return; }
    S.busy = null; $('tBusy').hidden = true;
    finish(P, a, sig, ev, desks);
    renderList();
    // 答えが画面の外（スマホでは入力欄の下）にある時だけ、答えまで送る
    const c = $('tResCard'), top = c.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.6) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  setTimeout(step, 0);
}

function appOrder(P, how, st, en) {
  let o = how.sel === 'pick' ? Plan.pickOrder(P, st) : Plan.greedyOrder(P, 'starFirst', st);
  if (st !== undefined) o = [st].concat(o);
  if (en !== undefined) o = o.filter((j) => j !== en).concat([en]);
  if (o.length < TC.MIN_STOPS) return { ok: false, reason: 'count' };
  let m = 0;
  for (let k = 1; k < o.length; k++) m += P.M[o[k - 1]][o[k]];
  if (!Number.isFinite(m)) return { ok: false, reason: 'unreachable' };
  return { ok: true, order: o, meters: m, method: how.sel };
}

function finish(P, a, sig, ev, desks) {
  const idx = P.stops.map((s) => Number(s.id.slice(1)));               // 置けた順 → 机の位置
  const lost = P.unplaced.flatMap((s) => desks[Number(s.id.slice(1))]).sort((x, y) => x - y); // 一覧の位置
  const pos = (k) => { if (!k) return undefined; const j = idx.findIndex((t) => desks[t].some((i) => key(a[i].cell) === k)); return j; };
  const st = pos(S.start), en = pos(S.end);
  const base = { sig, ev, entries: a.slice(), lost, idx, desks };
  if (st === -1 || en === -1) { S.result = { ...base, ok: false, why: 'ends-lost' }; renderResult(); return; }
  if (idx.length < TC.MIN_STOPS) { S.result = { ...base, ok: false, why: 'few' }; renderResult(); return; }
  // §27（D-5・C-10）：既定（欲張り・全部まとめて）はいちばん短い順。★を先に・厳選はアプリの計算部品（plan.js）のまま。出発と終わり（D-6）は残す
  const how = window.RouteOrderUI.eff(S.order, P.stops.some((s) => s.star));
  const r = how.sel === 'greedy' && how.mode === 'all' ? TC.solveTour(idx.length, (x, y) => P.M[x][y], { start: st, end: en }) : appOrder(P, how, st, en);
  if (!r.ok) { S.result = { ...base, ok: false, why: r.reason }; renderResult(); return; }
  const legs = [];
  for (let k = 1; k < r.order.length; k++) legs.push(P.M[r.order[k - 1]][r.order[k]]);
  const placedStops = r.order.map((j) => P.stops[j]);
  S.result = { ...base, ok: true, r, legs, time: estimateTime(r.meters, placedStops), kinds: P.stops.map((s) => (s.shutter ? 'shutter' : s.wall ? 'wall' : '')),
    day: S.day, vR: venueRoute(P, r.order) };
  renderResult();
}

// ── 地図と線（§27 ウ-3）：地図ルートの紙と同じ形の R を作って drawVenue に渡す。線＝アプリの計算部品の通路（新しい道は作らない） ──
function venueRoute(P, order) {
  const legsR = order.length >= 2 ? Plan.routeLegs(P, order) : [];
  return {
    net: S.net, P, order, keyOf: (s) => s.id, numByKey: new Map(order.map((j, k) => [P.stops[j].id, k + 1])), legs: legsR,
    lines: legsR.flatMap((L) => Router.polylines(L)), overlayPolys: legsR.flatMap((L) => Router.overlayPolylines(L, P.DG).polys),
    floorTags: legsR.length ? Floor.routeFloorTags(legsR, S.net) : [], sky: legsR.length ? Floor.skywalkTagsShown(Floor.skywalkLabels(legsR, S.net)) : [], unplacedKeys: [],
  };
}
const MAP_LEGEND = '赤い線＝ルート（点線は 2 階）／白い矢印＝進む向き／番号＝回る順（オレンジの丸は★のサークル）';
function mapCard(R) {
  const box = el('div', 'tmap');
  const vb = venueBox(R.vR.net), w = Math.max(280, Math.min($('tRes').clientWidth || 600, 900)), h = w * vb.h / vb.w;
  const cv = drawVenue(R.vR, { px: Math.round(Math.max(w, h) * Math.min(3, Math.max(2, window.devicePixelRatio || 1))), cssW: w, cssH: h });
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '回る順の地図');
  box.appendChild(cv);
  box.appendChild(el('div', 'lg', MAP_LEGEND));
  if (venuePinStyle(R.vR.P.stops.length).small) box.appendChild(el('div', 'lg', '回る所が多いので、地図の丸は小さくして番号を省いています。番号は下の一覧で読めます'));
  return box;
}
/** 紙（印刷・PDF）の中身＝地図ルートの紙と同じ形（route.js の buildPages）。1 枚目＝会場全体の地図、2 枚目から＝回る順の一覧 */
function paperModelOf(R) {
  const vb = venueBox(R.vR.net), last = R.r.order.length - 1, rows = [];
  R.r.order.forEach((j, k) => {
    for (const i of R.desks[R.idx[j]]) {
      const e = R.entries[i];
      const tag = k === 0 && S.start ? '［出発］' : k === last && S.end ? '［終わり］' : '';
      rows.push({ no: k + 1, place: placeText(e.cell), name: (e.name || '（名前なし）') + (tag ? '　' + tag : ''), star: !!e.star, done: !!e.visited });
    }
  });
  return {
    engine: true, blocks: [], aspect: vb.w / vb.h, pinSmall: venuePinStyle(R.vR.P.stops.length).small,
    evLabel: evName(R.ev) + ' ' + R.day + '日目（回る順）', listRows: rows,
    sum: { route: true, stops: R.r.order.length, meters: Math.round(R.r.meters), time: R.time, runs: [], unplaced: R.lost.map((t) => placeText(R.entries[t].cell)) },
    venueDraw: (px, type, q, box) => drawVenue(R.vR, { px, cssW: box.w, cssH: box.h }).toDataURL(type || 'image/png', q),
  };
}
function paperRow(R) {
  const row = el('div', 'tpaper');
  const RP = window.RoutePaper;
  const pdf = el('button', 'tpp', 'PDF を作る'), prn = el('button', 'tpp sub', 'ブラウザの印刷で出す');
  pdf.type = prn.type = 'button';
  const src = (btn) => ({ model: () => Promise.resolve(paperModelOf(R)), name: R.ev.id + '_' + R.day + '日目_回る順', btn });
  pdf.addEventListener('click', () => RP && RP.pdf(src(pdf)));
  prn.addEventListener('click', () => RP && RP.print(src(prn)));
  if (!RP) pdf.disabled = prn.disabled = true;
  row.appendChild(pdf); row.appendChild(prn);
  row.appendChild(el('div', 'lg', '紙の大きさ（A4／A3）は「印刷する（PDF）」で選んだ物と同じです。1 枚目＝地図、2 枚目から＝回る順の一覧です。'));
  return row;
}

// ── 答え ─────────────────────────────────────────────────────────────────
function renderResult() {
  const box = $('tRes'); box.textContent = '';
  const R = S.result;
  if (!R || R.ev !== S.ev) { $('tResCard').hidden = true; return; }
  $('tResCard').hidden = false;
  if (R.sig !== sigNow()) box.appendChild(el('div', 'stale', '入れたサークル・出発と終わり・日が変わりました。「回る順番を決める」で出し直せます。'));

  if (R.lost.length) {
    const w = el('div', 'stale');
    w.appendChild(el('b', null, '順番に入れられなかった配置があります'));
    w.appendChild(el('div', null, R.lost.map((t) => placeText(R.entries[t].cell)).join('、') + '（通路につながる場所が見つかりませんでした）'));
    box.appendChild(w);
  }
  if (!R.ok) {
    const msg = {
      'ends-lost': '出発か終わりに選んだ配置を順番に入れられませんでした。出発と終わりを選び直してください。',
      'few': '順番に入れられる配置が 2 か所に足りません。',
      'unreachable': '通路がつながらない区間があり、回る順番を出せませんでした。',
    }[R.why] || '回る順番を出せませんでした。';
    box.appendChild(el('p', 'err2', msg));
    return;
  }
  const { r, legs, time } = R;
  const head = el('div', 'rhead');
  const h = el('div'); h.appendChild(el('div', 'rt', r.order.length + ' か所を回る順番'));
  if (Number.isFinite(r.registeredMeters) && TC.roundMeters10(r.registeredMeters) - TC.roundMeters10(r.meters) >= 10) {
    h.appendChild(el('div', 'gain', '入れた順に回る（約 ' + fmtM(r.registeredMeters) + ' m）より約 ' + fmtM(TC.roundMeters10(r.registeredMeters) - TC.roundMeters10(r.meters)) + ' m 短い順番です'));
  }
  head.appendChild(h);
  head.appendChild(el('div', 'rm', '約 ' + fmtM(r.meters) + ' m'));
  box.appendChild(head);

  const tm = el('div', 'rtime');
  const [a1, a2] = time.total;
  tm.appendChild(el('b', null, '時間の目安　約 ' + (a1 === a2 ? hm(a1) : hm(a1) + '〜' + hm(a2))));
  // 内訳はアプリの「回る時間（目安）」と同じ 2 行（歩く／並ぶ・買う）。内訳が 0 件ならかっこごと出さない（アプリの queueText と同じ）。
  tm.appendChild(el('div', 'tw', '歩く 約 ' + (time.walk[0] === time.walk[1] ? hm(time.walk[0]) : hm(time.walk[0]) + '〜' + hm(time.walk[1])) + '（' + fmtM(r.meters) + ' m・分速 ' + WALK_SPEED_FAST + '〜' + WALK_SPEED_SLOW + ' m）'));
  const qd = [
    time.counts.wall ? '壁 ' + time.counts.wall + ' × ' + QUEUE_MIN.wall + ' 分' : '',
    time.counts.island ? '島 ' + time.counts.island + ' × ' + QUEUE_MIN.island + ' 分' : '',
    time.counts.shutter ? 'シャッター前 ' + time.counts.shutter + ' × ' + QUEUE_MIN.shutter + ' 分' : '',
  ].filter(Boolean).join('＋');
  tm.appendChild(el('div', 'tw', '並ぶ・買う 約 ' + hm(time.queue) + (qd ? '（' + qd + '）' : '')));
  box.appendChild(tm);
  if (R.vR) box.appendChild(mapCard(R));

  const warn = el('div', 'warn');
  warn.appendChild(el('b', null, 'このルートはあくまで参考です。当日の混雑・通行止め・スタッフの誘導によって変わります。'));
  warn.appendChild(el('div', null, '会場では必ずスタッフ・掲示の案内に従ってください。'));
  box.appendChild(warn);
  // s27_32：「あくまで参考」のすぐ下にも、紹介の赤い 1 行（37494c8）と同じ文言・同じ色で。リンクにはしない（ウェブ版に混雑の回避は入れない）
  const avoid = el('p', 'tavoid', 'アプリ版なら、混雑を避けた回る順も出せます');
  avoid.id = 'tAvoid';
  box.appendChild(avoid);

  const ol = el('ol', 'tord');
  r.order.forEach((j, k) => {
    const members = R.desks[R.idx[j]].map((i) => R.entries[i]);
    const li = el('li');
    const no = el('span', 'no' + (k === 0 && S.start ? ' st' : '') + (k === r.order.length - 1 && S.end ? ' en' : ''), String(k + 1));
    li.appendChild(no);
    const body = el('div', 'bd');
    let line;
    for (const e of members) { // 同じ机の a と b は 1 つの番号の下に 1 行ずつ。札は最後の行に付ける
      line = el('div', 'ln');
      line.appendChild(el('span', 'loc', placeText(e.cell)));
      line.appendChild(el('span', 'nm' + (e.name ? '' : ' none'), e.name || '（名前なし）'));
      body.appendChild(line);
    }
    // 札はアプリと同じ（シャッター前が先・シャッター前なら壁は出さない）。
    const kind = R.kinds && R.kinds[j];
    if (kind === 'shutter') line.appendChild(el('span', 'qb qsh', 'シャッター前 ' + QUEUE_MIN.shutter + ' 分'));
    else if (kind === 'wall') line.appendChild(el('span', 'qb qwl', '壁 ' + QUEUE_MIN.wall + ' 分'));
    if (k === 0 && S.start) line.appendChild(el('span', 'tag st', '出発'));
    if (k === r.order.length - 1 && S.end) line.appendChild(el('span', 'tag en', '終わり'));
    if (k < legs.length) body.appendChild(el('div', 'leg', '次まで 約 ' + fmtM(legs[k]) + ' m'));
    li.appendChild(body);
    ol.appendChild(li);
  });
  box.appendChild(ol);

  const how = {
    all: '並び方を全部（' + (r.tried || 0).toLocaleString('ja-JP') + ' 通り）試して、いちばん短い順を出しています。',
    exact: 'いちばん短い順を計算して出しています。',
    approx: '近い順に並べてから短く並べ直しています（14 か所以上は、いちばん短い順とは限りません）。',
  }[r.method] || '';
  if (R.vR) box.appendChild(paperRow(R));
  box.appendChild(el('p', 'sm', how + '距離＝会場の通路の長さ。時間の目安は歩く速さと、1 か所ごとの待ち時間の目安（壁 ' + QUEUE_MIN.wall + ' 分・島 ' + QUEUE_MIN.island + ' 分・シャッター前 ' + QUEUE_MIN.shutter + ' 分）から出しています。列・混雑・階段の上り下りは入れていません。'));
}

// ── 始める ───────────────────────────────────────────────────────────────
if (!TC || !EVENTS.length) {
  $('tour').textContent = '巡回ルートを読み込めませんでした。ページを読み込み直してください。';
} else {
  load();
  if (!S.ev) S.ev = pickDefaultEvent();
  buildEvents();
  $('tAdd').addEventListener('click', addOne);
  for (const id of ['tPlace', 'tName']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addOne(); } });
  $('tStart').addEventListener('change', onEnds);
  $('tEnd').addEventListener('change', onEnds);
  $('tGo').addEventListener('click', calc);
  $('tStop').addEventListener('click', () => { cancelCalc(); renderList(); });
  $('tName').maxLength = TC.NAME_MAX;
  setEvent(S.ev);
  placeSide();
}

// まとめたタブ（12-09・s27_26）：PC（901px 以上）は、回る順（#tOrdCard）と結果（#tResCard）を右の列（#tSideSlot）の上へ。
// 狭い画面では元の場所（地図の下）へ戻す。中身・id は同じ物を動かすだけ（見た目は :is(#tour,.tsc) で同じ）。
function placeSide() {
  const slot = $('tSideSlot');
  if (!slot) return;
  const cards = ['tOrdCard', 'tResCard'].map((id) => $(id)).filter(Boolean);
  const homes = cards.map((c) => { const h = document.createComment('home:' + c.id); c.parentNode.insertBefore(h, c); return h; });
  const mq = window.matchMedia('(min-width: 901px)');
  const put = () => cards.forEach((c, i) => { if (mq.matches) slot.appendChild(c); else homes[i].parentNode.insertBefore(c, homes[i].nextSibling); });
  put();
  if (mq.addEventListener) mq.addEventListener('change', put); else mq.addListener(put);
}
