// Mesa · gastos e ingresos desde los correos del banco
// Supabase Edge Function (Deno). La llama un script de Google (scripts/gastos-gmail.gs) que corre
// en el Gmail del usuario: le manda los correos de aviso de compra y de transferencia, y esta
// función saca monto, comercio, fecha y tarjeta, y los guarda en la colección "gastos".
//
// Secretos (Supabase → Edge Functions → Secrets):
//   GASTOS_TOKEN   una llave larga al azar; la misma va en las propiedades del script de Google.
//                  Solo sirve para escribir gastos: no lee nada ni toca otra colección.
//   MESA_OWNER     tu id de usuario de Supabase (dueño de las filas).
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
// La opción "Verify JWT" de la función va apagada: la llave GASTOS_TOKEN es la que autoriza.
//
// No se conecta al banco, no usa claves del banco y no mueve dinero: solo lee el texto de avisos
// que ya llegaron al correo. Nunca guarda números de tarjeta completos.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

type Mail = { id: string; from?: string; subject?: string; date?: string; body?: string };
type Gasto = {
  date: string; amount: number | null; currency: string; kind: "gasto" | "ingreso" | "traspaso" | "otro";
  merchant: string; category: string; catByUser?: boolean; source: string; card: string | null;
  flow?: "in" | "out"; subject: string; parsed: boolean; raw?: string; mailId: string; receivedAt: string;
};

const MAX_ITEMS = 100;
const MAX_BODY = 6000;

// a dónde va la plata que se invierte: sigue siendo del usuario, no es un gasto
const INVERSION = /\b(racional|fintual|trii|zesty|vector capital|bolsa|corredora)\b/i;

const CATS: [string, RegExp][] = [
  ["Supermercado", /\b(lider|jumbo|unimarc|santa isabel|tottus|acuenta|ok market|oxxo|super ?10|mayorista|alvi|express)\b/i],
  ["Delivery", /\b(uber ?eats|rappi|pedidos ?ya|justo|didi ?food|cornershop)\b/i],
  ["Transporte", /\b(uber|cabify|didi|metro|red movilidad|bip|turbus|pullman|latam|sky airline|jetsmart|autopista|tag|costanera|vespucio|estacionamiento|parking)\b/i],
  ["Combustible", /\b(copec|shell|aramco|petrobras|enex|terpel)\b/i],
  ["Restaurantes", /\b(restaurant|restoran|cafe|caf[eé]|starbucks|mcdonald|burger|kfc|domino|papa john|sushi|pizza|bar\b|juan maestro|doggis|tarragona)\b/i],
  ["Salud", /\b(farmacia|cruz verde|salcobrand|ahumada|clinica|cl[ií]nica|isapre|fonasa|dental|laboratorio|integramedica|redsalud)\b/i],
  ["Suscripciones", /\b(netflix|spotify|disney|hbo|max\.com|prime video|amazon prime|youtube|apple\.com|icloud|google \*|google one|chatgpt|openai|anthropic|claude|canva|microsoft)\b/i],
  ["Servicios y cuentas", /\b(enel|cge|aguas andinas|esval|metrogas|abastible|lipigas|entel|movistar|claro|wom|vtr|gtd|mundo|seguro|gastos comunes)\b/i],
  ["Compras", /\b(falabella|paris|ripley|hites|la polar|mercado ?libre|mercadopago|aliexpress|temu|shein|amazon|sodimac|easy|ikea|h&m|zara|adidas|nike|apple store|mac ?online)\b/i],
  ["Entretenimiento", /\b(cine|cinemark|cineplanet|hoyts|ticketmaster|puntoticket|passline|steam|playstation|xbox|nintendo)\b/i],
  ["Educación", /\b(universidad|colegio|instituto|duoc|inacap|udemy|coursera|libreria|librer[ií]a)\b/i],
  ["Inversión", INVERSION],
];

