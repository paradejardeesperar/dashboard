/**
 * Mesa · gastos desde Gmail (Google Apps Script)
 *
 * Corre en TU cuenta de Google (script.google.com), no en ningún servidor ajeno. Cada 10 minutos
 * busca los avisos de compra y transferencia de tus bancos, manda solo esos correos a la función
 * mesa-gastos de tu Supabase y les pone la etiqueta "mesa-registrado" para no repetirlos.
 *
 * Instalación (ver SETUP.md, sección "Gastos desde Gmail"):
 *   1. script.google.com → Nuevo proyecto → pega este archivo.
 *   2. Ejecuta "generarLlave" una vez: crea la llave, la guarda en el script y la muestra en el
 *      registro de ejecución. Cópiala como secreto GASTOS_TOKEN en Supabase.
 *   3. Ejecuta "instalar" una vez y acepta los permisos (leer Gmail, etiquetar, conectarse a internet).
 *   4. Opcional: ejecuta "cargarHistorial" para traer los últimos 90 días.
 *
 * No lee otros correos que los de REMITENTES, no borra nada y no responde correos.
 *
 * Si rediriges los avisos desde otra casilla (Outlook, por ejemplo), Gmail suele mandarlos a spam. El script también mira ahí,
 * pero solo toma los que traen la firma del banco verificada por Google: esos los devuelve a Recibidos y los registra.
 * Los que no la traen se quedan en spam, porque ahí llegan también los correos falsos que se hacen pasar por el banco.
 */

var URL_FUNCION = "https://smcacexkrhadtdcaulif.supabase.co/functions/v1/mesa_gastos";
// Quién manda los avisos. Si tu banco usa otra dirección, agrégala aquí.
var REMITENTES = ["bancochile.cl", "bancoedwards.cl", "copec.cl", "copecpay.cl"];
var ETIQUETA = "mesa-registrado";
// Si algún aviso te llega a otra casilla (Outlook, por ejemplo) y lo reenvías a este Gmail, pon aquí
// esa dirección: así también se leen los reenvíos. Con "Redirigir" no hace falta, el remitente se mantiene.
var REENVIOS_DESDE = [];

function generarLlave() {
  var props = PropertiesService.getScriptProperties();
  var t = props.getProperty("MESA_TOKEN");
  if (!t) { t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); props.setProperty("MESA_TOKEN", t); }
  Logger.log("Copia esta llave como secreto GASTOS_TOKEN en Supabase: " + t);
}

function enviarGastos() { rescatar_("newer_than:10d"); procesar_("newer_than:10d"); }
function cargarHistorial() { rescatar_("newer_than:90d"); procesar_("newer_than:90d"); }
// Vuelve a mandar todo lo de los últimos 90 días, incluso lo ya registrado (sirve cuando se mejoran las reglas).
function reprocesarTodo() { procesar_("newer_than:90d", true); }

function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "enviarGastos") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("enviarGastos").timeBased().everyMinutes(10).create();
  GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  cargarHistorial();
  Logger.log("Listo: revisará tus avisos cada 10 minutos, también en spam.");
}

// encabezados del correo original, de arriba abajo: [nombre, valor]. Un correo redirigido trae varios con el mismo nombre.
function cabeceras_(crudo) {
  var out = [], t = String(crudo || "").slice(0, 200000).split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, " ");
  t.split(/\r?\n/).forEach(function (l) { var x = /^([!-9;-~]+):\s*(.*)$/.exec(l); if (x) out.push([x[1].toLowerCase(), x[2].replace(/\s+/g, " ").trim()]); });
  return out;
}
function dominio_(de) { var x = /@([a-z0-9.-]+)>?\s*$/i.exec(String(de || "").trim()); return x ? x[1].toLowerCase() : ""; }

function todos_(cab, n) { return cab.filter(function (c) { return c[0] === n; }).map(function (c) { return c[1]; }); }
// "mx.google.com; dkim=pass header.i=@x; spf=…" → partes, sin lo que va entre comillas o paréntesis (ahí puede escribir el remitente)
function partes_(v) {
  v = String(v || "").replace(/"(?:\\.|[^"\\])*"/g, ""); var antes;
  do { antes = v; v = v.replace(/\([^()]*\)/g, " "); } while (v !== antes);
  return v.split(";").map(function (x) { return x.replace(/\s+/g, " ").trim(); });
}
function num_(v) { var k = /(?:^|;)\s*i=(\d+)\s*(?:;|$)/i.exec(v); return k ? +k[1] : 0; }

