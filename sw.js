/* 앱 파일을 폰에 두고 바로 연다. 주소에 ?v= 가 붙은 파일만 다룬다. 첫 화면(index.html)과 서버 요청은 건드리지 않아 새 버전은 전처럼 바로 바뀐다 */
const BOX = 'files';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || q.mode === 'navigate' || u.origin !== location.origin || !u.searchParams.has('v')) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX).catch(() => null), hit = box && await box.match(q.url);
    if (hit) return hit;
    const r = await fetch(q);
    if (box && r.ok) e.waitUntil(save(box, u, r.clone()));
    return r;
  })());
});
/** 같은 파일의 이전 버전은 지운다 */
async function save(box, u, r) {
  try {
    await box.put(u.href, r);
    for (const k of await box.keys()) { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) await box.delete(k); }
  } catch { /* 저장 공간이 없으면 매번 받는다 */ }
}
