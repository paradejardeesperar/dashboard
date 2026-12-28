/* Puente de datos: imita window.claude.use("db") del artifact, pero sobre Supabase.
   La pagina sigue llamando collection(...).onSnapshot / get / doc(id).set igual que antes.

   Todo vive en una sola tabla `docs` (owner, col, id, data jsonb) protegida por RLS:
   cada fila es de un usuario y solo ese usuario la lee o la escribe.

   - Al abrir, si hay sesion y una copia guardada en el telefono, la entrega al tiro
     (la app abre instantaneo y funciona sin conexion), y despues trae lo fresco.
   - Sin sesion muestra el login con email y contrasena. El usuario se crea a mano en
     Supabase (no hay registro abierto).
   - Los cambios llegan en vivo por Realtime. */
(function(){
"use strict";
var CFG = window.MESA_CONFIG || {};
var CACHE_KEY = "mesa_cache_v1", AUTH_KEY = "mesa_auth";
var sb = null;
if (window.supabase && CFG.url && CFG.anonKey) {
  sb = window.supabase.createClient(CFG.url, CFG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_KEY }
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

/* visto: la ultima vez que los datos vinieron del servidor (no la ultima vez que se guardo la copia) */
var visto = 0;
function saveCache(){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify({ t: visto || Date.now(), u: uid, c: C })); }catch(e){} }
function loadCache(u){
  try{ var v = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); if (v && v.c && (!v.u || v.u === u)) { C = v.c; visto = v.t || 0; return true; } }catch(e){}
  return false;
}
/* el usuario de la sesion guardada en este telefono. getSession() no sirve sin red: el permiso vence cada hora
   y, si no puede renovarlo, tarda medio minuto y responde que no hay sesion */
function sesionLocal(){
  try{ var v = JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); return v && v.refresh_token && v.user && v.user.id ? v.user : null; }catch(e){ return null; }
}

/* ---------- con o sin conexion ---------- */
var viva = false, avisada = null;
function red(x, probando){ viva = x; var k = x + "/" + !!probando; if (avisada === k) return; avisada = k; try{ window.dispatchEvent(new CustomEvent("mesa-red", { detail: { viva: x, probando: !!probando, t: visto } })); }catch(e){} }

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
  C = out; visto = Date.now(); saveCache(); emitAll(); markReady();
}
/* al volver a la app basta con lo que cambio desde la ultima vez. Cada 6 horas (y al abrir) se trae todo: asi se notan
   tambien las filas borradas mientras no se estaba escuchando */
var completa = 0, ultima = 0;
async function fetchNuevo(){
  var t0 = Date.now();
  if (!completa || t0 - completa > 6 * 36e5) { await fetchAll(); completa = ultima = t0; return; }
  var r = await sb.from("docs").select("col,id,data").gt("updated_at", new Date(ultima - 10 * 60000).toISOString()).limit(1000);
  if (r.error) throw r.error;
  if (r.data.length >= 1000) { await fetchAll(); completa = ultima = t0; return; }
  var tocadas = {};
  r.data.forEach(function(x){ var m = C[x.col] = C[x.col] || {}, d = x.data || {}; if (JSON.stringify(m[x.id]) !== JSON.stringify(d)) { m[x.id] = d; tocadas[x.col] = 1; } });
  ultima = t0; visto = Date.now(); saveCache(); Object.keys(tocadas).forEach(emitCol); markReady();
}
var oyendo = false;
function listen(){
  if (oyendo) return; oyendo = true;
  sb.channel("docs-" + uid)
    .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "owner=eq." + uid }, function(p){
      var n = p.new && p.new.col ? p.new : null, o = p.old && p.old.col ? p.old : null;
      visto = Date.now();
      if (p.eventType === "DELETE" && o) { if (C[o.col]) delete C[o.col][o.id]; saveCache(); emitCol(o.col); return; }
      if (n) { (C[n.col] = C[n.col] || {})[n.id] = n.data || {}; saveCache(); emitCol(n.col); }
    })
    .subscribe();
}
/* sesion + datos frescos. Si falla por la red, la app sigue con la copia y lo intenta de nuevo:
   al volver la conexion, al volver a la app y cada 15 segundos */
