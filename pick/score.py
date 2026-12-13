#!/usr/bin/env python3
"""Ticker destacado del día: preselección cuantitativa.

Recorre ~1.100 acciones de EE.UU. (S&P 500, Nasdaq 100 y mid caps), mide tendencia,
fuerza relativa, acumulación y extensión con un año de precios diarios, y a los mejores
por precio les suma crecimiento, calidad, valoración, riesgo y compatibilidad con la
cartera del usuario. Entrega los mejores candidatos con sus señales en español; la
elección final (noticias, catalizadores, tesis) la hace la tarea programada.

Independiente a propósito: NO usa precios objetivo, consenso de analistas ni
recomendaciones de terceros. Sí usa datos (precios, estados financieros y las
proyecciones de crecimiento, que son estimaciones y se marcan como tales).

Solo biblioteca estándar. Uso:
  python3 score.py --holdings holdings.json [--previous KNSA,HAS] [--exclude X] [--top 6] --out candidatos.json
--previous: tickers ya destacados. Nunca vuelven a candidates (no se repiten), pero se puntúan igual:
los que siguen a la altura de los candidatos nuevos salen en stillStrong, para mostrarlos como segunda opción.
holdings.json: lo que devuelve Supabase (lista de {id, data:{ticker, qty}}) o una lista de {ticker, qty}.
"""
import argparse, concurrent.futures as cf, datetime as dt, json, math, re, sys, time, urllib.request

BASE = "https://stockanalysis.com"
UA = {"User-Agent": "curl/8.5.0", "Accept": "*/*"}
LISTS = ["list/sp-500-stocks", "list/nasdaq-100-stocks", "list/mid-cap-stocks"]
VERSION = 2

# ───────────────────────── red ─────────────────────────
def get(path, tries=3, timeout=25):
    url = path if path.startswith("http") else BASE + "/" + path.lstrip("/")
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # 429, reset, timeout: espera y reintenta
            last = e
            time.sleep(1.5 * (i + 1))
    raise last

def history(tk, etf=False):
    for kind in (("e", "s") if etf else ("s", "e")):
        try:
            d = json.loads(get(f"api/symbol/{kind}/{tk.lower()}/history?range=1Y"))
            rows = d.get("data") or []
            if isinstance(rows, list) and len(rows) > 30:
                rows = [r for r in rows if r.get("c") is not None]
                rows.sort(key=lambda r: r["t"])
                return rows
        except Exception:
            pass
    return None

def universe():
    out, names = {}, set()
    rx = re.compile(r'<a href="/stocks/([a-z0-9.\-]+)/">([A-Z0-9.\-]+)</a>(?:(?!<a href).){0,200}?<td class="slw[^"]*">([^<]*)</td>')
    for l in LISTS:
        h = ""
        for _ in range(6):  # a veces el sitio entrega una versión corta de la página
            try: h = get(l + "/")
            except Exception as e: print("lista falló", l, e, file=sys.stderr)
            if len(rx.findall(h)) >= 90: break
            time.sleep(3)
        for m in rx.finditer(h):
            tk, nm = m.group(2), m.group(3).replace("&amp;", "&")
            if tk in out or nm in names:  # GOOG/GOOGL y otras clases duplicadas
                continue
            out[tk] = nm; names.add(nm)
    return out

STAT_RE = re.compile(r'\{id:"([A-Za-z0-9]+)",title:"[^"]*",value:"([^"]*)"')
SKIP_STATS = {"priceTarget", "priceTargetChange", "analystRatings", "analystCount"}  # sugerencias de terceros: fuera

def parse_num(v):
    if v is None: return None
    s = str(v).strip().replace(",", "").replace("$", "")
    if s in ("", "n/a", "-", "—"): return None
    mult = 1.0
    if s.endswith("%"): s = s[:-1]
    elif s[-1:] in "KMBT" and s[:-1].replace(".", "", 1).replace("-", "", 1).isdigit():
        mult = {"K": 1e3, "M": 1e6, "B": 1e9, "T": 1e12}[s[-1]]; s = s[:-1]
    try: return float(s) * mult
    except ValueError: return None

def stats(tk):
    h = get(f"stocks/{tk.lower()}/statistics/")
    raw = {k: v for k, v in STAT_RE.findall(h) if k not in SKIP_STATS}
    return raw

def safe_stats(tk):
    try: return stats(tk)
    except Exception: return {}

def overview(tk):
    try:
        h = get(f"stocks/{tk.lower()}/")
    except Exception:
        return {}
    o = {}
    for k in ("Industry", "Sector"):
        m = re.search(r'\{t:"%s",v:"([^"]*)"' % k, h)
        if m: o[k.lower()] = m.group(1).replace("&amp;", "&")
    return o

