/* Watchlist: agregar y sacar tickers. Es una lista aparte, solo del usuario: no depende de Racional, de trii ni de la guía,
   y ninguna tarea la escribe. Un documento por ticker en watchlist/<TICKER>. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V||!V.bolsa) return;
var S=A.S, el=A.el, D=document, TOPE=40, PAN=null, pend={}, borrado={}, tp=0;
function up(t){ return String(t||"").trim().toUpperCase(); }
function docs(tk){ return S.watch.filter(function(w){ return up(w.ticker||w.__id)===tk; }); }
function sigue(tk){ return pend[tk]!==undefined?pend[tk]:docs(tk).length>0; }
function cuantos(){ var m={}; S.watch.forEach(function(w){ m[up(w.ticker||w.__id)]=1; }); Object.keys(pend).forEach(function(k){ if(pend[k]) m[k]=1; else delete m[k]; }); return Object.keys(m).length; }
function limpio(w){ var c={}; for(var k in w) if(k!=="__id"&&k!=="id") c[k]=w[k]; return c; }
function falla(tk){ delete pend[tk]; A.toast("No se pudo guardar "+tk+". Intenta de nuevo."); pinta(); }
/* recién agregado no tiene precio guardado: se pide una vez, juntando los que se agreguen seguidos */
function precios(n){ clearTimeout(tp); tp=setTimeout(function(){ Promise.resolve(A.precios(true)).then(function(j){ if(!j&&n<2) precios(n+1); }); },n?4000:1400); }
function pon(tk,nombre){ tk=up(tk); if(sigue(tk)) return Promise.resolve(false);
  if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return Promise.resolve(false); }
  if(cuantos()>=TOPE){ A.toast("La watchlist llega hasta "+TOPE+" tickers. Saca alguno primero."); return Promise.resolve(false); }
  var v=borrado[tk], c=v?limpio(v):{ticker:tk,name:nombre||(S.quotes[tk]||{}).name||tk,currency:"USD",source:"app",addedAt:new Date().toISOString()}; pend[tk]=true; pinta();
  return S.db.collection("watchlist").doc(v&&v.__id||tk).set(c).then(function(){ delete borrado[tk]; if(!S.quotes[tk]) precios(0); return true; }).catch(function(){ falla(tk); return false; }); }
function saca(tk){ tk=up(tk); var d=docs(tk); if(!sigue(tk)) return Promise.resolve(false); if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return Promise.resolve(false); }
  if(d[0]) borrado[tk]=d[0]; pend[tk]=false; pinta();
  return Promise.all((d.length?d.map(function(w){ return w.__id||tk; }):[tk]).map(function(id){ return S.db.collection("watchlist").doc(id).delete(); })).then(function(){ return true; }).catch(function(){ falla(tk); return false; }); }
/* desde la ficha o el menú de un ticker: un toque y se puede deshacer */
function cambia(tk,nombre){ var esta=sigue(up(tk)); A.pick(); return (esta?saca(tk):pon(tk,nombre)).then(function(ok){ if(ok) A.toast(esta?tk+" salió de tu watchlist.":tk+" quedó en tu watchlist.","Deshacer",function(){ (esta?pon(tk,nombre):saca(tk)); }); return ok; }); }

function abre(){ if(PAN||V.ocupado()) return; A.open(); V.modo("busca");
  var inp=el("input",{type:"search","aria-label":"Buscar un ticker o empresa",placeholder:"Agrega un ticker o empresa",autocomplete:"off",autocapitalize:"off",spellcheck:"false",enterkeyhint:"search"}), x=el("button",{class:"bx nz",type:"button",text:"Listo"}), out=el("div",{class:"bres"});
  var n=el("div",{class:"busca",role:"dialog","aria-modal":"true","aria-label":"Editar watchlist"},[el("div",{class:"btop"},[el("div",{class:"bcab"},[V.svg(["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z","M16 16l4.500 4.500"]),inp,x])]),out]);
  PAN={n:n,inp:inp,out:out,tope:12,foco:D.activeElement,lista:S.watch.map(function(w){ return {tk:up(w.ticker||w.__id),n:w.name||""}; }).sort(function(a,b){ return a.tk<b.tk?-1:1; }),bol:null,falla:false};
  x.onclick=cierra; inp.oninput=function(){ PAN.tope=12; n.scrollTop=0; pinta(); };
  inp.addEventListener("keydown",function(e){ if(e.key==="Enter"){ var b=inp.value.trim()&&out.querySelector(".sgfila"); if(b) b.click(); else inp.blur(); } });
  D.body.appendChild(n); pinta(); V.bolsa().then(function(o){ if(PAN){ PAN.bol=o; PAN.falla=!o; pinta(); } }); void n.offsetWidth; n.classList.add("on"); if(V.fino) inp.focus({preventScroll:true}); }