var enCurso = null, otra = 0;
function conecta(){
  if (enCurso) return enCurso;
  clearTimeout(otra);
  enCurso = (async function(){
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { if (sesionLocal()) throw new Error("sin red para renovar la sesion"); s = await gate(); }
    if (uid && uid !== s.user.id) { try { localStorage.removeItem(CACHE_KEY); } catch(e) {} C = {}; completa = 0; }
    uid = s.user.id;
    showSession(s.user.email);
    await fetchNuevo();
    red(true); listen();
  })();
  enCurso.then(function(){ enCurso = null; }, function(e){ enCurso = null; console.warn("sin red, uso la copia guardada", e); red(false); reintenta(); });
  return enCurso;
}
function reintenta(){ clearTimeout(otra); otra = setTimeout(function(){ if (document.hidden) return; if (navigator.onLine === false) reintenta(); else conecta().catch(function(){}); }, 15000); }
function alVolver(){ if (started && document.visibilityState === "visible" && navigator.onLine !== false) conecta().catch(function(){}); }
/* al volver a la app despues de un rato, traer todo de nuevo (Realtime se corta en segundo plano) */
document.addEventListener("visibilitychange", alVolver);
window.addEventListener("online", alVolver);
window.addEventListener("offline", function(){ if (started) { red(false); reintenta(); } });

/* sin conexion no se guarda nada: mejor decirlo al tiro que mostrar un cambio que despues desaparece */
function exigeRed(){ if (viva && navigator.onLine !== false) return; try{ window.dispatchEvent(new CustomEvent("mesa-noguardo")); }catch(e){} throw new Error("Sin conexion"); }
async function write(col, id, data){
  exigeRed();
  var antes = C[col] && C[col][id];
  (C[col] = C[col] || {})[id] = data; saveCache(); emitCol(col);
  var r = await sb.from("docs").upsert({ owner: uid, col: col, id: id, data: data, updated_at: new Date().toISOString() });
  if (r.error) { if (antes) C[col][id] = antes; else delete C[col][id]; saveCache(); emitCol(col); fetchAll().catch(function(){}); throw r.error; }
}
async function remove(col, id){
  exigeRed();
  var antes = C[col] && C[col][id];
  if (C[col]) delete C[col][id]; saveCache(); emitCol(col);
  var r = await sb.from("docs").delete().eq("col", col).eq("id", id);
  if (r.error) { if (antes) { C[col][id] = antes; saveCache(); emitCol(col); } fetchAll().catch(function(){}); throw r.error; }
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
/* email y contrasena: el iPhone la guarda en el llavero y la rellena con Face ID */
function gate(){
  return new Promise(function(done){
    var box = document.createElement("div");
    box.className = "authwrap";
    box.innerHTML =
      '<form class="authcard" novalidate>' +
        '<img src="icons/icon-180.png" alt="" width="72" height="72">' +
        '<h1>Entrar</h1>' +
        '<p class="authhint">Con el email y la contraseña de tu usuario.</p>' +
        '<label for="authEmail">Email</label>' +
        '<input id="authEmail" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required>' +
        '<label for="authPass">Contraseña</label>' +
        '<input id="authPass" name="password" type="password" autocomplete="current-password" required>' +
        '<button class="authgo" id="authGo" type="submit">Entrar</button>' +
        '<p class="authmsg" id="authMsg" role="status"></p>' +
      '</form>';
    document.body.appendChild(box);
    var f = box.querySelector("form"), em = box.querySelector("#authEmail"), pw = box.querySelector("#authPass");
    var go = box.querySelector("#authGo"), msg = box.querySelector("#authMsg");
    try { em.value = localStorage.getItem("mesa_last_email") || ""; } catch(e) {}
    function say(t, bad){ msg.textContent = t; msg.className = "authmsg" + (bad ? " bad" : ""); }
    f.onsubmit = async function(e){
      e.preventDefault();
      var email = em.value.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) { say("Escribe un email válido.", true); return; }
      if (!pw.value) { say("Falta la contraseña.", true); return; }
      go.disabled = true; say("Entrando…");
      try{
        var r = await sb.auth.signInWithPassword({ email: email, password: pw.value });
        if (r.error) {
          say(r.error.status === 429 ? "Demasiados intentos seguidos. Espera unos minutos."
            : "Email o contraseña incorrectos.", true);
          return;
        }
        try { localStorage.setItem("mesa_last_email", email); } catch(e) {}
        box.remove(); done(r.data.session);
      } catch(err) { say("Sin conexión. Inténtalo de nuevo.", true); }
      finally { go.disabled = false; }
    };
    setTimeout(function(){ (em.value ? pw : em).focus(); }, 50);
  });
}

