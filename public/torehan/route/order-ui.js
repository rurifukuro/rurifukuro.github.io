/* §27（D-5・C-10・2026-12-09）：回る順の選び方（アプリ RoutePlanModal の「欲張りの回り方」と「欲張り／厳選」のカードと同じ）。
   地図ルート（route.js）と巡回ルート（tour.js）の両方で使う。文言はアプリの route_ の文言のまま（index.html に書いてある）。
   v＝{ sel:'greedy'|'pick', mode:'all'|'starFirst' }。既定は 欲張り・全部まとめて。★が無い時の厳選は押せない（アプリと同じ）。 */
(function () {
  var DEF = { sel: 'greedy', mode: 'all' };
  function norm(v) {
    v = v || {};
    return { sel: v.sel === 'pick' ? 'pick' : 'greedy', mode: v.mode === 'starFirst' ? 'starFirst' : 'all' };
  }
  /* 実際に使う選び方。厳選で★が 1 つも無い時は欲張りへ戻す（アプリと同じ） */
  function eff(v, hasStar) {
    v = norm(v);
    return v.sel === 'pick' && !hasStar ? { sel: 'greedy', mode: v.mode } : v;
  }
  function bind(root, get, set) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled || !root.contains(b)) return;
      var v = norm(get());
      if (b.getAttribute('data-osel')) v.sel = b.getAttribute('data-osel');
      else if (b.getAttribute('data-omode')) { v.mode = b.getAttribute('data-omode'); v.sel = 'greedy'; }
      else return;
      set(v);
    });
    return function paint(hasStar) {
      var v = eff(get(), hasStar);
      [].forEach.call(root.querySelectorAll('[data-osel],[data-omode]'), function (b) {
        var on = b.getAttribute('data-osel') ? b.getAttribute('data-osel') === v.sel : v.sel === 'greedy' && b.getAttribute('data-omode') === v.mode;
        b.classList.toggle('pri', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      /* §32（12-09）：アプリと同じく見出しの下に今の回り方の説明（route_greedy_how_all／route_greedy_how_star）。厳選の時も回り方の説明は出す（アプリと同じ） */
      var md = norm(get()).mode;
      [].forEach.call(root.querySelectorAll('[data-ohow]'), function (x) { x.hidden = x.getAttribute('data-ohow') !== md; });
      var pk = root.querySelector('[data-osel="pick"]');
      if (pk) pk.disabled = !hasStar;
      var ns = root.querySelector('[data-nostar]');
      if (ns) ns.hidden = !!hasStar;
    };
  }
  window.RouteOrderUI = { DEF: DEF, norm: norm, eff: eff, bind: bind };
})();
