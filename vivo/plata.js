/* Tu plata: todo lo que tienes, en capas de mar. Disponible (cuenta vista), ahorro (cuentas que rinden) e invertido (acciones, ETF y la
   caja en trii). Cada capa mide lo que pesa; al tocarla se abre su detalle. También guarda una foto diaria del total en la colección
   "historia": es lo único que la app escribe sola, una o dos veces al día. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO, host=document.getElementById("capas"); if(!A||!V||!host) return;
var S=A.S, el=A.el, D=document, luego=false, capa=V.lee("capa")||"inv", ANT={};
var seg=D.getElementById("capasT"), mar=el("div",{class:"cmar",role:"group","aria-label":"Tus capas"}), nota=el("p",{class:"cnota"}), paneles={dis:D.getElementById("pDis"),aho:D.getElementById("pAho"),inv:D.getElementById("pInv")};
host.appendChild(mar); host.appendChild(nota);
/* lo que falta del plan de compras con fechas: eso pasará de disponible a invertido */
function resta(){ var p=S.settings.filter(function(x){ return x&&x.__id==="compras"; })[0], r={m:0,f:"",n:0,s:[]}; if(!p||p.frec!=="fechas") return r;
  (p.cuotas||[]).forEach(function(c){ if(!c.f||!(A.num(c.m)>0)||(p.hist||[]).some(function(h){ return h.p===c.f; })) return; r.m+=A.num(c.m); r.n++; if(c.f>r.f) r.f=c.f; });
  try{ r.s=((p.guia?A.latestGuide().profiles[0].monthly.split:p.split)||[]).map(function(x){ return {t:String(x.ticker||x.t||"").toUpperCase(),p:A.num(x.pct!=null?x.pct:x.p)}; }).filter(function(x){ return x.t&&x.p>0; }); }catch(e){} return r; }