# ───────────────────────── matemática ─────────────────────────
def mean(x): return sum(x) / len(x) if x else float("nan")
def sd(x):
    if len(x) < 2: return float("nan")
    m = mean(x); return math.sqrt(sum((a - m) ** 2 for a in x) / (len(x) - 1))
def rets(c): return [c[i] / c[i - 1] - 1 for i in range(1, len(c)) if c[i - 1]]
def corr(a, b):
    n = min(len(a), len(b)); a, b = a[-n:], b[-n:]
    ma, mb = mean(a), mean(b)
    num = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    den = math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
    return num / den if den else float("nan")
def rsi(c, n=14):
    d = [c[i] - c[i - 1] for i in range(len(c) - n * 3, len(c))]
    up = [max(x, 0) for x in d]; dn = [max(-x, 0) for x in d]
    au, ad = mean(up[:n]), mean(dn[:n])
    for i in range(n, len(d)):
        au = (au * (n - 1) + up[i]) / n; ad = (ad * (n - 1) + dn[i]) / n
    return 100.0 if ad == 0 else 100 - 100 / (1 + au / ad)
def pctrank(vals):
    """rango percentil 0..1 (None queda en 0.5, neutro)"""
    ok = sorted(v for v in vals if v is not None and not math.isnan(v))
    out = []
    for v in vals:
        if v is None or (isinstance(v, float) and math.isnan(v)) or not ok:
            out.append(0.5); continue
        lo = sum(1 for x in ok if x < v); eq = sum(1 for x in ok if x == v)
        out.append((lo + 0.5 * eq) / len(ok))
    return out
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))

# ───────────────────────── fase 1: precio ─────────────────────────
def tech(rows, spy):
    c = [r["c"] for r in rows]; v = [r.get("v") or 0 for r in rows]
    if len(c) < 200: return None
    p = c[-1]
    dv20 = mean([c[i] * v[i] for i in range(-20, 0)])
    if p < 5 or dv20 < 15e6: return None  # liquidez mínima
    r = lambda n: p / c[-n - 1] - 1
    sma = lambda n: mean(c[-n:])
    s50, s200 = sma(50), sma(200)
    hi, lo = max(c[-252:]), min(c[-252:])
    rr = rets(c)
    vol63 = sd(rr[-63:]) * math.sqrt(252)
    upv = sum(v[i] for i in range(-50, 0) if c[i] > c[i - 1]); dnv = sum(v[i] for i in range(-50, 0) if c[i] < c[i - 1])
    rng20 = (max(c[-20:]) - min(c[-20:])) / p
    m = dict(price=p, r21=r(21), r63=r(63), r126=r(126), r252=r(min(251, len(c) - 1)),
             rs63=r(63) - spy["r63"], rs126=r(126) - spy["r126"],
             sma50=s50, sma200=s200, ext50=p / s50 - 1, dist52=p / hi - 1, off_low=p / lo - 1,
             vol63=vol63, updown=(upv / dnv if dnv else 3.0), volx=mean(v[-20:]) / (mean(v[-100:]) or 1),
             rng20=rng20, rsi=rsi(c), dv20=dv20, high52=hi, low52=lo)
    return m

def tech_score(ms):
    keys = ["rs63", "rs126", "updown", "volx"]
    rk = {k: pctrank([m[k] for m in ms]) for k in keys}
    rk["tight"] = pctrank([-m["rng20"] / (m["vol63"] or 1) for m in ms])  # base apretada para su volatilidad
    out = []
    for i, m in enumerate(ms):
        trend = (0.5 if m["price"] > m["sma50"] else 0) + (0.3 if m["sma50"] > m["sma200"] else 0) + (0.2 if m["price"] > m["sma200"] else 0)
        near = clamp(1 - abs(m["dist52"] + 0.05) / 0.25)  # mejor entre -15% y 0% del máximo: cerca de romper, no colgado
        s = (0.24 * rk["rs63"][i] + 0.14 * rk["rs126"][i] + 0.16 * rk["updown"][i] + 0.06 * rk["volx"][i]
             + 0.18 * trend + 0.12 * near + 0.10 * rk["tight"][i])
        # castigos: perseguir algo estirado no es oportunidad de varios trimestres
        if m["rsi"] > 75: s -= 0.10
        if m["ext50"] > 0.20: s -= 0.12
        if m["r21"] > 0.35: s -= 0.12
        if m["vol63"] > 0.85: s -= 0.10
        out.append(s)
    return out

