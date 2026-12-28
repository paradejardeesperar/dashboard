// Mesa · avisos en el teléfono (Web Push)
// Supabase Edge Function (Deno). La llama el reloj de la propia base (pg_cron, ver supabase/reloj.sql) cada 10 minutos: pone los
// precios al día mientras la bolsa está abierta, mira tus datos y, si hay algo que valga la pena, manda un aviso a los equipos
// donde los activaste en Ajustes → Avisos. GitHub Actions queda de respaldo: sus horarios se atrasan o no corren.
//
// No necesita secretos nuevos. Usa los que ya existen:
//   MESA_OWNER                 tu id de usuario de Supabase
//   SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo
// La clave con la que se firman los avisos (VAPID) se calcula siempre igual a partir de la service role key, así no hay
// que crear ni pegar nada. Si algún día cambias esa llave, la app vuelve a registrar cada equipo sola al abrirla.
// La opción "Verify JWT" de la función va apagada.
//
//   GET ?clave=1            entrega la clave pública (es pública por definición)
//   POST                    hace la revisión. Es pública, pero no recibe nada, no devuelve datos y no repite avisos
//   POST {prueba:true,id}   con tu sesión: manda un aviso de prueba a ese equipo
//
// Lee posiciones, precios, guía, plan de compras, gastos, suscripciones y el reporte. Solo escribe en "avisos" y "quotes" (precios).
// No opera, no mueve dinero y no se conecta a ningún bróker.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

type Dic = Record<string, any>;
type Fila = { col: string; id: string; data: Dic };
type Aviso = { k: string; tipo: Tipo; t: string; b: string; bo: string; v: string; tk?: string; desde?: number; cruce?: Record<string, string> };
type Tipo = "compra" | "salida" | "gasto" | "suscr" | "cierre" | "noticia";

const APP = "https://paradejardeesperar.github.io/dashboard/";
const ORIGENES = ["https://paradejardeesperar.github.io", "http://localhost:8080", "http://127.0.0.1:8080"];
const CADA_MS = 4 * 60_000; // si otra revisión partió hace menos de esto, no repite
const MAX_DIA = 5;
const H36 = 36 * 3600_000;

/* ───────── bytes ───────── */
const enc = new TextEncoder();
function une(...p: Uint8Array[]): Uint8Array { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; }
function b64u(b: Uint8Array): string { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function deB64u(s: string): Uint8Array { const t = atob(String(s).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(t, (c) => c.charCodeAt(0)); }
async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, n: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}

/* ───────── clave VAPID: un punto de la curva P-256 calculado desde la service role key ───────── */
const Pp = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const Nn = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const Gx = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n;
const Gy = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n;
type Pt = [bigint, bigint] | null;
const md = (a: bigint) => ((a % Pp) + Pp) % Pp;
function inv(a: bigint): bigint { let [r0, r1, s0, s1] = [Pp, md(a), 0n, 1n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return md(s0); }
function suma(a: Pt, b: Pt): Pt {
  if (!a) return b; if (!b) return a;
  if (a[0] === b[0] && md(a[1] + b[1]) === 0n) return null;
  const m = a[0] === b[0] ? md((3n * a[0] * a[0] - 3n) * inv(2n * a[1])) : md((b[1] - a[1]) * inv(b[0] - a[0]));
  const x = md(m * m - a[0] - b[0]); return [x, md(m * (a[0] - x) - a[1])];
}
function veces(k: bigint): Pt { let r: Pt = null, p: Pt = [Gx, Gy]; while (k) { if (k & 1n) r = suma(r, p); p = suma(p, p); k >>= 1n; } return r; }
const b32 = (n: bigint) => Uint8Array.from(n.toString(16).padStart(64, "0").match(/../g)!, (h) => parseInt(h, 16));
async function claveVapid(semilla: string): Promise<{ pub: string; key: CryptoKey }> {
  const h = await hkdf(enc.encode(semilla), enc.encode("mesa-avisos"), enc.encode("vapid p-256 v1"), 48);
  const d = BigInt("0x" + [...h].map((x) => x.toString(16).padStart(2, "0")).join("")) % (Nn - 1n) + 1n;
  const q = veces(d)!, x = b32(q[0]), y = b32(q[1]);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: b64u(x), y: b64u(y), d: b64u(b32(d)), ext: false }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return { pub: b64u(une(Uint8Array.of(4), x, y)), key };
}
async function firma(v: { pub: string; key: CryptoKey }, endpoint: string, ahora: number): Promise<string> {
  const j = (o: unknown) => b64u(enc.encode(JSON.stringify(o)));
  const t = j({ typ: "JWT", alg: "ES256" }) + "." + j({ aud: new URL(endpoint).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: APP });
  const s = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.key, enc.encode(t)));
  return `vapid t=${t}.${b64u(s)}, k=${v.pub}`;
}

