#!/usr/bin/env python3
"""Arma prueba.html (versión de prueba) a partir de index.html.

La versión de prueba es la app real más una capa (prueba/lab.css y prueba/lab.js). Aquí solo se le
abren unas ventanas al código de la app para que la capa lea los datos. No edites prueba.html a mano:
cambia index.html o la capa y vuelve a correr  python3 scripts/prueba.py
"""
import pathlib, re, hashlib
root = pathlib.Path(__file__).resolve().parent.parent
s = (root / "index.html").read_text()

def cambia(viejo, nuevo):
    global s
    assert s.count(viejo) == 1, (s.count(viejo), viejo[:70])
    s = s.replace(viejo, nuevo)

def v(f):  # cambia la dirección cuando cambia el archivo
    return f"prueba/{f}?{hashlib.md5((root / 'prueba' / f).read_bytes()).hexdigest()[:8]}"

cambia("<title>Dashboard</title>", "<title>Dashboard · prueba</title>\n<meta name=\"robots\" content=\"noindex\">")
cambia('document.documentElement.classList.add("pager");', 'document.documentElement.classList.add("pager","lab");')
cambia("</head>", f'<link rel="stylesheet" href="{v("lab.css")}">\n</head>')
# lectura de datos y utilidades de la app
cambia("function scheduleRender(){", """window.LAB={S:S,totals:totals,holdValue:holdValue,fxRate:fxRate,closesOf:closesOf,annualVol:annualVol,dailyVol:dailyVol,chat:function(t){ chatOpen(t); },num:num,
  clp:clp,usd:usd,pct:pct,coin:coin,el:el,clear:clear,dstr:dstr,acctClp:acctClp,clpToday:clpToday,isUf:isUf,dailyEarn:dailyEarn,
  logoColor:logoColor,vivid:vivid,latestGuide:latestGuide,G_ROLE:G_ROLE_(),show:function(v){ show(v); },
  sel:function(tk){ SEL.tk=tk; renderAll(); },pick:function(){ sfxPick(); },tick:function(){ sfxTick(); },open:function(){ sfxOpen(); },
  closed:function(){ return LOAD.closed; }};
function G_ROLE_(){ return function(k){ return G_ROLE[k]; }; }
function scheduleRender(){""")
s = re.sub(r"(function renderAll\(\)\{.*?invFill\(\);) \}", r"\1 if(window.LABR) LABR(); }", s, count=1)
assert "window.LABR" in s
cambia("  if(SND.on){ fanfare(); startMusic(12000); }\n}", "  if(SND.on){ fanfare(); startMusic(12000); }\n  if(window.LABO) LABO();\n}")
s = re.sub(r'var APPV = "(v\d+)";', r'var APPV = "\1 · prueba";', s)
cambia("<script>\n/* app instalable:", f'<script src="{v("lab.js")}"></script>\n<script>\n/* app instalable:')
(root / "prueba.html").write_text(s)
print("prueba.html lista")
