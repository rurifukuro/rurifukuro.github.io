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
 *   地図 2 つ（C109 1 日目 東1・東2・東3＝横÷縦 2.08／C109 1 日目 東7＝0.56。§27 までは C108 東1〜3＝2.01／VG12 第一展示場＝3.24）×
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
 * ■ 紙の並び（2026-12-07 に変更・とれはんっ！10 の修正指示 f4c93bd2 と追補）
 *   1 枚目＝会場全体のルート図（.bd.vn＝アプリのルート案内と同じ計算の地図＋右に回る順・見かた）。
 *   2 枚目から＝公式の配置の塊（東1・2・3／東7／西1・2／南1・2 など＝maps/index.json の groups）ごとに 1 枚：
 *   上にその塊のルート図・下にその塊のサークル一覧（.bd.bk）。一覧が入りきらない時は次の紙「X の続き（NN〜）」（.bd.ls）。
 *   塊が 1 つだけでも 2 枚（全体＋塊の紙）。ブラウザの印刷と PDF は同じ組み（buildPages）。
 *   「PDF を作る」の組みでは、保存の直前（a.click の時）に #sheet にある全部の紙を測る。赤にする条件（どれか 1 つでも）：
 *   ④ どの紙でも、紙（.sh）の中身が紙の外へ出ている
 *   ⑤ 塊の紙・続きの紙：一覧の行の下の端が欄（.lc）の下の端より下へ出ている／紙の下の線より下へ出ている
 *   ⑥ 塊の紙：地図の欄（.mp）が紙の中身の欄・下の線より下へ出ている
 *   ⑦ 一覧の番号が 1〜か所の数を 1 回ずつ、ちょうど揃っていない（抜け・重なり。紙をまたいで数える）
 *   ⑧ 紙の順：1 枚目が会場全体の紙（.bd.vn）でない／塊の紙の見出しが「X のルート」（一覧に番号がある時）・
 *      「X のサークル一覧」（番号が無い＝ルートを引いていない時・2026-12-09）でない・同じ塊が 2 枚ある／
 *      続きの紙の見出しが「X の続き（NN〜）」（番号の無い紙は「（配置〜）」）でない・直前の塊と違う・NN／配置がその紙の最初の行と違う／塊の紙が 1 枚も無い／
 *      足の「k／N 枚」が紙の順と合わない
 *   ⑨（2026-12-09 追加・B-7）紙の下の「出どころ」（.ft .src）が、写しの記録（SOURCE.json の app_commit_date）の日付で
 *      「アプリの YYYY-MM-DD の版の写し」と書いていない（印刷の 1 枚目と、PDF の全部の紙）。
 *      SOURCE.json がアプリと同じかは check:route-data が数える＝この 2 つで「アプリと同じ」の表記を裏づける。
 *      自己試験（2026-12-09 追加）：出どころの表記を消した紙（印刷の 1 枚目・PDF の全部の紙）で ⑨ が赤になること、
 *      形の違う日付・別の日付が赤になることを毎回確かめる（出せなければ赤で終わる）。
 *   自己試験：一覧の欄（塊の紙・続きの紙）へ欄より 10mm 高い箱を入れて ⑤ が赤になること、番号を 1 つ抜いた並びで ⑦ が赤になることを毎回確かめる。
 *   ⑩（2026-12-09・§19-6-3・§24）塊の最後の紙（1 枚で終わる塊の紙・最後の続きの紙）で左右の段の行の差が 1 より大きい（右が多いのも赤）／
 *      途中の紙で右の段が空。自己試験＝最後の続きの紙・1 枚で終わる塊の紙の左の段の行を右へ寄せた紙で赤。
 *   ⑬（2026-12-09・§24）ルート無しの紙のどれかに「赤い線・白い矢印・番号＝・番号は・黄色の札」がある／会場全体の紙・塊の紙に丸の説明が無い。
 *      ルートを引いた紙では「赤い線＝ルート」が無い・丸の説明がある。自己試験＝ルート無しの塊の紙へ線の説明を足した紙で赤。
 *      §25：ルート無しの紙に「ルート図・距離と時間・距離は」がある／会場全体の紙の「2 枚目から」が「地図とサークル一覧」でない
 *      （ルートを引いた紙は「ルート図とサークル一覧」と距離の文がある）。自己試験＝ルート無しの会場全体の紙へ距離の文を足した紙で赤。
 *      ルート無しの紙に「会場内ルート・このルートは」がある／会場全体の紙の見出しが「会場内のサークル一覧」でない／赤い枠が
 *      「この紙はあくまで参考です…」と「会場では必ずスタッフ…」でない（ルートを引いた紙は「会場内ルート（参考）」「このルートは…」のまま。
 *      赤い枠はどちらの紙でも無ければ赤）。自己試験＝見出しを戻した紙・赤い枠を消した紙で赤。
 *      §26：保存した PDF のファイル情報の題名が、ルート無し＝「会場内のサークル一覧」・ルートを引いた時＝「会場内ルート（参考）」でない。
 *      自己試験＝保存した PDF の題名だけを書き換えた物で赤。
 *   ⑭（2026-12-09・§25）どれかの紙の足（作成・出どころ・凡例・枚数）が 2 行以上に折れる／右へはみ出す（ブラウザ印刷と PDF の両方・全部の紙）。
 *      §26：足の字が 6.5pt 未満なら赤。「この図に載っていない所」が入る足だけは、1 行に収まらない時に限り 2 行まで可（3 行・収まるのに 2 行は赤）。
 *      自己試験＝足の字を 5.5pt にした紙で赤。
 *      塊の 1 枚目は「この図に載っていない所 99 か所」の文を足した長い足も測る。自己試験＝足の文を長くした紙で折れと・はみ出しの赤。
 *   ⑪（2026-12-09・§19-6-2）1 枚目（アプリの計算の回）の丸が、か所＞SheetVenue.VENUE_SMALL_OVER なら小さい丸＋注記（.vpin）、
 *      それ以下なら今までの丸＋注記無し、になっていない（ルート無しの紙は番号が無いので、小さい丸でも注記を出さない・§24）。自己試験＝注記を消した紙で赤。
 *   ⑫（2026-12-09・§19-6-4）画面の地図に描いた番号の丸（canvas.__pins）が重なったまま／もとから重ならない丸が動いた。
 *      自己試験＝丸を 1 つ隣の丸に重ねた並びで赤。
 *
 * ■ 2026-12-07 に変えた期待（並びを変えた分だけ。許容 0.05mm・自己試験・①〜⑦ の測り方は変えていない）
 *   a. 1 枚目：並び イ（.bd.i）→ 会場全体（.bd.vn）。「回る順番の欄（ol li）の行数」は 1 枚目に一覧が無くなったので数えない。
 *      地図の大きさは Web の配置図の縦横ではなく、会場全体の図の縦横（.mp の data-aspect）で contain した大きさを出す。
 *      配置図の番号の字の高さ（digit）は 1 枚目に配置図が無くなったので出さない。1 枚目が .bd.vn でなければ赤。
 *   b. 2 枚目から：「ホールのルート図の紙（.bd.hm）→ そのホールの一覧の紙（.bd.ls）」→「塊の紙（.bd.bk＝図＋一覧）→ 続きの紙（.bd.ls）」。
 *      ⑤ は塊の紙の一覧にも掛ける。⑥ は塊の紙の地図の欄に掛ける。⑤ の自己試験は最初の一覧の欄（塊の紙でも続きの紙でも）で行う。
 *   c. 見出し：「X のサークル一覧（つづき N）」→「X の続き（NN〜）」。NN が最初の行の番号と合う事を足した。
 *   d. 「ホールが 1 つの地図にルート図の紙がある」で赤にしていたのをやめ、逆に「塊の紙が 1 枚も無い」で赤にする（塊が 1 つでも 2 枚）。
 *   e. 「同じホールのルート図が 2 枚」→「同じ塊の紙が 2 枚」（行き来しても塊は 1 回だけ出す）。
 *   f. 「ブラウザの印刷で出す」：押した後、紙が組み上がる（body に .printing が付く）まで最大 60 秒待ってから測る（紙を組むのが非同期になったため）。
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
/* ⑨：紙の「出どころ」に出るはずの版（写しの記録から） */
const SRC_DATE = String(JSON.parse(fs.readFileSync(path.join(PUB, 'torehan', 'route', 'SOURCE.json'), 'utf8')).app_commit_date || '').slice(0, 10);
/* ⑨ の判定（本番の判定と自己試験が同じ物を通る）：日付の形が違う、または出どころに「アプリの <日付> の版の写し」が無ければ赤 */
const srcBad = (src, date) => !/^\d{4}-\d{2}-\d{2}$/.test(date) || String(src).indexOf('アプリの ' + date + ' の版の写し') < 0;
/* ⑨ の自己試験（日付の形・日付違い）：形の違う日付は文が合っていても赤・別の日付の文も赤・正しい組は緑 */
for (const d of ['', '2026/12/08', '12-08', '2026-12-08T15:19:35+09:00']) {
  if (!srcBad('アプリの ' + d + ' の版の写し', d)) throw new Error(`自己試験で ⑨ の日付の形が赤になりませんでした（「${d}」）＝この検査が壊れています`);
}
if (!srcBad('アプリの 2000-01-01 の版の写し', '2000-01-02') || srcBad('アプリの 2000-01-01 の版の写し', '2000-01-01')) throw new Error('自己試験で ⑨ の判定が日付を見分けませんでした＝この検査が壊れています');
const ROUTE_DIR = path.join(PUB, 'torehan', 'route');
const TOL_MM = 0.05;
const NS = [12, 21, 40, 110];
/* 2026-12-09（§19-6-1）：ルートを引かない紙も測る（12 か所と、§24 から 110 か所）＝「X のサークル一覧」の見出し・番号の無い一覧・続きの紙・丸の注記なし・凡例 */
const CASES = [...NS.map((n) => [n, true]), [12, false], [110, false]];
const PAPERS = ['A4', 'A3'];
const MODES = ['print', 'pdf'];
/* §27（2026-12-09）：ページで選べるのは一番新しいコミケ 1 回だけになった（check:route-latest-event）。
   選べなくなった C108／VG12（横長 3.24）の代わりに、選べる C109 の中で形が両端の 2 枚を測る＝横長（東1〜3・2.08）と縦長（東7・0.56）。 */