/* ───────── cifrado del aviso (RFC 8291, aes128gcm): solo el teléfono puede leerlo ───────── */
async function cifra(texto: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const ua = deB64u(p256dh), au = deB64u(auth);
  if (ua.length !== 65 || ua[0] !== 4 || au.length !== 16) throw new Error("llaves del equipo inválidas");
  const uaK = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ef = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", ef.publicKey));
  const sec = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaK }, ef.privateKey, 256));
  const ikm = await hkdf(sec, au, une(enc.encode("WebPush: info\0"), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const iv = await hkdf(ikm, salt, enc.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, une(enc.encode(texto), Uint8Array.of(2))));
  return une(salt, Uint8Array.of(0, 0, 16, 0, 65), as, c);
}
/* solo servicios de avisos conocidos: así la función no puede usarse para llamar a cualquier dirección */
function endpointOk(e: unknown): boolean {
  try {
    const u = new URL(String(e)), h = u.hostname;
    return u.protocol === "https:" && !u.port && !u.username && !u.password &&
      (h === "fcm.googleapis.com" || /^([a-z0-9-]+\.)*push\.apple\.com$/.test(h) || /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/.test(h) || /^([a-z0-9-]+\.)+notify\.windows\.com$/.test(h));
  } catch { return false; }
}
type Env = "ok" | "muerto" | "rechazo" | "reintento";
async function manda(v: { pub: string; key: CryptoKey }, eq: Dic, msg: Dic, ahora: number, pide: typeof fetch = fetch): Promise<Env> {
  if (!endpointOk(eq.endpoint)) return "rechazo";
  try {
    const cuerpo = await cifra(JSON.stringify(msg), eq.keys?.p256dh, eq.keys?.auth);
    const r = await pide(eq.endpoint, { method: "POST", body: cuerpo, redirect: "error", signal: AbortSignal.timeout(10_000),
      headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "normal", Authorization: await firma(v, eq.endpoint, ahora) } });
    if (r.ok) return "ok";
    if (r.status === 404 || r.status === 410) return "muerto";
    return r.status === 429 || r.status >= 500 ? "reintento" : "rechazo";
  } catch (e) { return /inválidas|atob|decod|character/i.test(String(e)) ? "rechazo" : "reintento"; }
}

