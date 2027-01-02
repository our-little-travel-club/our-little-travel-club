// Cache only the public shell for this Pages directory. Never store invite URLs.
const root=new URL(self.registration.scope);
const main=new URL('index.html',root);
const build=new URL('journal-111.html',root);
const key='travel-journal-shell-v111:'+root.pathname;
async function fresh(url){
 const response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok||response.redirected)throw Error('not published');
 const html=await response.clone().text();
 const version=html.match(/name="journal-shell" content="261227([a-z])_(\d{3})"/);
 if(!version||version[1]<'c'||(version[1]==='c'&&Number(version[2])<111))throw Error('old shell');
 try{await (await caches.open(key)).put(main.href,response.clone())}catch{}
 return response;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 try{await fresh(build.href)}catch{await fresh(main.href+'?build=c111')}
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();
 for(const k of await caches.keys()){
  const m=/^travel-journal-shell-v(\d+):(.*)$/.exec(k);
  if(m&&m[2]===root.pathname&&Number(m[1])<111)await caches.delete(k);
 }
})()));
async function shell(){
 try{return await fresh(main.href+'?build=c111')}catch{}
 try{const saved=await (await caches.open(key)).match(main.href);if(saved)return saved}catch{}
 try{return await fresh(build.href)}catch{}
 return new Response('여행일기를 불러올 수 없어요. 인터넷 연결과 배포 상태를 확인해 주세요.',{status:503,headers:{'Content-Type':'text/plain;charset=UTF-8'}});
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||e.request.mode!=='navigate')return;
 const u=new URL(e.request.url);
 if(u.origin===main.origin&&[main.pathname,root.pathname,new URL('OurLittleTravelClub.html',root).pathname,new URL('OurLittleTravelJournal.html',root).pathname].includes(u.pathname))e.respondWith(shell());
});
