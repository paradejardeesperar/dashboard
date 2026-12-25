/* Service worker: guarda la app (no tus datos) para que abra sin conexion.
   La pagina se pide primero a la red, asi cada cambio publicado llega al abrir;
   si no hay red, sale la ultima version guardada. Supabase nunca pasa por aqui. */
var V = "mesa-v88";
var SHELL = ["./", "index.html", "db.js", "config.js", "vendor/supabase.js", "vendor/gsap.min.js", "vendor/lenis.min.js", "motion.js", "vivo/vivo.css", "vivo/vivo.js", "vivo/mar.js", "vivo/util.js", "vivo/analisis.js", "vivo/compras.js", "vivo/seguir.js", "vivo/radar.js", "vivo/musica.js", "vivo/palma-izq.webp", "vivo/palma-der.webp", "fonts/anton-latin.woff2", "bg-dark.jpg", "bg-light.jpg", "bg-dark-tall.jpg", "bg-light-tall.jpg",
             "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-32.png", "icons/logo-d.webp"];
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(V).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){ return k !== V; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e){
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  /* cache:"no-cache" pregunta siempre al servidor (GitHub Pages pide guardar 10 minutos); si no cambio,
     responde 304 y cuesta casi nada. Asi una version nueva llega al abrir y no 10 minutos despues. */
  e.respondWith(fetch(e.request, { cache:"no-cache" }).then(function(r){
    if (r && r.ok) { var cp = r.clone(); caches.open(V).then(function(c){ c.put(e.request, cp); }); }
    return r;
  }).catch(function(){
    return caches.match(e.request, { ignoreSearch: true }).then(function(r){ return r || caches.match("index.html"); });
  }));
});