/* ───────── fechas ───────── */
function enZona(ms: number, tz: string): { f: string; min: number; dow: number } {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(ms))) o[p.type] = p.value;
  const f = `${o.year}-${o.month}-${o.day}`;
  return { f, min: (+o.hour % 24) * 60 + +o.minute, dow: dia(f).getUTCDay() };
}
const CL = "America/Santiago", NY = "America/New_York";
const dia = (s: string) => new Date(String(s).slice(0, 10) + "T12:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);
const mas = (s: string, n: number) => iso(new Date(dia(s).getTime() + n * 864e5));
/* feriados de la bolsa de Nueva York, igual que en la app */
function feriados(y: number): Set<string> {
  const d = (m: number, n: number) => new Date(Date.UTC(y, m, n, 12)), o = new Set<string>();
  const nth = (m: number, wd: number, n: number) => { const x = d(m, 1); x.setUTCDate(1 + (wd - x.getUTCDay() + 7) % 7 + 7 * (n - 1)); return x; };
  const obs = (m: number, n: number) => { const x = d(m, n), w = x.getUTCDay(); if (w === 6) x.setUTCDate(n - 1); if (w === 0) x.setUTCDate(n + 1); return x; };
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, e = Math.floor(b / 4), g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3), h = (19 * a + b - e - g + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
  const may = d(4, 31); may.setUTCDate(31 - (may.getUTCDay() + 6) % 7);
  for (const x of [nth(0, 1, 3), nth(1, 1, 3), d(Math.floor(q / 31) - 1, q % 31 + 1 - 2), may, obs(5, 19), obs(6, 4), nth(8, 1, 1), nth(10, 4, 4), obs(11, 25)]) o.add(iso(x));
  if (d(0, 1).getUTCDay() !== 6) o.add(iso(obs(0, 1)));
  return o;
}
function habil(f: string): string { for (let i = 0; i < 9; i++) { const d = dia(f); if (d.getUTCDay() % 6 && !feriados(d.getUTCFullYear()).has(f)) break; f = mas(f, 1); } return f; }

/* ───────── números y nombres ───────── */
const num = (x: unknown) => typeof x === "number" ? x : x == null || x === "" ? NaN : parseFloat(String(x));
const miles = (n: number, dec = 0) => { const [e, d] = Math.abs(n).toFixed(dec).split("."); return e.replace(/\B(?=(\d{3})+$)/g, ".") + (d ? "," + d : ""); };
const clp = (n: number) => "$" + miles(n), usd = (n: number) => "US$" + miles(n, 2), por = (n: number, d = 1) => miles(n, d) + "%";
const NOMBRES: [RegExp, string][] = [[/^mercado ?li/i, "Mercado Libre"], [/^cruz ?verde/i, "Cruz Verde"], [/^playstation/i, "PlayStation"], [/^paradox/i, "Paradox"], [/^netflix/i, "Netflix"], [/^spotify/i, "Spotify"], [/^uber ?eats/i, "Uber Eats"], [/^uber/i, "Uber"], [/^rappi/i, "Rappi"], [/^pedidosya/i, "PedidosYa"], [/^apple/i, "Apple"], [/^google/i, "Google"], [/^racional$/i, "Racional"]];
/* el mismo nombre y la misma llave que usa la app (gxName y gxLlave en index.html) */
function nombre(g: Dic): string {
  const m = String(g.merchant || g.subject || "Movimiento").replace(/^(merpago|mercadopago|payu|sumup|khipu|flow|paypal|dlo?|tbk)\s*\*\s*/i, "").trim();
  for (const [r, n] of NOMBRES) if (r.test(m)) return n;
  return m === m.toUpperCase() && /[A-Z]{4}/.test(m) ? m.toLowerCase().replace(/(^|[\s\-.&])([a-záéíóúñ])/g, (_a, b, c) => b + c.toUpperCase()) : m;
}
const llave = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const lista = (a: string[]) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " y " + a[a.length - 1];

/* ───────── las reglas: miran los datos y dicen qué avisaría ahora ───────── */
type Datos = { filas: Fila[]; estado: Dic; ahora: number };
function lee(fs: Fila[]) {
  const col = (c: string) => fs.filter((f) => f.col === c), uno = (c: string, id: string): Dic | null => fs.find((f) => f.col === c && f.id === id)?.data ?? null;
  return { col, uno, fx: num(uno("market", "fx")?.usdclp) };
}

function avisaCompra(d: Datos): Aviso[] {
  const { uno } = lee(d.filas), p = uno("settings", "compras"), h = enZona(d.ahora, CL); if (!p || h.min < 9 * 60) return [];
  const hist: Dic[] = Array.isArray(p.hist) ? p.hist : [];
  let f = "", monto = 0, t = "Hoy toca tu compra";
  if (p.frec === "fechas") {
    const q = (Array.isArray(p.cuotas) ? p.cuotas : []).filter((x: Dic) => x?.f && num(x.m) > 0).sort((a: Dic, b: Dic) => a.f < b.f ? -1 : 1);
    const i = q.findIndex((x: Dic) => !hist.some((y) => y.p === x.f)); if (i < 0) return [];
    f = q[i].f; monto = num(q[i].m); t = `Hoy toca la parte ${hist.filter((y) => q.some((x: Dic) => x.f === y.p)).length + 1} de ${q.length}`;
  } else {
    monto = num(p.monto); if (!(monto > 0) || !(num(p.dia) > 0)) return [];
    const sigue = (x: string, n: boolean): string => {
      const z = dia(x); if (p.frec === "mes") return iso(new Date(Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + (z.getUTCDate() < p.dia && !n ? 0 : 1), p.dia, 12)));
      let y = mas(x, n ? (p.frec === "sem" ? 7 : 14) - 3 : 1); for (let i = 0; i < 7 && dia(y).getUTCDay() !== num(p.dia); i++) y = mas(y, 1); return y; };
    const u = hist.slice().sort((a, b) => String(a.p || a.f) < String(b.p || b.f) ? 1 : -1)[0];
    if (!u) f = sigue(mas(p.desde || h.f, -1), false);
    else { f = sigue(u.p || u.f, true); for (let i = 0; i < 60 && f <= u.f; i++) f = sigue(f, true); }
  }
  if (!/^\d{4}-\d\d-\d\d/.test(f) || habil(f) !== h.f) return [];
  let r: string[] = [];
  if (p.guia) r = (guia(d.filas)?.profiles?.[0]?.monthly?.split ?? []).filter((x: Dic) => x?.ticker && num(x.pct) > 0).map((x: Dic) => String(x.ticker).toUpperCase());
  if (!r.length) r = (Array.isArray(p.split) ? p.split : []).map((x: Dic) => x?.t).filter(Boolean);
  const a = r.length ? " a " + lista(r) : "";
  return [{ k: "compra:" + f, tipo: "compra", t, b: clp(monto) + a + ". Toca para partir.", bo: (r.length ? "Es para " + lista(r) : "Está en tu plan") + ". Toca para partir.", v: "plan" }];
}

