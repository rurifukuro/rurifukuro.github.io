// ルートのページ（/torehan/route/）をヘッドレスの Edge／Chrome で開いて測るための共通の部品（§27・2026-12-09）。
//   check-route-latest-event・check-route-day-hall・check-route-hall-order が使う。
//   openRoutePage(公開フォルダ) → { evalJs, cmd, open(localStorage の中身, 幅), errs, close }
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

/** git の版 sha の public を一時フォルダへ出す（自己試験で「直す前の中身」を測る用）。 */
export function oldPublic(sha) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-old-'));
  const tar = execFileSync('git', ['-C', ROOT, 'archive', '--format=tar', sha, 'public/torehan'], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-x'], { cwd: dir, input: tar, maxBuffer: 1 << 30 }); // -C に C: の道を渡すと Git の tar が読めない
  return { pub: path.join(dir, 'public'), cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
}

/** opts.flags＝この検査だけ足す Chrome の引数（例：絵を画素で比べる検査は GPU の描き方の揺れを避けて、software 描画で開く） */
export async function openRoutePage(PUB, opts = {}) {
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
  const exe = [process.env.ROUTE_SHEET_BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((b) => fs.existsSync(b));
  if (!exe) { server.close(); throw new Error('ブラウザ（Edge／Chrome）が見つかりません'); }
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'route-page-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', ...(opts.flags || []), 'about:blank'], { stdio: 'ignore' });
  let ws;
  const close = () => { try { ws && ws.close(); } catch {} proc.kill(); server.close(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} };
  try {
    let port = 0;
    for (let i = 0; i < 100 && !port; i++) { try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} if (!port) await sleep(100); }
    let targets = [];
    for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch {} await sleep(200); }
    ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  } catch (e) { close(); throw e; }
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300)); });
  const cmd = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result.value; };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  /** localStorage を ls にしてから開き直す。w＝画面の幅（既定 1280）。地図ルートのホールのタブと巡回ルートの日のタブが出るまで待つ。 */
  const open = async (ls = {}, w = 1280) => {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: w < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: w < 768 });
    await cmd('Page.navigate', { url: BASE }); await sleep(250);
    await evalJs(`localStorage.clear(); ${Object.entries(ls).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(typeof v === 'string' ? v : JSON.stringify(v))});`).join(' ')} true`);
    errs.length = 0;
    await cmd('Page.navigate', { url: BASE });
    for (let i = 0; i < 80; i++) { await sleep(150); if (await evalJs(`!!document.querySelector('#grpTabs .tab') && !!document.querySelector('#tDays .tab')`)) break; }
    await sleep(400);
  };
  return { evalJs, cmd, open, errs, close, BASE };
}
