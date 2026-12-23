#!/usr/bin/env python3
"""Arma vivo/bolsa.json: el directorio de acciones y ETF de EE. UU. que usa el buscador.

Solo nombres y tickers. Los precios de estas listas llegan atrasados varios días, así que no se usan.
Fuentes públicas: rreichel3/US-Stock-Symbols (lista del Nasdaq) y JerBouma/FinanceDatabase (ETF, licencia MIT).
La corre cada semana .github/workflows/bolsa.yml. A mano:  python3 -I scripts/bolsa.py
"""
import bz2, csv, io, json, pathlib, re, urllib.request
from datetime import date
from concurrent.futures import ThreadPoolExecutor
RAW = "https://raw.githubusercontent.com/"
L = RAW + "rreichel3/US-Stock-Symbols/main/{0}/{0}_full_tickers.json"
def baja(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "mesa-bolsa/1.0"}), timeout=40) as r: return r.read()
with ThreadPoolExecutor(4) as ex:
    nas, nys, ame, etf = ex.map(baja, [L.format(x) for x in ("nasdaq", "nyse", "amex")] + [RAW + "JerBouma/FinanceDatabase/main/compression/etfs.bz2"])

ALIAS = {"GOOGL": "google youtube android", "GOOG": "google youtube android", "META": "facebook instagram whatsapp", "SNAP": "snapchat",
         "BRK.B": "warren buffett", "BRK.A": "warren buffett", "VOO": "sp500", "SPY": "sp500", "IVV": "sp500", "SPLG": "sp500", "GLD": "oro", "IAU": "oro", "SLV": "plata",
         "IBIT": "bitcoin", "ECH": "chile"}
# solo para el orden: los ETF más conocidos primero
ETF1 = "VOO IVV SPY VTI QQQ VEA VUG IEFA VTV BND AGG GLD IWF VGT IEMG VWO VXUS IJH IBIT SCHD SPLG VIG IJR ITOT RSP VO QQQM XLK IWM BIL VNQ JEPI JEPQ SCHG DIA XLF XLE XLV SMH SOXX ARKK ECH TQQQ SLV TLT VT".split()
FUERA = re.compile(r"\b(warrants?|rights?|units?|preferred|notes? due|debentures?|subordinated|depositary shares? each|each representing a?.*interest|when.issued)\b", re.I)
COLA = re.compile(r"\s*(-\s*)?((new\s+)?(common|ordinary|capital) (stock|shares?)|common units?.*|american depositary (shares?|receipts?).*|\(?(each )?representing.*|\(DE\)|\(The\)|ADS|ADR)(\s*\(.*\))?\s*$", re.I)

def limpia(n):
    n = " ".join(n.replace("|", " ").split()); m = None
    while m != n: m, n = n, COLA.sub("", n).strip(" ,-") or n
    return n[:70]

acc, vistos = [], set()
for r in json.loads(nas) + json.loads(nys) + json.loads(ame):
    tk = r["symbol"].strip().replace("/", ".")
    if not re.fullmatch(r"[A-Z]{1,5}(\.[A-C])?", tk) or tk in vistos or FUERA.search(r["name"]): continue
    vistos.add(tk); acc.append((-float(r["marketCap"] or 0), tk, limpia(r["name"])))
acc.sort()
ets = []
for r in csv.DictReader(io.StringIO(bz2.decompress(etf).decode())):
    tk = r["symbol"].strip()
    if r["exchange"] not in ("PCX", "NGM", "NMS", "BTS", "NCM", "ASE", "NYQ") or r["currency"] != "USD" or r["delisted"] == "True": continue
    if not re.fullmatch(r"[A-Z]{1,5}", tk) or tk in vistos or not r["name"]: continue
    vistos.add(tk); ets.append((ETF1.index(tk) if tk in ETF1 else 999, tk, " ".join(r["name"].replace("|", " ").split())[:80]))
ets.sort()
assert len(acc) > 4000 and len(ets) > 3000, (len(acc), len(ets))
def lin(x): return "\n".join("|".join([t, n] + ([ALIAS[t]] if t in ALIAS else [])) for _, t, n in x)
p = pathlib.Path(__file__).resolve().parent.parent / "vivo/bolsa.json"
nuevo = {"fecha": date.today().isoformat(), "acciones": lin(acc), "etf": lin(ets)}
viejo = json.loads(p.read_text()) if p.exists() else None
if viejo:
    # si una fuente llega a medias, se queda la lista que ya funciona
    for k in ("acciones", "etf"):
        a, b = viejo[k].count("\n") + 1, nuevo[k].count("\n") + 1
        assert b > a * .9, f"{k}: bajó de {a} a {b}; no reemplazo la lista"
    tks = lambda d: {l.split("|")[0] for k in ("acciones", "etf") for l in d[k].split("\n")}
    print("nuevas:", " ".join(sorted(tks(nuevo) - tks(viejo))[:60]) or "ninguna", "| salen:", len(tks(viejo) - tks(nuevo)))
if viejo and all(viejo[k] == nuevo[k] for k in ("acciones", "etf")): print("sin cambios")
else: p.write_text(json.dumps(nuevo, ensure_ascii=False, separators=(",", ":")))
print(len(acc), "acciones,", len(ets), "ETF,", p.stat().st_size // 1024, "KB")
