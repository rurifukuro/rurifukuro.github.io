/**
 * guide.js — 地図ルートのページの「ホール間の道案内」タブ（#guide）。§27（C-11・2026-12-09）。
 *   アプリの巡回ルート画面の 2 つ目のタブ（HallGuideView・StartPicker）の形を写す：
 *     一番上の行の右端に「リセット」→ 出発のカード（出発の選び方）→ 行き先のカード（行き先の選び方）
 *     → まとめ（「{入口} まで」・約 m・歩く 約 a〜b 分）→ 地図（赤の実線＝1F／点線＝2F・● 出発・■ 着いた入口）
 *     → 道順（①②…・区間ごとに 約 m）→ ■「{入口} に着きます」→ 「案内はホールの入口までです…」。
 *   道の計算はアプリの hallGuide.ts の写し（tour-engine の Guide）だけ。🔴 新しい道は作らない（通路網が返す線だけを描く）。
 *   文言はアプリの i18n（src/i18n/map.json）の写し（tour-engine/strings.js）だけ。ここで文言を作らない。
 *   地図は地図ルートの紙の 1 枚目と同じ描き方（sheet-venue.js の drawVenue）を使い回す。
 *   何も保存しない（アプリと同じ）。登録サークル＝巡回ルートに入れた配置（この端末の中だけ）。登録者数は出さない。
 *   場所を指定して選ぶ：アプリは日・館・列・番号を選ぶ部品。Web は巡回ルートの配置の入れ方（1 行の入力・同じ読み方）を使う。
 */
import * as E from './tour-engine/index.js';
import { drawVenue } from './sheet-venue.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'torehan.tour.v1';
const G = E.Guide;
/* §34（2026-12-09 テイトさん「東の午前午後待機列から西南のホールを選ぶと、出発がリセットされる？」「ウェブ版だけ取り急ぎ直して」）：
   ホール間の道案内では、東の待機列から 東1〜8・西・南 のどこへも案内する（出発を消さない・候補から外さない）。
   道は今の通路網だけ（待機列の線はギャラリアの分かれ目で通路につながる）。西南の 2 つの入場の決まりは G.entryApplies のまま。
   tour-engine（アプリの複製）は変えない＝巡回ルートの東の待機列（東1〜7）は別の話。 */
const EAST_QUEUE_TO = /^(東[1-8]|西[1-4]|南[1-4])$/;
const entryOk = (entry, hall) => (entry === 'eastQueue' ? EAST_QUEUE_TO.test(hall) : G.entryApplies(entry, hall));
const ROUTE_LINE_COLOR = '#E11D48';   // アプリの ROUTE_LINE_COLOR
const GOAL = '#7C3AED';               // アプリの GUIDE_GOAL_COLOR
const GREEN = '#15803D';              // アプリの STATUS_GREEN
const ENTRY_KEY = { eastQueue: 'route_start_east_queue', westSouthEarly: 'route_start_west_south_early', westSouthGeneral: 'route_start_west_south_general' };
const ENTRY_DESC = { eastQueue: null, westSouthEarly: 'route_start_west_south_early_desc', westSouthGeneral: 'route_start_west_south_general_desc' };
const WIDE = window.matchMedia('(min-width: 900px)');   // 巡回ルートの .tlay と同じ境目
const circled = (k) => (k < 20 ? String.fromCharCode(0x2460 + k) : (k + 1) + '.');

// ── 文言（アプリの写し）。言語は §27-5 で足す。無い言語は日本語のまま ──
let LANG = 'ja';
export function setGuideLang(l) { LANG = l; if (V.ev) paint(); }
function t(k, p) {
  const e = E.STRINGS[k];
  const s = e ? (e[LANG] || e.ja) : k;
  return p ? s.replace(/\{(\w+)\}/g, (m, x) => (p[x] !== undefined ? String(p[x]) : m)) : s;
}
const tr = (k, p) => t(k, p);

const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const btn = (cls, txt, on) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', on); return b; };

