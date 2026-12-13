/**
 * check-route-start-kinds.mjs — §37（2026-12-13）出発（地図ルートの #startSel）を、アプリと同じく待機列・ホールからも選べること。
 *   ① 選ぶ欄の見出し（optgroup）の並び＝おまかせで選ぶ → 待機列から選ぶ → ホールから選ぶ → 場所を指定して選ぶ → 登録サークルから選ぶ
 *      （字はアプリの map.json の ja＝tour-engine/strings.js の pick_sec_*）
 *   ② おまかせ・待機列 3 つの字と、待機列の注記（route_start_queue_note）がアプリと同じ・注記が見えている
 *   ③ ホールから選ぶ＝その日の全ホール（東→西→南・番号順）・「（仮）」「最短」が無い
 *   ④ 待機列を選ぶ＝保存は {type:'queue'}・出発の点は地図の中で、行き先の館（東の待機列なら東1〜3）の机の近く・開き直しても選んだまま
 *   ⑤ 今の地図のホールを選ぶ＝出発の点はその館の机の真ん中（机の外枠の中心）／ほかの地図のホール（東7）＝点は地図の中
 *   ⑥ おまかせに戻す＝保存から消える
 *   ⑦ エンジンに無い回（C107）＝待機列は出さず、ホールは地図の館だけ
 *   ⑧ ページの例外が無い
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = 'f56dd30';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    await pg.open({}, 1280);
    await sleep(800);
    const ev = await pg.evalJs(`(document.getElementById('evHead').textContent.match(/C[0-9]+/) || [''])[0]`);
    const info = JSON.parse(await pg.evalJs(`fetch('maps/index.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => {
      const e = j.events.find((x) => x.id === '${ev}'), d = e && e.days.find((x) => x.day === 1);
      const g = d && d.groups.find((x) => x.halls.includes('東1'));
      const halls = []; (d ? d.groups : []).forEach((x) => x.halls.forEach((h) => { if (!halls.includes(h)) halls.push(h); }));
      const o = j.events.find((x) => x.id === 'C107'), od = o && o.days.find((x) => x.day === 1), og = od && od.groups[0];
      return JSON.stringify({ gk: g ? g.key : '', file: g ? g.file : '', halls, c107: og ? { file: og.file, halls: og.halls, all: (() => { const a = []; od.groups.forEach((x) => x.halls.forEach((h) => { if (!a.includes(h)) a.push(h); })); return a; })() } : null });
    })`));
    const plan = { v: 1, circles: [3, 15, 30].map((n, i) => ({ id: 'x' + i, day: 1, gk: info.gk, hall: '東1', col: 'ア', spot: n, ab: 'a', name: '', star: false, visited: false, notes: '' })), start: {}, back: false, pens: {}, routes: {}, updated: 1 };
    const LS = { ['torehan.route.plan.v1:' + ev]: JSON.stringify(plan), 'torehan.route.view.v1': JSON.stringify({ ev, day: 1, gk: info.gk }) };
    await pg.open(LS, 1280);
    const read = () => pg.evalJs(`(() => { const s = document.getElementById('startSel'), n = document.getElementById('startNote');
      return JSON.stringify({ groups: [...s.querySelectorAll('optgroup')].map((g) => ({ label: g.label, opts: [...g.children].map((o) => [o.value, o.textContent]) })),
        all: [...s.options].map((o) => o.textContent), val: s.value, note: n ? n.textContent : null, noteShown: !!(n && !n.hidden && n.getBoundingClientRect().height > 0),
        xy: window.__routeStartXY ? window.__routeStartXY() : null }); })()`);
    let r = null;
    for (let i = 0; i < 40; i++) { r = JSON.parse(await read()); if (r.groups.some((g) => g.opts.some((o) => o[0].startsWith('hall:')))) break; await sleep(250); }
    const J = await import('file:///' + path.join(pub, 'torehan/route/tour-engine/strings.js').replace(/\\/g, '/') + '?t=' + Date.now()).catch(() => null)
      || await import('file:///' + path.join(ROOT, 'public/torehan/route/tour-engine/strings.js').replace(/\\/g, '/'));
    const ja = (k) => J.STRINGS[k].ja;
    // ①
    const want = ['pick_sec_auto', 'pick_sec_queue', 'pick_sec_hall', 'pick_sec_place', 'pick_sec_registered'].map(ja);
    const got = r.groups.map((g) => g.label);
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push('① 見出しの並びが ' + (got.join('→') || '（見出し無し）') + '（期待 ' + want.join('→') + '）');
    const grp = (k) => r.groups.find((g) => g.label === ja(k)) || { opts: [] };
    // ②
    const auto = grp('pick_sec_auto').opts;
    if (!(auto.length === 1 && auto[0][0] === 'auto' && auto[0][1] === ja('route_start_auto'))) bad.push('② おまかせが ' + JSON.stringify(auto));
    const q = grp('pick_sec_queue').opts.map((o) => o[1]);
    const qWant = ['route_start_east_queue', 'route_start_west_south_early', 'route_start_west_south_general'].map(ja);
    if (JSON.stringify(q) !== JSON.stringify(qWant)) bad.push('② 待機列が ' + (q.join('／') || '（無し）') + '（期待 ' + qWant.join('／') + '）');
    if (r.note !== ja('route_start_queue_note') || !r.noteShown) bad.push('② 待機列の注記が「' + r.note + '」' + (r.noteShown ? '' : '（見えていない）'));
    // ③
    const hs = grp('pick_sec_hall').opts.map((o) => o[1]);
    const AREA = '東西南';
    info.halls.sort((x, y) => AREA.indexOf(x[0]) - AREA.indexOf(y[0]) || parseInt(x.slice(1), 10) - parseInt(y.slice(1), 10)); // 東→西→南・番号順（ホールのタブと同じ並び）
    if (JSON.stringify(hs) !== JSON.stringify(info.halls)) bad.push('③ ホールが ' + (hs.join('・') || '（無し）') + '（期待 ' + info.halls.join('・') + '）');
    if (r.all.some((t) => /（仮）|最短/.test(t)) || /最短/.test(r.note || '')) bad.push('③ 「（仮）」か「最短」がある');
    if (r.val !== 'auto' || !r.xy) bad.push('③ 開いた時の選択が ' + r.val + '・点 ' + JSON.stringify(r.xy));
    // 地図の机（今の地図）
    const M = JSON.parse(await pg.evalJs(`fetch('maps/${info.file}').then((r) => r.json()).then((m) => { const box = {};
      m.halls.forEach((h, hi) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const c of m.cells) if (c[4] === hi) { x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[0] + c[2]); y1 = Math.max(y1, c[1] + c[3]); } if (x1 > x0) box[h] = [x0, y0, x1, y1]; });
      return JSON.stringify({ w: m.w, h: m.h, box }); })`));
    const pick = async (v) => { await pg.evalJs(`(() => { const s = document.getElementById('startSel'); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event('change')); return true; })()`); await sleep(300); return JSON.parse(await read()); };
    const saved = () => pg.evalJs(`JSON.stringify((JSON.parse(localStorage.getItem(${JSON.stringify('torehan.route.plan.v1:' + ev)}) || '{}').start || {})[${JSON.stringify('1|' + info.gk)}] || null)`);
    const inMap = (p) => p && p.x >= 0 && p.y >= 0 && p.x <= M.w && p.y <= M.h;
    const distBox = (p, b) => Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[2]), Math.max(b[1] - p.y, 0, p.y - b[3]));
    // ④
    let a = await pick('queue:eastQueue');
    const sq = JSON.parse(await saved());
    if (!sq || sq.type !== 'queue' || sq.q !== 'eastQueue') bad.push('④ 東の待機列の保存が ' + JSON.stringify(sq));
    const near = ['東1', '東2', '東3'].filter((h) => M.box[h]).map((h) => distBox(a.xy || { x: -1e9, y: -1e9 }, M.box[h]));
    const diag = Math.hypot(M.w, M.h);
    if (!inMap(a.xy) || !near.length || Math.min(...near) > diag * 0.1) bad.push('④ 東の待機列の点 ' + JSON.stringify(a.xy) + ' が地図の中で東1〜3の机の近くに無い（地図 ' + M.w + '×' + M.h + '）');
    const qxy = a.xy;
    await pg.open(Object.assign({}, LS, { ['torehan.route.plan.v1:' + ev]: JSON.stringify(Object.assign({}, plan, { start: { ['1|' + info.gk]: { type: 'queue', q: 'eastQueue' } } })) }), 1280);
    for (let i = 0; i < 40; i++) { a = JSON.parse(await read()); if (a.groups.some((g) => g.opts.some((o) => o[0].startsWith('hall:')))) break; await sleep(250); }
    await sleep(300); a = JSON.parse(await read());
    if (a.val !== 'queue:eastQueue' || !qxy || !a.xy || Math.hypot(a.xy.x - qxy.x, a.xy.y - qxy.y) > 0.5) bad.push('④ 開き直した後の選択が ' + a.val + '・点 ' + JSON.stringify(a.xy));
    // ⑤
    const mh = ['東2', '東1', '東3'].find((h) => M.box[h]);
    if (mh) {
      a = await pick('hall:' + mh);
      const b = M.box[mh], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      if (!a.xy || Math.hypot(a.xy.x - cx, a.xy.y - cy) > 1) bad.push('⑤ ' + mh + ' の点 ' + JSON.stringify(a.xy) + ' が机の真ん中（' + cx + ',' + cy + '）でない');
      if (JSON.stringify(JSON.parse(await saved())) !== JSON.stringify({ type: 'hall', h: mh })) bad.push('⑤ ' + mh + ' の保存が ' + (await saved()));
    }
    if (info.halls.includes('東7') && !M.box['東7']) {
      a = await pick('hall:東7');
      if (a.val !== 'hall:東7' || !inMap(a.xy)) bad.push('⑤ 東7（ほかの地図）の点 ' + JSON.stringify(a.xy) + ' が地図の中に無い');
    }
    // ⑥
    a = await pick('auto');
    if ((await saved()) !== 'null' || a.val !== 'auto') bad.push('⑥ おまかせに戻しても保存が ' + (await saved()));
    // ⑦
    if (info.c107) {
      const c = JSON.parse(await pg.evalJs(`(async () => { if (!window.RouteStartKinds) return JSON.stringify(null);
        const m = await fetch('maps/${info.c107.file}').then((r) => r.json());
        return JSON.stringify(await window.RouteStartKinds.startPoints('C107', ${JSON.stringify(info.c107.all)}, m)); })()`));
      if (!c) bad.push('⑦ RouteStartKinds が無い');
      else {
        if (Object.keys(c.queue).length) bad.push('⑦ C107 に待機列 ' + Object.keys(c.queue).join('・'));
        if (JSON.stringify(Object.keys(c.hall)) !== JSON.stringify(info.c107.halls)) bad.push('⑦ C107 のホールが ' + Object.keys(c.hall).join('・') + '（期待 ' + info.c107.halls.join('・') + '）');
      }
    }
    for (const x of pg.errs) bad.push('⑧ 例外 ' + x);
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = await measure(PUB);
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = await measure(old.pub); } finally { old.cleanup(); }
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：出発はおまかせ→待機列→ホール→場所→登録サークルの順（字はアプリと同じ）・待機列とホールの点は地図の中で選んだ所・おまかせで保存が消える・C107 は待機列なし');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
