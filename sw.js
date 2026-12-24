const CACHE='teresa-study-pwa-v16';
const PREFIX='teresa-study-pwa-';
const FILES=[
  "./app.js?v=1.18",
  "./styles.css?v=1.18",
  "./",
  "./app.js",
  "./assets/bone-original.png",
  "./assets/brand-logo-op.png",
  "./assets/collie-watermark.svg",
  "./assets/home-background-final.webp",
  "./assets/home-hero-bg-logo.png",
  "./assets/home-hero-bg.png",
  "./assets/home-hero.png",
  "./assets/message-icon.png",
  "./assets/science01-electromagnet.png",
  "./assets/science01-field-lines.png",
  "./assets/science01-magnetizing.png",
  "./assets/science16-q04-coil.png",
  "./assets/science16-q04-compass-options.png",
  "./assets/teresa-home-background.webp",
  "./assets/turtle-shell.svg",
  "./content/catalog.json",
  "./icons/apple-touch-icon.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-source.png",
  "./index.html",
  "./manifest.webmanifest",
  "./styles.css"
];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all(FILES.map(async url=>{
   try{const req=new Request(url,{cache:'reload'});const res=await fetch(req);if(res.ok)await cache.put(req,res);}catch(err){console.warn('precache skipped:',url,err);}
  }));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);const hit=await cache.match(event.request);if(hit)return hit;
  try{const res=await fetch(event.request);if(res.ok&&/\.(?:js|css|json|png|webp|svg|woff2?)$/i.test(url.pathname))await cache.put(event.request,res.clone());return res;}
  catch(err){const fallback=await cache.match('./index.html')||await cache.match('./');if(fallback)return fallback;throw err;}
 })());
});
