/* =========================================================================
 * 瑠璃フクロウ ポータル 共通計測スクリプト  ★このファイル1本が正典★
 *
 * 読み込み先（ここに足したら必ずこの一覧も直す。実測 = grep -rln analytics.js public/ src/）:
 *   ・src/pages/index.astro           … トップ（計測対象外だが ?dev=1 の登録を受ける）
 *   ・src/layouts/BaseLayout.astro     … ブログ全体（/blog 配下）
 *   ・public/torehan/index.html        … とれはんっ！LP
 *   ・public/torehan/join/index.html   … とれはんっ！グループ招待の中継ページ
 *   ・public/torehan/invite/index.html … とれはんっ！友達紹介の中継ページ
 *   ・public/torehan/circle-db/index.html … とれはんっ！ウェブ版サークルDB（一覧・追加・取り込みの中継）
 *   ・public/torehan/route/index.html  … とれはんっ！ウェブ版 地図ルート（Rev844）
 *   ・public/urehan/index.html         … レジさぽっ！LP
 *   ・public/kyasuho/index.html        … きゃすりん LP（事前登録・事前アンケート）
 *   ・public/kyasuho/lp/index.html     … きゃすりん サービス紹介LP（申込ボタンは /kyasuho/ へ）
 *   ・public/kyasuho-support/index.html … きゃすりん サポートページ
 *   ※ プライバシーポリシー（urehan/privacy.html）と配信停止（unsubscribe/）は
 *     きゃすりんの特定商取引法表記（kyasuho/tokushoho/）は
 *     事務ページなので**あえて読み込まない**＝LP の数字にノイズを混ぜない。
 *
 * 🔴 計測ロジックを別の場所へ写さないこと。
 *    2026-08-23 まで計測は BaseLayout.astro の中にだけ書かれていて、
 *    **LP（public 配下の静的HTML）は Astro のレイアウトを通らない**ため
 *    「LPに何人来たか」が 1 行も記録されていなかった＝この集約はその是正。
 *
 * 保存先: とれはんっ！Supabase（vuazrgebojcnyjcnhpuq）
 *         スキーマ・関数の正典は rurifukuro.github.io/blog_analytics.sql
 * 読む側: 開発者ダッシュボード「ポータル記事アクセス」（SPEC §4-21）
 * ========================================================================= */
