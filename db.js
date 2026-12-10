/* Puente de datos: imita window.claude.use("db") del artifact, pero sobre Supabase.
   La pagina sigue llamando collection(...).onSnapshot / get / doc(id).set igual que antes.

   Todo vive en una sola tabla `docs` (owner, col, id, data jsonb) protegida por RLS:
   cada fila es de un usuario y solo ese usuario la lee o la escribe.

   - Al abrir, si hay sesion y una copia guardada en el telefono, la entrega al tiro
     (la app abre instantaneo y funciona sin conexion), y despues trae lo fresco.
   - Sin sesion muestra el login: email y un codigo de 6 digitos. No usa link magico
     porque en iPhone el link se abre en Safari y no dentro de la app instalada.
   - Los cambios llegan en vivo por Realtime. */
(function(){
"use strict";
var CFG = window.MESA_CONFIG || {};
var CACHE_KEY = "mesa_cache_v1";
var sb = null;
if (window.supabase && CFG.url && CFG.anonKey) {
  sb = window.supabase.createClient(CFG.url, CFG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "mesa_auth" }
  });
}

/* ---------- cache en memoria: col -> { id -> data } ---------- */
var C = {};
var colSubs = {};   // col -> [fn]
var docSubs = {};   // "col/id" -> [fn]
var ready = false, readyWaiters = [];

function rows(col){
  var m = C[col] || {};
  return Object.keys(m).map(function(id){
    var o = JSON.parse(JSON.stringify(m[id])); o.id = id; return o;
  });
}
function one(col, id){ var m = C[col]; return (m && m[id]) ? JSON.parse(JSON.stringify(m[id])) : null; }
function emitCol(col){
  (colSubs[col] || []).forEach(function(fn){ try{ fn(rows(col)); }catch(e){ console.error(e); } });
  Object.keys(docSubs).forEach(function(k){
    if (k.split("/")[0] !== col) return;
    var id = k.slice(col.length + 1);
    docSubs[k].forEach(function(fn){ try{ fn(one(col, id)); }catch(e){ console.error(e); } });
  });
}
function emitAll(){ var seen = {}; Object.keys(C).concat(Object.keys(colSubs)).forEach(function(c){ if(!seen[c]){ seen[c]=1; emitCol(c); } }); }
function whenReady(){ return ready ? Promise.resolve() : new Promise(function(r){ readyWaiters.push(r); }); }
function markReady(){ if (ready) return; ready = true; readyWaiters.splice(0).forEach(function(r){ r(); }); }

function saveCache(){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), c: C })); }catch(e){} }
function loadCache(){
  try{ var v = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); if (v && v.c) { C = v.c; return true; } }catch(e){}
  return false;
}

/* ---------- red ---------- */
var uid = null;
async function fetchAll(){
  var out = {}, from = 0, page = 1000;
  for(;;){
    var r = await sb.from("docs").select("col,id,data").range(from, from + page - 1);
    if (r.error) throw r.error;
    r.data.forEach(function(x){ (out[x.col] = out[x.col] || {})[x.id] = x.data || {}; });
    if (r.data.length < page) break;
    from += page;
  }
  C = out; saveCache(); emitAll(); markReady();
}
function listen(){
  sb.channel("docs-" + uid)
    .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "owner=eq." + uid }, function(p){
      var n = p.new && p.new.col ? p.new : null, o = p.old && p.old.col ? p.old : null;
      if (p.eventType === "DELETE" && o) { if (C[o.col]) delete C[o.col][o.id]; saveCache(); emitCol(o.col); return; }
      if (n) { (C[n.col] = C[n.col] || {})[n.id] = n.data || {}; saveCache(); emitCol(n.col); }
    })
    .subscribe();
  /* al volver a la app despues de un rato, traer todo de nuevo (Realtime se corta en segundo plano) */
  document.addEventListener("visibilitychange", function(){
    if (document.visibilityState === "visible") fetchAll().catch(function(e){ console.warn("refresco", e); });
  });
}
async function write(col, id, data){
  (C[col] = C[col] || {})[id] = data; saveCache(); emitCol(col);
  var r = await sb.from("docs").upsert({ owner: uid, col: col, id: id, data: data, updated_at: new Date().toISOString() });
  if (r.error) { fetchAll().catch(function(){}); throw r.error; }
}
async function remove(col, id){
  if (C[col]) delete C[col][id]; saveCache(); emitCol(col);
  var r = await sb.from("docs").delete().eq("col", col).eq("id", id);
  if (r.error) { fetchAll().catch(function(){}); throw r.error; }
}

/* ---------- interfaz igual a la del artifact ---------- */
function collection(col){
  return {
    get: function(){ return whenReady().then(function(){ return rows(col); }); },
    onSnapshot: function(fn){
      (colSubs[col] = colSubs[col] || []).push(fn);
      if (ready) setTimeout(function(){ fn(rows(col)); }, 0);
      return function(){ colSubs[col] = (colSubs[col] || []).filter(function(f){ return f !== fn; }); };
    },
    doc: function(id){
      return {
        get: function(){ return whenReady().then(function(){ return one(col, id); }); },
        set: function(v){ return write(col, id, v); },
        update: function(v){ var c = one(col, id) || {}; for (var k in v) c[k] = v[k]; return write(col, id, c); },
        delete: function(){ return remove(col, id); }
      };
    }
  };
}
function doc(path){
  var i = path.indexOf("/"), col = path.slice(0, i), id = path.slice(i + 1);
  return {
    get: function(){ return whenReady().then(function(){ return one(col, id); }); },
    onSnapshot: function(fn){
      (docSubs[path] = docSubs[path] || []).push(fn);
      if (ready) setTimeout(function(){ fn(one(col, id)); }, 0);
      return function(){};
    },
    set: function(v){ return write(col, id, v); }
  };
}
var DB = { collection: collection, doc: doc };