// ── 状態（アプリの HallGuideView と同じ：出発・行き先・開いているか） ──
const V = { ev: null, net: null, pk: null, start: null, dest: null, pickOpen: true, destOpen: true, placeOpen: { start: false, dest: false } };

function tourEvent() {
  // §27（12-09）：巡回ルートと同じ＝データの中で一番新しいコミケ 1 回
  return (window.RouteCore && window.RouteCore.latestComiket(E.EVENTS)) || E.EVENTS[E.EVENTS.length - 1];
}
/** 登録サークル＝巡回ルートに入れた配置（同じ机は 1 つ・a/b が別のサークルの机は字なし＝アプリの circleStarts と同じ決め方）。 */
function rows() {
  let lists = {};
  try { lists = (JSON.parse(localStorage.getItem(STORE_KEY) || '{}').lists) || {}; } catch (e) { lists = {}; }
  const list = Array.isArray(lists[V.ev.id]) ? lists[V.ev.id] : [];
  const halls = hallsOf();
  const by = new Map();
  for (const x of list) {
    const c = x && x.cell;
    if (!c || !halls.includes(c.hall)) continue;
    const key = c.hall + '|' + c.col + '|' + c.n;
    const r = by.get(key);
    if (r) { r.sufs.push(c.suffix || ''); r.star = r.star || x.star === true; if (x.name) r.names.push(x.name); continue; }
    by.set(key, { key, hall: c.hall, col: c.col, n: c.n, label: G.spotLabel(c.hall, c.col, c.n), sufs: [c.suffix || ''], star: x.star === true, names: x.name ? [x.name] : [] });
  }
  for (const r of by.values()) if (r.sufs.length === 1) r.label += r.sufs[0];
  return [...by.values()].sort((a, b) => a.label.localeCompare(b.label, 'ja', { numeric: true }));
}
const hallsOf = () => (V.net ? V.ev.halls.filter((h) => !!V.net.halls[h]) : []);
const deskText = (rs, h, c, n) => { const r = rs.find((x) => x.hall === h && x.col === c && x.n === n); return r ? r.label : G.spotLabel(h, c, n); };
function startText(v, rs) {
  if (v.kind === 'hall') return t('hg_from_hall', { h: v.hall });
  if (v.kind === 'desk') return t('hg_from_at', { p: deskText(rs, v.hall, v.col, v.n) });
  return t(ENTRY_KEY[v.entry]);
}

