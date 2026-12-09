#!/usr/bin/env node
// まとめたタブ（2026-12-09・調整役の指示＝モックを作らず本物で実装し、テイトさんがパネルで見る）の検査。
// ■ 赤にする条件
//   ① 上の切り替え「サークルDB｜ルート」が無い：サークルDB は /torehan/circle-db/ へのリンク・ルートは今のページ（aria-current="page"）
//   ② 切り替えの 2 つの高さか幅が 48px 未満
//   ③ PC（1280px）で、地図（.mapbox）がヘッダーの下に止まり始める所からさらに 300px 送っても、地図の上端が「ヘッダーの下端以上・ヘッダーの下端＋16px 以下」に無い
//      （§30-C で止まる位置をヘッダーの下＋8px にした。送る量は地図の位置から測る＝上の欄が増えても同じ所を見る）
//   ④ ページの読み込みで例外が出た
//   ⑤ 上のタブに「巡回ルート」が残っている／1 つ目のタブが「ルート」でない（地図ルートと巡回ルートは 1 つ）
//   ⑦ チップ（ホール → ブロック → 番号 → a/b）で 1 か所を入れられない／回る順に入らない／チップが 48px 未満
//   ⑧ 見出しか title が「ルート」でない（「地図ルート」のまま）／💡の案内文に「回る順番を決める」が無い（前の手順のまま）／
//      回る順の選び方（全部まとめて）が画面に 1 か所でない・既定が「全部まとめて」でない／その 1 か所で「★を先に」を選んでも地図ルート（window.__routePlan.order）に渡らない
//   ⑪ 回る順の紙（ブラウザの印刷で出す）の一覧の最後の欄が「回った」（□）でない／地図で「回った」にした所に ✓ が無い／
//      紙や案内に、まとめる前のタブ名（巡回ルート・「地図ルート」）が残っている（s27_29）
//   ⑫ 回る順の結果の「あくまで参考」の箱のすぐ下に、紹介の赤い 1 行（37494c8）と同じ文言の行（#tAvoid）が無い／赤でない／
//      下地との明るさの比が 4.5 未満／押せる（リンク・ボタン）（s27_32）
//   ⑩ 地図のすぐ下の 1 行に、ペン・★・回った・最後に出発地点へ戻る が無い（48px 以上）／ペンを押すまでペンの段が出ている／
//      ★・回ったを選んで地図の登録した机を押しても、その印が付かない（s27_28）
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
          const m = document.querySelector('#plan .mapbox'); if (!m) return null;
          const hd = document.querySelector('header');
          window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 120));
          const hb = hd ? Math.round(hd.getBoundingClientRect().bottom) : 0;
          const y = Math.max(0, Math.round(m.getBoundingClientRect().top + scrollY - hb)) + 300;
          window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 160));
          return JSON.stringify({ y: scrollY, top: Math.round(m.getBoundingClientRect().top), hb: hd ? Math.round(hd.getBoundingClientRect().bottom) : 0 });
        })()`);
        if (t == null) bad.push('③ 地図（#plan .mapbox）が無い');
        else {
          const q = JSON.parse(t);
          if (q.top < q.hb || q.top > q.hb + 16) bad.push('③ 地図が止まり始める所から 300px 送る（' + q.y + 'px）と地図の上端が ' + q.top + 'px（ヘッダーの下端 ' + q.hb + 'px〜' + (q.hb + 16) + 'px に止まっていない）');
        }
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
    // 地図の机と結び付くよう、その回の 1 日目で 東1 を含むホール群の key を入れる（無ければ空のまま）
    const gk1 = await pg.evalJs(`fetch('maps/index.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => { const e = j.events.find((x) => x.id === '${ev}'); const d = e && e.days.find((x) => x.day === 1); const g = d && d.groups.find((x) => x.halls.includes('東1')); return g ? g.key : ''; }).catch(() => '')`);
    for (const c of plan.circles) c.gk = gk1;
    await pg.open({ ['torehan.route.plan.v1:' + ev]: JSON.stringify(plan), 'torehan.route.view.v1': JSON.stringify({ ev, day: 1, gk: gk1 }) }, 1280);
    await new Promise((r) => setTimeout(r, 1500));
    const t = await pg.evalJs(`(() => { const tr = document.getElementById('tour'), pl = document.getElementById('plan'), c = document.getElementById('tCount'), g = document.getElementById('tGo');
      return { shown: !!tr && !tr.hidden && !pl.hidden, below: !!tr && tr.getBoundingClientRect().top >= pl.getBoundingClientRect().top + 100, cnt: c ? c.textContent : '', go: !!g && !g.disabled }; })()`);
    if (!t.shown) bad.push('⑥ 地図の下に「回る順」（#tour）が出ていない');
    else if (!t.below) bad.push('⑥ 「回る順」が地図の下にない');
    if (!/3 か所/.test(t.cnt) || !t.go) bad.push('⑥ 地図で入れた 3 か所が回る順に入らない（' + t.cnt + '・押せる=' + t.go + '）');
    const r10 = await pg.evalJs(`(() => { const row = document.getElementById('mapRow'), m = document.getElementById('mapbox'), pb = document.getElementById('penBar'); if (!row || !m) return null;
      const rr = row.getBoundingClientRect(), rm = m.getBoundingClientRect(), ids = ['mPen', 'mStar', 'mVisit', 'backChk'];
      const has = ids.every((id) => { const e = document.getElementById(id); return !!e && row.contains(e) && e.getClientRects().length > 0; });
      const small = [...row.querySelectorAll('button, label')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 48 || r.height < 48; }).length;
      return { has, small, under: rr.top >= rm.bottom - 1 && rr.top <= rm.bottom + 40, penHidden: !pb || pb.getClientRects().length === 0 || getComputedStyle(pb).display === 'none' }; })()`);
    if (!r10) bad.push('⑩ 地図の下の 1 行（#mapRow）が無い');
    else {
      if (!r10.has) bad.push('⑩ 地図の下の行に ペン・★・回った・最後に出発地点へ戻る がそろっていない');
      if (!r10.under) bad.push('⑩ ペン・★・回ったの行が地図のすぐ下にない');
      if (r10.small) bad.push('⑩ 地図の下の行に 48px 未満が ' + r10.small + ' 個');
      if (!r10.penHidden) bad.push('⑩ ペンを押す前からペンの段が地図に出ている');
      const tapC = async (k) => pg.evalJs(`(() => { const p = window.__routeCellPt && window.__routeCellPt(0), cv = document.getElementById('cv'); if (!p) return false;
        for (const t of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: p.x, clientY: p.y, bubbles: true }));
        return true; })()`);
      const mark = async () => pg.evalJs(`(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('torehan.route.plan.v1:')); const c = k && JSON.parse(localStorage.getItem(k)).circles.find((x) => x.id === 'x0'); return c ? { star: !!c.star, visited: !!c.visited } : null; })()`);
      for (const [btn, key] of [['mStar', 'star'], ['mVisit', 'visited']]) {
        await pg.evalJs(`document.getElementById('${btn}') && document.getElementById('${btn}').click()`);
        const tapped = await tapC();
        await new Promise((r) => setTimeout(r, 300));
        const mk = await mark();
        if (!tapped || !mk || !mk[key]) bad.push('⑩ 「' + (key === 'star' ? '★' : '回った') + '」を選んで地図の机を押しても印が付かない');
        await pg.evalJs(`document.getElementById('${btn}') && document.getElementById('${btn}').click()`);
      }
      const pen = await pg.evalJs(`(() => { const b = document.getElementById('mPen'), pb = document.getElementById('penBar'); if (!b || !pb) return false; b.click(); return getComputedStyle(pb).display !== 'none' && b.getAttribute('aria-pressed') === 'true'; })()`);
      if (!pen) bad.push('⑩ ペンを押してもペンの段が出ない');
      await pg.evalJs(`(() => { const b = document.getElementById('mPen'); if (b && b.getAttribute('aria-pressed') === 'true') b.click(); const g = document.getElementById('tGo'); if (g && !g.disabled) g.click(); })()`);
      await new Promise((r) => setTimeout(r, 2500));
      const p11 = await pg.evalJs(`(async () => { window.print = () => {}; const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'ブラウザの印刷で出す'); /* PC では回る順のカードが右の列へ移る（3a）＝ページ全体から探す */ if (!b) return null; b.click();
        for (let i = 0; i < 40 && !document.querySelector('#sheet .lr.hd'); i++) await new Promise((r) => setTimeout(r, 150));
        const hd = document.querySelector('#sheet .lr.hd'), rows = [...document.querySelectorAll('#sheet .lr:not(.hd)')];
        const txt = (document.getElementById('sheet').textContent || '') + '|' + ((b.closest('.card') || document.getElementById('tour')).textContent || '');
        return { last: hd ? hd.lastElementChild.textContent : '', n: rows.length, box: rows.filter((r) => r.lastElementChild && r.lastElementChild.classList.contains('bx1')).length,
          tick: rows.filter((r) => r.lastElementChild && r.lastElementChild.textContent === '✓').length, old: /巡回ルート|「地図ルート」/.test(txt) }; })()`);
      if (!p11 || !p11.n) bad.push('⑪ 回る順の紙が組めない（ブラウザの印刷で出す）');
      else {
        if (p11.last !== '回った' || p11.box !== p11.n) bad.push('⑪ 紙の一覧の最後の欄が「回った」の□でない（見出し=' + p11.last + '・□ ' + p11.box + '/' + p11.n + '）');
        if (p11.tick < 1) bad.push('⑪ 地図で「回った」にした所に、紙で ✓ が付かない');
        if (p11.old) bad.push('⑪ 紙か案内に、まとめる前のタブ名（巡回ルート・「地図ルート」）が残っている');
      }
      await pg.evalJs(`document.body.classList.remove('printing')`);
      const p12 = await pg.evalJs(`(() => { const a = document.getElementById('tAvoid'), f = document.getElementById('appAvoid'); if (!a) return null;
        const rgb = (s) => (s.match(/[0-9.]+/g) || []).map(Number);
        const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        let bg = null; for (let n = a.parentElement; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) { bg = c; break; } }
        const fg = rgb(getComputedStyle(a).color), L1 = lum(fg), L2 = bg ? lum(bg) : 0;
        const prev = a.previousElementSibling;
        return { txt: a.textContent.trim(), same: !!f && f.textContent.trim() === a.textContent.trim(), sameColor: !!f && getComputedStyle(f).color === getComputedStyle(a).color,
          red: fg[0] - Math.max(fg[1], fg[2]) >= 0x40, ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), afterWarn: !!prev && prev.classList.contains('warn') && /あくまで参考/.test(prev.textContent),
          click: !!a.closest('a,button') || !!a.querySelector('a,button') || getComputedStyle(a).cursor === 'pointer', vis: a.getBoundingClientRect().height > 0 }; })()`);
      if (!p12) bad.push('⑫ 回る順の結果の「あくまで参考」の下に、アプリ版なら混雑を避けられる 1 行（#tAvoid）が無い');
      else {
        if (!p12.same || !p12.sameColor) bad.push('⑫ #tAvoid の文言か色が、紹介の赤い 1 行（#appAvoid）と違う（' + p12.txt + '）');
        if (!p12.red) bad.push('⑫ #tAvoid の文字が赤でない');
        if (!(p12.ratio >= 4.5)) bad.push('⑫ #tAvoid の文字と下地の明るさの比が 4.5 未満（' + Number(p12.ratio).toFixed(2) + '）');
        if (!p12.afterWarn) bad.push('⑫ #tAvoid が「あくまで参考」の箱のすぐ下に無い');
        if (p12.click) bad.push('⑫ #tAvoid が押せる物になっている（リンクにはしない）');
        if (!p12.vis) bad.push('⑫ #tAvoid が見えていない');
      }
    }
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
  else if (!code) console.log('OK：見出しと title は「ルート」・💡はまとめた後の手順・回る順の選び方は 1 か所（既定は全部まとめて・地図ルートにも渡る）・地図のすぐ下にペン・★・回った・最後に出発地点へ戻る（★・回ったは机を押して付く）・紙の一覧の最後は「回った」□（回った所は ✓）・「あくまで参考」の下にアプリ版なら混雑を避けられる赤い 1 行・PC は回る順が地図の右の列（スマホは地図の下）・チップ（ホール → ブロック → 番号 → a/b）で入れられる・タブは「ルート」1 つ（地図の下に回る順・地図で入れた物がそのまま入る）・上の切り替え「サークルDB｜ルート」（48px 以上）・PC は下へ送っても左の地図はそのまま');
} catch (e) { console.log('✖ ' + (e && e.stack)); code = 1; }
process.exit(code);