/* las tres partes; la caja en trii ya es para invertir */
function partes(){ var t=A.totals(), tr=0; S.accounts.forEach(function(a){ if(a.source==="trii"){ var b=A.acctClp(a); if(isFinite(b)) tr+=b; } }); return {t:t.all,dis:t.dis,aho:t.aho-tr,inv:t.eq+tr,hayDis:t.hayDis}; }
function fecha(s){ var p=s.split("-"); return new Date(+p[0],p[1]-1,+p[2],12).toLocaleDateString("es-CL",{day:"numeric",month:"long"}); }
var OLA='<svg viewBox="0 0 480 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14V7c20-9 40-9 60 0s40 9 60 0 40-9 60 0 40 9 60 0 40-9 60 0 40 9 60 0 40-9 60 0 40 9 60 0v7z"/></svg>';
function pinta(){
  var p=partes(), r=resta(); if(!(p.t>0)){ host.hidden=true; paneles.inv.hidden=false; return; } host.hidden=false;
  if(!r.m) luego=false; A.clear(seg); seg.hidden=!r.m||!p.hayDis;
  if(!seg.hidden) [["Hoy",false],[fecha(r.f).replace(/^./,function(c){ return c.toUpperCase(); }),true]].forEach(function(o){ var b=el("button",{type:"button",class:"nz","aria-pressed":luego===o[1]?"true":"false",text:o[0]}); b.onclick=function(){ if(luego===o[1]) return; luego=o[1]; A.pick(); pinta(); }; seg.appendChild(b); });
  var pasa=luego?Math.min(r.m,Math.max(0,p.dis)):0, L=[["dis","Disponible",p.dis-pasa],["aho","Ahorro",p.aho],["inv","Invertido",p.inv+pasa]].filter(function(x){ return x[0]==="inv"?true:x[0]==="dis"?p.hayDis:x[2]>0; });
  if(!L.some(function(x){ return x[0]===capa; })) capa="inv";
  var W=mar.clientWidth||330, T=W>520?250:300, mn=72, sum=L.reduce(function(a,x){ return a+Math.max(0,x[2]); },0)||1, h=L.map(function(x){ return Math.max(mn,T*Math.max(0,x[2])/sum); }), ex=h.reduce(function(a,b){ return a+b; },0)-T, g=h.indexOf(Math.max.apply(null,h)); h[g]-=ex;
  var vistos={}; L.forEach(function(x,i){ var n=ANT[x[0]], nuevo=!n; if(nuevo){ n=ANT[x[0]]=el("button",{type:"button",class:"cp cp-"+x[0]+" nz"},[el("i",{"aria-hidden":"true"}),el("span",{},[el("b"),el("small")]),el("em")]); n.firstChild.innerHTML=OLA+OLA; n.onclick=function(){ if(capa===x[0]) return; capa=x[0]; V.guarda("capa",capa); A.pick(); pinta(); }; }
    if(n.parentNode!==mar||mar.children[i]!==n) mar.insertBefore(n,mar.children[i]||null); vistos[x[0]]=1; n.style.height=h[i].toFixed(1)+"px"; n.setAttribute("aria-pressed",capa===x[0]?"true":"false");
    n.children[1].firstChild.textContent=x[1]; n.children[1].lastChild.textContent=Math.round(x[2]/p.t*100)+"%"; n.lastChild.textContent=A.clp(x[2]); n.setAttribute("aria-label",x[1]+": "+A.clp(x[2])+", "+Math.round(x[2]/p.t*100)+"% de tu plata"); });
  Object.keys(ANT).forEach(function(k){ if(!vistos[k]&&ANT[k].parentNode) ANT[k].remove(); });
  nota.hidden=!luego; if(luego) nota.textContent="Cuando completes "+(r.n===1?"la parte que falta":"las "+r.n+" partes que faltan")+", "+A.clp(pasa)+" pasan de disponible a invertido y tu total no cambia. No supone que la bolsa suba ni baje, ni cuenta tus gastos."+(r.m>p.dis?" Hoy te faltarían "+A.clp(r.m-p.dis)+" para completarlo.":"");
  Object.keys(paneles).forEach(function(k){ paneles[k].hidden=k!==capa; });
  if(capa==="dis") panelDis(p);
}
function panelDis(p){ var n=paneles.dis, bk=S.settings.filter(function(x){ return x&&x.__id==="bank"; })[0]; if(n.contains(D.activeElement)&&D.activeElement.tagName==="INPUT") return; A.clear(n); if(!bk) return; n.appendChild(A.gxBank(bk));
  var l=S.gastos.filter(function(g){ return g.parsed&&g.source===(bk.source||"Banco de Chile"); }).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }).slice(0,3);
  l.forEach(function(g){ var en=g.kind==="ingreso"||g.flow==="in"; n.appendChild(el("div",{class:"cmv"},[el("span",{text:A.gxName(g)}),el("small",{text:A.dstr(g.date)}),el("b",{class:en?"up":"",text:(en?"+":"−")+A.clp(A.num(g.amount))})])); });
  var b=el("button",{type:"button",class:"hmore nz","data-go":"gastos",text:"Ver tus gastos"}); n.appendChild(b); }

/* ── la foto de cada día ── */
var escribe=false;
function foto(){ if(escribe||!S.db||!A.closed()||D.hidden) return; var red=window.mesaRed&&mesaRed.estado(); if(!red||!red.viva||Date.now()-red.t>6e5) return; var t=A.totals(), fx=A.fxRate(); if(!t.eqKnown||!isFinite(fx)||!(t.all>0)) return;
  if(S.holdings.some(function(h){ return !isFinite(A.holdValue(h).vClp); })) return; /* con un precio faltante el total saldría corto */
  var d=new Date(), id=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2), y=S.historia.filter(function(x){ return x.__id===id; })[0], p=partes();
  if(y){ var h=new Date(y.at||0); if(!(d.getHours()>=18&&h.getHours()<18)) return; }
  escribe=true; S.db.collection("historia").doc(id).set({t:Math.round(p.t),i:Math.round(p.inv),a:Math.round(p.aho),d:Math.round(p.dis),fx:fx,at:d.toISOString(),o:"app"}).catch(function(){}).then(function(){ setTimeout(function(){ escribe=false; },60000); }); }
window.PLATA={partes:partes,resta:resta,ver:function(k){ capa=k; pinta(); D.getElementById("s-distro").scrollIntoView({block:"start",behavior:window.MOTION&&MOTION.on?"smooth":"auto"}); }};
var antes=window.LABR; window.LABR=function(){ antes(); pinta(); foto(); }; var abre=window.LABO; window.LABO=function(){ abre(); setTimeout(foto,5000); };
if(window.ResizeObserver) new ResizeObserver(function(){ var w=mar.clientWidth; if(w&&w!==mar._w){ mar._w=w; pinta(); } }).observe(mar);
pinta();
})();
