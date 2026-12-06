#!/usr/bin/env node
/**
 * ルート Web 版（/torehan/route/）の紙の検査（2026-12-06 新設・§12-4）
 *
 * ■ 何を守るか
 *   紙（A4 横・A3 横 1 枚）の「地図の下の欄」（並び イ の時は 回る順番・出発・見かた／並び ア の時は右の欄）が、
 *   紙の下の線（作成日時の行の上の線＝.ft の上の端）より下へ出ないこと。
 *   bfd54f4（並び イ）で、右の細い欄の「見かた」が折り返して欄が下の線を横切っていた（A4 3.5mm・A3 2.5mm）。
 *   それまでの測り（紙 .sh からのはみ出し・回る順番の欄 .lg の中のはみ出し）はどちらも 0 と出て、見落とした。
 *   ここでは欄の中身の下の端を直接測る。
 *
 * ■ 測る組（全部の組み合わせ）
 *   地図 2 つ（C108 1 日目 東1・東2・東3＝横÷縦 2.01／VG12 1 日目 第一展示場＝3.24）×
 *   か所 12・21・40・110 × 紙 A4・A3 ×「ブラウザの印刷で出す」と「PDF を作る」の 2 つの組み（字が違う）。
 *   サークルは架空の「サンプル01〜」だけ。実際にルートを引いてから組む。
 *
 * ■ 赤にする条件（どれか 1 つでも）
 *   ① 欄の中身の下の端 − 紙の下の線 > 0
 *   ② 欄の中身の下の端 − 紙の中身の欄（.bd）の下の端 > 0（下の線との間の 3mm の空きを食っている）
 *   ③ 紙（.sh）の中身が紙の外へ出ている（scrollHeight > clientHeight）
 *   どれも許容は 0.05mm（ブラウザの小数の丸め）だけ。
 *
 * ■ 自己試験（2026-12-06 追加）
 *   「印刷」の組みごとに、測った後の紙をわざと壊して測り直す（回る順の欄へ紙より 10mm 高い箱を入れる→①②、
 *   紙の中へ紙より 10mm 高い箱を足す→③）。どれか 1 つでも赤にならなければ、測りが壊れているとして EXIT 2。
 *   壊した紙はその場で戻し、次の組みでは組み直すので、本番の測りには混ざらない。
 *
 * ■ 動かし方
 *   npm run check:route-sheet
 *   ブラウザ＝Edge（既定の場所）。別の Chromium 系を使う時は ROUTE_SHEET_BROWSER にその exe のパス。
 *   public/ をこの検査の中の小さなサーバーで配る（外へはつながない）。
 *   EXIT 0＝全部収まった／1＝はみ出しあり／2＝測れなかった（ブラウザが無い・ルートが引けない等）。
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(fileURLToPath(new URL('.', import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const ROUTE_DIR = path.join(PUB, 'torehan', 'route');
const TOL_MM = 0.05;
const NS = [12, 21, 40, 110];
const PAPERS = ['A4', 'A3'];
const MODES = ['print', 'pdf'];
const MAPS = [
  { ev: 'C108', day: 1, gk: '東1|東2|東3', label: 'C108 1日目 東1〜3' },
  { ev: 'VG12', day: 1, gk: '第一展示場', label: 'VG12 1日目 第一展示場' },
];
const BROWSERS = [
  process.env.ROUTE_SHEET_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium',
].filter(Boolean);

const fail2 = (msg) => { console.error('check:route-sheet 測れませんでした: ' + msg); process.exit(2); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 地図を選ぶ（maps/index.json から） ──
const IDX = JSON.parse(fs.readFileSync(path.join(ROUTE_DIR, 'maps', 'index.json'), 'utf8'));
for (const M of MAPS) {
  const e = IDX.events.find((x) => x.id === M.ev);
  const d = e && e.days.find((x) => x.day === M.day);
  const g = d && d.groups.filter((x) => x.key === M.gk);
  if (!g || g.length !== 1) fail2(`${M.label} の地図が maps/index.json に 1 つだけありません`);
  M.file = g[0].file;
  M.map = JSON.parse(fs.readFileSync(path.join(ROUTE_DIR, 'maps', M.file), 'utf8'));
}
function plan(M, n) { // 地図の机を等間隔に拾う（同じ地図・同じ n なら毎回同じ登録）
  const cells = M.map.cells, step = Math.max(1, Math.floor(cells.length / n)), seen = new Set(), cs = [];
  for (let i = 0; cs.length < n && i < cells.length * 2; i += step) {
    const c = cells[i % cells.length], k = c[4] + '-' + c[5] + '-' + c[6];
    if (seen.has(k)) { i++; continue; } seen.add(k);
    const no = String(cs.length + 1).padStart(2, '0');
    cs.push({ id: 'x' + no, day: M.day, gk: M.gk, hall: M.map.halls[c[4]], col: c[5], spot: c[6], ab: '', name: 'サンプル' + no, star: cs.length % 4 === 1, visited: false, notes: '' });
  }
  if (cs.length !== n) fail2(`${M.label} で ${n} か所を拾えませんでした（${cs.length}）`);
  return { circles: cs, start: {}, back: false, pens: {}, routes: {} };
}

// ── public/ を配る小さなサーバー（127.0.0.1 だけ） ──
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(PUB, p);
  if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/torehan/route/`;

// ── ブラウザ（ヘッドレス） ──
const exe = BROWSERS.find((b) => fs.existsSync(b));
if (!exe) { server.close(); fail2('Edge／Chrome が見つかりません（ROUTE_SHEET_BROWSER に exe のパスを入れてください）'); }
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'route-sheet-'));
const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let ws = null;
const cleanup = async () => { try { ws && ws.close(); } catch {} proc.kill(); server.close(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} };
let code = 2;
try {
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) { try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} if (!port) await sleep(100); }
  if (!port) throw new Error('ブラウザのデバッグの口が開きませんでした');
  let targets = [];
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch {} await sleep(200); }
  const pg = targets.find((t) => t.type === 'page');
  if (!pg) throw new Error('ブラウザのページが見つかりません');
  ws = new WebSocket(pg.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  });
  const cmd = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1700, height: 1200, deviceScaleFactor: 1, mobile: false });

  // 組まれた紙を測る（mm）。地図の描かれる大きさは地図の欄の中身の箱に contain で収めた大きさ（画像の読み込みを待たない）
  const MEASURE = `function (sh, mw, mh) {
    var PX = 25.4 / 96, q = function (s) { return sh.querySelector(s); };
    var bd = q('.bd'), rt = q('.rt'), ft = q('.ft'), mp = q('.mp'), bot = -Infinity;
    for (var i = 0; i < rt.children.length; i++) bot = Math.max(bot, rt.children[i].getBoundingClientRect().bottom);
    var cs = getComputedStyle(mp);
    var w = mp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = mp.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var k = Math.min(w / mw, h / mh), L = window.ROUTE_WEIGHTS.labelSize;
    var c = document.createElement('canvas').getContext('2d'); c.font = 'bold ' + L + 'px sans-serif';
    var mt = c.measureText('8');
    var r1 = function (v) { return Math.round(v * 100) / 100; };
    return { lay: bd.classList.contains('i') ? 'イ' : 'ア', pastLine: r1((bot - ft.getBoundingClientRect().top) * PX), pastBd: r1((bot - bd.getBoundingClientRect().bottom) * PX),
      shOver: r1((sh.scrollHeight - sh.clientHeight) * PX), mapW: r1(mw * k * PX), mapH: r1(mh * k * PX), digit: r1((mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) * k * PX),
      rows: sh.querySelectorAll('ol li').length, more: (q('.more') || {}).textContent || '', pdf: sh.classList.contains('pdf') };
  }`;
  const rows = [];
  let selfOk = 0;
  for (const M of MAPS) {
    for (const n of NS) {
      await cmd('Page.navigate', { url: BASE }); await sleep(800);
      await evalJs(`localStorage.clear(); localStorage.setItem('torehan.route.view.v1', ${JSON.stringify(JSON.stringify({ ev: M.ev, day: M.day, gk: M.gk }))}); localStorage.setItem('torehan.route.plan.v1:${M.ev}', ${JSON.stringify(JSON.stringify(plan(M, n)))}); true`);
      await cmd('Page.navigate', { url: BASE }); await sleep(1500);
      const ok = await evalJs(`(async () => { window.confirm = () => true; window.alert = () => {}; document.getElementById('routeBtn').click(); for (let i = 0; i < 240; i++) { await new Promise(r => setTimeout(r, 500)); const s = document.getElementById('routeSum'); if (!s.hidden && s.textContent) return true; } return false; })()`);
      if (!ok) throw new Error(`${M.label}・${n} か所：ルートが 120 秒で引けませんでした`);
      for (const pz of PAPERS) {
        for (const mode of MODES) {
          const r = await evalJs(`(async () => {
            const meas = ${MEASURE};
            window.print = function () {};
            /* 「ブラウザの印刷で出す」も <a> なので、保存の a.click() を止めるのは PDF の組みの間だけ */
            if (!window.__ock) window.__ock = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = ${JSON.stringify(mode)} === 'pdf' ? function () {} : window.__ock;
            document.querySelector('#paperSeg [data-paper=${pz}]').click();
            const host = document.getElementById('sheet');
            if (${JSON.stringify(mode)} === 'print') {
              document.getElementById('printLnk').click();
              const sh = host.querySelector('.sh');
              if (!sh) return { err: '紙が組まれませんでした（' + ((document.getElementById('toast') || {}).textContent || '知らせ無し') + '）' };
              const base = meas(sh, ${M.map.w}, ${M.map.h});
              /* 自己試験：組み上がった紙をわざと壊して、①②③ が赤を出せることを確かめる（測った後・この紙はこの後捨てる） */
              /* ①②：回る順の欄（.rt＝縦の flex）へ紙より 10mm 高い箱を入れる（ほかの箱が縮んでも吸い込めない高さ） */
              const rtEl = sh.querySelector('.rt'), mm10 = 10 * 96 / 25.4;
              const tall = document.createElement('div'); tall.style.cssText = 'flex:none;min-height:0;height:' + (sh.clientHeight + mm10) + 'px';
              rtEl.appendChild(tall);
              const t1 = meas(sh, ${M.map.w}, ${M.map.h});
              tall.remove();
              const pad = document.createElement('div'); pad.style.cssText = 'flex:none;height:' + (sh.clientHeight + mm10) + 'px';
              sh.appendChild(pad);
              const t2 = meas(sh, ${M.map.w}, ${M.map.h});
              pad.remove();
              base.self = { line: t1.pastLine, bd: t1.pastBd, over: t2.shOver };
              return base;
            }
            let got = null;
            const mo = new MutationObserver(() => { const sh = host.querySelector('.sh.pdf'); if (sh && !got) got = meas(sh, ${M.map.w}, ${M.map.h}); });
            mo.observe(host, { childList: true });
            const b = document.getElementById('pdfBtn');
            if (b.offsetParent === null) { mo.disconnect(); return { err: 'PDF のボタンが出ていません' }; }
            b.click();
            for (let i = 0; i < 240 && !(got && !b.disabled); i++) await new Promise(r => setTimeout(r, 250));
            mo.disconnect();
            return got || { err: 'PDF の紙を測れませんでした' };
          })()`);
          if (r.err) throw new Error(`${M.label}・${n} か所・${pz}・${mode}：${r.err}`);
          if (mode === 'pdf' && !r.pdf) throw new Error(`${M.label}・${n} か所・${pz}：PDF の組み（.sh.pdf）ではありませんでした`);
          if (mode === 'print') {
            const s = r.self;
            if (!(s && s.line > TOL_MM && s.bd > TOL_MM && s.over > TOL_MM)) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で赤を出せませんでした（わざと紙より 10mm 高い箱を入れた紙で ① ${s && s.line}mm・② ${s && s.bd}mm・③ ${s && s.over}mm）＝この検査の測りが壊れています`);
            selfOk++;
          }
          const bad = [];
          if (r.pastLine > TOL_MM) bad.push(`欄が下の線より ${r.pastLine}mm 下へ出ている`);
          if (r.pastBd > TOL_MM) bad.push(`欄が紙の中身の欄より ${r.pastBd}mm 下へ出ている`);
          if (r.shOver > TOL_MM) bad.push(`紙の中身が紙の外へ ${r.shOver}mm 出ている`);
          rows.push({ map: M.label, n, pz, mode, ...r, bad });
          console.log(`${bad.length ? '✗' : '✓'} ${M.label}・${String(n).padStart(3)} か所・${pz}・${mode === 'pdf' ? 'PDF ' : '印刷'}・${r.lay}｜地図 ${r.mapW}×${r.mapH}mm・番号の字 ${r.digit}mm｜欄の下の端−下の線 ${r.pastLine}mm・−中身の欄 ${r.pastBd}mm${bad.length ? '｜' + bad.join('／') : ''}`);
        }
      }
    }
  }
  if (errs.length) throw new Error('ページでエラー：' + errs.slice(0, 3).join(' / '));
  const red = rows.filter((x) => x.bad.length);
  console.log(`\ncheck:route-sheet ${rows.length} 組を測りました。はみ出し ${red.length} 組。自己試験（わざと壊した紙で ①②③ が赤になる）${selfOk} 組とも通りました。`);
  if (process.env.ROUTE_SHEET_JSON) fs.writeFileSync(process.env.ROUTE_SHEET_JSON, JSON.stringify(rows, null, 1));
  code = red.length ? 1 : 0;
} catch (e) {
  console.error('check:route-sheet 測れませんでした: ' + (e && e.message ? e.message : e));
  code = 2;
} finally {
  await cleanup();
}
process.exit(code);
