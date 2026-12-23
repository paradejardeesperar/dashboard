// Mesa · precios al día, sin depender de GitHub Actions.
// Supabase Edge Function (Deno). La app la llama al abrirse y cada pocos minutos mientras está abierta,
// solo con la bolsa de EE. UU. abierta (o recién cerrada) y si los precios guardados quedaron viejos.
// Lee el precio de cada ticker en stockanalysis.com (lo mismo que scripts/precios.py) y lo guarda en
// la colección "quotes". La app recibe el cambio en vivo por Realtime.
//
// Escribe con la sesión del usuario (las reglas de la tabla solo dejan tocar sus propias filas), así que
// no necesita la llave secreta. SUPABASE_URL lo pone Supabase solo. La sesión se verifica aquí adentro,
// así que la opción "Verify JWT" de la función puede ir apagada.
//   MESA_OWNER   opcional: tu id de usuario de Supabase; si está, nadie más puede usarla
//
// Con GET ?ver=TSLA solo mira: devuelve el precio y un año de cierres de ese ticker, sin guardar nada.
// Lo usa el buscador para las empresas que no están en la cartera.
//
// Solo escribe precios (colección "quotes"). No toca posiciones, cuentas, ajustes ni nada más,
// y no se conecta a ningún bróker.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const ALLOWED_ORIGINS = [
  "https://paradejardeesperar.github.io",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
];
const UA = "Mozilla/5.0 (compatible; mesa-precios/1.0)";
const MIN_GAP_MS = 4 * 60_000; // si otra llamada actualizó hace menos de esto, no repite
const MAX_TICKERS = 60;

function cors(origin: string | null): Record<string, string> {
  const o = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": o,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

const MON: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

// "Dec 22, 2026, 10:08 AM EST" → ISO con el desfase de Nueva York
function nyIso(u: string): string | null {
  const m = u.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}) (AM|PM)(?:\s+(EST|EDT))?$/);
  if (!m || !(m[1] in MON)) return null;
  let h = +m[4] % 12; if (m[6] === "PM") h += 12;
  const off = m[7] === "EDT" ? "-04:00" : m[7] === "EST" ? "-05:00" : nyOffset(+m[3], MON[m[1]], +m[2]);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${m[3]}-${p(MON[m[1]] + 1)}-${p(+m[2])}T${p(h)}:${m[5]}:00${off}`;
}
// horario de verano de EE. UU.: del segundo domingo de marzo al primer domingo de noviembre
function nyOffset(y: number, mo: number, d: number): string {
  const sun = (month: number, nth: number) => { const f = new Date(Date.UTC(y, month, 1)).getUTCDay(); return 1 + ((7 - f) % 7) + 7 * (nth - 1); };
  const t = mo * 100 + d, a = 2 * 100 + sun(2, 2), b = 10 * 100 + sun(10, 1);
  return t >= a && t < b ? "-04:00" : "-05:00";
}

async function quote(t: string) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12_000);
  try {
    const r = await fetch(`https://stockanalysis.com/stocks/${t.toLowerCase()}/`, { headers: { "User-Agent": UA }, signal: ctl.signal });
    if (!r.ok) return null;
    const h = await r.text();
    const m = h.match(/quote:\{(.*?)\}/s); if (!m) return null;
    const s = m[1];
    const g = (k: string) => { const x = s.match(new RegExp(`(?:^|,)${k}:("?)([^,"]*)\\1`)); return x ? x[2] : null; };
    const p = Number(g("p")), c = Number(g("c")), cp = Number(g("cp"));
    const u = s.match(/u:"([^"]*)"/);
    const asof = u ? nyIso(u[1].trim()) : null;
    if (!(p > 0) || !isFinite(c) || !isFinite(cp) || !asof) return null;
    const tt = h.match(/<title>(.*?)\(/);
    return { price: p, change: c, changePct: cp, asof, name: tt ? tt[1].trim() : t,
      etf: r.url.includes("/etf/"), alto: Number(g("h52")) || null, bajo: Number(g("l52")) || null,
      industria: h.match(/\{t:"Industry",v:"([^"]*)"/)?.[1].replace(/&amp;/g, "&") ?? null };
  } catch { return null; } finally { clearTimeout(tm); }
}