# ───────────────────────── fase 2: empresa ─────────────────────────
def fund(raw):
    g = lambda k: parse_num(raw.get(k))
    ps, psf, pe, pef = g("ps"), g("psForward"), g("pe"), g("peForward")
    f = dict(
        revGrowthFwd=(ps / psf - 1) * 100 if ps and psf and ps > 0 and psf > 0 else None,  # crecimiento de ventas implícito del próximo año
        epsGrowthFwd=(pe / pef - 1) * 100 if pe and pef and pe > 0 and pef > 0 else None,
        revenue3y=g("revenue3y"), eps3y=g("eps3y"),
        grossMargin=g("grossMargin"), opMargin=g("operatingMargin"), fcfMargin=g("fcfMargin"), roic=g("roic"),
        peg=g("pegRatio"), peForward=pef, psForward=psf, evEbitda=g("evEbitda"), fcfYield=g("fcfYield"),
        shortFloat=g("shortFloat"), shortChange=None, dilution=g("sharesgrowthyoy"), debtEbitda=g("debtEbitda"),
        zScore=g("zScore"), fScore=g("fScore"), beta=g("beta"), marketCap=g("marketcap"),
        insiders=g("sharesInsiders"), earningsDate=raw.get("earningsdate"))
    si, sp = g("shortInterest"), g("shortPriorMonth")
    if si and sp: f["shortChange"] = (si / sp - 1) * 100
    return f

def next_earnings(s, today):
    try: d = dt.datetime.strptime(s, "%b %d, %Y").date()
    except Exception: return None, None
    while d < today: d += dt.timedelta(days=91)  # si ya pasó, el próximo cae ~un trimestre después
    return d.isoformat(), (d - today).days

def fund_score(fs):
    def rk(k, inv=False):
        return pctrank([(None if f[k] is None else (-f[k] if inv else f[k])) for f in fs])
    growth = [mean(x) for x in zip(rk("revGrowthFwd"), rk("epsGrowthFwd"), rk("revenue3y"), rk("eps3y"))]
    quality = [mean(x) for x in zip(rk("grossMargin"), rk("fcfMargin"), rk("roic"), rk("fScore"))]
    pegv = [(f["peg"] if f["peg"] and f["peg"] > 0 else None) for f in fs]
    value = [mean(x) for x in zip(pctrank([None if v is None else -v for v in pegv]), rk("evEbitda", inv=True), rk("fcfYield"))]
    out = []
    for i, f in enumerate(fs):
        s = 0.45 * growth[i] + 0.30 * quality[i] + 0.25 * value[i]
        if f["zScore"] is not None and f["zScore"] < 1.8: s -= 0.12   # zona de estrés financiero
        if f["dilution"] is not None and f["dilution"] > 5: s -= 0.08  # emite acciones
        if f["debtEbitda"] is not None and f["debtEbitda"] > 4: s -= 0.06
        if f["shortFloat"] is not None and 5 <= f["shortFloat"] <= 20 and (f["shortChange"] or 0) < 0: s += 0.04  # cortos cerrando
        out.append(s)
    return out

# ───────────────────────── cartera ─────────────────────────
def portfolio(holdings):
    pos = {}
    for h in holdings:
        d = h.get("data", h)
        tk = (d.get("ticker") or "").upper(); q = d.get("qty")
        try: q = float(q)
        except (TypeError, ValueError): continue
        if tk and q > 0: pos[tk] = pos.get(tk, 0) + q
    hist = {}
    with cf.ThreadPoolExecutor(6) as ex:
        for tk, rows in zip(pos, ex.map(history, pos)):
            if rows and len(rows) >= 130: hist[tk] = rows
    if not hist: return set(pos), None, {}
    dates = sorted(set.intersection(*[set(r["t"] for r in rows) for rows in hist.values()]))[-127:]
    w = {tk: pos[tk] * hist[tk][-1]["c"] for tk in hist}; tot = sum(w.values())
    px = {tk: {r["t"]: r["c"] for r in hist[tk]} for tk in hist}
    pr = []
    for i in range(1, len(dates)):
        pr.append(sum(w[tk] / tot * (px[tk][dates[i]] / px[tk][dates[i - 1]] - 1) for tk in hist))
    return set(pos), dict(dates=dates, rets=pr), {tk: w[tk] / tot for tk in hist}