// ¿lo mandó de verdad el banco? Mira lo que Google comprobó al recibirlo: la firma DKIM del banco o, si Outlook la rompió al
// redirigir, la constancia sellada de Microsoft (ARC) de que el correo venía bien cuando le llegó. Google escribe su resultado
// arriba de todo lo que traía el correo, así que solo vale el primero: uno más abajo lo pudo escribir cualquiera.
function autentico_(de, cab) {
  var dom = dominio_(de);
  var base = REMITENTES.filter(function (r) { return dom === r || dom.slice(-r.length - 1) === "." + r; })[0];
  var crudo = todos_(cab, "authentication-results")[0] || "", a = partes_(crudo);
  if (!base || a[0].toLowerCase() !== "mx.google.com") return false;
  function mio(d) { d = String(d || "").toLowerCase(); return d === base || d.slice(-base.length - 1) === "." + base; }
  function firma(l) { return l.some(function (x) { var m = /^dkim=pass\b.*?\bheader\.[id]=@?([a-z0-9.-]+)(?: |$)/i.exec(x); return !!m && mio(m[1]); }); }
  function dmarc(l) { return l.some(function (x) { var m = /^dmarc=pass\b.*?\bheader\.from=([a-z0-9.-]+)(?: |$)/i.exec(x); return !!m && mio(m[1]); }); }
  if (firma(a.slice(1))) return true;
  if (!a.slice(1).some(function (x) { return /^arc=pass\b/i.test(x); })) return false;
  var q = /;\s*arc=pass \(i=(\d+)/i.exec(crudo.replace(/"(?:\\.|[^"\\])*"/g, "")); if (!q) return false;
  // Google agrega su propio sello con un número más alto: los que cuentan son los anteriores, y todos deben ser de Microsoft
  var n = +q[1]; function de_(l) { return l.filter(function (x) { var k = num_(x); return !k || k <= n; }); }
  var sellos = de_(todos_(cab, "arc-seal")), dichos = de_(todos_(cab, "arc-authentication-results"));
  if (!n || sellos.length !== n || dichos.length !== n) return false;
  for (var i = 1; i <= n; i++) {
    if (sellos.filter(function (x) { return num_(x) === i; }).length !== 1 || dichos.filter(function (x) { return num_(x) === i; }).length !== 1) return false;
  }
  if (!sellos.every(function (x) { return /(?:^|;)\s*d=microsoft\.com\s*(?:;|$)/i.test(x); })) return false;
  // lo que Microsoft vio al recibirlo del banco es la primera constancia
  var p = partes_(dichos.filter(function (x) { return num_(x) === 1; })[0]);
  return /^i=1$/i.test(p[0]) && /^mx\.microsoft\.com(?: \d+)?$/i.test(p[1] || "") && (firma(p.slice(2)) || dmarc(p.slice(2)));
}

// por qué no pasó, sin direcciones ni contenido: solo dominios y resultados
function motivo_(de, cab) {
  function corto(v) { return partes_(v).map(function (x) { return (x.match(/^(?:dkim|spf|dmarc|arc)=\w+|\bheader\.(?:i|d|from)=@?[a-z0-9.-]+/gi) || []).join(" "); }).filter(String).join(", ") || "nada"; }
  var s = todos_(cab, "arc-seal").map(function (x) { return num_(x) + ":" + (/\bd=([a-z0-9.-]+)/i.exec(x) || ["", "?"])[1]; });
  var ms = todos_(cab, "arc-authentication-results").filter(function (x) { return num_(x) === 1; });
  return dominio_(de) + " | Google: " + corto(todos_(cab, "authentication-results")[0]) + " | Microsoft: " + (ms.length ? ms.map(corto).join(" + ") : "sin constancia") + " | sellos " + (s.join(", ") || "ninguno");
}

// saca del spam los avisos auténticos; el resto ni se toca
function rescatar_(rango) {
  var hilos = GmailApp.search("in:spam from:(" + REMITENTES.join(" OR ") + ") " + rango, 0, 100), bien = 0, dudosos = 0, vistos = {};
  hilos.forEach(function (h) {
    var malo = null;
    h.getMessages().forEach(function (m) { if (malo) return; var c = cabeceras_(m.getRawContent()); if (!autentico_(m.getFrom(), c)) malo = motivo_(m.getFrom(), c); });
    if (!malo) { h.moveToInbox(); bien++; } else { dudosos++; vistos[malo] = (vistos[malo] || 0) + 1; }
  });
  Logger.log("Spam: " + hilos.length + " avisos encontrados, " + bien + " devueltos a Recibidos, " + dudosos + " sin firma verificada.");
  Object.keys(vistos).slice(0, 5).forEach(function (k) { Logger.log("Motivo (" + vistos[k] + "): " + k); });
}

function texto_(m) {
  // muchos avisos vienen solo en HTML (el texto plano trae apenas el asunto): se saca el texto del HTML
  var plano = m.getPlainBody() || "";
  if (plano.replace(/\s+/g, " ").length > 200) return plano.slice(0, 6000);
  var html = m.getBody() || "";
  var t = html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ")
              .replace(/<br\s*\/?>|<\/(p|div|tr|td|li|h\d)>/gi, "\n")
              .replace(/<[^>]+>/g, " ")
              .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#36;|&dollar;/g, "$")
              .replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó").replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ")
              .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
              .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n");
  return (plano + "\n" + t).slice(0, 6000);
}

function procesar_(rango, todos) {
  var token = PropertiesService.getScriptProperties().getProperty("MESA_TOKEN");
  if (!token) throw new Error("Falta la llave: ejecuta generarLlave (paso 2).");
  var label = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  var desde = REMITENTES.concat(REENVIOS_DESDE);
  var q = "from:(" + desde.join(" OR ") + ") " + rango + (todos ? "" : " -label:" + ETIQUETA);
  var enviados = 0;
  for (var start = 0; start < 1000; start += 50) {
    // sin "todos", siempre desde 0: lo ya etiquetado sale de la búsqueda
    var threads = GmailApp.search(q, todos ? start : 0, 50);
    if (!threads.length) break;
    var items = [];
    threads.forEach(function (th) {
      th.getMessages().forEach(function (m) {
        items.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(),
                     date: m.getDate().toISOString(), body: texto_(m) });
      });
    });
    for (var i = 0; i < items.length; i += 100) {
      var res = UrlFetchApp.fetch(URL_FUNCION, {
        method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ token: token, items: items.slice(i, i + 100) })
      });
      if (res.getResponseCode() !== 200) throw new Error("mesa_gastos respondió " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
    }
    label.addToThreads(threads);
    enviados += items.length;
    if (threads.length < 50) break;
  }
  Logger.log("Correos enviados: " + enviados);
}
