/* Service worker: guarda la app (no tus datos) para que abra sin conexion.
   La pagina se pide primero a la red, asi cada cambio publicado llega al abrir;
   si no hay red, sale la ultima version guardada. Supabase nunca pasa por aqui. */
var V = "mesa-v98";
var SHELL = ["./", "index.html", "db.js", "config.js", "vendor/supabase.js", "vendor/gsap.min.js", "vendor/lenis.min.js", "motion.js", "vivo/vivo.css", "vivo/vivo.js", "vivo/mar.js", "vivo/util.js", "vivo/analisis.js", "vivo/compras.js", "vivo/seguir.js", "vivo/radar.js", "vivo/musica.js", "vivo/avisos.js", "vivo/agenda.js", "vivo/suscr.js", "vivo/plata.js", "vivo/palma-izq.webp", "vivo/palma-der.webp", "fonts/anton-latin.woff2", "bg-dark.jpg", "bg-light.jpg", "bg-dark-tall.jpg", "bg-light-tall.jpg",
             "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-32.png", "icons/logo-d.webp"];
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(V).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){ return k !== V; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
/* Con mala senal la red no falla: se queda colgada. Si la pagina no llega en 3 segundos se abre la guardada, y en ese
   caso todos sus archivos salen tambien de lo guardado, para no mezclar dos versiones. */
var LOCAL = false;
function guardado(req, pagina){
  return caches.open(V).then(function(c){ return c.match(req, { ignoreSearch: true }); })
    .then(function(r){ return r || caches.match(req, { ignoreSearch: true }); })
    .then(function(r){ return r || (pagina ? caches.match("index.html") : undefined); });
}
self.addEventListener("fetch", function(e){
  var u = new URL(e.request.url), pagina = e.request.mode === "navigate";
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  /* cache:"no-cache" pregunta siempre al servidor (GitHub Pages pide guardar 10 minutos); si no cambio,
     responde 304 y cuesta casi nada. Asi una version nueva llega al abrir y no 10 minutos despues. */
  function pide(vale){
    return fetch(e.request, { cache:"no-cache" }).then(function(r){
      if (r && r.ok && (!vale || vale())) { var cp = r.clone(); caches.open(V).then(function(c){ c.put(e.request, cp); }); }
      return r;
    });
  }
  if (pagina) {
    e.respondWith(new Promise(function(si, no){
      var listo = false, t = setTimeout(function(){ guardado(e.request, true).then(function(r){ if (r && !listo) { listo = true; LOCAL = true; si(r); } }); }, 3000);
      pide(function(){ return !listo; }).then(function(r){ clearTimeout(t); if (!listo) { listo = true; LOCAL = false; si(r); } }, function(err){
        clearTimeout(t); if (listo) return; listo = true; LOCAL = true; guardado(e.request, true).then(function(r){ r ? si(r) : no(err); }, no); });
    }));
    return;
  }
  e.respondWith(LOCAL ? guardado(e.request).then(function(r){ return r || pide(); })
    : pide().catch(function(err){ return guardado(e.request).then(function(r){ if (r) return r; throw err; }); }));
});
/* avisos: los manda la funcion mesa-avisos, ya cifrados para este equipo. Aqui solo se muestran */
self.addEventListener("push", function(e){
  var d = {}; try { d = e.data.json() || {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(String(d.t || "Dashboard"), { body: String(d.b || ""), icon: "icons/icon-192.png", badge: "icons/icon-32.png", tag: String(d.k || "mesa"), data: { v: d.v, tk: d.tk } }));
});
self.addEventListener("notificationclick", function(e){
  e.notification.close();
  var d = e.notification.data || {}, v = /^(inicio|mercado|cartera|plan|gastos|ajustes)$/.test(d.v) ? d.v : "inicio";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(cs){
    var c = cs.filter(function(x){ return x.url.indexOf(self.registration.scope) === 0; })[0];
    if (c) { c.postMessage({ mesaIr: v, tk: d.tk }); return c.focus(); }
    return self.clients.openWindow(self.registration.scope + "#" + v);
  }));
});
