// Only handle the two public app entry points. No invite URLs or API data in storage.
const root = new URL(self.registration.scope);
const main = new URL('OurLittleTravelJournal.html',root);
const legacy = new URL('OurLittleTravelClub.html',root);
const key = 'travel-journal-shell-v1:' + root.pathname;
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function getShell() {
  try {
    const response = await fetch(main.href, {cache:'no-store', credentials:'omit',referrerPolicy:'no-referrer'});
    if(response.ok && !response.redirected && (await response.clone().text()).includes('name="journal-shell"')){
      try { await (await caches.open(key)).put(main.href,response.clone()); } catch {}
      return response;
    }
  } catch {}
  try {
    const cached=await (await caches.open(key)).match(main.href);
    if(cached) return cached;
  } catch {}
  return new Response('여행일기를 불러오지 못했습니다. 인터넷 연결과 GitHub Pages 배포 완료 여부를 확인한 뒤 새로고침해 주세요.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||e.request.mode!=='navigate')return;
  const u=new URL(e.request.url);
  if(u.origin===main.origin && [main.pathname,legacy.pathname].includes(u.pathname))e.respondWith(getShell());
});