// ── 出発／行き先の選び方（アプリの StartPicker と同じ並び：待機列→ホール→場所を指定→登録サークル） ──
function picker(mode, entries, value, onChange, rs) {
  const dest = mode === 'dest';
  const box = el('div', 'gpick');
  const heading = (title, cap) => { const h = el('div', 'gph'); h.setAttribute('role', 'heading'); h.append(el('b', '', title)); if (cap) h.append(el('span', '', cap)); return h; };
  const row = (label, on, onPress, opt) => {
    const b = btn('grow' + (on ? ' on' : ''), '', onPress);
    b.setAttribute(opt && opt.expanded !== undefined ? 'aria-expanded' : 'aria-pressed', String(opt && opt.expanded !== undefined ? opt.expanded : on));
    const top = el('span', 'gtop');
    top.append(el('span', 'gtt', label));
    const end = el('span', 'gend');
    if (on) end.append(el('span', 'gck', '✓'));
    if (opt && opt.expanded !== undefined) end.append(el('span', 'gtri', opt.expanded ? '▲' : '▼'));
    top.append(end); b.append(top);
    if (opt && opt.desc) b.append(el('span', 'gds', opt.desc));
    if (opt && opt.right !== undefined) b.append(el('span', 'grt', opt.right));
    return b;
  };
  if (!dest && entries.length) {
    box.append(heading(t('pick_sec_queue'), t('hg_cap_entry')));
    for (const e of entries) box.append(row(t(ENTRY_KEY[e]), !!value && value.kind === 'entry' && value.entry === e, () => onChange({ kind: 'entry', entry: e }), { desc: ENTRY_DESC[e] ? t(ENTRY_DESC[e]) : null }));
  }
  const halls = hallsOf();
  if (halls.length) {
    box.append(heading(t('pick_sec_hall'), t(dest ? 'hg_cap_hall_to' : 'hg_cap_hall')));
    const chips = el('div', 'gchips');
    for (const h of halls) {
      const on = !!value && value.kind === 'hall' && value.hall === h;
      const c = btn('gchip' + (on ? ' on' : ''), h, () => onChange({ kind: 'hall', hall: h }));
      c.setAttribute('aria-pressed', String(on));
      chips.append(c);
    }
    box.append(chips);
  }
  const isDesk = (h, c, n) => !!value && value.kind === 'desk' && value.hall === h && value.col === c && value.n === n;
  const placeOn = !!value && value.kind === 'desk' && !rs.some((r) => isDesk(r.hall, r.col, r.n));
  box.append(heading(t('pick_sec_place'), t('hg_cap_place')));
  const open = V.placeOpen[mode];
  box.append(row(t('hg_pick_place'), placeOn, () => { V.placeOpen[mode] = !open; paint(); }, { expanded: open }));
  if (open) {
    const pl = el('div', 'gplace');
    const inp = el('input', 'tin');
    inp.maxLength = 40; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.placeholder = ($('tPlace') && $('tPlace').placeholder) || '';
    inp.setAttribute('aria-label', t('hg_pick_place'));
    const go = btn('btn2 pri gwide', t(dest ? 'hg_place_go_to' : 'hg_place_go'), () => {
      const r = read(inp.value);
      if (!r) return;
      V.placeOpen[mode] = false;
      onChange({ kind: 'desk', hall: r.hall, col: r.col, n: r.n });
    });
    const sync = () => { go.disabled = !read(inp.value); };
    inp.addEventListener('input', sync);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !go.disabled) { e.preventDefault(); go.click(); } });
    sync();
    pl.append(inp, go, el('p', 'gtiny', t('hg_place_note')));
    box.append(pl);
  }
  if (rs.length) {
    box.append(heading(t('pick_sec_registered')));
    for (const r of rs) box.append(row(r.label, isDesk(r.hall, r.col, r.n), () => onChange({ kind: 'desk', hall: r.hall, col: r.col, n: r.n }), { right: (r.star ? '★ ' : '') + r.names.join(' / ') }));
  }
  return box;
}
/** 場所の 1 行を読む（巡回ルートの配置の入れ方と同じ読み方・その回の机に無ければ読めない）。 */
function read(s) {
  const r = window.TourCore.readEntry(s, '', { halls: hallsOf(), hasCell: (c) => !!E.deskFor(V.net, c.hall, c.col, c.n) });
  return r.ok ? r.entry.cell : null;
}

// ── 地図（地図ルートの紙の 1 枚目と同じ描き方） ──
function mapCanvas(route, toHall, cssW) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const r of Object.values(E.VENUE.halls)) { add(r[0], r[1]); add(r[2], r[3]); }
  for (const p of E.VENUE.paths) for (const q of p.pts) add(q[0], q[1]);
  for (const pl of route.polys) for (const q of pl.p) add(q[0], q[1]);
  const pad = 14, vb = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  const R = {
    net: V.net, P: null, lines: route.polys, keyOf: () => '',
    floorTags: E.Floor.routeFloorTags([route.leg], E.VENUE),
    sky: E.Floor.skywalkTagsShown(E.Floor.skywalkLabels([route.leg], E.VENUE)),
  };
  const cssH = cssW * vb.h / vb.w;
  return drawVenue(R, { vb, cssW, cssH, px: Math.round(Math.max(cssW, cssH) * Math.min(3, Math.max(2, window.devicePixelRatio || 1))), hi: toHall,
    marks: [{ x: route.leg.from.x, y: route.leg.from.y, kind: 'start' }, { x: route.leg.to.x, y: route.leg.to.y, kind: 'goal' }] });
}
/** 地図だけを渡す（巡回ルートの紙・PDF 用ではなく画面用）。 */
export function guideResult() {
  if (!V.net || !V.pk || !V.start || !V.dest) return null;
  const rs = rows();
  const destLabel = V.dest.kind === 'desk' ? deskText(rs, V.dest.hall, V.dest.col, V.dest.n) : undefined;
  return G.guideTo(V.net, V.pk.weights, V.pk.transit, V.start, V.dest, V.ev.id, destLabel);
}

