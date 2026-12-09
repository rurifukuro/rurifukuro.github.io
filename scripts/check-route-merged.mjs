#!/usr/bin/env node
// まとめたタブ（2026-12-09・調整役の指示＝モックを作らず本物で実装し、テイトさんがパネルで見る）の検査。
// ■ 赤にする条件
//   ① 上の切り替え「サークルDB｜ルート」が無い：サークルDB は /torehan/circle-db/ へのリンク・ルートは今のページ（aria-current="page"）
//   ② 切り替えの 2 つの高さか幅が 48px 未満
//   ③ PC（1280px）で、ページを下へ 600px 送ると左の地図（.mapbox）が画面の上から外れる（上端が 0 未満か 40px より下）
//   ④ ページの読み込みで例外が出た
//   ⑤ 上のタブに「巡回ルート」が残っている／1 つ目のタブが「ルート」でない（地図ルートと巡回ルートは 1 つ）
//   ⑦ チップ（ホール → ブロック → 番号 → a/b）で 1 か所を入れられない／回る順に入らない／チップが 48px 未満
//   ⑧ 見出しか title が「ルート」でない（「地図ルート」のまま）／💡の案内文に「回る順番を決める」が無い（前の手順のまま）／
//      回る順の選び方（全部まとめて）が画面に 1 か所でない・既定が「全部まとめて」でない／その 1 か所で「★を先に」を選んでも地図ルート（window.__routePlan.order）に渡らない
//   ⑨ PC（1280px）で、回る順（#tOrdCard）が地図の右の列（地図より右・地図の下端より上）に無い／
//      スマホ（375px）で、回る順が地図の下に無い（s27_26：PC は右の列だけが動く）
//   ⑥ 地図で入れたサークル（この端末の保存に 3 か所）が、地図の下の「回る順」に 3 か所として出ない／「回る順番を決める」が押せない
// ■ 自己試験：まとめたタブを入れる前の中身（git 10e44ed）を同じ測りで測って、赤になる事。ならなければ EXIT 2。
// 使い方：node scripts/check-route-merged.mjs
import path from 'node:path';
import { ROOT, openRoutePage, oldPublic } from './route-browser-harness.mjs';

const BEFORE = '10e44ed';
const PUB = path.join(ROOT, 'public');