function guia(fs: Fila[]): Dic | null { return fs.filter((f) => f.col === "guides").sort((a, b) => String(b.data.date || b.id).localeCompare(String(a.data.date || a.id)))[0]?.data ?? null; }

/* un aviso al acercarse a menos de 3% y otro al cruzar. Para volver a avisar, el precio tiene que alejarse más de 5% */
function avisaSalida(d: Datos): { avisos: Aviso[]; limpia: string[] } {
  const { col, uno } = lee(d.filas), g = guia(d.filas), ya: Dic = d.estado.cruces ?? {}, limpia: string[] = [], cerca: Dic[] = [], av: Aviso[] = [];
  const tengo = new Set(col("holdings").filter((h) => num(h.data.qty) > 0).map((h) => String(h.data.ticker || "").toUpperCase())), ex: Record<string, number> = {};
  for (const p of g?.profiles ?? []) for (const x of p?.positions ?? []) { const t = String(x?.ticker || "").toUpperCase(), e = num(x?.exitBelow); if (t && e > 0 && tengo.has(t)) ex[t] = Math.max(ex[t] || 0, e); }
  for (const t of Object.keys(ya)) if (!(t in ex)) limpia.push(t);
  for (const t of Object.keys(ex).sort()) {
    const q = uno("quotes", t), px = num(q?.price), at = Date.parse(q?.asof ?? ""); if (!(px > 0) || !(d.ahora - at < 5 * 864e5)) continue;
    const dist = (px / ex[t] - 1) * 100;
    if (dist > 5) { if (ya[t]) limpia.push(t); continue; }
    if (dist < 0) { if (ya[t] !== "cruzo") av.push({ k: `salida:${t}:${enZona(d.ahora, CL).f}`, tipo: "salida", t: `${t} bajó de su precio de salida`, b: `Va en ${usd(px)} y tu guía fija ${usd(ex[t])}. Cuenta si cierra así: revisa qué dice la guía.`, bo: `Va en ${usd(px)} y tu guía fija ${usd(ex[t])}. Cuenta si cierra así: revisa qué dice la guía.`, v: "cartera", tk: t, cruce: { [t]: "cruzo" } }); }
    else if (dist < 3 && !ya[t]) cerca.push({ t, dist, px, ex: ex[t] });
  }
  if (cerca.length === 1) { const c = cerca[0], b = `Va en ${usd(c.px)} y su salida es ${usd(c.ex)}.`; av.push({ k: `cerca:${c.t}:${enZona(d.ahora, CL).f}`, tipo: "salida", t: `${c.t} está a ${por(c.dist)} de su salida`, b, bo: b, v: "cartera", tk: c.t, cruce: { [c.t]: "cerca" } }); }
  else if (cerca.length) { cerca.sort((a, b) => a.dist - b.dist); const b = lista(cerca.map((c) => `${c.t} a ${por(c.dist)}`)) + "."; av.push({ k: `cerca:${cerca.map((c) => c.t).join("-")}:${enZona(d.ahora, CL).f}`, tipo: "salida", t: `${cerca.length} acciones cerca de su precio de salida`, b, bo: b, v: "cartera", cruce: Object.fromEntries(cerca.map((c) => [c.t, "cerca"])) }); }
  return { avisos: av, limpia };
}