// ── 画面 ──
function paint() {
  const root = $('guideBody');
  if (!root) return;
  root.textContent = '';
  if (!V.net || !V.pk) { const c = el('div', 'card'); c.append(el('p', 'gsm sub', t('hg_miss'))); root.append(c); return; }
  const rs = rows();
  const toHall = V.dest ? V.dest.hall : null;
  const allEntries = G.guideEntries(V.net, V.pk.weights, V.ev.id);
  const entries = allEntries.filter((e) => !toHall || entryOk(e, toHall));
  const res = guideResult();
  const route = res && res.kind === 'route' ? res : null;

  // 一番上の行（右端に「リセット」・両方選ぶ前は押せない）
  const rr = el('div', 'greset');
  const canReset = V.start !== null || V.dest !== null;
  const rb = btn('gout', t('map_reset'), () => { V.start = null; V.dest = null; V.pickOpen = true; V.destOpen = true; paint(); });
  rb.disabled = !canReset;
  rr.append(rb);

  const head = (label, val, has, open, toggle) => {
    const h = el('div', 'grb');
    const l = el('div', 'gl');
    l.append(el('b', 'gsm', label), el('span', 'gsm ' + (has ? 'pri' : 'sub'), val));
    h.append(l);
    if (has) { const b = btn('gout', open ? t('route_start_close') : t('route_start_change'), toggle); b.setAttribute('aria-expanded', String(open)); h.append(b); }
    return h;
  };
  const sc = el('div', 'card');
  sc.append(head(t('hg_from'), V.start ? startText(V.start, rs) : t('hg_choose'), V.start !== null, V.pickOpen, () => { V.pickOpen = !V.pickOpen; paint(); }));
  if (V.pickOpen || V.start === null) {
    sc.append(el('p', 'gtiny', t('hg_pick_prompt')));
    sc.append(picker('start', entries, V.start, (v) => { V.start = v; V.pickOpen = false; paint(); }, rs));
  }
  const dc = el('div', 'card');
  dc.append(head(t('hg_to'), V.dest ? (V.dest.kind === 'hall' ? V.dest.hall : deskText(rs, V.dest.hall, V.dest.col, V.dest.n)) : t('hg_pick_dest'), V.dest !== null, V.destOpen, () => { V.destOpen = !V.destOpen; paint(); }));
  if (V.destOpen || V.dest === null) {
    dc.append(picker('dest', [], V.dest, (v) => {
      if (V.start && V.start.kind === 'entry' && !entryOk(V.start.entry, v.hall)) { V.start = null; V.pickOpen = true; }
      V.dest = v; V.destOpen = false; paint();
    }, rs));
  }

  // まとめ
  const sum = el('div', 'card gsum');
  if (!res) sum.append(el('p', 'gsm sub', t('hg_empty')));
  else if (res.kind === 'sameHall') sum.append(el('p', 'gsm', t('hg_same_hall', { h: res.hall })));
  else if (res.kind === 'sameGroup') sum.append(el('p', 'gsm', t('hg_same_group', { g: G.renderTxt(tr, res.group, LANG === 'ja') })));
  else if (res.kind === 'sameSpot') sum.append(el('p', 'gsm', t('hg_same_spot')));
  else if (res.kind === 'miss') {
    sum.append(el('b', 'gsm', t('hg_miss')));
    if (res.why === 'start') sum.append(el('p', 'gsm sub', t('hg_miss_start')));
    if (res.why === 'dest') sum.append(el('p', 'gsm sub', t('hg_miss_dest')));
  } else {
    sum.append(el('b', 'gsm', t('hg_sum_to', { door: G.renderPhrase(tr, res.goal, LANG === 'ja') })));
    sum.append(el('div', 'gbig', Math.round(res.len) + ' m'));
    sum.append(el('p', 'gsm sub', t('hg_sum_walk', { a: res.minFast, b: res.minSlow })));
    for (const n of res.notes) sum.append(el('p', 'gtiny', tr(n)));
  }

  // 地図
  let mc = null;
  if (route) {
    mc = el('div', 'card gmap');
    const holder = el('div', 'gcv');
    mc.append(holder);
    const lg = el('div', 'glegend');
    const ln = el('span', 'gline'); ln.style.background = ROUTE_LINE_COLOR;
    const dl = el('span', 'gline dash'); dl.style.borderColor = ROUTE_LINE_COLOR;
    const dot = el('span', '', '●'); dot.style.color = GREEN;
    const sq = el('span', '', '■'); sq.style.color = GOAL;
    lg.append(ln, el('span', 'sub', '1F'), dl, el('span', 'sub', '2F'), dot, el('span', 'sub', t('hg_from')), sq, el('span', 'sub', t(V.dest && V.dest.kind === 'desk' ? 'hg_to' : 'hg_leg_goal')));
    mc.append(lg);
    mc.dataset.pending = '1';
  }
  // 道順
  let st = null;
  if (route) {
    st = el('div', 'card gsteps');
    st.append(el('b', 'gsm', t('hg_steps')));
    route.lines.forEach((l, k) => {
      const r = el('div', 'gstep');
      r.append(el('b', 'gno', circled(k)));
      const tx = el('span', 'gtx', G.renderPhrase(tr, l.ph, LANG === 'ja'));
      tx.append(el('span', 'sub', t('hg_about_m', { m: l.m })));
      r.append(tx); st.append(r);
    });
    const g = el('div', 'gstep goal');
    g.append(el('b', 'gno', '■'), el('b', 'gtx', t('hg_goal', { door: G.renderPhrase(tr, route.goal, LANG === 'ja') })));
    st.append(g);
  }
  const bottom = V.dest && V.dest.kind === 'desk' ? null : el('p', 'gtiny gbottom', t('hg_bottom'));

  // 並び（アプリと同じ：横に広い時は左に地図・右にカード）
  const wide = WIDE.matches;
  if (wide) {
    const lay = el('div', 'glay');
    const left = el('div', 'gleft'), right = el('div', 'gright');
    left.append(mc || sum);
    right.append(rr, sc, dc);
    if (mc) right.append(sum);
    if (st) right.append(st);
    if (bottom) right.append(bottom);
    lay.append(left, right);
    root.append(lay);
  } else {
    root.append(rr, sc, dc, sum);
    if (mc) root.append(mc);
    if (st) root.append(st);
    if (bottom) root.append(bottom);
  }
  if (mc) {
    const holder = mc.querySelector('.gcv');
    const w = Math.max(200, holder.clientWidth || mc.clientWidth - 12);
    const cv = mapCanvas(route, toHall, w);
    cv.className = 'gcanvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', t('hg_sum_to', { door: G.renderPhrase(tr, route.goal, LANG === 'ja') }));
    holder.append(cv);
    delete mc.dataset.pending;
  }
}

async function show() {
  const ev = tourEvent();
  if (!ev) return;
  if (!V.ev || V.ev.id !== ev.id) {
    V.ev = ev; V.start = null; V.dest = null; V.pickOpen = true; V.destOpen = true;
    V.net = await E.networkFor(ev.id);
    V.pk = E.defaultWeightsFor(ev.id);
  }
  paint();
}
window.addEventListener('torehan:mode', (e) => { if (e.detail === 'guide') show(); });
// 並びが変わる時だけ描き直す（地図は幅 100% で伸び縮みする）。innerWidth はスマホで中身の幅に引きずられるので使わない
WIDE.addEventListener('change', () => { if (!$('guide').hidden && V.ev) paint(); });
if (location.hash === '#guide') show();
// 試験用（check-route-guide）：選んだ状態を外から入れる
window.__guide = { set(start, dest) { V.start = start; V.dest = dest; V.pickOpen = !start; V.destOpen = !dest; paint(); }, show, V };