const MAPS = [
  { ev: 'C109', day: 1, gk: '東1|東2|東3', label: 'C109 1日目 東1〜3' },
  { ev: 'C109', day: 1, gk: '東7', label: 'C109 1日目 東7' },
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
const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  /* 2026-12-06：この PC の Edge は新しい紙（プロファイル）でも拡張のタブを前に開くことがある。測る頁が裏へ回るとタイマーが絞られて止まる／拡張のタブを測ってしまうので、拡張を切り・裏でも絞らない */
  '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
let ws = null;
const cleanup = async () => { try { ws && ws.close(); } catch {} proc.kill(); server.close(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} };
let code = 2;
try {
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) { try { port = +fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} if (!port) await sleep(100); }
  if (!port) throw new Error('ブラウザのデバッグの口が開きませんでした');
  let targets = [];
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch {} await sleep(200); }
  const pg = targets.find((t) => t.type === 'page' && t.url === 'about:blank') || targets.find((t) => t.type === 'page');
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
    /* 2026-12-07：1 枚目は会場全体の図（.bd.vn）。地図の大きさは、その図の縦横（data-aspect）で欄に contain した大きさ */
    var a = parseFloat(mp.getAttribute('data-aspect')) || (mw / mh), dw = Math.min(w, h * a), dh = dw / a;
    var r1 = function (v) { return Math.round(v * 100) / 100; };
    return { lay: bd.classList.contains('vn') ? '全体' : '？', pastLine: r1((bot - ft.getBoundingClientRect().top) * PX), pastBd: r1((bot - bd.getBoundingClientRect().bottom) * PX),
      shOver: r1((sh.scrollHeight - sh.clientHeight) * PX), mapW: r1(dw * PX), mapH: r1(dh * PX),
      pins: mp.getAttribute('data-pins'), vpin: !!sh.querySelector('.vpin'), thr: window.SheetVenue ? window.SheetVenue.VENUE_SMALL_OVER : null,
      pdf: sh.classList.contains('pdf'), src: (q('.ft .src') || {}).textContent || '' };
  }`;
  // ⑬：保存した PDF のファイル情報の題名（/Title）を読む。日本語は UTF-16BE（頭が FE FF）で入る。
  // broken＝同じ PDF の題名だけを「会場内ルート（参考）」へ書き換えて読み直した物（自己試験）
  const PDF_TITLE = `function (buf) {
    var u = new Uint8Array(buf), s = '', BS = String.fromCharCode(92), NL = String.fromCharCode(10);
    for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    var read = function (x) {
      var at = x.indexOf('/Title ('), t = [];
      if (at < 0) return null;
      for (var i = at + 8; i < x.length; i++) {
        var c = x[i];
        if (c === BS) { c = x[++i]; c = c === 'r' ? String.fromCharCode(13) : c === 'n' ? NL : c; } else if (c === ')') break;
        t.push(c.charCodeAt(0));
      }
      if (t[0] !== 254 || t[1] !== 255) return String.fromCharCode.apply(null, t);
      var o = '';
      for (var j = 2; j + 1 < t.length; j += 2) o += String.fromCharCode(t[j] * 256 + t[j + 1]);
      return o;
    };
    var old = '会場内ルート（参考）', enc = String.fromCharCode(254, 255);
    for (var k = 0; k < old.length; k++) [old.charCodeAt(k) >> 8, old.charCodeAt(k) & 255].forEach(function (n) {
      var c = String.fromCharCode(n); enc += c === '(' || c === ')' || c === BS ? BS + c : c;
    });
    var a = s.indexOf('/Title ('), b = s.indexOf('/Creator', a);
    return { title: read(s), broken: a < 0 || b < 0 ? null : read(s.slice(0, a) + '/Title (' + enc + ')' + NL + s.slice(b)) };
  }`;
  // ⑭：紙の足の 1 行。文字の行の数（Range の箱の高さ違い）と、足の右へのはみ出し（mm）を測る。
  // long＝塊の紙の凡例へ「この図に載っていない所 N か所」（図に載らない所がある時だけ route.js が足す文）を足した、いちばん長い足も測る
  const FOOT = `function (sh) {
    var PX = 25.4 / 96, ft = sh.querySelector('.ft'), OFF = 'この図に載っていない所';
    var rows = function () {
      /* 足ぜんたいの行の数（段の中で折れても、段が次の行へ送られても数える）と、右の端 */
      var tops = [], right = -Infinity;
      Array.prototype.forEach.call(ft.children, function (s) {
        var rg = document.createRange(); rg.selectNodeContents(s);
        Array.prototype.forEach.call(rg.getClientRects(), function (r) {
          if (!r.width) return;
          right = Math.max(right, r.right);
          if (!tops.some(function (t) { return Math.abs(t - r.top) < r.height / 2; })) tops.push(r.top);
        });
      });
      return { lines: tops.length, over: Math.round((right - ft.getBoundingClientRect().right) * PX * 100) / 100 };
    };
    var one = function () {
      var o = rows(), els = [ft].concat(Array.prototype.slice.call(ft.querySelectorAll('*')));
      o.minPt = Math.round(Math.min.apply(null, els.map(function (x) { return parseFloat(getComputedStyle(x).fontSize); })) * 72 / 96 * 100) / 100;
      o.off = ft.textContent.indexOf(OFF) >= 0;
      if (o.lines > 1) {
        /* 折り返さない形にしてもはみ出さないなら、2 行にする理由が無い */
        var kept = Array.prototype.map.call(ft.children, function (s) { return s.style.cssText; }), w = ft.style.flexWrap;
        ft.style.flexWrap = 'nowrap'; Array.prototype.forEach.call(ft.children, function (s) { s.style.whiteSpace = 'nowrap'; s.style.flexShrink = '0'; });
        o.fits = rows().over <= 0;
        ft.style.flexWrap = w; Array.prototype.forEach.call(ft.children, function (s, i) { s.style.cssText = kept[i]; });
      }
      return o;
    };
    var o = one(), lg = ft.children.length === 4 ? ft.children[2] : null;
    if (lg && sh.querySelector('.bd.bk') && lg.textContent.indexOf(OFF) < 0) {
      /* route.js は、この文を足す時に足へ class="off" を付ける（下の「route.js の字の大きさの切り替え」で確かめる） */
      var was = lg.textContent, had = ft.classList.contains('off'); lg.textContent = was + '　' + OFF + ' 99 か所（一覧にはあります）'; ft.classList.add('off'); o.long = one(); lg.textContent = was; if (!had) ft.classList.remove('off');
    }
    return o;
  }`;
  // PDF の全部の紙を測る（④⑤⑥ と、⑦⑧ の材料）。保存の直前に呼ぶ
  const MEASURE_ALL = `function (host) {
    var PX = 25.4 / 96, r1 = function (v) { return Math.round(v * 100) / 100; }, out = [], nos = [];
    var foot = ${FOOT};
    host.querySelectorAll('.sh.pdf').forEach(function (sh, i) {
      var bd = sh.querySelector('.bd'), ft = sh.querySelector('.ft'), ftTop = ft.getBoundingClientRect().top;
      var kind = bd.classList.contains('vn') ? 'all' : bd.classList.contains('bk') ? 'block' : bd.classList.contains('ls') ? 'list' : '?';
      var o = { kind: kind, h1: sh.querySelector('h1').textContent, pz: (sh.querySelector('.ft .pz') || {}).textContent || '', src: (sh.querySelector('.ft .src') || {}).textContent || '',
        shOver: r1((sh.scrollHeight - sh.clientHeight) * PX), pastCol: -99, pastLine: -99, pastBd: -99, rows: 0, first: null };
      o.ft = foot(sh); /* ⑭ */
      var tx = sh.textContent; /* ⑬：紙に書いてある線・矢印・番号の説明 */
      o.lg = { route: /赤い線|白い矢印|番号＝|番号は|黄色の札|ルート図|距離と時間|距離は|会場内ルート|このルートは/.test(tx), red: tx.indexOf('赤い線＝ルート') >= 0, dot: tx.indexOf('丸＝登録したサークル') >= 0,
        guide: tx.indexOf('ごとのルート図とサークル一覧') >= 0 ? 'route' : tx.indexOf('ごとの地図とサークル一覧') >= 0 ? 'map' : '', dist: /距離と時間は目安です|距離は地図上の線の長さです/.test(tx),
        head: o.h1 === '会場内ルート（参考）' ? 'route' : o.h1 === '会場内のサークル一覧' ? 'map' : '',
        warn: tx.indexOf('このルートはあくまで参考です。当日の混雑・通行止め・スタッフの誘導によって変わります。') >= 0 ? 'route' : tx.indexOf('この紙はあくまで参考です。当日の混雑・通行止め・スタッフの誘導によって変わります。') >= 0 ? 'map' : '',
        staff: tx.indexOf('会場では必ずスタッフ・掲示の案内に従ってください。') >= 0 };
      if (kind === 'list' || kind === 'block') {
        var wc = -Infinity, wl = -Infinity;
        sh.querySelectorAll('.lc').forEach(function (lc) {
          var lb = lc.getBoundingClientRect().bottom;
          for (var j = 0; j < lc.children.length; j++) {
            var b = lc.children[j].getBoundingClientRect().bottom;
            wc = Math.max(wc, b - lb); wl = Math.max(wl, b - ftTop);
          }
        });
        o.pastCol = r1(wc * PX); o.pastLine = r1(wl * PX);
        o.cols = Array.prototype.map.call(sh.querySelectorAll('.lc'), function (lc) { return lc.querySelectorAll('.lr[data-no]').length; });
        sh.querySelectorAll('.lr[data-no]').forEach(function (x) { var v = x.getAttribute('data-no'); nos.push(v); if (!o.rows) o.firstSp = x.querySelector('.sp').textContent; if (o.first === null && v !== '') o.first = +v; o.rows++; });
      }
      if (kind === 'block') {
        var mb = sh.querySelector('.mp').getBoundingClientRect().bottom;
        o.pastBd = r1((mb - bd.getBoundingClientRect().bottom) * PX); o.pastLine = Math.max(o.pastLine, r1((mb - ftTop) * PX));
      }
      out.push(o);
    });
    return { pages: out, nos: nos };
  }`;
  // ⑦：番号が 1〜n を 1 回ずつ
  const numBad = (nos, n) => {
    const v = nos.map(Number), set = new Set(v);
    if (v.length !== n || set.size !== n) return `一覧の番号が ${v.length} 行（重なりを除いて ${set.size}）・か所は ${n}`;
    for (let i = 1; i <= n; i++) if (!set.has(i)) return `一覧に番号 ${i} が無い`;
    return '';
  };
  // ⑧：紙の順
  const orderBad = (pages) => {
    const N = pages.length, bad = [];
    if (!N || pages[0].kind !== 'all') bad.push('1 枚目が会場全体の紙ではない');
    pages.forEach((p, i) => { if (p.pz.indexOf((i + 1) + '／' + N + ' 枚') < 0) bad.push(`${i + 1} 枚目の足が「${p.pz}」`); if (p.kind === '?') bad.push(`${i + 1} 枚目が何の紙か分からない`); if (i > 0 && p.kind === 'all') bad.push(`${i + 1} 枚目にも会場全体の紙がある`); });
    let cur = null; const seen = new Set();
    pages.forEach((p, i) => {
      if (p.kind === 'block') {
        /* 2026-12-09（§19-6-1）：番号の行がある塊は「X のルート」・無い塊は「X のサークル一覧」 */
        const hm = p.h1.match(/^(.*) の(ルート|サークル一覧)$/);
        if (!hm) { bad.push(`${i + 1} 枚目（塊の紙）の見出しが「${p.h1}」`); return; }
        const h = hm[1];
        if ((p.first !== null) !== (hm[2] === 'ルート')) bad.push(`${i + 1} 枚目の見出しが「${p.h1}」なのに一覧の番号が${p.first === null ? '無い' : 'ある'}`);
        if (seen.has(h)) bad.push(`${h} の塊の紙が 2 枚ある`);
        seen.add(h); cur = h;
      } else if (p.kind === 'list') {
        /* 番号のある続きの紙は「（最初の番号〜）」・番号の無い続きの紙（ルート無し・§24）は「（最初の行の配置〜）」 */
        const m = p.h1.match(p.first === null ? /^(.*) の続き（(.+)〜）$/ : /^(.*) の続き（(\d+)〜）$/);
        if (!m) { bad.push(`${i + 1} 枚目（続きの紙）の見出しが「${p.h1}」`); return; }
        if (cur !== m[1]) bad.push(`${i + 1} 枚目（${m[1]} の続き）の前の塊の紙が ${cur || '無い'}`);
        if (p.first !== null && +m[2] !== p.first) bad.push(`${i + 1} 枚目の見出しの番号 ${m[2]} と最初の行の番号 ${p.first} が違う`);
        if (p.first === null && m[2] !== p.firstSp) bad.push(`${i + 1} 枚目の見出しの配置 ${m[2]} と最初の行の配置 ${p.firstSp} が違う`);
      }
    });
    if (!seen.size) bad.push('塊の紙が 1 枚も無い');
    return bad;
  };
  {
    const pg = (kind, h1, first, firstSp, k) => ({ kind, h1, first, firstSp, pz: `${k}／3 枚` });
    const run = (h1, first, firstSp) => orderBad([pg('all', 'A', null, '', 1), pg('block', first === null ? 'X のサークル一覧' : 'X のルート', first === null ? null : 1, '', 2), pg('list', h1, first, firstSp, 3)]);
    if (run('X の続き（C-32〜）', null, 'C-32').length || run('X の続き（19〜）', 19, 'C-32').length || !run('X の続き（C-31〜）', null, 'C-32').length || !run('X の続き（C-32〜）', 19, 'C-32').length || !run('X の続き', null, 'C-32').length)
      throw new Error('自己試験で ⑧（続きの紙の見出し）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  }
  /* 自己試験（見出し）：番号のある塊を「のサークル一覧」・番号の無い塊を「のルート」にした並びで赤になること */
  {
    const pg = (h1, first) => [{ kind: 'all', pz: '1／2 枚', h1: '' }, { kind: 'block', pz: '2／2 枚', h1, first }];
    if (!orderBad(pg('東1 のサークル一覧', 1)).length || !orderBad(pg('東1 のルート', null)).length || orderBad(pg('東1 のルート', 1)).length || orderBad(pg('東1 のサークル一覧', null)).length)
      throw new Error('自己試験で塊の紙の見出しの判定が赤／緑を見分けませんでした＝この検査が壊れています');
  }
  /* ⑩（2026-12-09・§19-6-3・§24）：一覧の 2 段（塊の 1 枚目と続きの紙）。塊の最後の紙は左右の行の差が 1 まで（左が多い側）。途中の紙は右の段が空でない */
  const colBad = (pages) => {
    const bad = [];
    pages.forEach((p, i) => {
      if (p.kind !== 'list' && p.kind !== 'block') return;
      if (!p.cols || p.cols.length !== 2) { bad.push(`${i + 1} 枚目（${p.h1}）：⑩ 一覧の 2 段を数えられない`); return; }
      const [l, r] = p.cols, last = !pages[i + 1] || pages[i + 1].kind !== 'list';
      if (last ? (l - r > 1 || r > l) : !r) bad.push(`${i + 1} 枚目（${p.h1}）：⑩ 2 段の行が左 ${l}・右 ${r}`);
    });
    return bad;
  };
  {
    const L = (cols) => ({ kind: 'list', h1: 'X の続き', cols }), B = (cols) => ({ kind: 'block', h1: 'X のルート', cols });
    if (!colBad([B([9, 3])]).length || !colBad([B([5, 7])]).length || !colBad([B([9, 0]), L([2, 2])]).length || colBad([B([6, 6])]).length || colBad([B([18, 18]), L([3, 2])]).length)
      throw new Error('自己試験で ⑩（塊の 1 枚目の 2 段）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
    if (!colBad([L([22, 0])]).length || !colBad([L([10, 12])]).length || !colBad([L([30, 0]), L([3, 2])]).length || colBad([L([11, 11])]).length || colBad([L([30, 30]), L([3, 2])]).length)
      throw new Error('自己試験で ⑩（続きの紙の 2 段）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  }
  /* ⑪（2026-12-09・§19-6-2）：会場全体の図（アプリの計算の時）は、か所がしきい値より多い時だけ小さい丸＋そのことの注記 */
  const pinBad = (n, thr, pins, vpin, routed = true) => {
    if (pins == null) return '';
    const want = n > thr ? 'small' : 'normal';
    if (pins !== want) return `⑪ 1 枚目の丸が ${pins}（${n} か所・しきい値 ${thr} なら ${want}）`;
    if ((want === 'small' && routed) !== vpin) return `⑪ 1 枚目の「丸を小さくした」注記が${vpin ? 'ある' : '無い'}（${n} か所）`;
    return '';
  };
  if (!pinBad(110, 40, 'normal', false) || !pinBad(110, 40, 'small', false) || !pinBad(12, 40, 'small', true) || !pinBad(12, 40, 'normal', true) || pinBad(110, 40, 'small', true) || pinBad(40, 40, 'normal', false) || !pinBad(110, 40, 'small', true, false) || pinBad(110, 40, 'small', false, false))
    throw new Error('自己試験で ⑪（1 枚目の丸の大きさ）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  /* ⑫（2026-12-09・§19-6-4）：画面の地図の番号の丸。重なる丸が残る・重ならなかった丸が動いた、で赤 */
  const scrBad = (info) => {
    if (!info || !info.pins || !info.raw || info.pins.length !== info.raw.length) return ['⑫ 画面の丸を数えられない'];
    const { r, raw, pins } = info, D = r * 2, eps = r * 0.01, bad = [];
    let ov = 0, mv = 0;
    for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) if (Math.hypot(pins[i].x - pins[j].x, pins[i].y - pins[j].y) < D - eps) ov++;
    raw.forEach((p, i) => {
      const alone = raw.every((q, j) => j === i || Math.hypot(p.x - q.x, p.y - q.y) >= D);
      if (alone && Math.hypot(p.x - pins[i].x, p.y - pins[i].y) > eps) mv++;
    });
    if (ov) bad.push(`⑫ 画面の丸が ${ov} 組重なったまま`);
    if (mv) bad.push(`⑫ 重ならない丸が ${mv} 個動いた`);
    return bad;
  };
  {
    const P2 = (a, b) => ({ r: 7, raw: a, pins: b });
    const o = [{ x: 0, y: 0 }, { x: 5, y: 0 }], far = [{ x: 0, y: 0 }, { x: 50, y: 0 }];
    if (!scrBad(P2(o, o)).length || !scrBad(P2(far, [{ x: 3, y: 0 }, { x: 50, y: 0 }])).length || scrBad(P2(o, [{ x: -5, y: 0 }, { x: 10, y: 0 }])).length || scrBad(P2(far, far)).length)
      throw new Error('自己試験で ⑫（画面の丸の重なり）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  }
  const scrRows = [];
  /* ⑬（2026-12-09・§24）：ルート無しの紙に線・矢印・番号の説明が無い（会場全体の紙と塊の紙には丸の説明がある）。ルートを引いた紙の凡例は今のまま */
  const legBad = (pages, routed) => {
    const bad = [];
    pages.forEach((p, i) => {
      const at = `${i + 1} 枚目（${p.h1}）：⑬`;
      if (!p.lg) { bad.push(`${at} 凡例を読めない`); return; }
      if (!routed && p.lg.route) bad.push(`${at} ルート無しの紙に線・矢印・番号の説明がある`);
      if (p.kind === 'list') return;
      if (!routed && !p.lg.dot) bad.push(`${at} 丸の説明が無い`);
      if (routed && (!p.lg.red || p.lg.dot)) bad.push(`${at} ルートを引いた紙の凡例が違う`);
      /* §25：会場全体の紙の「2 枚目から」と距離の文 */
      if (p.kind === 'all' && p.lg.guide !== (routed ? 'route' : 'map')) bad.push(`${at} 「2 枚目から」の文が違う`);
      if (p.kind === 'all' && routed && !p.lg.dist) bad.push(`${at} ルートを引いた紙に距離の文が無い`);
      /* §25：会場全体の紙の見出しと赤い枠 */
      if (p.kind === 'all' && p.lg.head !== (routed ? 'route' : 'map')) bad.push(`${at} 見出しが違う（${p.h1}）`);
      if (p.kind === 'all' && (p.lg.warn !== (routed ? 'route' : 'map') || !p.lg.staff)) bad.push(`${at} 赤い枠の文が無いか違う`);
    });
    return bad;
  };
  {
    const G = (kind, route, red, dot, guide = dot ? 'map' : 'route', dist = !dot, head = guide, warn = guide, staff = true) => ({ kind, h1: 'X', lg: { route, red, dot, guide, dist, head, warn, staff } });
    if (!legBad([G('all', false, false, true, 'map', false, 'route')], false).length || !legBad([G('all', false, false, true, 'map', false, 'map', 'route')], false).length
      || !legBad([G('all', false, false, true, 'map', false, 'map', '')], false).length || !legBad([G('all', false, false, true, 'map', false, 'map', 'map', false)], false).length
      || !legBad([G('all', false, true, false, 'route', true, 'map')], true).length || legBad([G('all', false, false, true)], false).length)
      throw new Error('自己試験で ⑬（見出しと赤い枠）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
    if (!legBad([G('all', false, false, true, 'route')], false).length || !legBad([G('all', false, true, false, 'map')], true).length || !legBad([G('all', false, true, false, 'route', false)], true).length || legBad([G('all', true, true, false)], true).length)
      throw new Error('自己試験で ⑬（会場全体の紙の「2 枚目から」と距離の文）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
    if (!legBad([G('block', true, true, false)], false).length || !legBad([G('block', false, false, false)], false).length || !legBad([G('list', true, false, false)], false).length
      || !legBad([G('block', false, false, true)], true).length || legBad([G('all', false, false, true), G('block', false, false, true), G('list', false, false, false)], false).length || legBad([G('block', true, true, false)], true).length)
      throw new Error('自己試験で ⑬（凡例）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  }
  const rows = [];
  // ⑬（§26）：保存した PDF のファイル情報の題名は、紙の見出しと揃える
  const titleBad = (t, routeOn) => { const want = routeOn ? '会場内ルート（参考）' : '会場内のサークル一覧'; return t === want ? '' : `⑬ PDF の題名が「${t}」（正しくは「${want}」）`; };
  if (!titleBad('会場内ルート（参考）', false) || !titleBad('会場内のサークル一覧', true) || !titleBad(null, false) || titleBad('会場内のサークル一覧', false) || titleBad('会場内ルート（参考）', true))
    throw new Error('自己試験で ⑬（PDF の題名）の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  let selfTitle = 0;
  // ⑭：足の字は 6.5pt 未満にしない。足は 1 行（「この図に載っていない所」が入る足だけは、収まらない時に限り 2 行まで）で、右へはみ出さない
  const FOOT_MIN_PT = 6.5;
  const footBad = (feet) => {
    const bad = [];
    if (!feet.length) bad.push('⑭ 足を 1 枚も測れていない');
    feet.forEach((f, i) => {
      const at = `${i + 1} 枚目の足：⑭`;
      if (!f || !f.lines) { bad.push(`${at} 足の文字を測れない`); return; }
      [['', f], ['（図に載らない所の文を足した時）', f.long]].forEach(([w, v]) => {
        if (!v) return;
        if (!(v.minPt >= FOOT_MIN_PT - 0.02)) bad.push(`${at} 字が ${v.minPt}pt（下限 ${FOOT_MIN_PT}pt）${w}`);
        if (v.lines > (v.off ? 2 : 1)) bad.push(`${at} ${v.lines} 行に折れている${w}`);
        else if (v.lines > 1 && v.fits !== false) bad.push(`${at} 1 行に収まるのに ${v.lines} 行になっている${w}`);
        if (v.over > TOL_MM) bad.push(`${at} 右へ ${v.over}mm はみ出している${w}`);
      });
    });
    return bad;
  };
  const OK1 = { lines: 1, over: 0, minPt: 6.5, off: false };
  const OK2 = { lines: 2, over: -1, minPt: 6.5, off: true, fits: false };
  const NG = [[], [{ ...OK1, lines: 2, fits: false }], [{ ...OK1, over: 3 }], [{ ...OK1, minPt: 5.5 }], [{ ...OK1, long: { ...OK2, minPt: 5.5 } }],
    [{ ...OK1, long: { ...OK2, lines: 3 } }], [{ ...OK1, long: { ...OK2, fits: true } }]];
  if (NG.some((x) => !footBad(x).length) || footBad([OK1]).length || footBad([{ ...OK1, long: OK2 }]).length || footBad([OK2]).length)
    throw new Error('自己試験で ⑭ の判定が赤／緑を見分けませんでした＝この検査が壊れています');
  // ⑭：上の「足した時」の測りは class="off" を付けて測る。route.js が同じ条件で付けていなければ赤（付け忘れたまま緑にしない）
  const offSet = (js) => /if \(b\.off\.length\) p\.ft\.classList\.add\('off'\);/.test(js);
  const ROUTE_JS = fs.readFileSync(path.join(ROUTE_DIR, 'route.js'), 'utf8');
  if (offSet(ROUTE_JS.replace("classList.add('off')", "classList.add('x')"))) throw new Error('自己試験で ⑭（route.js の字の大きさの切り替え）が赤になりませんでした＝この検査が壊れています');
  if (!offSet(ROUTE_JS)) throw new Error('⑭ route.js が「この図に載っていない所」の足に class="off" を付けていません');
  let selfFoot = 0;
  let selfOk = 0, selfPdf = 0, selfSrc = 0, selfCols = 0, selfCols1 = 0, selfLeg = 0, selfPin = 0, selfScr = 0;
  for (const M of MAPS) {
    for (const [n, routeOn] of CASES) {
      await cmd('Page.navigate', { url: BASE }); await sleep(800);
      await evalJs(`localStorage.clear(); localStorage.setItem('torehan.route.view.v1', ${JSON.stringify(JSON.stringify({ ev: M.ev, day: M.day, gk: M.gk }))}); localStorage.setItem('torehan.route.plan.v1:${M.ev}', ${JSON.stringify(JSON.stringify(plan(M, n)))}); true`);
      await cmd('Page.navigate', { url: BASE }); await sleep(1500);
      const ok = !routeOn || await evalJs(`(async () => { window.confirm = () => true; window.alert = () => {}; document.getElementById('routeBtn').click(); for (let i = 0; i < 240; i++) { await new Promise(r => setTimeout(r, 500)); const s = document.getElementById('routeSum'); if (!s.hidden && s.textContent) return true; } return false; })()`);
      if (!ok) throw new Error(`${M.label}・${n} か所：ルートが 120 秒で引けませんでした`);
      if (routeOn) {
        /* ⑫：画面の地図を描き直させてから、描いた丸を数える。自己試験＝丸を 1 つ隣の丸に重ねた並びで赤 */
        const si = await evalJs(`(async () => { window.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 400)); const c = Array.from(document.querySelectorAll('canvas')).find(c => c.__pins); return c ? JSON.parse(JSON.stringify(c.__pins)) : null; })()`);
        const sb = scrBad(si);
        if (si && si.pins.length > 1) {
          const br = JSON.parse(JSON.stringify(si)); br.pins[1] = { ...br.pins[0] };
          if (!scrBad(br).length) throw new Error(`${M.label}・${n} か所：自己試験で ⑫ が赤になりませんでした＝この検査の測りが壊れています`);
          selfScr++;
        }
        const nOv = si ? si.raw.filter((p, i) => si.raw.some((q, j) => j !== i && Math.hypot(p.x - q.x, p.y - q.y) < si.r * 2)).length : 0;
        scrRows.push({ map: M.label, n, bad: sb });
        console.log(`${sb.length ? '✗' : '✓'} ${M.label}・${String(n).padStart(3)} か所・画面の地図｜丸 ${si ? si.pins.length : '?'} 個・もとは重なる丸 ${nOv} 個${sb.length ? '｜' + sb.join('／') : ''}`);
      }
      for (const pz of PAPERS) {
        for (const mode of MODES) {
          const r = await evalJs(`(async () => {
            const meas = ${MEASURE};
            const foot = ${FOOT};
            window.print = function () {};
            /* 「ブラウザの印刷で出す」も <a> なので、保存の a.click() を止めるのは PDF の組みの間だけ */
            if (!window.__ock) window.__ock = HTMLAnchorElement.prototype.click;
            window.__saved = null;
            HTMLAnchorElement.prototype.click = ${JSON.stringify(mode)} === 'pdf' ? function () {} : window.__ock;
            document.querySelector('#paperSeg [data-paper=${pz}]').click();
            const host = document.getElementById('sheet');
            if (${JSON.stringify(mode)} === 'print') {
              document.body.classList.remove('printing'); host.textContent = '';
              document.getElementById('printLnk').click();
              /* 2026-12-07：紙は会場全体の図（アプリの計算）を待ってから組む＝押した後に組み上がる（body.printing）まで待つ */
              for (let i = 0; i < 240 && !document.body.classList.contains('printing'); i++) await new Promise(r => setTimeout(r, 250));
              const sh = host.querySelector('.sh');
              if (!sh) return { err: '紙が組まれませんでした（' + ((document.getElementById('toast') || {}).textContent || '知らせ無し') + '）' };
              const base = meas(sh, ${M.map.w}, ${M.map.h});
              /* ⑭：全部の紙の足。自己試験＝1 枚目の足の文を長くした紙（折れる）と、折り返さない設定にした紙（はみ出す） */
              base.feet = Array.from(host.querySelectorAll('.sh')).map(foot);
              {
                const sp = sh.querySelector('.ft .src'), was = sp.textContent;
                sp.textContent = was + was + was; base.selfFootWrap = [foot(sh)];
                sp.style.whiteSpace = 'nowrap'; base.selfFootOver = [foot(sh)];
                sp.style.whiteSpace = ''; sp.textContent = was;
                const ft = sh.querySelector('.ft'), fz = ft.style.fontSize; ft.style.fontSize = '5.5pt'; base.selfFootSmall = [foot(sh)]; ft.style.fontSize = fz;
              }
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
              /* ⑨：出どころの表記を消して測り直す */
              /* ⑪：注記を消して測り直す（小さい丸の紙だけ） */
              const vp = sh.querySelector('.vpin');
              if (vp) { vp.remove(); base.self.vpin = meas(sh, ${M.map.w}, ${M.map.h}); }
              const se = sh.querySelector('.ft .src');
              if (se) { se.remove(); base.self.src = meas(sh, ${M.map.w}, ${M.map.h}).src; }
              return base;
            }
            let got = null, all = null;
            const mo = new MutationObserver(() => { const sh = host.querySelector('.sh.pdf'); if (sh && !got) got = meas(sh, ${M.map.w}, ${M.map.h}); });
            mo.observe(host, { childList: true });
            /* 保存の直前（a.click）に、#sheet にある全部の紙を測る。続けて自己試験：一覧の欄へ欄より 10mm 高い箱を入れて測り直す */
            const measAll = ${MEASURE_ALL};
            HTMLAnchorElement.prototype.click = function () {
              if (this.download && this.download.slice(-4) === '.pdf') window.__saved = fetch(this.href).then(r => r.arrayBuffer()); /* ⑬：保存する PDF を取っておく */
              all = measAll(host);
              const lc = host.querySelector('.sh.pdf .bd.bk .lc, .sh.pdf .bd.ls .lc');
              if (lc) {
                const tall = document.createElement('div'); tall.style.cssText = 'height:' + (lc.clientHeight + 10 * 96 / 25.4) + 'px';
                lc.appendChild(tall);
                const t = measAll(host).pages.filter(p => p.kind === 'list' || p.kind === 'block');
                tall.remove();
                all.selfCol = Math.max.apply(null, t.map(p => p.pastCol));
              }
              /* ⑩：最後の続きの紙の左の段の行を右へ寄せて測り直す（段が片寄る崩れ・1 行だけの紙でも崩れる向き） */
              const lss = host.querySelectorAll('.sh.pdf .bd.ls');
              if (lss.length) {
                const cs = lss[lss.length - 1].querySelectorAll('.lc');
                if (cs.length === 2) { cs[0].querySelectorAll('.lr[data-no]').forEach(x => cs[1].appendChild(x)); all.selfCols = measAll(host).pages; }
              }
              /* ⑩：1 枚で終わる塊の紙の左の段の行を右へ寄せて測り直す */
              const bk1 = Array.from(host.querySelectorAll('.sh.pdf')).find((s, i, a) => s.querySelector('.bd.bk') && !(a[i + 1] && a[i + 1].querySelector('.bd.ls')));
              if (bk1) {
                const cs = bk1.querySelectorAll('.lc');
                if (cs.length === 2) { cs[0].querySelectorAll('.lr[data-no]').forEach(x => cs[1].appendChild(x)); all.selfCols1 = measAll(host).pages; }
              }
              /* ⑬：塊の紙の下へ線の説明を足して測り直す（ルート無しの紙で赤になる） */
              const lft = host.querySelector('.sh.pdf .bd.bk');
              if (lft) { const ex = document.createElement('span'); ex.textContent = '赤い線＝ルート'; lft.closest('.sh').appendChild(ex); all.selfLeg = measAll(host).pages; ex.remove(); }
              /* ⑬：会場全体の紙へ距離の文を足して測り直す（ルート無しの紙で赤になる） */
              const vn = host.querySelector('.sh.pdf .bd.vn');
              if (vn) { const ex = document.createElement('p'); ex.textContent = '距離と時間は目安です'; vn.closest('.sh').appendChild(ex); all.selfDist = measAll(host).pages; ex.remove(); }
              /* ⑬：会場全体の紙の見出しを「会場内ルート（参考）」へ戻して測り直す・赤い枠を消して測り直す */
              if (vn) {
                const h = vn.closest('.sh').querySelector('h1'), was = h.textContent; h.textContent = '会場内ルート（参考）'; all.selfHead = measAll(host).pages; h.textContent = was;
                const wn = vn.closest('.sh').querySelector('.wn'); if (wn) { const at = wn.nextSibling, par = wn.parentNode; wn.remove(); all.selfWarn = measAll(host).pages; par.insertBefore(wn, at); }
              }
              /* ⑨：全部の紙の出どころの表記を消して測り直す（測った後・保存の絵はもう出来ている） */
              const ses = host.querySelectorAll('.sh .ft .src');
              if (ses.length) { ses.forEach(e => e.remove()); all.selfSrc = measAll(host).pages.map(p => p.src); }
            };
            const b = document.getElementById('pdfBtn');
            if (b.offsetParent === null) { mo.disconnect(); return { err: 'PDF のボタンが出ていません' }; }
            b.click();
            for (let i = 0; i < 240 && !(got && all && !b.disabled); i++) await new Promise(r => setTimeout(r, 250));
            mo.disconnect();
            if (got && !all) return { err: 'PDF の全部の紙を測れませんでした（保存まで行きませんでした：' + ((document.getElementById('toast') || {}).textContent || '知らせ無し') + '）' };
            if (got) got.all = all;
            if (got && window.__saved) got.title = (${PDF_TITLE})(await window.__saved); /* ⑬：保存した PDF の題名 */
            return got || { err: 'PDF の紙を測れませんでした' };
          })()`);
          if (r.err) throw new Error(`${M.label}・${n} か所・${pz}・${mode}：${r.err}`);
          if (mode === 'pdf' && !r.pdf) throw new Error(`${M.label}・${n} か所・${pz}：PDF の組み（.sh.pdf）ではありませんでした`);
          if (mode === 'print') {
            const s = r.self;
            if (!(s && s.line > TOL_MM && s.bd > TOL_MM && s.over > TOL_MM)) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で赤を出せませんでした（わざと紙より 10mm 高い箱を入れた紙で ① ${s && s.line}mm・② ${s && s.bd}mm・③ ${s && s.over}mm）＝この検査の測りが壊れています`);
            if (!(typeof s.src === 'string' && srcBad(s.src, SRC_DATE))) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で ⑨ が赤になりませんでした（出どころを消した紙で「${s.src}」）＝この検査の測りが壊れています`);
            if (!(r.selfFootWrap && r.selfFootWrap[0].lines > 1 && r.selfFootOver[0].over > TOL_MM)) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で ⑭ が赤になりませんでした（足の文を長くした紙）＝この検査の測りが壊れています`);
            if (!footBad(r.selfFootSmall || []).some((x) => x.indexOf('下限') >= 0)) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で ⑭ が赤になりませんでした（足の字を 5.5pt にした紙）＝この検査の測りが壊れています`);
            selfFoot++;
            selfOk++;
            selfSrc++;
            if (s.vpin) {
              if (!pinBad(n, s.vpin.thr, s.vpin.pins, s.vpin.vpin)) throw new Error(`${M.label}・${n} か所・${pz}：自己試験で ⑪ が赤になりませんでした（注記を消した紙）＝この検査の測りが壊れています`);
              selfPin++;
            }
          }
          const bad = [];
          if (r.lay !== '全体') bad.push('1 枚目が会場全体の紙（.bd.vn）ではない');
          if (r.pastLine > TOL_MM) bad.push(`欄が下の線より ${r.pastLine}mm 下へ出ている`);
          if (r.pastBd > TOL_MM) bad.push(`欄が紙の中身の欄より ${r.pastBd}mm 下へ出ている`);
          if (r.shOver > TOL_MM) bad.push(`紙の中身が紙の外へ ${r.shOver}mm 出ている`);
          if (r.pins != null && typeof r.thr !== 'number') bad.push('⑪ しきい値（SheetVenue.VENUE_SMALL_OVER）が読めない');
          else { const pb = pinBad(n, r.thr, r.pins, r.vpin, routeOn); if (pb) bad.push(pb); }
          if (mode === 'print') footBad(r.feet || []).forEach((x) => bad.push(x));
          if (srcBad(r.src, SRC_DATE)) bad.push(`⑨ 1 枚目の出どころが「${r.src}」（写しの記録の版は ${SRC_DATE || '無し'}）`);
          let pdfNote = '';
          if (mode === 'pdf') {
            const A = r.all, P = A.pages, tag = `${M.label}・${n} か所・${pz}`;
            /* 自己試験（PDF）：⑤ が欄より 10mm 高い箱で赤になること・⑦ が番号を 1 つ抜いた並びで赤になること */
            if (!(A.selfCol > TOL_MM)) throw new Error(`${tag}：自己試験で ⑤ が赤になりませんでした（一覧の欄へ 10mm 高い箱を入れて ${A.selfCol}mm）＝この検査の測りが壊れています`);
            if (!numBad(A.nos.slice(1), n)) throw new Error(`${tag}：自己試験で ⑦ が赤になりませんでした（番号を 1 つ抜いた並び）＝この検査の測りが壊れています`);
            if (!(A.selfSrc && A.selfSrc.length === P.length && A.selfSrc.every((x) => srcBad(x, SRC_DATE)))) throw new Error(`${tag}：自己試験で ⑨ が赤になりませんでした（出どころを消した PDF の紙）＝この検査の測りが壊れています`);
            selfPdf++;
            selfSrc++;
            if (A.selfCols) {
              if (!colBad(A.selfCols).length) throw new Error(`${tag}：自己試験で ⑩ が赤になりませんでした（最後の続きの紙の左の段を右へ寄せた紙）＝この検査の測りが壊れています`);
              selfCols++;
            }
            if (A.selfCols1) {
              if (!colBad(A.selfCols1).length) throw new Error(`${tag}：自己試験で ⑩ が赤になりませんでした（塊の 1 枚目の左の段を右へ寄せた紙）＝この検査の測りが壊れています`);
              selfCols1++;
            }
            if (!routeOn) {
              if (!A.selfLeg || !legBad(A.selfLeg, false).length) throw new Error(`${tag}：自己試験で ⑬ が赤になりませんでした（ルート無しの紙へ線の説明を足した紙）＝この検査の測りが壊れています`);
              if (!A.selfDist || !legBad(A.selfDist, false).length) throw new Error(`${tag}：自己試験で ⑬ が赤になりませんでした（ルート無しの会場全体の紙へ距離の文を足した紙）＝この検査の測りが壊れています`);
              if (!A.selfHead || !legBad(A.selfHead, false).length) throw new Error(`${tag}：自己試験で ⑬ が赤になりませんでした（ルート無しの紙の見出しを戻した紙）＝この検査の測りが壊れています`);
              if (!A.selfWarn || !legBad(A.selfWarn, false).length) throw new Error(`${tag}：自己試験で ⑬ が赤になりませんでした（赤い枠を消した紙）＝この検査の測りが壊れています`);
              selfLeg++;
            }
            if (mode === 'pdf') {
              const T = r.title || {}, tb = titleBad(T.title, routeOn);
              if (tb) bad.push(tb);
              if (!routeOn) {
                if (!titleBad(T.broken, false)) throw new Error(`${tag}：自己試験で ⑬ が赤になりませんでした（保存した PDF の題名を書き換えた物）＝この検査の読みが壊れています`);
                selfTitle++;
              }
            }
            P.forEach((p, i) => {
              const w = `${i + 1} 枚目（${p.h1}）`;
              if (p.shOver > TOL_MM) bad.push(`${w}：紙の中身が紙の外へ ${p.shOver}mm 出ている`);
              if (srcBad(p.src, SRC_DATE)) bad.push(`${w}：⑨ 出どころが「${p.src}」`);
              if ((p.kind === 'list' || p.kind === 'block') && p.pastCol > TOL_MM) bad.push(`${w}：一覧の行が欄の下へ ${p.pastCol}mm 出ている`);
              if (p.kind !== 'all' && p.pastLine > TOL_MM) bad.push(`${w}：下の線より ${p.pastLine}mm 下へ出ている`);
              if (p.kind === 'block' && p.pastBd > TOL_MM) bad.push(`${w}：地図の欄が紙の中身の欄より ${p.pastBd}mm 下へ出ている`);
            });
            const nb = routeOn ? numBad(A.nos, n) : (A.nos.length !== n || A.nos.some((v) => v !== '') ? `ルート無しの一覧が ${A.nos.length} 行・番号のある行 ${A.nos.filter((v) => v !== '').length}（か所は ${n}）` : '');
            if (nb) bad.push(nb);
            orderBad(P).forEach((x) => bad.push(x));
            colBad(P).forEach((x) => bad.push(x));
            legBad(P, routeOn).forEach((x) => bad.push(x));
            footBad(P.map((p) => p.ft)).forEach((x) => bad.push(x));
            pdfNote = `｜PDF ${P.length} 枚（${P.map((p) => p.kind === 'all' ? '全体' : p.kind === 'block' ? '図＋表' + p.rows : '表' + p.rows).join('・')}）`;
          }
          rows.push({ map: M.label, n, routeOn, pz, mode, ...r, bad });
          console.log(`${bad.length ? '✗' : '✓'} ${M.label}・${String(n).padStart(3)} か所${routeOn ? '' : '（ルート無し）'}・${pz}・${mode === 'pdf' ? 'PDF ' : '印刷'}・${r.lay}｜地図 ${r.mapW}×${r.mapH}mm｜欄の下の端−下の線 ${r.pastLine}mm・−中身の欄 ${r.pastBd}mm${pdfNote}${bad.length ? '｜' + bad.join('／') : ''}`);
        }
      }
    }
  }
  if (errs.length) throw new Error('ページでエラー：' + errs.slice(0, 3).join(' / '));
  const red = rows.filter((x) => x.bad.length).concat(scrRows.filter((x) => x.bad.length));
  console.log(`\ncheck:route-sheet ${rows.length} 組（と画面の地図 ${scrRows.length} 通り）を測りました。はみ出し ${red.length} 組。自己試験（わざと壊した紙で ①②③ が赤になる）${selfOk} 組・（PDF の一覧で ⑤⑦ が赤になる）${selfPdf} 組・（出どころを消した紙で ⑨ が赤になる）${selfSrc} 組・（続きの紙の段を片寄せて ⑩ が赤になる）${selfCols} 組・（塊の 1 枚目の段を片寄せて ⑩ が赤になる）${selfCols1} 組・（ルート無しの紙へ線の説明を足して ⑬ が赤になる）${selfLeg} 組・（丸の注記を消して ⑪ が赤になる）${selfPin} 組・（画面の丸を重ねて ⑫ が赤になる）${selfScr} 組・（保存した PDF の題名を書き換えた物で ⑬ が赤になる）${selfTitle} 組・（足の文を長くした紙・字を 5.5pt にした紙で ⑭ が赤になる）${selfFoot} 組とも通りました。`);
  if (process.env.ROUTE_SHEET_JSON) fs.writeFileSync(process.env.ROUTE_SHEET_JSON, JSON.stringify(rows, null, 1));
  code = red.length ? 1 : 0;
} catch (e) {
  console.error('check:route-sheet 測れませんでした: ' + (e && e.message ? e.message : e));
  code = 2;
} finally {
  await cleanup();
}
process.exit(code);