function gastos(d: Datos) {
  const { col, fx } = lee(d.filas);
  return col("gastos").filter((g) => g.data.kind === "gasto" && g.data.parsed).map((g) => {
    const m = num(g.data.amount), usdT = g.data.currency === "USD", n = nombre(g.data), f = Date.parse(g.data.date);
    return { id: g.id, n, k: llave(n), m: usdT ? (fx > 0 ? m * fx : NaN) : m, f, r: Math.max(Date.parse(g.data.receivedAt) || 0, f || 0), cat: String(g.data.category || "") };
  }).filter((g) => g.m > 0 && isFinite(g.f));
}
/* lo normal de cada quien: 2,5 veces su gasto mediano (sin contar cosas chicas como la bip!). Con poco historial, $100.000 */
function umbral(ms: number[]): number {
  const a = ms.filter((x) => x >= 2000).sort((x, y) => x - y); if (a.length < 8) return 100_000;
  return Math.max(40_000, 2.5 * a[Math.floor((a.length - 1) / 2)], a[Math.floor((a.length - 1) * .75)]);
}
function avisaGasto(d: Datos, subs: Record<string, Dic>): Aviso[] {
  const gs = gastos(d);
  return gs.filter((g) => d.ahora - g.r < H36 && d.ahora - g.f < 5 * 864e5 && subs[g.k]?.estado !== "no").filter((g) => g.m > umbral(gs.filter((x) => x.id !== g.id && d.ahora - x.f < 100 * 864e5).map((x) => x.m)))
    .sort((a, b) => b.m - a.m).map((g) => ({ k: "gasto:" + g.id, tipo: "gasto" as Tipo, t: "Un gasto más grande de lo normal", b: `${clp(g.m)} en ${g.n}. Si no lo reconoces, revísalo con tu banco.`, bo: `Fue en ${g.n}. Si no lo reconoces, revísalo con tu banco.`, v: "gastos", desde: g.r }));
}

/* lo que el usuario marcó en settings/suscripciones manda; lo que falta sale de los cobros de categoría Suscripciones */
function suscripciones(d: Datos): Record<string, Dic> {
  const it = lee(d.filas).uno("settings", "suscripciones")?.items, o: Record<string, Dic> = {};
  for (const g of gastos(d).sort((a, b) => a.f - b.f)) if (g.cat === "Suscripciones") o[g.k] = { estado: "si", nombre: g.n, monto: g.m, ciclo: "mes", dia: +enZona(g.f, CL).f.slice(8), ult: g.f, auto: true };
  if (it && typeof it === "object") for (const k of Object.keys(it)) { const x = it[k]; if (!x || typeof x !== "object") continue; const y: Dic = { ...(o[k] ?? {}), auto: false }; for (const c of Object.keys(x)) if (x[c] != null && x[c] !== "") y[c] = x[c]; o[k] = y; }
  return o;
}
function avisaSuscr(d: Datos, subs: Record<string, Dic>): Aviso[] {
  const av: Aviso[] = [], h = enZona(d.ahora, CL), man = mas(h.f, 1);
  for (const g of gastos(d)) { const s = subs[g.k]; if (s?.estado !== "no" || d.ahora - g.r >= H36) continue; const desde = Date.parse(s.desde ?? ""); if (desde && g.f < desde) continue;
    av.push({ k: "recobro:" + g.id, tipo: "suscr", t: `${g.n} te volvió a cobrar`, b: `${clp(g.m)}. La marcaste como «No la renuevo»: falta cancelarla con ellos.`, bo: "La marcaste como «No la renuevo»: falta cancelarla con ellos.", v: "gastos", desde: g.r }); }
  for (const k of Object.keys(subs).sort()) {
    const s = subs[k], n = num(s.dia), m = num(s.monto); if (s.estado !== "si" || !(n >= 1 && n <= 31) || !(m >= 500)) continue;
    if (s.auto && !(d.ahora - s.ult > 20 * 864e5 && d.ahora - s.ult < 40 * 864e5)) continue; // detectada sola: tiene que venir cobrando cada mes
    const [y, mo, da] = man.split("-").map(Number), fin = new Date(Date.UTC(y, mo, 0)).getUTCDate(); if (da !== Math.min(n, fin)) continue;
    if (/^a/i.test(String(s.ciclo ?? "mes"))) { const me = num(s.mes) || +String(s.prox ?? s.ultima ?? "").slice(5, 7) || (s.ult ? +enZona(s.ult, CL).f.slice(5, 7) : NaN); if (me !== mo) continue; }
    if (s.ult && d.ahora - s.ult < 10 * 864e5) continue; // ya cobró
    av.push({ k: `suscr:${k}:${man}`, tipo: "suscr", t: `${s.nombre || k} cobra mañana`, b: `Cerca de ${clp(m)}. Si no la quieres, hoy es el día para cancelarla.`, bo: "Si no la quieres, hoy es el día para cancelarla.", v: "gastos" });
  }
  return av;
}

/* la bolsa cierra a las 13:00 la víspera del 4 de julio, en Nochebuena y el viernes de Acción de Gracias */
function cierreDe(f: string): number { const [, m, n] = f.split("-").map(Number), w = dia(f).getUTCDay(); return (m === 7 && n === 3) || (m === 12 && n === 24) || (m === 11 && w === 5 && n >= 23 && n <= 29) ? 780 : 960; }
const abre = (f: string) => dia(f).getUTCDay() % 6 !== 0 && !feriados(+f.slice(0, 4)).has(f);