function cors(): Record<string, string> {
  return { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
}

function safeEq(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function clp(s: string): number {
  // "$12.345" · "$ 1.234.567" · "$12.345,50"
  const [ent, dec] = s.replace(/\s/g, "").split(",");
  return Number(ent.replace(/\./g, "")) + (dec ? Number("0." + dec) : 0);
}

function sourceOf(from: string, body = ""): string {
  // si el aviso llegó reenviado (por ejemplo desde Outlook), el banco aparece en el cuerpo
  const f = (from + " " + body.slice(0, 800)).toLowerCase();
  if (f.includes("bancochile") || f.includes("bancoedwards") || f.includes("banchile")) return "Banco de Chile";
  if (f.includes("copec")) return "Copec Pay";
  return from.replace(/.*<|>.*/g, "") || "Correo";
}

function category(merchant: string, kind: string, text: string): string {
  if (kind === "traspaso" && INVERSION.test(merchant)) return "Inversión";
  if (kind === "ingreso") return "Ingresos";
  if (kind === "traspaso") return "Transferencias";
  if (/transferencia|transferiste|traspaso/i.test(text) && !/compra/i.test(text)) return "Transferencias";
  for (const [c, re] of CATS) if (re.test(merchant)) return c;
  return "Otros";
}

function mask(s: string): string {
  return s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "correo oculto").replace(/\b\d{2}-\d{3}-\d{5}-\d{2}\b/g, "cuenta oculta").replace(/\d{6,}/g, (m) => "••••" + m.slice(-4)).replace(/\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b/g, "RUT oculto");
}

function parse(m: Mail): Gasto | null {
  const subject = (m.subject || "").slice(0, 200);
  const body = (m.body || "").slice(0, MAX_BODY);
  const text = (subject + " \n " + body).replace(/[ \t\u00a0]+/g, " ");
  const flat = text.replace(/\s+/g, " ");
  // publicidad: los avisos de compra no traen "ver como página web" ni enlace para desuscribirse
  // promociones, cartolas y avisos de cuenta que no son un movimiento
  if (/(cartola|participa por|eval[uú]a|regalo|te toc[oó]|por nuestra cuenta|activad[ií]sima|ya tienes tu tarjeta|bienvenid|cup[oó]n|descuento|promoci[oó]n|beneficio|concurso|sorteo)/i.test(subject)) return null;
  // Copec Pay manda mucha publicidad desde la misma casilla: solo cuentan los avisos de movimiento
  if (sourceOf(m.from || "", body) === "Copec Pay" && !/^(compra|pago|cargo|transferencia|abono|recarga|devoluci[oó]n|reembolso|recibiste|te (?:han |ha )?transferi|giro|retiro)/i.test(subject.trim())) return null;
  if (/(ver este correo(?: electr[oó]nico)? como una p[aá]gina web|desuscrib|darte de baja|dejar de recibir|unsubscribe)/i.test(flat)) return null;

  let kind: Gasto["kind"] = "otro";
  if (/(abono|ha efectuado una transferencia (?:de fondos )?a tu cuenta|recibiste|te transfiri[oó]|te ha transferido|transferencia recibida|has recibido|ha recibido una transferencia|dep[oó]sito recibido|reembolso|devoluci[oó]n)/i.test(flat)) kind = "ingreso";
  else if (/(ha(?:s)? (?:efectuado|realizado) una transferencia|transferencias? de fondos a |compra|cargo|pagaste|pago|transferencia a|transferiste|giro|avance|d[eé]bito)/i.test(flat)) kind = "gasto";

  let currency = "CLP", amount: number | null = null;
  const usdM = /US\$\s?([\d.,]+)/i.exec(flat);
  const clpM = /(?:^|[^A-Z])\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/.exec(flat);
  if (clpM) amount = clp(clpM[1]);
  else if (usdM) { currency = "USD"; amount = Number(usdM[1].replace(/,/g, "")); }

  // comercio: "... en COMERCIO el 21/12/2026" · "Comercio: X" · "a NOMBRE" (transferencias)
  let merchant = "";
  const pats = [
    /nuestro\(a\) cliente\s+\*?([^*\n]{2,60}?)\*?\s+ha efectuado/i,
    /\ben\s+([A-Z0-9][^\n]{1,60}?)\s+(?:el|con fecha|a las)\s+\d/,
    /transferiste\s+(?:US)?\$\s?[\d.,]+\s+a\s+([^\n,.$]{2,60})/i,
    /([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.]+(?: [A-Za-zÁÉÍÓÚÑáéíóúñ.]+){0,4})\s+te (?:ha )?transferi/,
    /comercio\s*:?\s*([^\n.]{2,60})/i,
    /\b(?:beneficiario|nombre del destinatario|destinatario\s*:)(?![a-z])\s*:?\s*([^\n]{2,60})/i,
    /(?:transferencia a|transferiste a)\s+([^\n,.$]{2,60})/i,
    /(?:de parte de|remitente|te transfiri[oó])\s*:?\s*([^\n,.$]{2,60})/i,
  ];
  // comprobantes de transferencia del Banco de Chile y Edwards. Las que pasan por Fintoc (trii, por ejemplo) usan otra
  // plantilla: "ha efectuado una transferencia de fondos a X, el día…" y una tabla "Datos del Destinatario"
  const plano = body.replace(/\s+/g, " ");
  const destino = [
    /ha efectuado una transferencia de fondos a\s+(?!tu cuenta)(.{2,60}?),?\s+el d[ií]a\b/i,
    /Datos del Destinatario\s+Nombre\s*:?\s+(.{2,60}?)\s+Rut\b/i,
    /\bDestino\s.{0,80}?\bNombre(?:\s+(?:y\s+apellidos?|completo|(?:del\s+)?destinatario))?\s*:?\s+(.{2,60}?)\s+(?:Rut|R\.U\.T|Banco|Tipo de cuenta|N[º°]|Alias|Cuenta|E-?mail|Correo|Monto)/i,
  ];
  for (const re of destino) { const x = re.exec(plano); if (x) { merchant = x[1].trim(); break; } }
  // primero el cuerpo y después el asunto: el asunto suele ser genérico ("Transferencia a Terceros")
  if (!merchant) for (const src of [body.replace(/[ \t\u00a0]+/g, " "), subject]) {
    for (const re of pats) { const x = re.exec(src); if (x && !/^terceros\b/i.test(x[1].trim())) { merchant = x[1].trim(); break; } }
    if (merchant) break;
  }
  // asunto tipo "Compra en Carga bip!" (Copec Pay)
  if (!merchant) { const x = /^compra en\s+(.{2,60})$/i.exec(subject.trim()); if (x) merchant = x[1]; }
  merchant = mask(merchant.replace(/\s+/g, " ").replace(/[*]+$/, "").trim()).slice(0, 60);

  let date = m.date ? new Date(m.date) : new Date();
  const d = /(\d{2})[\/-](\d{2})[\/-](\d{4})(?:[^\d]{1,12}(\d{1,2}):(\d{2}))?/.exec(flat);
  if (d) {
    const iso = `${d[3]}-${d[2]}-${d[1]}T${(d[4] || "12").padStart(2, "0")}:${d[5] || "00"}:00-03:00`;
    const t = new Date(iso);
    // sin hora en el texto y del mismo día que el correo: la del correo es más precisa que un mediodía inventado
    const mismo = !d[4] && !isNaN(date.getTime()) && new Date(date.getTime() - 3 * 36e5).toISOString().slice(0, 10) === iso.slice(0, 10);
    if (!mismo && !isNaN(t.getTime()) && Math.abs(t.getTime() - date.getTime()) < 40 * 864e5) date = t;
  }
  const card = (/\*{2,}\s?(\d{4})\b/.exec(flat) || /terminad[ao] en\s+(\d{4})\b/i.exec(flat) || [])[1] || null;

  // transferencia entre cuentas propias (mismo nombre de origen y de destino): no es ingreso ni gasto
  let source = sourceOf(m.from || "", body), flow: Gasto["flow"];
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const yo = /Estimad[oa]\(?a?\)?:?\s*\*?([^*\n]{2,60}?)\*?\s+(?:Te|Le) informamos/i.exec(flat);
  const mio = () => { if (!yo || !merchant) return false; const [a, b] = [norm(yo[1]), norm(merchant)].sort((x, y) => x.length - y.length); return a.length >= 2 && a.every((x) => b.includes(x)); }; // el banco a veces omite un nombre o el segundo apellido
  if (kind === "ingreso") {
    if (mio()) { kind = "traspaso"; flow = "in"; }
    // el aviso lo manda el banco de origen; la plata llega a la cuenta de destino
    const dest = /Banco\s+(.{2,30}?)\s+Cuenta destino/i.exec(flat);
    if (dest && /copec/i.test(dest[1])) source = "Copec Pay";
  } else if (kind === "gasto" && /transferencia|transferiste/i.test(subject + " " + plano.slice(0, 600)) && !/compra|cargo en cuenta/i.test(subject)) {
    // a una cuenta propia o a la corredora: sale del banco, pero la plata sigue siendo suya
    if (mio() || INVERSION.test(merchant)) { kind = "traspaso"; flow = "out"; }
  }
  if (kind === "otro" && amount === null) return null; // publicidad u otros avisos: no es un movimiento
  const parsed = amount !== null && amount > 0 && kind !== "otro";
  const g: Gasto = {
    date: date.toISOString(), amount, currency, kind, merchant: merchant || subject.slice(0, 60),
    category: category(merchant + " " + subject, kind, flat), source, card, subject, ...(flow ? { flow } : {}),
    parsed, mailId: m.id, receivedAt: m.date || new Date().toISOString(),
  };
  // para poder ajustar las reglas si un formato no se reconoce, o si una transferencia quedó sin nombre
  if (!parsed) g.raw = mask(flat.slice(0, 600));
  else if (!merchant && /transferencia/i.test(subject)) g.raw = mask(plano.slice(Math.max(0, plano.search(/\bDestino\b/)), Math.max(0, plano.search(/\bDestino\b/)) + 400));
  return g;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors() });
  if (req.method !== "POST") return new Response("método no permitido", { status: 405, headers: cors() });
  const TOKEN = Deno.env.get("GASTOS_TOKEN") || "";
  const OWNER = Deno.env.get("MESA_OWNER") || "";
  if (TOKEN.length < 24 || !OWNER) return new Response("faltan los secretos GASTOS_TOKEN o MESA_OWNER", { status: 500, headers: cors() });

  let body: { token?: string; items?: Mail[] };
  try { body = await req.json(); } catch { return new Response("JSON inválido", { status: 400, headers: cors() }); }
  if (!safeEq(String(body.token || ""), TOKEN)) return new Response("no autorizado", { status: 401, headers: cors() });
  const items = (Array.isArray(body.items) ? body.items : []).filter((x) => x && typeof x.id === "string" && /^[\w-]{6,64}$/.test(x.id)).slice(0, MAX_ITEMS);
  if (!items.length) return Response.json({ ok: true, saved: 0 }, { headers: cors() });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ids = items.map((x) => "gm_" + x.id);
  const { data: prev, error: e1 } = await sb.from("docs").select("id,data").eq("owner", OWNER).eq("col", "gastos").in("id", ids);
  if (e1) return new Response("error leyendo: " + e1.message, { status: 500, headers: cors() });
  const old = new Map((prev || []).map((r) => [r.id as string, r.data as Gasto]));

  const now = new Date().toISOString();
  const rows = items.flatMap((m) => {
    const g = parse(m), o = old.get("gm_" + m.id);
    if (!g) return [];
    if (o?.catByUser) { g.category = o.category; g.catByUser = true; } // lo que corrigió el usuario manda
    return [{ owner: OWNER, col: "gastos", id: "gm_" + m.id, data: g, updated_at: now }];
  });
  if (!rows.length) return Response.json({ ok: true, saved: 0, skipped: items.length }, { headers: cors() });
  const { error: e2 } = await sb.from("docs").upsert(rows, { onConflict: "owner,col,id" });
  if (e2) return new Response("error guardando: " + e2.message, { status: 500, headers: cors() });
  return Response.json({ ok: true, saved: rows.length, skipped: items.length - rows.length, unparsed: rows.filter((r) => !r.data.parsed).length }, { headers: cors() });
});