// un año de cierres anteriores al precio actual, del más antiguo al más nuevo
async function historia(t: string, etf: boolean, hasta: string) {
  try {
    const r = await fetch(`https://stockanalysis.com/api/symbol/${etf ? "e" : "s"}/${t.toLowerCase()}/history?range=1Y`,
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) return null;
    const d = (await r.json())?.data;
    const f = (Array.isArray(d) ? d : []).filter((x) => x && Number(x.c) > 0 && String(x.t) < hasta)
      .sort((a, b) => String(a.t).localeCompare(String(b.t)));
    return f.length ? { c: f.map((x) => Number(x.c)), from: f[0].t, to: f[f.length - 1].t } : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const H = cors(origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  const ver = req.method === "GET" ? (new URL(req.url).searchParams.get("ver") ?? "").trim().toUpperCase() : "";
  if (req.method !== "POST" && !ver) return new Response("método no permitido", { status: 405, headers: H });
  const out = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...H, "Content-Type": "application/json" } });

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return out(401, { error: "sin sesión" });
  const pub = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  // cliente con la sesión del usuario: las reglas de la tabla limitan todo a sus filas
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, pub, {
    auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: who, error: authErr } = await sb.auth.getUser(token);
  if (authErr || !who?.user) return out(401, { error: "sesión inválida" });
  const uid = who.user.id;
  const ownerOnly = Deno.env.get("MESA_OWNER");
  if (ownerOnly && uid !== ownerOnly) return out(403, { error: "no autorizado" });

  if (ver) { // solo mirar: no lee ni escribe tus datos
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ver)) return out(400, { error: "ticker inválido" });
    const q = await quote(ver);
    if (!q) return out(404, { error: "sin precio" });
    return out(200, { ticker: ver, ...q, historia: await historia(ver, q.etf, q.asof.slice(0, 10)) });
  }

  const { data: docs, error } = await sb.from("docs").select("col,id,data,updated_at")
    .eq("owner", uid).in("col", ["holdings", "watchlist", "picks", "quotes"]);
  if (error) return out(500, { error: "no pude leer tus datos" });

  const old: Record<string, Record<string, unknown>> = {};
  let newest = 0;
  for (const d of docs ?? []) if (d.col === "quotes") {
    old[d.id] = d.data ?? {};
    newest = Math.max(newest, Date.parse(d.updated_at) || 0);
  }
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!force && Date.now() - newest < MIN_GAP_MS) return out(200, { skipped: "reciente", updated: 0 });

  const seen = new Set<string>(), list: string[] = [];
  const add = (t: unknown) => { const s = String(t ?? "").trim().toUpperCase(); if (/^[A-Z0-9.\-]{1,10}$/.test(s) && !seen.has(s)) { seen.add(s); list.push(s); } };
  const limit = new Date(Date.now() - 120 * 86400_000).toISOString().slice(0, 10);
  for (const d of docs ?? []) {
    if (d.col === "holdings" || d.col === "watchlist") add(d.data?.ticker);
    else if (d.col === "picks" && String(d.id) >= limit) add(d.data?.ticker);
  }
  add("VOO");

  const now = new Date().toISOString();
  const rows: unknown[] = [], bad: string[] = [];
  let same = 0;
  const tks = list.slice(0, MAX_TICKERS);
  for (let i = 0; i < tks.length; i += 6) { // de a 6 en paralelo, para no golpear el sitio
    const part = tks.slice(i, i + 6);
    const qs = await Promise.all(part.map(quote));
    part.forEach((t, k) => {
      const q = qs[k];
      if (!q) { bad.push(t); return; }
      const prev = old[t] ?? {};
      if (prev.asof === q.asof && prev.price === q.price) { same++; return; }
      rows.push({ owner: uid, col: "quotes", id: t, updated_at: now, data: {
        ...prev, ticker: t, name: (prev.name as string) || q.name, price: q.price, change: q.change,
        changePct: q.changePct, currency: "USD", asof: q.asof, source: "stockanalysis.com" } });
    });
  }
  if (rows.length) {
    const { error: wErr } = await sb.from("docs").upsert(rows, { onConflict: "owner,col,id" });
    if (wErr) return out(500, { error: "no pude guardar los precios" });
  }
  return out(200, { updated: rows.length, same, failed: bad });
});