function cierra(){ var p=PAN; if(!p) return; PAN=null; V.modo(""); p.n.classList.remove("on"); if(D.activeElement) D.activeElement.blur(); if(p.foco&&p.foco.focus&&p.foco.isConnected) p.foco.focus({preventScroll:true}); setTimeout(function(){ p.n.remove(); },320); V.toca(900); }
function halla(q){ q=q.replace(/^([a-z]{2,4})[-\/]([a-z])$/,"$1.$2"); var ps=q.split(/\s+/), r=[]; (PAN.bol||PAN.lista.map(function(o,i){ return {tk:o.tk,n:o.n,t:"",i:i,z:V.plano(o.tk+" "+o.n),zn:V.plano(o.n)}; })).forEach(function(o){ if(!ps.every(function(p){ return o.z.indexOf(p)>=0; })) return;
    var t=o.tk.toLowerCase(), pal=" "+o.z; r.push({o:o,s:t===q?0:t.indexOf(q)===0||o.zn.indexOf(q)===0?2:ps.every(function(p){ return pal.indexOf(" "+p)>=0; })?3:5}); });
  return r.sort(function(a,b){ return a.s-b.s||a.o.i-b.o.i; }).map(function(z){ return z.o; }); }
function fila(o){ var q=S.quotes[o.tk]||{}, px=A.num(q.price), ch=A.num(q.changePct), si=sigue(o.tk), tuya=S.holdings.some(function(h){ return up(h.ticker)===o.tk; });
  var b=el("button",{class:"bit sgfila nz",type:"button","data-tk":o.tk,"aria-pressed":si?"true":"false","aria-label":o.tk+", "+(si?"en tu watchlist. Tocar para sacar":"tocar para agregar")},[A.coin(o.tk,null,38),el("span",{class:"bn"},[el("b",{},[D.createTextNode(o.tk),tuya?el("em",{text:"Ya la tienes"}):o.t?el("em",{text:o.t}):D.createTextNode("")]),el("small",{text:q.name||o.n})]),
    el("span",{class:"bv"},[el("b",{text:px>0?A.usd(px):""}),px>0&&isFinite(ch)?el("small",{class:ch>=0?"up":"dn",text:V.mpct(ch)}):el("small")]),el("i",{class:"sgm","aria-hidden":"true"},[V.svg(si?["M5.500 12.500l4 4 9-9.500"]:["M12 5.500v13","M5.500 12h13"])])]);
  b.onclick=function(){ var ya=sigue(o.tk); A.pick(); if(ya) saca(o.tk); else{ if(!PAN.lista.some(function(l){ return l.tk===o.tk; })) PAN.lista.unshift({tk:o.tk,n:o.n}); pon(o.tk,o.n); } var m=PAN&&PAN.out.querySelector('[data-tk="'+o.tk+'"]'); if(m) m.focus({preventScroll:true}); }; return b; }
function pinta(){ var p=PAN; botones(); if(!p) return; var out=p.out, q=V.plano(p.inp.value.trim()), y=p.n.scrollTop; A.clear(out);
  if(!q){ var c=cuantos(); out.appendChild(el("h4",{text:c?"Sigues "+c+(c===1?" ticker":" tickers"):"Tu watchlist está vacía"})); if(!p.lista.length) out.appendChild(el("p",{class:"sgt",text:"Busca arriba una empresa o un ETF y tócalo para agregarlo."})); p.lista.forEach(function(o){ out.appendChild(fila(o)); }); }
  else{ var r=halla(q); if(!p.bol) out.appendChild(el("p",{class:"sgt",text:p.falla?"No pude cargar la lista de la bolsa. Revisa tu conexión y vuelve a abrir.":"Cargando la lista completa de la bolsa…"}));
    r.slice(0,p.tope).forEach(function(o){ out.appendChild(fila(o)); });
    if(r.length>p.tope){ var m=el("button",{class:"bmas",type:"button",text:"Ver más ("+(r.length-p.tope).toLocaleString("es-CL")+")"}); m.onclick=function(){ p.tope+=30; pinta(); }; out.appendChild(m); }
    if(!r.length&&p.bol) out.appendChild(el("p",{class:"sgt",text:"Nada con “"+p.inp.value.trim()+"”. Prueba con el ticker o con otra parte del nombre."})); }
  p.n.scrollTop=y; }
/* el botón que va dentro de la ficha de cada empresa */
var BOT=[]; function botones(){ BOT=BOT.filter(function(x){ return x.b.isConnected||Date.now()-x.t<2000; }); BOT.forEach(function(x){ x.b.textContent=sigue(x.tk)?"Sacar de la watchlist":"Agregar a la watchlist"; }); }
function boton(tk,nombre){ tk=up(tk); var b=el("button",{class:"fgo ent",type:"button"}); BOT.push({b:b,tk:tk,t:Date.now()}); b.onclick=function(){ cambia(tk,nombre); }; botones(); return b; }
var e=D.getElementById("wlEdit"); if(e) e.onclick=abre;
D.addEventListener("keydown",function(e){ if(e.key==="Escape"&&PAN){ e.stopPropagation(); cierra(); } },true);
window.SEGUIR={abre:abre,sigue:function(tk){ return sigue(up(tk)); },cambia:cambia,boton:boton};
/* cuando la base confirma el cambio se suelta lo pendiente */
var antes=window.LABR; window.LABR=function(){ antes(); var hubo=false; Object.keys(pend).forEach(function(k){ if((docs(k).length>0)===pend[k]){ delete pend[k]; hubo=true; } }); if(PAN&&!PAN.inp.value.trim()||hubo) pinta(); };
})();