# ───────────────────────── señales en palabras ─────────────────────────
def pct(x, d=0): return ("+" if x >= 0 else "−") + f"{abs(x) * 100:.{d}f}%"
def signals(m, f, fit_corr, earn):
    s, r = [], []
    s.append(f"Fuerza relativa: {pct(m['r63'])} en 3 meses contra {pct(m['r63'] - m['rs63'])} del S&P 500.")
    if m["price"] > m["sma50"] > m["sma200"]: s.append("Tendencia alcista ordenada: precio sobre la media de 50 días y esta sobre la de 200.")
    if -0.15 <= m["dist52"] <= 0: s.append(f"A {abs(m['dist52']) * 100:.0f}% de su máximo de 52 semanas: cerca de romper, sin estar estirada.")
    if m["updown"] > 1.3: s.append(f"Acumulación: en 50 días el volumen en días al alza es {m['updown']:.1f} veces el de días a la baja.")
    if f.get("revGrowthFwd") is not None: s.append(f"Ventas: la valoración actual vs. la proyectada implica {f['revGrowthFwd']:.0f}% de crecimiento el próximo año (estimación).")
    if f.get("fcfMargin") is not None and f["fcfMargin"] > 15: s.append(f"Genera caja: margen de flujo libre de {f['fcfMargin']:.0f}%.")
    if f.get("peg") and 0 < f["peg"] < 1.2: s.append(f"Precio razonable para su crecimiento (PEG {f['peg']:.2f}).")
    if fit_corr is not None and not math.isnan(fit_corr) and fit_corr < 0.5: s.append(f"Diversifica: correlación de {fit_corr:.2f} con tu cartera en 6 meses.")
    if earn and earn[1] is not None and earn[1] <= 100: s.append(f"Catalizador: próximos resultados cerca del {earn[0]} (en {earn[1]} días).")
    if m["rng20"] < 0.03 and m["vol63"] > 0.15: r.append(f"Rango de 20 días muy estrecho ({m['rng20'] * 100:.1f}%): revisa si hay una oferta de compra; si la hay, no queda upside.")
    if m["rsi"] > 70: r.append(f"RSI {m['rsi']:.0f}: viene caliente, podría consolidar antes de seguir.")
    if m["vol63"] > 0.6: r.append(f"Volátil: {m['vol63'] * 100:.0f}% anualizado; los vaivenes de 10% son normales.")
    if f.get("zScore") is not None and f["zScore"] < 1.8: r.append(f"Balance exigido (Altman Z {f['zScore']:.1f}).")
    if f.get("dilution") is not None and f["dilution"] > 5: r.append(f"Dilución: las acciones en circulación crecieron {f['dilution']:.0f}% en un año.")
    if f.get("peForward") and f["peForward"] > 45: r.append(f"Valoración exigente: {f['peForward']:.0f} veces las utilidades esperadas.")
    if f.get("shortFloat") and f["shortFloat"] > 15: r.append(f"{f['shortFloat']:.0f}% del float está en corto: hay quienes apuestan contra ella.")
    if fit_corr is not None and not math.isnan(fit_corr) and fit_corr > 0.75: r.append(f"Se mueve casi igual que tu cartera (correlación {fit_corr:.2f}): suma exposición, no diversifica.")
    return s, r