/* ---------- login ---------- */
function gate(){
  return new Promise(function(done){
    var box = document.createElement("div");
    box.className = "authwrap";
    box.innerHTML =
      '<form class="authcard" novalidate>' +
        '<img src="icons/icon-180.png" alt="" width="72" height="72">' +
        '<h1>Entrar</h1>' +
        '<p class="authhint" id="authHint">Te mando un código de 6 dígitos a tu email.</p>' +
        '<label for="authEmail">Email</label>' +
        '<input id="authEmail" type="email" autocomplete="email" inputmode="email" required>' +
        '<div id="authCodeRow" hidden>' +
          '<label for="authCode">Código</label>' +
          '<input id="authCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]*">' +
        '</div>' +
        '<button class="authgo" id="authGo" type="submit">Enviar código</button>' +
        '<button class="authback" id="authBack" type="button" hidden>Usar otro email</button>' +
        '<p class="authmsg" id="authMsg" role="status"></p>' +
      '</form>';
    document.body.appendChild(box);
    var f = box.querySelector("form"), em = box.querySelector("#authEmail"), cd = box.querySelector("#authCode");
    var row = box.querySelector("#authCodeRow"), go = box.querySelector("#authGo"), back = box.querySelector("#authBack");
    var msg = box.querySelector("#authMsg"), hint = box.querySelector("#authHint");
    var step = "email";
    try { em.value = localStorage.getItem("mesa_last_email") || ""; } catch(e) {}
    function say(t, bad){ msg.textContent = t; msg.className = "authmsg" + (bad ? " bad" : ""); }
    function toCode(){
      step = "code"; row.hidden = false; back.hidden = false; em.readOnly = true;
      go.textContent = "Entrar"; hint.textContent = "Revisa tu correo y escribe el código que te llegó.";
      setTimeout(function(){ cd.focus(); }, 50);
    }
    back.onclick = function(){ step = "email"; row.hidden = true; back.hidden = true; em.readOnly = false; cd.value = "";
      go.textContent = "Enviar código"; hint.textContent = "Te mando un código de 6 dígitos a tu email."; say(""); em.focus(); };
    f.onsubmit = async function(e){
      e.preventDefault(); go.disabled = true;
      try{
        var email = em.value.trim().toLowerCase();
        if (step === "email") {
          if (!/^\S+@\S+\.\S+$/.test(email)) { say("Escribe un email válido.", true); return; }
          var r = await sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: !!CFG.allowSignup } });
          if (r.error) { say(r.error.status === 429 ? "Pediste muchos códigos seguidos. Espera unos minutos." : "No pude enviar el código: " + r.error.message, true); return; }
          try { localStorage.setItem("mesa_last_email", email); } catch(e) {}
          say("Código enviado a " + email + "."); toCode();
        } else {
          var code = cd.value.replace(/\D/g, "");
          if (code.length < 6) { say("El código tiene 6 dígitos.", true); return; }
          var v = await sb.auth.verifyOtp({ email: email, token: code, type: "email" });
          if (v.error) { say("Código incorrecto o vencido. Pide uno nuevo.", true); return; }
          box.remove(); done(v.data.session);
        }
      } catch(err) { say("Sin conexión. Inténtalo de nuevo.", true); }
      finally { go.disabled = false; }
    };
    setTimeout(function(){ (em.value ? go : em).focus(); }, 50);
  });
}

/* ---------- arranque ---------- */
var started = null;
function start(){
  if (started) return started;
  started = (async function(){
    if (!sb) throw new Error("Falta config.js con la URL y la llave publica de Supabase");
    var s = (await sb.auth.getSession()).data.session;
    if (s && loadCache()) { uid = s.user.id; emitAll(); markReady(); }   // abre al tiro con lo guardado
    if (!s) s = await gate();
    uid = s.user.id;
    showSession(s.user.email);
    try { await fetchAll(); } catch(e) { console.warn("sin red, uso la copia guardada", e); if (loadCache()) { emitAll(); } markReady(); }
    listen();
    return DB;
  })();
  return started;
}
function showSession(email){
  var n = document.getElementById("sessEmail"); if (n) n.textContent = email || "";
  var b = document.getElementById("sessOut");
  if (b) b.onclick = async function(){
    try { localStorage.removeItem(CACHE_KEY); } catch(e) {}
    try { await sb.auth.signOut(); } catch(e) {}
    location.reload();
  };
}

window.claude = window.claude || {};
window.claude.use = function(what){
  if (what === "db") return start();
  if (what === "user") return start().then(function(){ return { id: function(){ return Promise.resolve(uid); } }; });
  return Promise.resolve(null);
};
})();