(function () {
  'use strict';

  var SB = 'https://vuazrgebojcnyjcnhpuq.supabase.co';
  var KEY = 'sb_publishable_pin4V9zyMx6el2Z_fswzUA_dXlom2jf'; /* 公開値（anon）＝ブラウザから直接呼ぶ前提 */
  var PT = '128997588'; /* 瑠璃フクロウ チーム共通のプロバイダID（全アプリ共通・固定値） */
  var DEV_KEY = 'ba_dev';
  var PROD_HOST = 'rurifukuro.github.io'; /* ここ以外（localhost の dev サーバー等）は常に開発者扱い */

  /* 🔴 計測するページは「許すものを並べる」（allowlist）。
   *    「これは数えない」を並べる形にすると、ページを 1 枚足した瞬間に
   *    黙って計測対象へ紛れ込む（＝気づけない）。前方一致で判定する。 */
  var TRACK_PREFIXES = ['/blog', '/torehan', '/urehan', '/kyasuho', '/kyasuho-support'];

  var path = window.location.pathname;

  var query = null;
  try {
    query = new URLSearchParams(window.location.search);
  } catch (e) {
    /* 古いブラウザ。以降 query は null のまま扱う */
  }

  /* -----------------------------------------------------------------------
   * ① 開発者端末の登録／解除
   *
   *   https://rurifukuro.github.io/?dev=1  … この端末を「開発者」として記憶する
   *   https://rurifukuro.github.io/?dev=0  … 解除する
   *
   *   記憶したあとは、この端末からの閲覧に is_dev の印が付いて記録される。
   *   ダッシュボードは既定で除外して数える（記録自体は残るので後から含めて見られる）。
   *
   *   🔴 この処理は「計測対象のページか」の判定より**前**に置く。
   *      トップページ（計測対象外）で ?dev=1 を開いても効くようにするため。
   * --------------------------------------------------------------------- */
  if (query && query.has('dev')) {
    try {
      if (query.get('dev') === '0') {
        window.localStorage.removeItem(DEV_KEY);
      } else {
        window.localStorage.setItem(DEV_KEY, '1');
      }
    } catch (e) {
      /* プライベートモード等で localStorage が使えない場合は何もしない */
    }
  }

  var isDev = false;
  try {
    isDev = window.localStorage.getItem(DEV_KEY) === '1';
  } catch (e) {
    /* 読めなければ「開発者ではない」＝通常の閲覧として数える（安全側） */
  }

  /* 🔴 本番ホスト以外（localhost の dev サーバー・ビルドのプレビュー）は無条件で開発者扱いにする。
   *    localStorage は**オリジンごとに別物**なので、本番で ?dev=1 を登録しても localhost には効かない。
   *    実被弾＝2026-08-24。未公開記事をローカルで表示確認したぶんが is_dev = false で 7 件記録され、
   *    ダッシュボード上は「公開していない記事が閲覧されている」ように見えた。
   *    記録自体は止めない（送る）＝計測経路がローカルでも動くことを確かめられる状態を保つ。 */
  if (window.location.hostname !== PROD_HOST) isDev = true;

  /* 🔴 自動操作ブラウザ（AI エージェントの内部ブラウザ・Headless・WebDriver）は無条件で開発者扱いにする。
   *
   *    真因＝`localStorage` は**ブラウザごと・オリジンごとに別物**なので、上の `?dev=1` の印は
   *    「そのブラウザで一度踏んだ」ときしか効かない。新しいブラウザで本番サイトを開くと素通りする。
   *    実被弾＝2026-09-02。作業用の内部ブラウザで本番ポータルを開いたぶんが is_dev = false で記録された。
   *    さらに悪いことに、`blog_events` は UA も IP も保存していない（プライバシー配慮）ので、
   *    **後から「どれが内部ブラウザ由来か」を機械的に判別できない**＝混ざったら取り返しがつかない。
   *    👉 だから「見る前に ?dev=1 を踏む」という**人間の記憶に頼る運用をやめて、その場で見分ける**。
   *
   *    3つ重ねているのは、1つでは必ず抜けるため（実測 2026-09-02・内部ブラウザ Claude/1.40609.0）:
   *      a. navigator.webdriver … WebDriver 経由の自動操作。内部ブラウザでは **false だった**（単独では効かない）
   *      b. UA の Claude/ トークン … 内部ブラウザの実測での決め手。他社エージェントは拾えない
   *      c. UA の Headless … ヘッドレス Chrome 全般
   *    どれか1つでも当たれば開発者扱い。記録自体は止めない（送る）＝経路が動くことを確かめられる状態を保つ。 */
  try {
    var ua = window.navigator.userAgent || '';
    if (
      window.navigator.webdriver === true ||
      ua.indexOf('Claude/') !== -1 ||
      ua.indexOf('Headless') !== -1
    ) {
      isDev = true;
    }
  } catch (e) {
    /* navigator が読めない環境では何もしない＝通常の閲覧として数える（上の印の判定は生きている） */
  }

  /* -----------------------------------------------------------------------
   * ② App Store リンクに流入元（pt / ct）を付ける
   *
   *   ASC の アナリティクス → 獲得 → キャンペーン で流入元別に見えるようにする。
   *     /torehan/?src=cos_anonenoa → …/id6776913607?pt=128997588&ct=cos_anonenoa&mt=8
   *
   *   ct の決め方（?src= があれば常にそれが優先）:
   *     /blog/<スラッグ>/ → blog_<スラッグ>   … どの記事から来たか
   *     それ以外           → portal            … LP・その他はまとめて
   *
   *   🔴 既に ct が入っているリンクは触らない（手で指定した値を上書きしない）。
   *
   *   Google Play リンクにも同じ ct を utm_source として載せる（2026-09-29 追加）。
   *     …/details?id=com.torehan.app → …&referrer=utm_source%3Dxad_holo_a%26utm_medium%3Dportal
   *   Play Console の 統計情報 → 獲得レポート（UTM 別）で見える。
   *   それまで Play ボタンには何も付いておらず、Android 側の広告効果は測れなかった。
   *   🔴 既に referrer が入っているリンクは触らない（App Store の ct と同じ扱い）。
   * --------------------------------------------------------------------- */
  function defaultCt() {
    /* ウェブ版ツールから来た DL を見分ける（2026-11-08 ユーザー「この2種のウェブからのアプリDLを判別とダッシュボードでみれるようにしておいて」）
     *   /torehan/circle-db/ → circledb … ウェブ版サークルDB（ページ側も App Store の ct=circledb を自分で付ける）
     *   /torehan/route/     → routemap … ウェブ版 地図ルート（Rev844 で設置・ページ側の静的なストアリンクにも同じ ct が付く＝実測済み）
     * 開発者ダッシュボードはこの値（App Store の ct／Play の utm_source）とクリックしたページで 2 つを分けて数える。 */
    if (/^\/torehan\/circle-db(\/|$)/.test(path)) return 'circledb';
    if (/^\/torehan\/route(\/|$)/.test(path)) return 'routemap';
    var m = path.match(/^\/blog\/([^/]+)\/?$/);
    if (m && m[1] !== 'tag') return 'blog_' + m[1];
    return 'portal';
  }

  function sanitizeCt(value) {
    /* ct に使えるのは英数字・_・- のみ。長すぎる値は 40 文字で切る */
    return String(value || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  }

  /* ?src= をそのまま整えた値（無ければ null）。閲覧の記録（③）にはこちらを載せる＝
   * portal 等の既定値と「指定なしで来た」を区別できるようにするため。 */
  var src = sanitizeCt((query && query.get('src')) || '') || null;
  var ct = src || sanitizeCt(defaultCt()) || 'portal';

  var APP_STORE_SEL = 'a[href*="apps.apple.com"]';
  var PLAY_SEL = 'a[href*="play.google.com/store/apps"]';

  function tagStoreLinks() {
    var links = document.querySelectorAll(APP_STORE_SEL);
    for (var i = 0; i < links.length; i++) {
      var u;
      try {
        u = new URL(links[i].href);
      } catch (e) {
        continue;
      }
      if (u.searchParams.has('ct')) continue;
      u.searchParams.set('pt', PT);
      u.searchParams.set('ct', ct);
      u.searchParams.set('mt', '8');
      links[i].href = u.toString();
    }

    var plays = document.querySelectorAll(PLAY_SEL);
    for (var j = 0; j < plays.length; j++) {
      var g;
      try {
        g = new URL(plays[j].href);
      } catch (e) {
        continue;
      }
      if (g.searchParams.has('referrer')) continue;
      /* referrer の値そのものが「utm_source=…&utm_medium=…」というクエリ文字列。
       * searchParams.set が = と & を %3D / %26 に符号化する＝Play が求める形になる。 */
      g.searchParams.set('referrer', 'utm_source=' + ct + '&utm_medium=portal');
      plays[j].href = g.toString();
    }
  }

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  onReady(tagStoreLinks);

  /* -----------------------------------------------------------------------
   * ③ 閲覧の記録（対象ページのみ）
   * --------------------------------------------------------------------- */
  var tracked = false;
  for (var p = 0; p < TRACK_PREFIXES.length; p++) {
    if (path.indexOf(TRACK_PREFIXES[p]) === 0) {
      tracked = true;
      break;
    }
  }
  if (!tracked) return;

  var sid;
  try {
    sid = window.sessionStorage.getItem('ba_sid');
    if (!sid) {
      sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      window.sessionStorage.setItem('ba_sid', sid);
    }
  } catch (e) {
    /* sessionStorage が使えなければ、そのページ限りの一時IDで数える */
    sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  var hdrs = { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY };

  function rpc(name, params, keepalive) {
    params.p_is_dev = isDev;
    return fetch(SB + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify(params),
      keepalive: !!keepalive
    }).catch(function () {});
  }

  var device = window.innerWidth < 768 ? 'mobile' : 'desktop';
  rpc('increment_blog_view', {
    p_path: path,
    p_session: sid,
    p_referrer: document.referrer || null,
    p_device: device,
    p_src: src /* 2026-09-29: どの広告素材・投稿から LP に来たか（blog_analytics.sql「流入元ラベル」節） */
  });

  var t0 = Date.now();
  var timeSent = false;
  function sendTime() {
    if (timeSent) return;
    timeSent = true;
    var sec = Math.round((Date.now() - t0) / 1000);
    if (sec > 0 && sec < 3600) {
      rpc('record_blog_time', { p_path: path, p_session: sid, p_seconds: sec }, true);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') sendTime();
  });
  window.addEventListener('pagehide', sendTime);

  var maxScroll = 0;
  var scrollTimer;
  window.addEventListener('scroll', function () {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0) {
        var pct = Math.round((window.scrollY / h) * 100);
        if (pct > maxScroll) maxScroll = pct;
      }
    }, 200);
  });
  window.addEventListener('pagehide', function () {
    if (maxScroll > 0) {
      rpc('record_blog_scroll', { p_path: path, p_session: sid, p_depth: maxScroll }, true);
    }
  });

  /* -----------------------------------------------------------------------
   * ④ 友達紹介リンクのクリック（/torehan/invite/ だけが該当）
   *
   *   ページ側（public/torehan/invite/index.html）が**正規化済みの**コードを
   *   window.__TOREHAN_REFERRAL_CODE__ に置く。ここはそれを数えるだけ。
   *   🔴 正規化をこちらへ写さないこと＝2 か所に持つと必ずずれる。
   *   🔴 log_referral_click は p_is_dev を受け取らない（migration 0106）ので
   *      rpc() を流用しない（付けると 404 になって黙って数が入らない）。
   *      開発者端末では送らず console へ出す＝経路が生きていることは確かめられて、
   *      数字は汚れない（referral_clicks に is_dev 列は無い）。
   *   ⚠ 実在しないコードでもサーバーは {ok:true} を返す（総当たりで生きている
   *      コードを列挙する装置にしないため）＝ここでも結果は見ない。
   * --------------------------------------------------------------------- */
  var refCode = null;
  try { refCode = window.__TOREHAN_REFERRAL_CODE__ || null; } catch (e) { refCode = null; }
  if (refCode) {
    if (isDev) {
      if (window.console && console.info) {
        console.info('[analytics] referral click (dev / not sent):', refCode);
      }
    } else {
      fetch(SB + '/rest/v1/rpc/log_referral_click', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({ p_code: refCode })
      }).catch(function () {});
    }
  }

  /* アプリ導線のクリック。
   * ブログ記事内の CTA（.cta-btn）と、LP のストアボタン（App Store／Google Play）を数える。
   *
   * 🔴 keepalive: true 必須（2026-09-29）。ストアボタンは同じタブで遷移する＝
   *    keepalive 無しの fetch は遷移の瞬間に打ち切られることがあり、クリック数が下振れしていた。
   *    （time / scroll が pagehide で true を渡しているのと同じ理由） */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var a = t.closest('.cta-btn') || t.closest(APP_STORE_SEL) || t.closest(PLAY_SEL);
    if (a) rpc('record_blog_cta', { p_path: path, p_session: sid, p_target: a.href }, true);
  });
})();