# ───────────────────────── principal ─────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--holdings"); ap.add_argument("--exclude", default=""); ap.add_argument("--previous", default="")
    ap.add_argument("--top", type=int, default=6); ap.add_argument("--stage2", type=int, default=40)
    ap.add_argument("--out", default="candidatos.json"); ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    t0 = time.time(); today = dt.date.today()

    holdings = json.load(open(a.holdings)) if a.holdings else []
    held, port, weights = portfolio(holdings)
    excl = held | {x.strip().upper() for x in a.exclude.split(",") if x.strip()}
    prev = {x.strip().upper() for x in a.previous.split(",") if x.strip()} - excl

    uni = universe()
    tks = [t for t in uni if t not in excl] + sorted(t for t in prev if t not in uni)
    if a.limit: tks = tks[:a.limit]
    spy_rows = history("SPY", etf=True)
    if not spy_rows: sys.exit("sin historial de SPY")
    sc = [r["c"] for r in spy_rows]
    voo = history("VOO", etf=True)
    spy = dict(r63=sc[-1] / sc[-64] - 1, r126=sc[-1] / sc[-127] - 1, last=spy_rows[-1]["t"])

    hist, ms = {}, []
    with cf.ThreadPoolExecutor(8) as ex:
        for tk, rows in zip(tks, ex.map(history, tks)):
            if not rows: continue
            m = tech(rows, spy)
            if m: m["ticker"] = tk; ms.append(m); hist[tk] = rows
    if not ms: sys.exit("ningún ticker con datos")
    for m, s in zip(ms, tech_score(ms)): m["tech"] = s
    ms.sort(key=lambda m: m["tech"], reverse=True)
    short = ms[:a.stage2]

    with cf.ThreadPoolExecutor(6) as ex:
        raws = list(ex.map(lambda m: safe_stats(m["ticker"]), short))
    fs = [fund(r) for r in raws]
    for m, f, s in zip(short, fs, fund_score(fs)): m["fund"] = s; m["f"] = f

    for m in short:
        rr = rets([r["c"] for r in hist[m["ticker"]]])[-126:]
        if port:
            pm = {d: x for d, x in zip(port["dates"][1:], port["rets"])}
            ds = [r["t"] for r in hist[m["ticker"]]][-127:]
            a1 = []; b1 = []
            for i in range(1, len(ds)):
                if ds[i] in pm:
                    a1.append(hist[m["ticker"]][-127 + i]["c"] / hist[m["ticker"]][-128 + i]["c"] - 1); b1.append(pm[ds[i]])
            m["corr"] = corr(a1, b1) if len(a1) > 60 else None
        else:
            m["corr"] = None
        m["fit"] = 0.5 if m["corr"] is None or math.isnan(m["corr"]) else clamp((0.95 - m["corr"]) / 0.95)

    tr = pctrank([m["tech"] for m in short]); fr = pctrank([m["fund"] for m in short])
    for i, m in enumerate(short):
        m["total"] = 0.45 * tr[i] + 0.35 * fr[i] + 0.20 * m["fit"]
        m["techPct"], m["fundPct"] = tr[i], fr[i]
    short.sort(key=lambda m: m["total"], reverse=True)

    def card(m):
        f = m["f"]; earn = next_earnings(f.get("earningsDate") or "", today)
        sg, rk = signals(m, f, m["corr"], earn)
        ov = overview(m["ticker"])
        inval = max(m["sma50"] * 0.97, m["price"] * 0.85)
        return dict(
            ticker=m["ticker"], name=uni.get(m["ticker"]), sector=ov.get("sector"), industry=ov.get("industry"),
            price=round(m["price"], 2), lastDate=hist[m["ticker"]][-1]["t"],
            score=dict(total=round(m["total"], 3), tech=round(m["techPct"], 3), fund=round(m["fundPct"], 3), fit=round(m["fit"], 3)),
            tech={k: round(m[k], 4) for k in ("r21", "r63", "r126", "r252", "rs63", "rs126", "ext50", "dist52", "vol63", "updown", "volx", "rsi", "sma50", "sma200", "high52", "low52")},
            fundamentals={k: (round(v, 3) if isinstance(v, float) else v) for k, v in f.items()},
            corrPortfolio=None if m["corr"] is None or math.isnan(m["corr"]) else round(m["corr"], 3),
            nextEarnings=earn[0], daysToEarnings=earn[1],
            invalidation=round(inval, 2), signals=sg, risks=rk,
            closes=[round(r["c"], 2) for r in hist[m["ticker"]][-126:]])
    fresh = [m for m in short if m["ticker"] not in prev][:a.top]
    out = [card(m) for m in fresh]
    bar = fresh[min(2, len(fresh) - 1)]["total"] if fresh else 1.0  # "muy buena": a la altura del 3.er candidato nuevo
    still = [card(m) for m in short if m["ticker"] in prev and m["total"] >= bar][:3]
    res = dict(version=VERSION, generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
               dataAsof=spy["last"], universe=len(uni), scanned=len(tks), passedLiquidity=len(ms), stage2=len(short),
               spy=dict(r63=round(spy["r63"], 4), r126=round(spy["r126"], 4)),
               bench=dict(ticker="VOO", close=voo[-1]["c"], date=voo[-1]["t"]) if voo else None,
               excluded=sorted(excl), previous=sorted(prev), portfolioWeights={k: round(v, 4) for k, v in weights.items()},
               seconds=round(time.time() - t0, 1), candidates=out, stillStrong=still)
    json.dump(res, open(a.out, "w"), ensure_ascii=False, indent=1)
    for c in out:
        print(f"{c['ticker']:6} {c['score']['total']:.3f}  tec {c['score']['tech']:.2f} emp {c['score']['fund']:.2f} enc {c['score']['fit']:.2f}  {c['name']}")
    for c in still:
        print(f"  (ya destacado, sigue fuerte) {c['ticker']} {c['score']['total']:.3f}")
    print(f"{len(uni)} en el universo, {len(ms)} líquidos, {round(time.time() - t0)} s", file=sys.stderr)

if __name__ == "__main__":
    main()
