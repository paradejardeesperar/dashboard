#!/usr/bin/env python3
"""Números duros para la guía del portafolio de Mesa.

Lee la respuesta cruda de Supabase de holdings (y, si hay, los perfiles de inversionista) y,
para CADA perfil por separado (cada perfil es la cartera de una persona), calcula:
  - por posición: valor, peso, ganancia, rendimientos, volatilidad, beta y correlación con el
    resto, caída desde el máximo, medias móviles, fundamentales, y dos niveles mecánicos:
      exitBelow  nivel de revisión/salida por riesgo (volatilidad y media de 200 días)
      trimAbove  precio al que la posición superaría su peso máximo (señal de recorte)
  - la cartera: concentración (peso del mayor, número efectivo de posiciones), sectores,
    beta, volatilidad, peor caída del año, solapamiento con los ETF que tiene, y un rango
    sugerido de cantidad de tickers según el tamaño.
Los niveles son un punto de partida mecánico: la tarea programada los revisa con criterio.

Solo lee datos públicos de stockanalysis.com (sin ratings ni precios objetivo de analistas).
No compra, no vende, no escribe en ninguna parte salvo el archivo --out.

uso: python3 -I guide.py --holdings holdings.json [--settings settings.json] --out guia.json
"""
import argparse, concurrent.futures as cf, datetime as dt, json, math, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S  # mismas funciones de red y matemática que el ticker destacado

VERSION = 1
BROAD = {"VOO", "SPY", "IVV", "VTI", "ITOT", "SCHB", "VT", "ACWI", "VXUS", "SPLG", "QQQ", "QQQM", "VUG", "SCHG",
         "SCHD", "VYM", "VIG", "DIA", "RSP", "IWM", "VO", "VOT", "VB", "VEA", "VWO", "IEFA", "IEMG"}
CAP = {"conservador": 0.10, "moderado": 0.15, "agresivo": 0.20}  # peso máximo de UNA acción

def slug(s):
    s = (s or "").lower()
    for a, b in zip("áéíóúñü", "aeiounu"): s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "_", s).strip("_") or "principal"

def etf_info(tk):
    try: h = S.get(f"etf/{tk.lower()}/")
    except Exception: return None
    o = {}
    m = re.search(r'expenseRatio:"([^"]*)"', h); o["expenseRatio"] = m.group(1) if m else None
    m = re.search(r'aum:"([^"]*)"', h); o["aum"] = m.group(1) if m else None
    o["topHoldings"] = [{"ticker": a, "weight": float(b)} for a, b in
                        re.findall(r's:"\$([A-Z.]+)",as:"([0-9.]+)%"', h)[:10]]
    return o

def max_dd(c):
    peak, dd = c[0], 0.0
    for x in c:
        peak = max(peak, x); dd = min(dd, x / peak - 1)
    return dd

def beta(r, m):
    n = min(len(r), len(m)); r, m = r[-n:], m[-n:]
    mm = S.mean(m); vm = sum((x - mm) ** 2 for x in m)
    return sum((a - S.mean(r)) * (b - mm) for a, b in zip(r, m)) / vm if vm else float("nan")

def r2(x, d=2):
    return None if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))) else round(x, d)

def size_range(total):
    if total < 5_000: return 4, 8
    if total < 25_000: return 6, 12
    if total < 100_000: return 10, 18
    return 15, 25

