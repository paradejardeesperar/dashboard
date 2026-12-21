#!/usr/bin/env python3
"""Precios de Mesa sin Claude: lo corre GitHub Actions cada 15 minutos con la bolsa abierta.

Lee de Supabase qué tickers hay que cotizar (holdings, watchlist, picks de los últimos 120 días
y VOO), saca el precio del bloque `quote:{...}` que stockanalysis.com trae en su HTML y lo
escribe en la colección "quotes". También refresca el dólar y la UF de mindicador.cl.

Solo escribe en quotes, sectors y en market/fx y market/uf. Nunca toca accounts, holdings, watchlist,
settings ni meta. No opera, no mueve dinero y no se conecta a ningún bróker.

Variables de entorno (en GitHub van como secrets del repo, nunca en el código):
  SUPABASE_URL          https://<proyecto>.supabase.co
  SUPABASE_SECRET_KEY   llave secreta (sb_secret_... o service_role)
  MESA_OWNER            uuid del dueño de los datos
Opcional: DRY_RUN=1 lee y cotiza pero no escribe; FORCE=1 reescribe los precios aunque no cambien.
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

SB = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/docs"
KEY = os.environ["SUPABASE_SECRET_KEY"]
OWNER = os.environ["MESA_OWNER"]
DRY = os.environ.get("DRY_RUN") == "1"
FORCE = os.environ.get("FORCE") == "1"  # reescribe aunque no haya cambio
UA = "Mozilla/5.0 (compatible; mesa-precios/1.0)"
NY = ZoneInfo("America/New_York")
CL = ZoneInfo("America/Santiago")
MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def sb_headers(extra=None):
    h = {"apikey": KEY, "Content-Type": "application/json"}
    if KEY.startswith("eyJ"):  # llave service_role antigua (JWT): también va como Bearer
        h["Authorization"] = "Bearer " + KEY
    h.update(extra or {})
    return h


def http(url, data=None, headers=None, method=None, timeout=30, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers or {"User-Agent": UA}, method=method)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429:
                return e.code, e.read()
            last = e
        except Exception as e:  # red: reintenta
            last = e
        time.sleep(2 * (i + 1))
    raise RuntimeError(f"{url}: {last}")


def sb_list(col):
    st, body = http(f"{SB}?owner=eq.{OWNER}&col=eq.{col}&select=id,data", headers=sb_headers())
    if st != 200:
        sys.exit(f"Supabase respondió {st} al leer {col}: revisa los secrets del repo")
    return json.loads(body)


def sb_upsert(rows):
    if DRY or not rows:
        return
    for i in range(0, len(rows), 50):
        st, body = http(f"{SB}?on_conflict=owner,col,id", data=json.dumps(rows[i:i + 50]).encode(),
                        headers=sb_headers({"Prefer": "resolution=merge-duplicates,return=minimal"}), method="POST")
        if st >= 300:
            sys.exit(f"Supabase respondió {st} al escribir: {body[:200]!r}")


def tickers():
    out, seen = [], set()

    def add(t):
        t = str(t or "").strip().upper()
        if t and re.fullmatch(r"[A-Z0-9.\-]{1,10}", t) and t not in seen:
            seen.add(t)
            out.append(t)

    for d in sb_list("holdings"):
        add(d["data"].get("ticker"))
    for d in sb_list("watchlist"):
        add(d["data"].get("ticker"))
    limit = (dt.datetime.now(CL).date() - dt.timedelta(days=120)).isoformat()
    for d in sb_list("picks"):
        if str(d["id"]) >= limit:
            add(d["data"].get("ticker"))
    add("VOO")
    return out


def quote(t):
    st, body = http(f"https://stockanalysis.com/stocks/{t.lower()}/")  # los ETF redirigen solos a /etf/
    if st != 200:
        return None
    h = body.decode("utf-8", "replace")
    m = re.search(r"quote:\{(.*?)\}", h)
    if not m:
        return None
    s = m.group(1)

    def g(k):
        x = re.search(r'(?:^|,)' + k + r':("?)([^,"]*)\1', s)
        return x.group(2) if x else None

    try:
        p, c, cp = float(g("p")), float(g("c")), float(g("cp"))
        u = re.search(r'u:"([^"]*)"', s).group(1)
        when = dt.datetime.strptime(re.sub(r"\s+E[SD]T$", "", u), "%b %d, %Y, %I:%M %p").replace(tzinfo=NY)
    except Exception:
        return None
    if p <= 0:
        return None
    tm = re.search(r"<title>(.*?)\(", h)
    return {"price": p, "change": c, "changePct": cp, "asof": when.isoformat(),
            "name": tm.group(1).strip() if tm else t, "html": h}


SECT_V = 2  # versión del formato de "sectors": si cambia, se recalculan todos en la próxima corrida
_STOCK = {}  # sector e industria de las acciones que tienen los ETF por dentro, una vez por corrida


def stock_class(h):
    m = re.search(r'\{t:"Sector",v:"([^"]+)"', h)
    i = re.search(r'\{t:"Industry",v:"([^"]+)"', h)
    return (m.group(1) if m else None), (i.group(1) if i else None)


def stock_class_of(t):
    if t not in _STOCK:
        _STOCK[t] = (None, None)
        try:
            st, body = http(f"https://stockanalysis.com/stocks/{t.lower()}/")
            if st == 200:
                _STOCK[t] = stock_class(body.decode("utf-8", "replace"))
        except RuntimeError:
            pass
        time.sleep(0.4)
    return _STOCK[t]


def etf_top(html):
    """Las mayores posiciones de un ETF (las que muestra la página, unas 25) con su peso."""
    out = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        t = re.search(r'href="/stocks/([a-z0-9.-]+)/"', tr)
        w = re.search(r">([\d.]+)%</td>", tr)
        if t and w:  # las que no cotizan en EE.UU. o son privadas quedan en el resto de su sector
            out.append({"t": t.group(1).upper(), "pct": round(float(w.group(1)), 2)})
    return out[:30]


def sector_info(t, h):
    """Sector e industria de una acción, o lo que tiene por dentro un ETF: el desglose por sectores
    y sus mayores posiciones con su industria (para separar semiconductores, software, internet...)."""
    sec, ind = stock_class(h)
    if sec:
        _STOCK[t] = (sec, ind)
        return {"ticker": t, "kind": "stock", "sector": sec, "industry": ind, "v": SECT_V}
    if '["Asset Class",' not in h:
        return None
    cat = re.search(r'\["Category","([^"]*)"\]', h)
    reg = re.search(r'\["Region","([^"]*)"\]', h)
    out = {"ticker": t, "kind": "etf", "category": cat.group(1) if cat else None,
           "region": reg.group(1) if reg else None, "sectors": [], "top": [], "v": SECT_V}
    st, body = http(f"https://stockanalysis.com/etf/{t.lower()}/holdings/")
    if st == 200:
        m = re.search(r'allocationChartData:\{sectors:\[(.*?)\]', body.decode("utf-8", "replace"))
        if m:
            for n, y in re.findall(r'\{name:"([^"]+)",y:([0-9.eE+-]+)\}', m.group(1)):
                out["sectors"].append({"name": n, "pct": round(float(y), 2)})
        for x in etf_top(body.decode("utf-8", "replace")):
            x["sector"], x["industry"] = stock_class_of(x["t"])
            if x["industry"]:
                out["top"].append(x)
    return out


def indicador(nombre):
    try:
        st, body = http(f"https://mindicador.cl/api/{nombre}", timeout=25)
    except RuntimeError:  # mindicador a veces no responde: se reintenta en la próxima corrida
        return None
    if st != 200:
        return None
    try:
        s = json.loads(body)["serie"][0]
        return float(s["valor"]), s["fecha"]
    except Exception:
        return None


def main():
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    old = {d["id"]: d["data"] for d in sb_list("quotes")}
    rows, bad, same, pages = [], [], 0, {}
    for t in tickers():
        q = quote(t)
        time.sleep(0.4)
        if not q:
            bad.append(t)
            continue
        pages[t] = q.pop("html")
        prev = old.get(t) or {}
        if not FORCE and prev.get("asof") == q["asof"] and prev.get("price") == q["price"]:
            same += 1
            continue
        data = dict(prev)  # conserva campos que haya puesto otra fuente
        data.update({"ticker": t, "name": prev.get("name") or q["name"], "price": q["price"],
                     "change": q["change"], "changePct": q["changePct"], "currency": "USD",
                     "asof": q["asof"], "source": "stockanalysis.com"})
        rows.append({"owner": OWNER, "col": "quotes", "id": t, "data": data, "updated_at": now})
    sb_upsert(rows)

    # Sectores: colección aparte ("sectors"), así la tarea de Claude, que reescribe quotes
    # completos, no los borra. Se refrescan cada 7 días o si faltan.
    sec_old = {d["id"]: d["data"] for d in sb_list("sectors")}
    sec_rows, lim = [], (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)).isoformat()
    for t, h in pages.items():
        o = sec_old.get(t) or {}
        if not FORCE and o.get("v") == SECT_V and o.get("asof", "") > lim:
            continue
        info = sector_info(t, h)
        if info:
            info["asof"] = now
            info["source"] = "stockanalysis.com"
            sec_rows.append({"owner": OWNER, "col": "sectors", "id": t, "data": info, "updated_at": now})
    sb_upsert(sec_rows)

    mk = {d["id"]: d["data"] for d in sb_list("market")}
    fx_rows = []
    for nombre, doc, campo, etiqueta in (("dolar", "fx", "usdclp", "dólar observado"), ("uf", "uf", "uf", "UF")):
        r = indicador(nombre)
        if not r:
            continue
        val, fecha = r
        if (mk.get(doc) or {}).get(campo) == val and (mk.get(doc) or {}).get("asof") == fecha:
            continue
        d = dt.datetime.fromisoformat(fecha.replace("Z", "+00:00")).astimezone(CL)
        fx_rows.append({"owner": OWNER, "col": "market", "id": doc, "updated_at": now, "data": {
            campo: val, "asof": fecha, "label": f"{etiqueta} {d.day} {MESES[d.month - 1]} · Banco Central",
            "source": "mindicador.cl / BCCh"}})
    sb_upsert(fx_rows)

    print(f"precios: {len(rows)} actualizados, {same} sin cambio, fallaron {bad or 'ninguno'}"
          f"; sectores: {len(sec_rows)}; dólar/UF: {len(fx_rows)} actualizados{' (DRY_RUN, nada escrito)' if DRY else ''}")
    if bad and not rows and not same:
        sys.exit(1)


if __name__ == "__main__":
    main()