/* una noticia que mueve la cartera: la escribe la tarea del reporte, solo cuando de verdad pesa */
function avisaNoticia(d: Datos): Aviso[] {
  const b = lee(d.filas).uno("market", "brief"), a = b?.alerta, at = Date.parse(b?.asof ?? ""); if (!a || typeof a.t !== "string" || !a.t.trim() || !(d.ahora - at >= -6e5 && d.ahora - at < 10 * 3600_000)) return [];
  const t = a.t.trim().slice(0, 80), c = String(a.b ?? "").trim().slice(0, 200) || "Toca para leer el reporte.";
  return [{ k: "noticia:" + llave(t).slice(0, 60), tipo: "noticia", t, b: c, bo: c, v: "mercado" }];
}

function avisaCierre(d: Datos): Aviso[] {
  const { col, uno, fx } = lee(d.filas), n = enZona(d.ahora, NY); if (!(fx > 0) || n.min < cierreDe(n.f) + 10 || !abre(n.f)) return [];
  const by: Record<string, number> = {}; let eq = 0, ch = 0;
  for (const h of col("holdings")) { const t = String(h.data.ticker || "").toUpperCase(), q = uno("quotes", t), px = num(q?.price), c = num(q?.change), k = num(h.data.qty);
    if (!(px > 0) || !isFinite(c) || !(k > 0)) continue; const z = enZona(Date.parse(q!.asof), NY); if (z.f !== n.f) continue; if (z.min < cierreDe(n.f) - 5) return []; // con un precio de media sesión el resumen mentiría: espera al del cierre
    eq += px * k * fx; ch += c * k * fx; by[t] = (by[t] || 0) + c * k * fx; }
  const top = Object.keys(by).sort((a, b) => Math.abs(by[b]) - Math.abs(by[a])).slice(0, 2), p = ch / (eq - ch) * 100; if (!top.length || !isFinite(p)) return [];
  const plano = Math.abs(p) < .05, que = `Lo que más pesó: ${lista(top)}.`;
  return [{ k: "cierre:" + n.f, tipo: "cierre", t: plano ? "Tu cartera cerró casi igual" : `Tu cartera ${p > 0 ? "subió" : "bajó"} ${por(p, 2)}`, b: `${ch < 0 ? "−" : "+"}${clp(ch)}. ${que}`, bo: que, v: "inicio" }];
}

/* todo junto y en orden de importancia */
function revisa(d: Datos): { avisos: Aviso[]; limpia: string[] } {
  const subs = suscripciones(d), sal = avisaSalida(d), su = avisaSuscr(d, subs), n = (k: string) => (a: Aviso) => a.k.startsWith(k);
  const todos = [...su.filter(n("recobro:")), ...avisaNoticia(d), ...sal.avisos.filter(n("salida:")), ...avisaCompra(d), ...avisaGasto(d, subs), ...su.filter(n("suscr:")), ...sal.avisos.filter(n("cerca:")), ...avisaCierre(d)];
  return { avisos: todos.filter((a) => !(d.estado.enviados ?? {})[a.k]), limpia: sal.limpia };
}
const hayQueCallar = (ahora: number) => { const m = enZona(ahora, CL).min; return m < 8 * 60 || m >= 22 * 60 + 30; };
const quiere = (eq: Dic, a: Aviso) => eq.on !== false && (a.tipo === "noticia" ? eq.prefs?.noticia !== false : eq.prefs?.[a.tipo] === true) && !(a.desde && a.desde < (Date.parse(eq.creado) || 0));

