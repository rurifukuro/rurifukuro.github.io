/**
 * check-route-app-card.mjs — §30-D（テイトさん 12-09「トレハンへの案内はGoogleログインの下に置くようにする」
 *   「写すときは横長に複数個項目入れる感じで、出来るだけ縦は抑える感じにして欲しい」）。
 *   ① 「アプリなら、もっと便利に」（.appc）が Google ログインの欄（#acct）のすぐ次＝地図より上
 *   ② 項目（.feats li）は横に並ぶ：PC 1280px は 6 つ全部が 1 段・スマホ 375px も 1 段（横に送る）でページは横にはみ出さない
 *   ③ 欄の高さ：PC 1280px は 360px 以下・375px は 480px 以下（直す前は 656px・881px）
 *   ④ 巡回ルートの項目の中に赤い 1 行（#appAvoid・「アプリ版」「混雑」・明るさの比 4.5 以上）が見えている
 *   ⑤ 紹介ページへのボタン（/torehan/・48px 以上）と「アプリの紹介ページ（rurifukuro.github.io）が開きます」が欄の中
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = 'bcca77e';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIMIT = { 1280: 360, 375: 480 };

async function measure(pub, log) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const w of [1280, 375]) {
      await pg.open({}, w);
      await sleep(1000);
      const r = JSON.parse(await pg.evalJs(`(() => {
        const a = document.querySelector('.appc');
        if (!a) return JSON.stringify({ miss: 1 });
        const acct = document.getElementById('acct'), mb = document.getElementById('mapbox');
        const b = a.getBoundingClientRect();
        const lis = [...a.querySelectorAll('.feats li')].map((x) => Math.round(x.getBoundingClientRect().top));
        const av = document.getElementById('appAvoid');
        const avLi = av && av.closest('.feats li');
        const rgb = (s) => (s.match(/[0-9.]+/g) || []).map(Number);
        let bg = null;
        if (av) for (let e = av; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.99)) { bg = c; break; } }
        const ar = av ? av.getBoundingClientRect() : null;
        const imp = a.querySelector('a.imp'), ir = imp ? imp.getBoundingClientRect() : null;
        return JSON.stringify({ next: acct && acct.nextElementSibling === a, aboveMap: !!mb && b.bottom <= mb.getBoundingClientRect().top, h: b.height, lis,
          sw: document.documentElement.scrollWidth, iw: innerWidth,
          av: av ? { t: av.textContent.trim(), inRoute: !!avLi && /巡回ルート/.test((avLi.querySelector('b') || {}).textContent || ''), fg: rgb(getComputedStyle(av).color), bg, vis: ar.width > 0 && ar.height > 0 && getComputedStyle(av).visibility !== 'hidden' } : null,
          imp: imp ? { href: imp.getAttribute('href'), h: ir.height, w: ir.width } : null,
          note: /アプリの紹介ページ（rurifukuro\\.github\\.io）が開きます/.test(a.textContent) });
      })()`));
      const tag = '（' + w + 'px）';
      if (r.miss) { bad.push('①' + tag + '.appc が無い'); continue; }
      if (log) log.push(w + 'px：' + Math.round(r.h) + 'px');
      if (!r.next) bad.push('①' + tag + 'アプリの案内が Google ログインの欄のすぐ次に無い');
      if (!r.aboveMap) bad.push('①' + tag + 'アプリの案内が地図より上に無い');
      const rows = new Set(r.lis.map((t) => Math.round(t / 4))).size;
      if (r.lis.length < 6) bad.push('②' + tag + '項目が ' + r.lis.length + ' 個（6 個のはず）');
      if (rows !== 1) bad.push('②' + tag + '項目が横 1 段に並ばない（' + rows + ' 段）');
      if (r.sw > r.iw + 1) bad.push('②' + tag + 'ページが横にはみ出す（' + r.sw + ' > ' + r.iw + '）');
      if (r.h > LIMIT[w]) bad.push('③' + tag + '欄の高さ ' + Math.round(r.h) + 'px が ' + LIMIT[w] + 'px を超える');
      if (!r.av) bad.push('④' + tag + '#appAvoid が無い');
      else {
        if (!r.av.inRoute) bad.push('④' + tag + '#appAvoid が巡回ルートの項目の中に無い');
        if (!/アプリ版/.test(r.av.t) || !/混雑/.test(r.av.t)) bad.push('④' + tag + '赤い 1 行の文言「' + r.av.t + '」');
        if (!r.av.vis) bad.push('④' + tag + '赤い 1 行が見えない');
        const [R, G, B] = r.av.fg;
        if (!(R - G >= 0x40 && R - B >= 0x40)) bad.push('④' + tag + '赤い 1 行が赤でない');
        const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        if (!r.av.bg) bad.push('④' + tag + '赤い 1 行の下地が取れない');
        else { const x = lum(r.av.fg), y = lum(r.av.bg); const cr = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); if (cr < 4.5) bad.push('④' + tag + '明るさの比 ' + cr.toFixed(2)); }
      }
      if (!r.imp || r.imp.href !== '/torehan/') bad.push('⑤' + tag + '紹介ページへのボタンが無い');
      else if (r.imp.h < 48 || r.imp.w < 48) bad.push('⑤' + tag + '紹介ページへのボタンが 48px 未満');
      if (!r.note) bad.push('⑤' + tag + '「アプリの紹介ページ（rurifukuro.github.io）が開きます」が欄の中に無い');
    }
    for (const x of pg.errs) bad.push('例外 ' + x);
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const now = [], was = [];
  const bad = await measure(PUB, now);
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = await measure(old.pub, was); } finally { old.cleanup(); }
  if (!selfBad.length) { console.log('✖ 自己試験：直す前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：直す前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  console.log('欄の高さ：直す前 ' + was.join('・') + ' → 今 ' + now.join('・'));
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：アプリの案内は Google ログインのすぐ下・項目は横 1 段（スマホは横に送る）・高さを抑えた・赤い 1 行と紹介ページへのボタン（48px 以上）と注記は欄の中');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