async function measure(pub) {
  const bad = [];
  const pg = await openRoutePage(pub);
  try {
    for (const w of [375, 1280]) {
      await pg.open({}, w);
      const r = await pg.evalJs(`(() => {
        const nav = document.getElementById('dbSwitch');
        if (!nav) return { err: '切り替え #dbSwitch が無い' };
        const a = nav.querySelector('a[href="/torehan/circle-db/"]');
        const cur = nav.querySelector('[aria-current="page"]');
        const box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
        return { a: a ? [a.textContent.trim(), ...box(a)] : null, cur: cur ? [cur.textContent.trim(), ...box(cur)] : null };
      })()`);
      if (r.err) bad.push('① ' + w + 'px ' + r.err);
      else if (!r.a || r.a[0] !== 'サークルDB') bad.push('① ' + w + 'px サークルDB のリンクが無い');
      if (!r.err && (!r.cur || r.cur[0] !== 'ルート')) bad.push('① ' + w + 'px 「ルート」が今のページになっていない');
      if (!r.err) for (const x of [r.a, r.cur]) if (x && (x[1] < 48 || x[2] < 48)) bad.push('② ' + w + 'px 「' + x[0] + '」が ' + x[1] + '×' + x[2] + 'px');
      if (w === 1280) {
        const t = await pg.evalJs(`(async () => {
          document.body.style.minHeight = '3000px';
          window.scrollTo(0, 600); await new Promise((r) => setTimeout(r, 120));
          const m = document.querySelector('#plan .mapbox'); if (!m) return null;
          return Math.round(m.getBoundingClientRect().top);
        })()`);
        if (t == null) bad.push('③ 地図（#plan .mapbox）が無い');
        else if (t < 0 || t > 40) bad.push('③ 下へ 600px 送ると地図の上端が ' + t + 'px（左の地図がそのままになっていない）');
      }
      const tabs = await pg.evalJs(`[...document.querySelectorAll('#modeTabs .tab')].filter((b) => !b.hidden).map((b) => b.textContent.trim())`);
      if (tabs.includes('巡回ルート') || tabs[0] !== 'ルート') bad.push('⑤ ' + w + 'px 上のタブが ' + tabs.join('｜'));
      for (const x of pg.errs) bad.push('④ 例外 ' + x);
      const p9 = await pg.evalJs(`(() => { const o = document.getElementById('tOrdCard') || (document.getElementById('tGo') || { closest: () => null }).closest('.card'), m = document.getElementById('mapbox'); if (!o || !m) return null;
        const ro = o.getBoundingClientRect(), rm = m.getBoundingClientRect(); return { right: ro.left >= rm.right, above: ro.top < rm.bottom, below: ro.top >= rm.bottom }; })()`);
      if (!p9) bad.push('⑨ ' + w + 'px 回る順（#tOrdCard）か地図が無い');
      else if (w > 900 && !(p9.right && p9.above)) bad.push('⑨ ' + w + 'px 回る順が地図の右の列に無い');
      else if (w <= 900 && !p9.below) bad.push('⑨ ' + w + 'px 回る順が地図の下に無い');
    }
    const plan = { v: 1, circles: [3, 15, 30].map((n, i) => ({ id: 'x' + i, day: 1, gk: '', hall: '東1', col: 'ア', spot: n, ab: 'a', name: '', star: i === 1, visited: false, notes: '' })), start: {}, back: false, pens: {}, routes: {}, updated: 1 };
    const ev = await pg.evalJs(`(document.getElementById('evHead').textContent.match(/C[0-9]+/) || [''])[0]`);
    await pg.open({ ['torehan.route.plan.v1:' + ev]: JSON.stringify(plan) }, 1280);
    await new Promise((r) => setTimeout(r, 1500));
    const t = await pg.evalJs(`(() => { const tr = document.getElementById('tour'), pl = document.getElementById('plan'), c = document.getElementById('tCount'), g = document.getElementById('tGo');
      return { shown: !!tr && !tr.hidden && !pl.hidden, below: !!tr && tr.getBoundingClientRect().top >= pl.getBoundingClientRect().top + 100, cnt: c ? c.textContent : '', go: !!g && !g.disabled }; })()`);
    if (!t.shown) bad.push('⑥ 地図の下に「回る順」（#tour）が出ていない');
    else if (!t.below) bad.push('⑥ 「回る順」が地図の下にない');
    if (!/3 か所/.test(t.cnt) || !t.go) bad.push('⑥ 地図で入れた 3 か所が回る順に入らない（' + t.cnt + '・押せる=' + t.go + '）');
    await pg.open({}, 375);
    await new Promise((r) => setTimeout(r, 1500));
    const pick = async (id) => pg.evalJs(`(() => { const b = document.querySelector('#${id} .chip'); if (!b) return ''; b.click(); return b.textContent; })()`);
    const got = [];
    for (const id of ['chHall', 'chCol', 'chNum']) { got.push(await pick(id)); await new Promise((r) => setTimeout(r, 100)); }
    const ch = await pg.evalJs(`(() => { const g = document.getElementById('chGo'); const small = [...document.querySelectorAll('#chipAdd .chip, #chGo')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 48 || r.height < 48; }).length;
      const label = g ? g.textContent : ''; const ok = !!g && !g.disabled; if (ok) g.click(); return { label, ok, small }; })()`);
    await new Promise((r) => setTimeout(r, 800));
    const cnt7 = await pg.evalJs(`(document.getElementById('tCount') || {}).textContent || ''`);
    if (got.some((x) => !x) || !ch.ok) bad.push('⑦ チップで選べない（' + got.join('→') + '・' + ch.label + '）');
    else if (!/1 か所/.test(cnt7)) bad.push('⑦ チップで入れた「' + ch.label + '」が回る順に入らない（' + cnt7 + '）');
    if (ch.small) bad.push('⑦ 48px 未満のチップが ' + ch.small + ' 個');
    const h8 = await pg.evalJs(`(() => { const vis = (e) => !!e && e.getClientRects().length > 0;
      const alls = [...document.querySelectorAll('[data-omode="all"]')].filter(vis);
      const tip = [...document.querySelectorAll('p.note')].filter(vis).map((e) => e.textContent).join('|');
      const sp = document.querySelector('.ttl span');
      return { title: document.title, head: sp ? sp.textContent.trim() : '', tip, n: alls.length, def: alls[0] ? alls[0].getAttribute('aria-pressed') : '' }; })()`);
    if (!/^ルート｜/.test(h8.title) || h8.head !== 'とれはんっ！ ルート') bad.push('⑧ 見出しか title が「ルート」でない（' + h8.head + '・' + h8.title.slice(0, 12) + '）');
    if (!/回る順番を決める/.test(h8.tip)) bad.push('⑧ 💡の案内文が前の手順のまま');
    if (h8.n !== 1) bad.push('⑧ 回る順の選び方が画面に ' + h8.n + ' か所');
    else if (h8.def !== 'true') bad.push('⑧ 回る順の選び方の既定が「全部まとめて」でない');
    if (h8.n >= 1) {
      await pg.evalJs(`(() => { const b = [...document.querySelectorAll('[data-omode="starFirst"]')].find((e) => e.getClientRects().length > 0); if (b) b.click(); })()`);
      await new Promise((r) => setTimeout(r, 500));
      const m8 = await pg.evalJs(`(((window.__routePlan || {}).order) || {}).mode || ''`);
      if (m8 !== 'starFirst') bad.push('⑧ 選んだ「★を先に」が地図ルートに渡らない（' + m8 + '）');
    }
  } finally { pg.close(); }
  return bad;
}

let code = 0;
try {
  const bad = await measure(PUB);
  const old = oldPublic(BEFORE);
  let selfBad;
  try { selfBad = await measure(old.pub); } finally { old.cleanup(); }
  if (!selfBad.length) { console.log('✖ 自己試験：入れる前の中身（' + BEFORE + '）でも赤になりませんでした＝この検査が壊れています'); code = 2; }
  else console.log('自己試験 OK：入れる前の中身（' + BEFORE + '）では ' + selfBad.length + ' 件の赤（例：' + selfBad[0] + '）');
  if (bad.length) { console.log('✖ ' + bad.length + ' 件'); for (const x of bad) console.log('  ' + x); if (!code) code = 1; }
  else if (!code) console.log('OK：見出しと title は「ルート」・💡はまとめた後の手順・回る順の選び方は 1 か所（既定は全部まとめて・地図ルートにも渡る）・PC は回る順が地図の右の列（スマホは地図の下）・チップ（ホール → ブロック → 番号 → a/b）で入れられる・タブは「ルート」1 つ（地図の下に回る順・地図で入れた物がそのまま入る）・上の切り替え「サークルDB｜ルート」（48px 以上）・PC は下へ送っても左の地図はそのまま');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
