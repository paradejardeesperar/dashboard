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

// ¿lo mandó de verdad el banco? Mira lo que Google comprobó al recibirlo: la firma DKIM del banco, o la constancia de
// Microsoft (ARC) de que venía bien antes de que Outlook lo redirigiera. Google escribe su resultado arriba de todo lo que
// traía el correo, así que solo vale el primero: uno más abajo lo pudo escribir cualquiera.
function autentico_(de, cab) {
  var dom = dominio_(de);
  var base = REMITENTES.filter(function (r) { return dom === r || dom.slice(-r.length - 1) === "." + r; })[0];
  function todos(n) { return cab.filter(function (c) { return c[0] === n; }).map(function (c) { return c[1]; }); }
  var a = todos("authentication-results")[0] || "";
  if (!base || !/^mx\.google\.com;/i.test(a)) return false;
  function mio(d) { d = String(d || "").toLowerCase(); return d === base || d.slice(-base.length - 1) === "." + base; }
  var re = /\bdkim=pass(?: \([^)]*\))? header\.[id]=@?([a-z0-9.-]+)/gi, m;
  while ((m = re.exec(a))) if (mio(m[1])) return true;
  var arc = /\barc=pass \(i=(\d+)\b([^)]*)\)/i.exec(a);
  if (!arc) return false;
  // Google agrega su propio sello con un número más alto: los que cuentan son los anteriores, y todos deben ser de Microsoft
  var n = +arc[1], sellos = todos("arc-seal").filter(function (x) { var k = /(?:^|;)\s*i=(\d+)/i.exec(x); return k && +k[1] <= n; });
  if (sellos.length !== n || !sellos.every(function (x) { return /(?:^|;)\s*d=microsoft\.com\s*(?:;|$)/i.test(x); })) return false;
  var k = /\bdkim=pass dkdomain=([a-z0-9.-]+)/i.exec(arc[2]), q = /\bdmarc=pass fromdomain=([a-z0-9.-]+)/i.exec(arc[2]);
  return !!(k && mio(k[1])) || !!(q && mio(q[1]));
}

// por qué no pasó, sin direcciones ni contenido: solo dominios y resultados
function motivo_(de, cab) {
  var a = cab.filter(function (c) { return c[0] === "authentication-results"; }).map(function (c) { return c[1]; });
  var v = (a[0] || "").match(/\b(?:dkim|spf|dmarc|arc)=\w+|\bheader\.[id]=@?[a-z0-9.-]+|\b(?:dkdomain|fromdomain|spfdomain)=[a-z0-9.-]+|\(i=\d+/gi) || [];
  var s = cab.filter(function (c) { return c[0] === "arc-seal"; }).map(function (c) { return (/\bi=\d+/.exec(c[1]) || ["?"])[0] + ":" + (/\bd=([a-z0-9.-]+)/i.exec(c[1]) || ["", "?"])[1]; });
  return dominio_(de) + " | " + ((a[0] || "sin resultado").split(";")[0].replace(/\S+@\S+/g, "…").slice(0, 40)) + " | " + v.join(" ") + " | sellos " + (s.join(", ") || "ninguno");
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