/* ───────── precios: los mismos que pone la app al abrirse, pero sin que nadie la abra ───────── */
const UA = "Mozilla/5.0 (compatible; mesa-avisos/1.0)", MES: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
/* "Dec 28, 2026, 11:12 AM EST" → ISO con el desfase de Nueva York */
function horaNY(u: string): string | null {
  const m = u.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}) (AM|PM)/); if (!m || !MES[m[1]]) return null;
  const h = +m[4] % 12 + (m[6] === "PM" ? 12 : 0), p = (n: number | string) => String(n).padStart(2, "0"), base = `${m[3]}-${MES[m[1]]}-${p(m[2])}T${p(h)}:${m[5]}:00`;
  for (const z of ["-05:00", "-04:00"]) { const q = enZona(Date.parse(base + z), NY); if (q.min === h * 60 + +m[5]) return base + z; } return null;
}
async function precio(t: string, pide: typeof fetch): Promise<Dic | null> {
  try {
    const r = await pide(`https://stockanalysis.com/stocks/${t.toLowerCase()}/`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12_000) }); if (!r.ok) return null;
    const s = (await r.text()).match(/quote:\{(.*?)\}/s)?.[1]; if (!s) return null;
    const g = (k: string) => Number(s.match(new RegExp(`(?:^|,)${k}:("?)([^,"]*)\\1`))?.[2]), p = g("p"), c = g("c"), cp = g("cp"), asof = horaNY(s.match(/u:"([^"]*)"/)?.[1]?.trim() ?? "");
    return p > 0 && isFinite(c) && isFinite(cp) && asof ? { price: p, change: c, changePct: cp, asof } : null;
  } catch { return null; }
}
/* ¿hace falta? Con la bolsa abierta, si pasaron 8 minutos; después del cierre, hasta tener el precio final */
function tocaPrecios(fs: Fila[], ahora: number): string[] {
  const n = enZona(ahora, NY); if (!abre(n.f) || n.min < 572 || n.min > cierreDe(n.f) + 150) return [];
  const { col, uno } = lee(fs), g = guia(fs), l = new Set<string>(), add = (t: unknown) => { const x = String(t ?? "").trim().toUpperCase(); if (/^[A-Z0-9.\-]{1,10}$/.test(x)) l.add(x); };
  for (const c of ["holdings", "watchlist"]) for (const f of col(c)) add(f.data.ticker); for (const p of g?.profiles ?? []) for (const x of p?.monthly?.split ?? []) add(x?.ticker); add("VOO");
  const cerro = n.min >= cierreDe(n.f);
  return [...l].filter((t) => { const a = Date.parse(uno("quotes", t)?.asof ?? ""); if (!a) return true; if (!cerro) return ahora - a > 8 * 60_000; const z = enZona(a, NY); return z.f !== n.f || z.min < cierreDe(n.f) - 1; }).slice(0, 60);
}
async function precios(fs: Fila[], ahora: number, pide: typeof fetch = fetch): Promise<Fila[]> {
  const ts = tocaPrecios(fs, ahora), o: Fila[] = [];
  for (let i = 0; i < ts.length; i += 6) (await Promise.all(ts.slice(i, i + 6).map((t) => precio(t, pide)))).forEach((q, k) => { const t = ts[i + k], v = fs.find((f) => f.col === "quotes" && f.id === t)?.data ?? {};
    if (q && !(v.asof === q.asof && v.price === q.price) && !(Date.parse(v.asof ?? "") > Date.parse(q.asof))) o.push({ col: "quotes", id: t, data: { ...v, ticker: t, name: v.name || t, ...q, currency: "USD", source: "stockanalysis.com" } }); });
  return o;
}

/* reparte los avisos entre los equipos y deja anotado lo enviado. Devuelve el estado nuevo y qué hacer con cada equipo */
async function reparte(d: Datos, equipos: Fila[], v: { pub: string; key: CryptoKey }, pide: typeof fetch = fetch) {
  const hoy = enZona(d.ahora, CL).f, est: Dic = { ...d.estado, enviados: { ...(d.estado.enviados ?? {}) }, cruces: { ...(d.estado.cruces ?? {}) } }, borra: string[] = [], falla: Record<string, string> = {};
  if (est.dia !== hoy) { est.dia = hoy; est.n = 0; }
  const { avisos, limpia } = revisa(d); for (const t of limpia) delete est.cruces[t];
  for (const k of Object.keys(est.enviados)) if (d.ahora - est.enviados[k] > 60 * 864e5) delete est.enviados[k];
  for (const a of avisos) {
    if (est.n >= MAX_DIA) break; let llego = false;
    for (const e of equipos) {
      if (borra.includes(e.id) || falla[e.id] || !quiere(e.data, a)) continue;
      if (e.data.clave !== v.pub) { falla[e.id] = "clave"; continue; }
      const r = await manda(v, e.data, { t: a.t, b: e.data.ocultar ? a.bo : a.b, v: a.v, tk: a.tk, k: a.k }, d.ahora, pide);
      if (r === "ok") llego = true; else if (r === "muerto") borra.push(e.id); else if (r === "rechazo") falla[e.id] = "rechazo";
    }
    if (llego) { est.enviados[a.k] = d.ahora; est.n++; Object.assign(est.cruces, a.cruce ?? {}); }
  }
  return { estado: est, borra, falla };
}

