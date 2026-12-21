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
 */

var URL_FUNCION = "https://smcacexkrhadtdcaulif.supabase.co/functions/v1/mesa-gastos";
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

function enviarGastos() { procesar_("newer_than:3d"); }
function cargarHistorial() { procesar_("newer_than:90d"); }

function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "enviarGastos") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("enviarGastos").timeBased().everyMinutes(10).create();
  GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  enviarGastos();
  Logger.log("Listo: revisará tus avisos cada 10 minutos.");
}

function procesar_(rango) {
  var token = PropertiesService.getScriptProperties().getProperty("MESA_TOKEN");
  if (!token) throw new Error("Falta la llave: ejecuta generarLlave (paso 2).");
  var label = GmailApp.getUserLabelByName(ETIQUETA) || GmailApp.createLabel(ETIQUETA);
  var desde = REMITENTES.concat(REENVIOS_DESDE);
  var q = "from:(" + desde.join(" OR ") + ") " + rango + " -label:" + ETIQUETA;
  var enviados = 0;
  for (var start = 0; start < 500; start += 50) {
    var threads = GmailApp.search(q, 0, 50);   // siempre desde 0: los ya etiquetados salen de la búsqueda
    if (!threads.length) break;
    var items = [];
    threads.forEach(function (th) {
      th.getMessages().forEach(function (m) {
        items.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(),
                     date: m.getDate().toISOString(), body: m.getPlainBody().slice(0, 6000) });
      });
    });
    var res = UrlFetchApp.fetch(URL_FUNCION, {
      method: "post", contentType: "application/json", muteHttpExceptions: true,
      payload: JSON.stringify({ token: token, items: items.slice(0, 100) })
    });
    if (res.getResponseCode() !== 200) throw new Error("mesa-gastos respondió " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
    label.addToThreads(threads);
    enviados += items.length;
    if (threads.length < 50) break;
  }
  Logger.log("Correos enviados: " + enviados);
}
