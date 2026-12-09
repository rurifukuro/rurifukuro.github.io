// §27（C-9・2026-12-09）ウェブ版のルートのページの言語。
// 文言はアプリの写し（tour-engine/strings.js＝src/i18n/map.json の route_・hg_・pick_sec_・map_reset と、言語の名前）だけを使う。
//   ・画面の文字が、アプリの文言の日本語とそのまま同じ時だけ、選んだ言語の文言に置き換える（{m} などの差し込みも同じ形の時だけ）
//   ・アプリに無い文言は作らない＝日本語のまま（足りない訳の一覧は報告に書く）
//   ・ホール間の道案内（guide.js）はアプリと同じく文言のキーで引く＝setGuideLang で言語を渡す
import { STRINGS, LANGS, LANG_LABELS } from './tour-engine/index.js';
import { setGuideLang } from './guide.js';

const KEY = 'torehan.route.lang';
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SELECT', 'OPTION', 'TEXTAREA']);
const LETTER = new RegExp('[A-Za-z0-9' + String.fromCharCode(0x3040) + '-' + String.fromCharCode(0x30fa) + String.fromCharCode(0x30fc) + '-' + String.fromCharCode(0x30ff) + String.fromCharCode(0x3400) + '-' + String.fromCharCode(0x9fff) + ']');
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 日本語 → キー。同じ日本語で訳が違うキーがある言語は置き換えない（どちらか決められない）
const exact = new Map();
const tmpl = [];
for (const k of Object.keys(STRINGS)) {
  const ja = STRINGS[k].ja;
  if (!ja || !LETTER.test(ja.replace(/[{][a-zA-Z0-9_]+[}]/g, ''))) continue;   // 「・」だけ等の記号は置き換えない（文の切れ端に当たるため）
  if (/\{[a-zA-Z0-9_]+\}/.test(ja)) {
    const names = [];
    const re = new RegExp('^' + ja.split(/(\{[a-zA-Z0-9_]+\})/).map((p) => { const m = /^\{([a-zA-Z0-9_]+)\}$/.exec(p); if (m) { names.push(m[1]); return '(.+?)'; } return esc(p); }).join('') + '$');
    tmpl.push({ k, re, names });
  } else if (!exact.has(ja)) exact.set(ja, [k]); else exact.get(ja).push(k);
}
// 文字の多い形から先に当てる（「{a}・{b}」のような短い形が長い文を横取りしないように）
tmpl.sort((x, y) => y.re.source.replace(/[(][.][+][?][)]/g, '').length - x.re.source.replace(/[(][.][+][?][)]/g, '').length);
function pick(keys, lang) {
  const v = new Set(keys.map((k) => STRINGS[k][lang] || ''));
  return v.size === 1 ? [...v][0] : '';
}
export function trans(ja, lang) {
  if (lang === 'ja' || !ja) return null;
  const s = ja.trim();
  if (!s) return null;
  const pad = (out) => ja.slice(0, ja.indexOf(s)) + out + ja.slice(ja.indexOf(s) + s.length);
  const keys = exact.get(s);
  if (keys) { const o = pick(keys, lang); return o ? pad(o) : null; }
  for (const T of tmpl) {
    const m = T.re.exec(s);
    if (!m) continue;
    const to = STRINGS[T.k][lang];
    if (!to) return null;
    let out = to;
    T.names.forEach((n, i) => { out = out.split('{' + n + '}').join(m[i + 1]); });
    return pad(out);
  }
  return null;
}

let LANG = 'ja';
try { const v = localStorage.getItem(KEY); if (v && LANGS.includes(v)) LANG = v; } catch {}

function doText(n) {
  if (n.__ja === undefined || (n.data !== n.__tr && n.data !== n.__ja)) n.__ja = n.data;
  const o = trans(n.__ja, LANG);
  const want = o == null ? n.__ja : o;
  n.__tr = want;
  if (n.data !== want) n.data = want;
}
function doEl(el) {
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const st = (el.__jaAttr = el.__jaAttr || {});
    const cur = el.getAttribute(a);
    if (st[a] === undefined || (cur !== st[a + '_tr'] && cur !== st[a])) st[a] = cur;
    const o = trans(st[a], LANG);
    const want = o == null ? st[a] : o;
    st[a + '_tr'] = want;
    if (cur !== want) el.setAttribute(a, want);
  }
}
function walk(root) {
  if (root.nodeType === 3) { if (!root.parentNode || !SKIP.has(root.parentNode.nodeName)) doText(root); return; }
  if (root.nodeType !== 1 || SKIP.has(root.nodeName) || root.id === 'langSel') return;
  doEl(root);
  for (let c = root.firstChild; c; c = c.nextSibling) walk(c);
}
let busy = false;
const mo = new MutationObserver((list) => {
  if (busy) return;
  busy = true;
  try {
    for (const m of list) {
      if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') { if (ATTRS.includes(m.attributeName)) doEl(m.target); }
      else m.addedNodes.forEach(walk);
    }
  } finally { mo.takeRecords(); busy = false; }
});

export function setLang(l) {
  if (!LANGS.includes(l)) l = 'ja';
  LANG = l;
  try { localStorage.setItem(KEY, l); } catch {}
  document.documentElement.lang = l;
  busy = true;
  try { walk(document.body); } finally { mo.takeRecords(); busy = false; }
  setGuideLang(l);
  const sel = document.getElementById('langSel');
  if (sel && sel.value !== l) sel.value = l;
}
export function routeLang() { return LANG; }

const sel = document.getElementById('langSel');
if (sel) {
  for (const l of LANGS) { const o = document.createElement('option'); o.value = l; o.textContent = LANG_LABELS[l] || l; sel.appendChild(o); }
  sel.addEventListener('change', () => setLang(sel.value));
}
mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
setLang(LANG);