Deno.serve(async (req) => {
  const o = req.headers.get("origin"), H = { "Access-Control-Allow-Origin": o && ORIGENES.includes(o) ? o : ORIGENES[0], "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", Vary: "Origin" };
  const out = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { ...H, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  const OWNER = Deno.env.get("MESA_OWNER") || "", SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!OWNER || SR.length < 24) return out(500, { error: "falta el secreto MESA_OWNER" });
  const v = await claveVapid(SR);
  if (req.method === "GET") return new URL(req.url).searchParams.get("clave") === "1" ? out(200, { clave: v.pub }) : out(404, { error: "nada por aquí" });
  if (req.method !== "POST") return out(405, { error: "método no permitido" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, SR, { auth: { persistSession: false } }), tabla = () => sb.from("docs");
  let cuerpo: Dic = {}; try { cuerpo = JSON.parse((await req.text()).slice(0, 500) || "{}") ?? {}; } catch { /* sin cuerpo */ }
  const ahora = Date.now(), sello = new Date(ahora).toISOString();
  const { data: av, error } = await tabla().select("id,data,updated_at").eq("owner", OWNER).eq("col", "avisos");
  if (error) return out(500, { error: "no pude leer los avisos" });
  const fEst = (av ?? []).find((x) => x.id === "estado"), estado: Dic = fEst?.data ?? {};
  const equipos: Fila[] = (av ?? []).filter((x) => /^d_/.test(x.id) && x.data?.endpoint).map((x) => ({ col: "avisos", id: x.id, data: x.data }));

  if (cuerpo.prueba === true) {
    const tk = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = tk ? await sb.auth.getUser(tk) : { data: null };
    if (who?.user?.id !== OWNER) return out(401, { error: "sin sesión" });
    const e = equipos.find((x) => x.id === cuerpo.id); if (!e) return out(404, { error: "equipo" });
    if (e.data.clave !== v.pub) return out(200, { ok: false, motivo: "clave" });
    const r = await manda(v, e.data, { t: "Los avisos funcionan", b: "Así se verán. Puedes elegir cuáles recibir en Ajustes.", v: "ajustes", k: "prueba" }, ahora);
    if (r === "muerto") await tabla().delete().eq("owner", OWNER).eq("col", "avisos").eq("id", e.id);
    return out(200, { ok: r === "ok", motivo: r });
  }

  /* revisión: la primera llamada la toma y las que lleguen encima se van sin hacer nada */
  if (ahora - (Date.parse(estado.ultima ?? "") || 0) < CADA_MS) return out(200, { ok: true });
  const toma = { ...estado, ultima: sello };
  if (fEst) { const { data: q } = await tabla().update({ data: toma, updated_at: sello }).eq("owner", OWNER).eq("col", "avisos").eq("id", "estado").eq("updated_at", fEst.updated_at).select("id"); if (!q?.length) return out(200, { ok: true }); }
  else { const { error: e2 } = await tabla().insert({ owner: OWNER, col: "avisos", id: "estado", data: toma, updated_at: sello }); if (e2) return out(200, { ok: true }); }
  const callar = hayQueCallar(ahora); if (callar && !abre(enZona(ahora, NY).f)) return out(200, { ok: true });
  const a = await tabla().select("col,id,data").eq("owner", OWNER).in("col", ["holdings", "quotes", "guides", "settings", "market", "watchlist"]);
  if (a.error) return out(500, { error: "no pude leer tus datos" });
  const filas = (a.data ?? []) as Fila[], px = await precios(filas, ahora);
  if (px.length) { await tabla().upsert(px.map((f) => ({ owner: OWNER, col: f.col, id: f.id, data: f.data, updated_at: new Date().toISOString() })), { onConflict: "owner,col,id" });
    for (const f of px) { const v = filas.find((x) => x.col === "quotes" && x.id === f.id); if (v) v.data = f.data; else filas.push(f); } }
  if (!equipos.length || callar) return out(200, { ok: true });
  const b = await tabla().select("col,id,data").eq("owner", OWNER).eq("col", "gastos").gte("data->>date", new Date(ahora - 100 * 864e5).toISOString());
  if (b.error) return out(500, { error: "no pude leer tus gastos" });
  const r = await reparte({ filas: [...filas, ...((b.data ?? []) as Fila[])], estado: toma, ahora }, equipos, v);
  await tabla().update({ data: r.estado, updated_at: new Date().toISOString() }).eq("owner", OWNER).eq("col", "avisos").eq("id", "estado");
  for (const id of r.borra) await tabla().delete().eq("owner", OWNER).eq("col", "avisos").eq("id", id);
  for (const id of Object.keys(r.falla)) { const e = equipos.find((x) => x.id === id)!; if (e.data.falla !== r.falla[id]) await tabla().update({ data: { ...e.data, falla: r.falla[id] }, updated_at: new Date().toISOString() }).eq("owner", OWNER).eq("col", "avisos").eq("id", id); }
  return out(200, { ok: true });
});
