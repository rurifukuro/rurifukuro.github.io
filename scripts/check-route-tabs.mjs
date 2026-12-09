#!/usr/bin/env node
// §27（2026-12-09）ルートのページのタブの名前が 2 段に折れていないかの検査。
//   テイトさんの指摘：「東ホールが無駄に2段になってるのが気になる」（ホールのタブ「東1・東2・東3」が 2 段に折れていた）。
// ■ 測る物：ルートのページ（/torehan/route/）で見えているタブ（.tabs の中の .tab）全部
//   ＝ルート｜ホール案内の切り替え・日のタブ・ホールのタブ・巡回ルートの日のタブ。
// ■ 測る組：maps/index.json の全部の回 × 全部の日 × 全部のホールのタブ（表示の保存 torehan.route.view.v1 で開く）
//   × 幅 2 つ（スマホ 375 px・PC 1280 px）。ページが選べない回を指定した時は、ページが出した回を測る。
// ■ 赤にする条件（どれか 1 つでも）
//   ① タブの名前の字が 2 行以上に並んでいる（字の行の上の端が 2 つ以上）
//   ② タブの並びが枠より広いのに、横にスクロールできない（overflow-x が auto／scroll でない）
//   ③ ホールのタブの字が 16 px より小さい（字を小さくして収めていない事）
//   ④ ページの読み込みで例外が出た
// ■ 自己試験：測った後に、スマホの幅で、タブを直す前の形（折り返す・幅を詰める）へわざと戻して測り直す。
//   赤にならなければ、測りが壊れているとして EXIT 2。
// 使い方：node scripts/check-route-tabs.mjs [public のフォルダ]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PUB = path.resolve(process.argv[2] || path.join(ROOT, 'public'));
const IDX = JSON.parse(fs.readFileSync(path.join(PUB, 'torehan', 'route', 'maps', 'index.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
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
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((b) => fs.existsSync(b));
if (!exe) { console.log('✖ ブラウザ（Edge／Chrome）が見つかりません'); process.exit(1); }
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'route-tabs-'));
const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });

// ページの中で測る（見えているタブ全部）
const MEASURE = `(() => {
  const out = [];
  for (const box of document.querySelectorAll('.tabs')) {
    if (!box.offsetParent && getComputedStyle(box).position !== 'fixed') continue;
    const cs = getComputedStyle(box);
    const over = box.scrollWidth > box.clientWidth + 1;
    if (over && !/auto|scroll/.test(cs.overflowX)) out.push('② 枠より広いのに横にスクロールできない：#' + (box.id || box.parentNode.id || '?') + '（' + box.scrollWidth + ' > ' + box.clientWidth + ' px）');
    for (const t of box.querySelectorAll('.tab')) {
      if (!t.offsetParent) continue;
      const r = document.createRange(); r.selectNodeContents(t);
      const tops = [];
      for (const q of r.getClientRects()) { if (q.width < 0.5 || q.height < 0.5) continue; if (!tops.some((y) => Math.abs(y - q.top) < 4)) tops.push(q.top); }
      if (tops.length > 1) out.push('① 2 段に折れている：#' + (box.id || '?') + ' 「' + t.textContent.trim() + '」（' + tops.length + ' 行）');
      if (box.id === 'grpTabs' && parseFloat(getComputedStyle(t).fontSize) < 16) out.push('③ ホールのタブの字が小さい：「' + t.textContent.trim() + '」' + getComputedStyle(t).fontSize);
    }
  }
  return out;
})()`;

let ws, code = 0;
try {
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) { try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} if (!port) await sleep(100); }
  let targets = [];
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch {} await sleep(200); }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300)); });
  const cmd = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  const WIDTHS = [{ w: 375, h: 812, mobile: true, name: 'スマホ 375 px' }, { w: 1280, h: 900, mobile: false, name: 'PC 1280 px' }];
  const open = async (view) => {
    await cmd('Page.navigate', { url: BASE }); await sleep(300);
    await evalJs(`localStorage.clear(); localStorage.setItem('torehan.route.view.v1', ${JSON.stringify(JSON.stringify(view))}); true`);
    await cmd('Page.navigate', { url: BASE });
    for (let i = 0; i < 60; i++) { await sleep(150); if (await evalJs(`!!document.querySelector('#grpTabs .tab')`)) break; }
    await sleep(300);
  };
  const bad = [];
  let n = 0;
  for (const W of WIDTHS) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: W.w, height: W.h, deviceScaleFactor: 1, mobile: W.mobile });
    for (const e of IDX.events) for (const d of e.days) for (const g of d.groups) {
      errs.length = 0;
      await open({ ev: e.id, day: d.day, gk: g.key });
      const shown = await evalJs(`[...document.querySelectorAll('#grpTabs .tab.on')].map((t) => t.textContent).join('')`);
      const r = await evalJs(MEASURE); n++;
      for (const x of r) bad.push(W.name + '・' + e.id + ' ' + d.day + '日目 ' + g.key + '（表示 ' + shown + '）：' + x);
      for (const x of errs) bad.push(W.name + '・' + e.id + '：④ 例外 ' + x);
    }
  }
  const uniq = [...new Set(bad)];
  // 自己試験：スマホの幅で、直す前の形（折り返す・幅を詰める）へ戻して測り直す
  await cmd('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  const last = IDX.events.filter((e) => /^C\d+$/.test(e.id)).sort((a, b) => +b.id.slice(1) - +a.id.slice(1))[0] || IDX.events[0];
  await open({ ev: last.id, day: last.days[0].day, gk: last.days[0].groups[0].key });
  await evalJs(`(() => { const st = document.createElement('style'); st.textContent = '.tabs{overflow:visible!important}.tab{white-space:normal!important;flex:1 1 0!important;min-width:0!important}'; document.head.appendChild(st); true; })()`);
  await sleep(200);
  const self = await evalJs(MEASURE);
  console.log('測った組 ' + n + '（回 ' + IDX.events.length + '・幅 2）');
  if (!self.length) { console.log('✖ 自己試験：直す前の形に戻しても赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の形では ' + self.length + ' 件の赤（例：' + self[0] + '）');
  if (uniq.length) { console.log('✖ タブ ' + uniq.length + ' 件'); for (const x of uniq.slice(0, 40)) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：ルートのページのタブは、スマホ 375 px と PC 1280 px で、どの回・どの日・どのホールでも 1 段');
} catch (e) {
  console.log('✖ ' + (e && e.message)); code = 1;
} finally {
  try { ws && ws.close(); } catch {}
  proc.kill(); server.close();
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
process.exit(code);