/* ---------- arranque ---------- */
var started = null;
function start(){
  if (started) return started;
  started = (async function(){
    if (!sb) throw new Error("Falta config.js con la URL y la llave publica de Supabase");
    var u = sesionLocal();
    if (!u || !loadCache(u.id)) {   // primera vez en este telefono: hay que esperar a la red
      try { await conecta(); } catch(e) { markReady(); }
      return DB;
    }
    /* con copia guardada: si lo fresco no llega en 2,5 s (o no hay red), abre con lo de la ultima sesion */
    uid = u.id; showSession(u.email);
    if (navigator.onLine === false) { red(false); reintenta(); }
    else await Promise.race([conecta().catch(function(){}), new Promise(function(r){ setTimeout(r, 2500); })]);
    if (!viva) red(false, !!enCurso);
    emitAll(); markReady();
    return DB;
  })();
  return started;
}
function showSession(email){
  var n = document.getElementById("sessEmail"); if (n) n.textContent = email || "";
  var b = document.getElementById("sessOut");
  if (b) b.onclick = async function(){
    try { localStorage.removeItem(CACHE_KEY); } catch(e) {}
    try { if (navigator.onLine !== false) await sb.auth.signOut(); } catch(e) {}
    try { localStorage.removeItem(AUTH_KEY); } catch(e) {}   // sin red signOut no alcanza a borrarla
    location.reload();
  };
}

/* ---------- sincronizacion de Racional ----------
   La usa la skill racional-posiciones desde Chrome, con la app abierta y la sesion iniciada:
   le entrega lo que leyo de Racional y la app calcula y aplica la diferencia, escribiendo con
   la sesion del usuario (RLS), sin llaves secretas en el computador.

   mesaSync.sync({ asof, profiles: [{ name, main, totalUsd, positions: [
       { ticker, name, qty, avgCostUsd, marketValueUsd } ] }] }, { dryRun, allowMassDelete })

   Protecciones: solo toca documentos con account "Racional" y de los perfiles que vienen en
   esta lectura; rechaza la lectura si la suma de valores no calza con totalUsd (falto una fila);
   no borra mas de la mitad de un perfil sin allowMassDelete. */