def analyze(name, pos, prof, data, spy):
    tks = [t for t in pos if t in data and data[t]["rows"]]
    missing = [t for t in pos if t not in tks]
    val = {t: pos[t]["qty"] * data[t]["rows"][-1]["c"] for t in tks}
    tot = sum(val.values())
    risk = (prof or {}).get("risk") or "moderado"
    cap = CAP.get(risk, 0.15)
    spy_r = S.rets([r["c"] for r in spy][-253:])
    out_pos, port_r = [], None
    # retornos diarios de la cartera (pesos actuales) en las fechas comunes
    common = sorted(set.intersection(*[set(r["t"] for r in data[t]["rows"][-253:]) for t in tks])) if tks else []
    if len(common) > 60:
        px = {t: {r["t"]: r["c"] for r in data[t]["rows"]} for t in tks}
        port_r = [sum(val[t] / tot * (px[t][common[i]] / px[t][common[i - 1]] - 1) for t in tks) for i in range(1, len(common))]
        port_c = [1.0]
        for x in port_r: port_c.append(port_c[-1] * (1 + x))
    for t in tks:
        d = data[t]; rows = d["rows"][-253:]; c = [r["c"] for r in rows]; p = c[-1]
        r = S.rets(c); vol = S.sd(r[-63:]) * math.sqrt(252)
        sma50 = S.mean(c[-50:]); sma200 = S.mean(c[-200:]) if len(c) >= 200 else None
        w = val[t] / tot if tot else 0
        q, cost = pos[t]["qty"], pos[t]["cost"]
        # correlación con el resto de la cartera (sin esta posición)
        corr_rest = None
        if port_r and len(tks) > 1:
            px_t = {x["t"]: x["c"] for x in d["rows"]}
            rest_tot = tot - val[t]
            pxs = {u: {x["t"]: x["c"] for x in data[u]["rows"]} for u in tks if u != t}
            rr = [sum(val[u] / rest_tot * (pxs[u][common[i]] / pxs[u][common[i - 1]] - 1) for u in pxs) for i in range(1, len(common))]
            tr = [px_t[common[i]] / px_t[common[i - 1]] - 1 for i in range(1, len(common))]
            corr_rest = S.corr(tr, rr)
        is_etf = d["etf"] is not None
        broad = t in BROAD
        sig_q = vol * math.sqrt(63 / 252)  # un desvío en un trimestre
        exit_below = None
        if not broad:
            lvl = max(p * (1 - 1.5 * sig_q), 0.93 * min(c[-63:]))  # volatilidad, o romper el mínimo de 3 meses
            if sma200 and p > sma200: lvl = max(lvl, 0.95 * sma200)
            exit_below = min(lvl, 0.97 * p)
        wcap = 0.60 if broad else (0.25 if is_etf else cap)
        trim_above = None
        if q > 0 and w < wcap:  # precio al que su peso llegaría al tope (si el resto no se mueve)
            trim_above = wcap * (tot - q * p) / (q * (1 - wcap))
            if trim_above > 1.5 * p: trim_above = None  # tan lejos que no sirve como señal
        f = S.fund(d["stats"]) if d["stats"] else {}
        nxt = S.next_earnings(f.get("earningsDate") or "", dt.date.today()) if f else (None, None)
        out_pos.append(dict(
            ticker=t, name=d["name"], kind="etf" if is_etf else "accion", broadEtf=broad,
            sector=d["sector"], industry=d["industry"],
            qty=round(q, 8), avgCost=r2(cost / q if q and cost else None), price=r2(p), lastDate=rows[-1]["t"],
            value=r2(val[t]), weight=r2(w * 100, 1), plPct=r2((val[t] / cost - 1) * 100 if cost else None, 1),
            ret=dict(m1=r2((p / c[-22] - 1) * 100, 1), m3=r2((p / c[-64] - 1) * 100, 1),
                     m6=r2((p / c[-127] - 1) * 100, 1) if len(c) > 127 else None, y1=r2((p / c[0] - 1) * 100, 1)),
            volAnnualPct=r2(vol * 100, 1), beta1y=r2(beta(r, spy_r)), corrRest=r2(corr_rest),
            maxDrawdown1yPct=r2(max_dd(c) * 100, 1), fromHighPct=r2((p / max(c) - 1) * 100, 1),
            vsSma50Pct=r2((p / sma50 - 1) * 100, 1), vsSma200Pct=r2((p / sma200 - 1) * 100, 1) if sma200 else None,
            rsi14=r2(S.rsi(c), 0),
            fundamentals={k: r2(v) if isinstance(v, float) else v for k, v in f.items()
                          if k in ("peForward", "psForward", "peg", "evEbitda", "fcfYield", "revGrowthFwd", "epsGrowthFwd",
                                   "revenue3y", "grossMargin", "opMargin", "fcfMargin", "roic", "debtEbitda", "zScore",
                                   "dilution", "marketCap")} if f else None,
            nextEarnings=nxt[0], etf=d["etf"],
            levels=dict(exitBelow=r2(exit_below), trimAbove=r2(trim_above), weightCapPct=round(wcap * 100), overCap=w >= wcap,
                        rule="exitBelow: el más alto entre 1,5 desvíos trimestrales bajo el precio y 7% bajo el mínimo de 3 meses "
                             "(o 5% bajo la media de 200 días si está sobre ella); "
                             "trimAbove: precio al que el peso llegaría al tope, con el resto quieto")))
    out_pos.sort(key=lambda x: -(x["value"] or 0))
    ws = [x["weight"] / 100 for x in out_pos]
    sectors = {}
    for x in out_pos:
        k = "ETF amplio" if x["broadEtf"] else ("ETF " + (x["name"] or x["ticker"]) if x["kind"] == "etf" else (x["sector"] or "Sin dato"))
        sectors[k] = round(sectors.get(k, 0) + x["weight"], 1)
    overlap = []
    for x in out_pos:
        for e in out_pos:
            if e["etf"]:
                for th in e["etf"]["topHoldings"]:
                    if th["ticker"] == x["ticker"]:
                        overlap.append(dict(ticker=x["ticker"], etf=e["ticker"], weightInEtf=th["weight"]))
    lo, hi = size_range(tot)
    port = dict(
        totalUsd=r2(tot), positions=len(out_pos), suggestedPositions=[lo, hi],
        effectivePositions=r2(1 / sum(w * w for w in ws), 1) if ws else None,
        top1Pct=r2(max(ws) * 100, 1) if ws else None, top3Pct=r2(sum(sorted(ws)[-3:]) * 100, 1) if ws else None,
        etfPct=r2(sum(x["weight"] for x in out_pos if x["kind"] == "etf"), 1),
        broadEtfPct=r2(sum(x["weight"] for x in out_pos if x["broadEtf"]), 1),
        sectors=dict(sorted(sectors.items(), key=lambda kv: -kv[1])),
        beta1y=r2(sum(w * (x["beta1y"] or 1) for w, x in zip(ws, out_pos))),
        volAnnualPct=r2(S.sd(port_r[-63:]) * math.sqrt(252) * 100, 1) if port_r else None,
        maxDrawdown1yPct=r2(max_dd(port_c) * 100, 1) if port_r else None,
        ret1yPct=r2((port_c[-1] - 1) * 100, 1) if port_r else None,
        spyRet1yPct=r2((spy[-1]["c"] / spy[-min(253, len(spy))]["c"] - 1) * 100, 1) if spy else None,
        costUsd=r2(sum(pos[t]["cost"] for t in tks)), overlapWithEtfs=overlap,
        singleStockCapPct=round(cap * 100), missingData=missing)
    return dict(profile=name, key=slug(name), investor=prof, portfolio=port, positions=out_pos)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--holdings", required=True)
    ap.add_argument("--settings", help="respuesta cruda de Supabase de la colección settings")
    ap.add_argument("--out", default="guia.json")
    a = ap.parse_args()
    raw = json.load(open(a.holdings))
    profiles = {}
    for h in raw:
        d = h.get("data", h)
        tk = (d.get("ticker") or "").upper()
        try: q = float(d.get("qty"))
        except (TypeError, ValueError): continue
        if not tk or q <= 0: continue
        nm = d.get("profile") or "Principal"
        p = profiles.setdefault(nm, {}).setdefault(tk, {"qty": 0.0, "cost": 0.0})
        p["qty"] += q
        try: p["cost"] += q * float(d.get("avgCostUsd"))
        except (TypeError, ValueError): pass
    invest = {}
    if a.settings and os.path.exists(a.settings):
        for r in json.load(open(a.settings)):
            if str(r.get("id", "")).startswith("investor_"): invest[r["id"][9:]] = r.get("data")
    tickers = sorted({t for p in profiles.values() for t in p})
    data = {}
    def load(t):
        rows = S.history(t, etf=t in BROAD)
        etf = etf_info(t)
        if etf is not None and not etf["topHoldings"] and not etf["expenseRatio"]: etf = None
        st = {} if etf else S.safe_stats(t)
        ov = {} if etf else S.overview(t)
        nm = None
        try:
            h = S.get(f"{'etf' if etf else 'stocks'}/{t.lower()}/")
            m = re.search(r"<h1[^>]*>([^<(]+)\(", h); nm = m.group(1).strip().replace("&amp;", "&") if m else None
        except Exception: pass
        return t, dict(rows=rows, etf=etf, stats=st, sector=ov.get("sector"), industry=ov.get("industry"), name=nm)
    with cf.ThreadPoolExecutor(6) as ex:
        for t, d in ex.map(load, tickers): data[t] = d
    spy = S.history("SPY", etf=True) or []
    out = dict(version=VERSION, generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
               source="stockanalysis.com", profiles=[analyze(n, p, invest.get(slug(n)), data, spy) for n, p in profiles.items()])
    json.dump(out, open(a.out, "w"), ensure_ascii=False, indent=1)
    for p in out["profiles"]:
        po = p["portfolio"]
        print(f'{p["profile"]}: {po["positions"]} posiciones, US${po["totalUsd"]}, top1 {po["top1Pct"]}%, efectivas {po["effectivePositions"]}, beta {po["beta1y"]}')

if __name__ == "__main__":
    main()
