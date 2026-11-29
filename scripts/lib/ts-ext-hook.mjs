// 拡張子なしの相対 import に .ts を補う（アプリの src/types/index.ts を Node の型除去でそのまま読むため）。
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[a-z]+$/i.test(specifier)) {
    for (const ext of ['.ts', '/index.ts']) {
      try { return await next(specifier + ext, context); } catch {}
    }
  }
  return next(specifier, context);
}
// アプリの .ts は JSON を属性なしで import する（Metro は許す・Node は type: json が要る）＝読む時だけ補う。
export async function load(url, context, next) {
  if (url.endsWith('.json')) return next(url, { ...context, importAttributes: { ...(context.importAttributes || {}), type: 'json' } });
  return next(url, context);
}