var SYNC_V = 2;
function slug(x){ return String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30); }
function holdingId(profile, tk, name){
  var base = tk ? String(tk).toUpperCase() : "SIN_TICKER_" + slug(name);
  return profile.main ? base : slug(profile.name) + "_" + base;
}
function finiteOrNull(v){ var n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : null; }
function planSync(input, opt){
  opt = opt || {};
  if (!input || !Array.isArray(input.profiles) || !input.profiles.length) throw new Error("profiles vacio");
  var asof = input.asof || new Date().toISOString();
  var hold = C.holdings || {}, plan = { upserts: [], deletes: [], unchanged: 0, problems: [], profiles: [] };
  input.profiles.forEach(function(pr){
    var pname = String(pr.name || "").trim();
    if (!pname) { plan.problems.push("un perfil viene sin nombre"); return; }
    var pos = Array.isArray(pr.positions) ? pr.positions : [];
    var sum = 0, bad = 0;
    pos.forEach(function(x){ var mv = finiteOrNull(x.marketValueUsd); if (mv != null) sum += mv; else bad++; });
    var tot = finiteOrNull(pr.totalUsd);
    if (tot != null && pos.length && Math.abs(sum - tot) > Math.max(1, tot * 0.02)) {
      plan.problems.push(pname + ": las filas suman USD " + sum.toFixed(2) + " y Racional dice USD " + tot.toFixed(2) + ". Falta alguna fila: no toco este perfil.");
      return;
    }
    plan.profiles.push(pname);
    var seen = {};
    pos.forEach(function(x){
      var tk = x.ticker ? String(x.ticker).toUpperCase().trim() : null;
      if (tk && !/^[A-Z0-9.\-]{1,12}$/.test(tk)) { plan.problems.push(pname + ": ticker raro '" + tk + "', lo dejo fuera"); return; }
      var qty = finiteOrNull(x.qty);
      if (qty == null || qty <= 0) { plan.problems.push(pname + ": " + (tk || x.name) + " sin cantidad valida, lo dejo fuera"); return; }
      var id = holdingId({ name: pname, main: !!pr.main }, tk, x.name);
      seen[id] = 1;
      var old = hold[id] || null;
      var data = {
        kind: "us_equity", ticker: tk, name: String(x.name || tk || ""), qty: qty,
        avgCostUsd: finiteOrNull(x.avgCostUsd), currency: "USD", account: "Racional",
        profile: pname, asof: asof, source: "Racional (lectura web)",
        addedAt: (old && old.addedAt) || asof
      };
      var mv = finiteOrNull(x.marketValueUsd); if (mv != null) data.marketValueUsd = mv;
      var same = old && Math.abs((finiteOrNull(old.qty) || 0) - qty) < 1e-9 &&
        (finiteOrNull(old.avgCostUsd) === data.avgCostUsd || (old.avgCostUsd == null && data.avgCostUsd == null)) &&
        (old.ticker || null) === tk;
      if (same) { plan.unchanged++; return; }
      plan.upserts.push({ id: id, data: data, change: old ? "editada" : "nueva",
        before: old ? { qty: old.qty, avgCostUsd: old.avgCostUsd } : null });
    });
    var mine = Object.keys(hold).filter(function(id){
      var d = hold[id] || {};
      return d.account === "Racional" && (d.profile === pname || (!!pr.main && !d.profile));
    });
    var gone = mine.filter(function(id){ return !seen[id]; });
    if (gone.length && mine.length && gone.length > mine.length / 2 && !opt.allowMassDelete) {
      plan.problems.push(pname + ": se borrarian " + gone.length + " de " + mine.length + " posiciones. No borro sin confirmacion (allowMassDelete).");
    } else {
      gone.forEach(function(id){ plan.deletes.push({ id: id, ticker: hold[id].ticker, profile: pname }); });
    }
  });
  return plan;
}
async function runSync(input, opt){
  opt = opt || {};
  await start();
  if (!viva) await conecta();   // nunca comparar contra una copia vieja
  var plan = planSync(input, opt);
  if (opt.dryRun) return { dryRun: true, plan: plan };
  for (var i = 0; i < plan.upserts.length; i++) await write("holdings", plan.upserts[i].id, plan.upserts[i].data);
  for (var j = 0; j < plan.deletes.length; j++) await remove("holdings", plan.deletes[j].id);
  var log = { at: new Date().toISOString(), asof: input.asof || null, profiles: plan.profiles,
    added: plan.upserts.filter(function(u){ return u.change === "nueva"; }).map(function(u){ return u.id; }),
    updated: plan.upserts.filter(function(u){ return u.change === "editada"; }).map(function(u){ return u.id; }),
    removed: plan.deletes.map(function(d){ return d.id; }), unchanged: plan.unchanged, problems: plan.problems };
  await write("meta", "racional_sync", log);
  return { dryRun: false, plan: plan, log: log };
}
window.mesaSync = {
  version: SYNC_V,
  status: async function(){
    if (!sb) return { ready: false, reason: "sin config" };
    var s = (await sb.auth.getSession()).data.session;
    return { ready: !!s, email: s ? s.user.email : null, login: !s };
  },
  holdings: async function(){ await start(); return rows("holdings"); },
  sync: runSync
};

/* Para el chat: la app le pasa a la funcion mesa-chat el token de la sesion, nada mas. */
window.mesaAuth = {
  fnUrl: CFG.url ? CFG.url.replace(/\/$/, "") + "/functions/v1/" : null,
  anonKey: CFG.anonKey || null,
  token: async function(){
    if (!sb) return null;
    var s = (await sb.auth.getSession()).data.session;
    return s ? s.access_token : null;
  }
};

/* estado de la conexion, para el aviso de la app */
window.mesaRed = { estado: function(){ return { viva: viva, t: visto }; }, conecta: function(){ return conecta(); } };

window.claude = window.claude || {};
window.claude.use = function(what){
  if (what === "db") return start();
  if (what === "user") return start().then(function(){ return { id: function(){ return Promise.resolve(uid); } }; });
  return Promise.resolve(null);
};
})();
