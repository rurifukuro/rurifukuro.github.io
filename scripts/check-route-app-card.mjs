/**
 * check-route-app-card.mjs — §30-D（テイトさん 12-09「トレハンへの案内はGoogleログインの下に置くようにする」）と
 *   §31（テイトさん 12-09「アプリのページへボタンみたいに、横長で2列×3行とかそんな感じで無駄な隙間なくして並べるイメージだった」）。
 *   ① 「アプリなら、もっと便利に」（.appc）が Google ログインの欄（#acct）のすぐ次＝地図より上
 *   ② 6 項目は横長の帯：PC 1280px は 3 列×2 行（§31-追補「3行2列とかに収まりそうなら」・見出しと説明は 1 行ずつ）・375px は 1 列×6 行。横に送らない（.feats もページも横にはみ出さない）
 *      帯の高さ：1280px はそろう（差 2px 以下・64px 以下）・375px は 72px 以下。帯と帯のすき間は 10px 以下
 *   ③ 欄の高さ：1280px は 300px 以下・375px は 620px 以下（§31-追補の前＝2 列×3 行は 322px・575px、§31 の前＝横に送る形は 321px・421px、§30-D の前は 656px・881px）
 *   ④ 巡回ルートの帯の説明が赤い 1 行（#appAvoid・「アプリ版」「混雑」・明るさの比 4.5 以上）で、押せない（a・button の中に無い・指の形にならない）
 *   ⑤ 紹介ページへのボタン（/torehan/?src=routemap（§36 送客元の印）・48px 以上）と「アプリの紹介ページ（rurifukuro.github.io）が開きます」、
 *      「AI による読み取りは任意です。手入力でも登録できます。」（帯の格子の下）が欄の中
 *   ⑥ 帯はボタンに見せない：a・button・role・tabindex なし／影なし／下地の色なし／指の形にならない
 *   自己試験：直す前の中身（BEFORE）では赤になること。
 */
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const PUB = path.join(ROOT, 'public');
const BEFORE = '13df3c1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIMIT = { 1280: 300, 375: 620 };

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
        const fe = a.querySelector('.feats');
        const lis = [...a.querySelectorAll('.feats li')].map((x) => { const q = x.getBoundingClientRect(), cs = getComputedStyle(x);
          return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom), h: q.height,
            btn: !!x.closest('a,button') || x.hasAttribute('role') || x.hasAttribute('tabindex') || !!x.querySelector('a,button'),
            sh: cs.boxShadow, bgc: cs.backgroundColor, bgi: cs.backgroundImage, cur: cs.cursor,
            one: [...x.querySelectorAll('b,span:not(.ic)')].every((e) => e.getBoundingClientRect().height <= parseFloat(getComputedStyle(e).lineHeight) * 1.3) }; });
        const ai = [...a.querySelectorAll('p,small,span')].find((x) => /AI による読み取りは任意です。手入力でも登録できます。/.test(x.textContent) && !x.closest('.feats'));
        const aiBelow = !!ai && !!fe && ai.getBoundingClientRect().top >= fe.getBoundingClientRect().bottom - 1;
        const av = document.getElementById('appAvoid');
        const avLi = av && av.closest('.feats li');
        const rgb = (s) => (s.match(/[0-9.]+/g) || []).map(Number);
        let bg = null;
        if (av) for (let e = av; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.99)) { bg = c; break; } }
        const ar = av ? av.getBoundingClientRect() : null;
        const imp = a.querySelector('a.imp'), ir = imp ? imp.getBoundingClientRect() : null;
        return JSON.stringify({ next: acct && acct.nextElementSibling === a, aboveMap: !!mb && b.bottom <= mb.getBoundingClientRect().top, h: b.height, lis, aiBelow,
          feOver: fe ? fe.scrollWidth > fe.clientWidth + 1 : true, avBtn: av ? (!!av.closest('a,button') || getComputedStyle(av).cursor === 'pointer') : false,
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
      const cols = new Set(r.lis.map((x) => Math.round(x.l / 4))).size, rows = new Set(r.lis.map((x) => Math.round(x.t / 4))).size;
      const want = w === 1280 ? [3, 2] : [1, 6];
      if (r.lis.length !== 6) bad.push('②' + tag + '項目が ' + r.lis.length + ' 個（6 個のはず）');
      if (cols !== want[0] || rows !== want[1]) bad.push('②' + tag + '帯が ' + cols + ' 列×' + rows + ' 行（' + want[0] + ' 列×' + want[1] + ' 行のはず）');
      if (r.feOver) bad.push('②' + tag + '項目の並びが横にはみ出す（横に送る形）');
      if (w === 1280) for (const x of r.lis) if (!x.one) bad.push('②' + tag + '3 列で見出しか説明が 1 行に収まらない帯がある');
      const hs = r.lis.map((x) => x.h);
      if (w === 1280 && Math.max(...hs) - Math.min(...hs) > 2) bad.push('②' + tag + '帯の高さがそろわない（' + Math.round(Math.min(...hs)) + '〜' + Math.round(Math.max(...hs)) + 'px）');
      const hMax = w === 1280 ? 64 : 72;
      if (Math.max(...hs) > hMax) bad.push('②' + tag + '帯が高い（' + Math.round(Math.max(...hs)) + 'px > ' + hMax + 'px）');
      let gap = 0;
      for (const x of r.lis) for (const y of r.lis) {
        if (y.t > x.t + 4 && Math.abs(y.l - x.l) < 4) gap = Math.max(gap, Math.min(...r.lis.filter((z) => z.t > x.t + 4 && Math.abs(z.l - x.l) < 4).map((z) => z.t)) - x.b);
        if (y.l > x.l + 4 && Math.abs(y.t - x.t) < 4) gap = Math.max(gap, Math.min(...r.lis.filter((z) => z.l > x.l + 4 && Math.abs(z.t - x.t) < 4).map((z) => z.l)) - x.r);
      }
      if (gap > 10) bad.push('②' + tag + '帯と帯のすき間が ' + gap + 'px（10px 以下のはず）');
      for (const x of r.lis) {
        if (x.btn) bad.push('⑥' + tag + '帯がボタン・リンクになっている');
        if (x.sh && x.sh !== 'none') bad.push('⑥' + tag + '帯に影がある（' + x.sh + '）');
        const bc = (x.bgc.match(/[0-9.]+/g) || []).map(Number);
        if ((bc.length >= 4 ? bc[3] > 0 : bc.length === 3) || (x.bgi && x.bgi !== 'none')) bad.push('⑥' + tag + '帯に下地の色がある（' + x.bgc + '）');
        if (x.cur === 'pointer') bad.push('⑥' + tag + '帯が指の形になる');
      }
      if (r.sw > r.iw + 1) bad.push('②' + tag + 'ページが横にはみ出す（' + r.sw + ' > ' + r.iw + '）');
      if (r.h > LIMIT[w]) bad.push('③' + tag + '欄の高さ ' + Math.round(r.h) + 'px が ' + LIMIT[w] + 'px を超える');
      if (!r.av) bad.push('④' + tag + '#appAvoid が無い');
      else {
        if (!r.av.inRoute) bad.push('④' + tag + '#appAvoid が巡回ルートの項目の中に無い');
        if (!/アプリ版/.test(r.av.t) || !/混雑/.test(r.av.t)) bad.push('④' + tag + '赤い 1 行の文言「' + r.av.t + '」');
        if (!r.av.vis) bad.push('④' + tag + '赤い 1 行が見えない');
        if (r.avBtn) bad.push('④' + tag + '赤い 1 行が押せる形になっている');
        const [R, G, B] = r.av.fg;
        if (!(R - G >= 0x40 && R - B >= 0x40)) bad.push('④' + tag + '赤い 1 行が赤でない');
        const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        if (!r.av.bg) bad.push('④' + tag + '赤い 1 行の下地が取れない');
        else { const x = lum(r.av.fg), y = lum(r.av.bg); const cr = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); if (cr < 4.5) bad.push('④' + tag + '明るさの比 ' + cr.toFixed(2)); }
      }
      if (!r.imp || r.imp.href !== '/torehan/?src=routemap') bad.push('⑤' + tag + '紹介ページへのボタンが無い');
      else if (r.imp.h < 48 || r.imp.w < 48) bad.push('⑤' + tag + '紹介ページへのボタンが 48px 未満');
      if (!r.aiBelow) bad.push('⑤' + tag + '「AI による読み取りは任意です。手入力でも登録できます。」が帯の格子の下に無い');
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
  else if (!code) console.log('OK：アプリの案内は Google ログインのすぐ下・横長の帯を PC 3 列×2 行（見出しと説明は 1 行ずつ）／スマホ 1 列（高さそろう・すき間 10px 以下・押せる見た目なし）・巡回ルートの説明は赤い 1 行・紹介ページへのボタン（48px 以上）と注記・AI の注記は格子の下');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
