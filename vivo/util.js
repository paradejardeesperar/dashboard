/* Calidad de vida: estado de la bolsa, qué cambió desde tu última visita, lo que viene, tirar para actualizar,
   atajos de teclado, planillas y animaciones de las listas. Solo lee; usa window.LAB (index.html) y window.VIVO (vivo.js). */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V) return;
var S=A.S, el=A.el, D=document, H=D.documentElement, main=D.querySelector("main");
function $(id){ return D.getElementById(id); }

/* ───────── ¿está abierta la bolsa? horario de Nueva York, con feriados y cierres a las 13:00 ───────── */
function habil(d){ var F=V.feriados(d.getFullYear()); return d.getDay()%6!==0&&!F[F.k(d)]; }
function cierre(d){ var m=d.getMonth(), n=d.getDate(); /* víspera del 4 de julio, Nochebuena y el viernes de Acción de Gracias */
  if((m===6&&n===3)||(m===11&&n===24)) return 780; if(m===10&&d.getDay()===5&&n>=23&&n<=29) return 780; return 960; }
function dur(min){ var h=Math.floor(min/60), m=Math.round(min%60); return (h?h+" h":"")+(h&&m?" ":"")+(m||!h?m+" min":""); }
function bolsaYa(){ var t=A.ny(); if(!t) return null; var hoy=new Date(t.y,t.m,t.d,12), min=t.min, c=cierre(hoy);
  if(habil(hoy)&&min>=570&&min<c) return {ab:true,min:c-min,corto:c<960};
  var d=new Date(hoy), n=0; if(!(habil(hoy)&&min<570)) do{ d.setDate(d.getDate()+1); n++; }while(!habil(d)&&n<9);
  var en=new Date(Date.now()+(n*1440+570-min)*60000), h=en.toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit",hour12:false}), a=new Date(), dd=Math.round((new Date(en.getFullYear(),en.getMonth(),en.getDate())-new Date(a.getFullYear(),a.getMonth(),a.getDate()))/864e5);
  return {ab:false,txt:(dd===0?"hoy":dd===1?"mañana":"el "+en.toLocaleDateString("es-CL",{weekday:"long"}))+" a las "+h}; }
function bolsa(){ var b=bolsaYa(); return !b?"":b.ab?"Bolsa abierta, cierra en "+dur(b.min):"La bolsa abre "+b.txt; }
window.UTIL={bolsa:bolsa,ya:bolsaYa};
setInterval(function(){ if(D.hidden) return; var n=D.querySelector(".lbol"), t=bolsa(); if(n&&n.textContent!==t) n.textContent=t; },20000);
(function(){ var n=D.querySelector(".lpista"); if(n&&!n.querySelector(".lbol")) n.insertBefore(el("span",{class:"lbol",text:bolsa()}),n.children[1]||null); })();

/* ───────── lo que viene: fechas del reporte, de tu guía y de tus cuentas, en una sola lista ───────── */
function viene(){ var o=[], hoy=new Date(); hoy=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate());
  function pon(f,t,k){ var p=String(f||"").slice(0,10).split("-"); if(p.length<3) return; var d=new Date(+p[0],p[1]-1,+p[2]), n=Math.round((d-hoy)/864e5); if(n>=0&&n<=45&&t) o.push({d:d,n:n,t:String(t).replace(/^EE\.UU\.:\s*/,""),k:k}); }
  ((S.brief&&S.brief.calendar)||[]).forEach(function(c){ pon(c.date,c.what); });
  var g=A.latestGuide(); if(g&&g.nextReview) pon(g.nextReview,"Se renueva tu guía del portafolio","plan");
  var cp0=window.COMPRAS&&COMPRAS.proxima(); if(cp0){ var fv=cp0.f, h0=new Date(), hs=h0.getFullYear()+"-"+("0"+(h0.getMonth()+1)).slice(-2)+"-"+("0"+h0.getDate()).slice(-2); pon(fv<hs?hs:fv,"Toca tu compra de "+A.clp(cp0.m),"plan"); }
  S.accounts.forEach(function(a){ if(a.payDate) pon(a.payDate,"Te pagan el interés de "+(a.name||"tu ahorro")); });
  return o.sort(function(a,b){ return a.d-b.d; }); }
function pintaViene(){ var c=$("hoy"); if(!c) return; var v=c.querySelector(".prox"); if(v) v.remove(); var l=viene().slice(0,S._vt?12:3); if(!l.length) return;
  var n=el("div",{class:"prox"},[el("h3",{text:"Lo que viene"})]);
  l.forEach(function(x){ var t=el("span",{class:"px2"}); A.tkText(t,x.t.charAt(0).toUpperCase()+x.t.slice(1)); n.appendChild(el("div",{class:"pxr"},[el("i",{class:x.n===0?"hoy":""},[el("b",{text:String(x.d.getDate())}),el("small",{text:x.d.toLocaleDateString("es-CL",{month:"short"}).replace(".","").slice(0,3)})]),el("div",{},[el("small",{text:x.n===0?"Hoy":x.n===1?"Mañana":x.n<7?x.d.toLocaleDateString("es-CL",{weekday:"long"}).replace(/^./,function(z){ return z.toUpperCase(); }):"En "+x.n+" días"}),t])])); });
  if(viene().length>3){ var b=el("button",{type:"button",class:"hmore nz",text:S._vt?"Ver menos":"Ver todo"}); b.onclick=function(){ S._vt=!S._vt; A.tick(); pintaViene(); }; n.appendChild(b); }
  var ln=c.querySelector(".hlinks"); c.insertBefore(n,ln||null); }

/* ───────── lo que va ganando la cuenta remunerada, segundo a segundo ───────── */
var N2=new Intl.NumberFormat("es-CL",{minimumFractionDigits:2,maximumFractionDigits:2});
function late(){ if(D.hidden) return; var h=new Date(), f=(h.getHours()*3600+h.getMinutes()*60+h.getSeconds())/86400; [].forEach.call(D.querySelectorAll("[data-dia]"),function(n){ var t="+$"+N2.format(+n.getAttribute("data-dia")*f); if(n.textContent!==t) n.textContent=t; }); }
setInterval(function(){ if(V.vista()===$("v-inicio")) late(); },1000);

/* ───────── desde tu última visita ───────── */
var visto=false;
function visita(){ if(visto) return; visto=true; var t=A.totals().all, a=V.lee("vis"), ya=Date.now(); if(!(t>0)) { visto=false; return; }
  if(a&&a.v>0&&ya-a.t>10*36e5){ var d=t-a.v, h=(ya-a.t)/36e5, f=new Date(a.t), cu=h<48?"desde ayer":h<24*7?"desde el "+f.toLocaleDateString("es-CL",{weekday:"long"}):"desde el "+f.toLocaleDateString("es-CL",{day:"numeric",month:"long"});
    if(Math.abs(d)/a.v>.0004&&!H.classList.contains("oculto")) setTimeout(function(){ A.toast("Tu total cambió "+V.mclp(d)+" "+cu+"."); },2600); }
  V.guarda("vis",{t:ya,v:t}); }
D.addEventListener("visibilitychange",function(){ if(D.hidden&&A.closed()){ var t=A.totals().all; if(t>0) V.guarda("vis",{t:Date.now(),v:t}); } });

/* ───────── cada vez que la app se pinta ───────── */
var antes=window.LABR; window.LABR=function(){ antes(); pintaViene(); late(); if(A.closed()) visita(); };
var abre=window.LABO; window.LABO=function(){ abre(); pintaViene(); setTimeout(visita,900); };
if(A.closed()){ pintaViene(); visita(); }

/* ───────── tirar hacia abajo para actualizar precios ───────── */
(function(){ var g=el("div",{class:"tirar","aria-hidden":"true"},[el("i")]), y0=0, x0=0, on=false, dy=0, v=null, busy=false; D.body.appendChild(g);
  function pon(p,q){ g.style.transform="translate(-50%,"+(-70+Math.min(1.25,p)*118).toFixed(1)+"px) scale("+(.5+Math.min(1,p)*.5).toFixed(3)+")"; g.style.opacity=Math.min(1,p*1.4); g.classList.toggle("lista",p>=1); if(q) g.classList.add("suelta"); else g.classList.remove("suelta"); }
  D.addEventListener("touchstart",function(e){ on=false; if(busy||e.touches.length>1||V.ocupado()) return; v=V.vista(); if(!v||!v.contains(e.target)||v.scrollTop>0||e.target.closest(".lsol,input,select,.chart,#tkchart")) return; on=true; y0=e.touches[0].clientY; x0=e.touches[0].clientX; dy=0; },{passive:true});
  D.addEventListener("touchmove",function(e){ if(!on) return; var t=e.touches[0]; dy=t.clientY-y0; if(dy<0||Math.abs(t.clientX-x0)>Math.max(14,dy)||v.scrollTop>2){ on=false; pon(0,true); return; } if(dy>18){ var p=(dy-18)/112, era=g.classList.contains("lista"); pon(p); if(!era&&p>=1){ A.tick(); if(navigator.vibrate) navigator.vibrate(6); } } },{passive:true});
  function fin(){ if(!on) return; on=false; if(dy<130){ pon(0,true); return; } busy=true; pon(1,true); g.classList.add("gira"); var t0=Date.now();
    A.precios().then(function(j){ setTimeout(function(){ busy=false; g.classList.remove("gira"); pon(0,true); var b=bolsaYa(); A.toast(!j?"No pude pedir los precios. Revisa tu conexión.":j.updated>0?"Precios al día: "+j.updated+" cambiaron.":b&&b.ab?"Ya tenías los últimos precios.":"Ya tienes el último cierre. La bolsa abre "+(b?b.txt:"pronto")+"."); },Math.max(0,900-(Date.now()-t0))); }); }
  D.addEventListener("touchend",fin,{passive:true}); D.addEventListener("touchcancel",function(){ on=false; if(!busy) pon(0,true); },{passive:true});
})();

/* ───────── el botón del analista se aparta mientras lees hacia abajo ───────── */
var ley=false; [].forEach.call(D.querySelectorAll("main>.view"),function(v){ var u=0; v.addEventListener("scroll",function(){ var y=v.scrollTop, d=y-u; if(Math.abs(d)<9) return; var l=d>0&&y>120; if(l!==ley){ ley=l; H.classList.toggle("leyendo",l); } u=y; },{passive:true}); });
new MutationObserver(function(){ ley=false; H.classList.remove("leyendo"); }).observe(H,{attributes:true,attributeFilter:["data-view"]});

/* ───────── atajos de teclado ───────── */
var AT=[["1 a 5","Ir a cada pestaña"],["/","Buscar"],["H","Ocultar o mostrar montos"],["T","Tu día"],["M","Mareas"],["Y","¿Y si cae?"],["A","Hablar con el analista"],["R","Actualizar precios"],["?","Ver estos atajos"]];
function atajos(){ var k=el("div",{class:"atj"}); AT.forEach(function(a){ k.appendChild(el("div",{},[el("kbd",{text:a[0]}),el("span",{text:a[1]})])); }); A.info("Atajos de teclado",[k]); }
D.addEventListener("keydown",function(e){ var t=e.target; if(e.metaKey||e.ctrlKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable||!A.closed()||V.ocupado()||D.querySelector("#modal:not([hidden]),.popm")||D.body.classList.contains("chatopen")) return;
  var k=e.key.toLowerCase(), v={"1":"mercado","2":"cartera","3":"inicio","4":"plan","5":"gastos"}[k];
  if(v){ A.show(v); return; } var f={h:V.oculta,t:V.abreDia,m:V.abreMareas,y:V.abreTorm,a:function(){ A.chat(""); },r:function(){ A.toast("Pidiendo precios…"); A.precios().then(function(j){ A.toast(j&&j.updated>0?"Precios al día: "+j.updated+" cambiaron.":j?"Ya tenías los últimos precios.":"No pude pedir los precios."); }); },"?":atajos}[k]; if(f){ e.preventDefault(); f(); } });

/* ───────── las filas viajan a su nuevo lugar al reordenar; el dato gira al cambiar ───────── */
(function(){ var box=$("positions"); if(!box||!V.mov||!box.animate) return; var pos={}, met="", orden="";
  function mide(){ pos={}; [].forEach.call(box.querySelectorAll(".prow"),function(n){ var b=n.querySelector(".tk b"); if(b) pos[b.textContent]=[n.offsetLeft,n.offsetTop]; }); }
  new MutationObserver(function(){ var fs=[].slice.call(box.querySelectorAll(".prow")), o=fs.map(function(n){ return n.querySelector(".tk b").textContent; }).join(), m=A.posMet(), vis=V.vista()===$("v-cartera")&&A.closed();
    if(vis&&orden&&o!==orden) fs.forEach(function(n,i){ var p=pos[n.querySelector(".tk b").textContent]; if(p){ var dx=p[0]-n.offsetLeft, dy=p[1]-n.offsetTop; if(dx||dy) n.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"none"}],{duration:520,easing:"cubic-bezier(.2,.9,.25,1)"}); } else n.animate([{opacity:0,transform:"scale(.94)"},{opacity:1,transform:"none"}],{duration:360,delay:i*18,fill:"backwards",easing:"ease-out"}); });
    if(vis&&met&&m!==met) fs.forEach(function(n,i){ var q=n.querySelector(".pmet"); if(q) q.animate([{transform:"rotateX(-90deg)",opacity:0},{transform:"none",opacity:1}],{duration:340,delay:i*26,fill:"backwards",easing:"cubic-bezier(.2,1.3,.4,1)"}); });
    orden=o; met=m; mide(); }).observe(box,{childList:true}); })();

/* ───────── planillas ───────── */
function csv(nom,fs){ var t="\ufeff"+fs.map(function(f){ return f.map(function(c){ c=c===null||c===undefined?"":typeof c==="number"?String(c).replace(".",","):String(c); return /[;"\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c; }).join(";"); }).join("\r\n"), a=el("a",{href:URL.createObjectURL(new Blob([t],{type:"text/csv;charset=utf-8"})),download:nom+"-"+new Date().toISOString().slice(0,10)+".csv"}); D.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },4000); }
var cp=$("csvPos"), cg=$("csvGx");
if(cp) cp.onclick=function(){ csv("posiciones",[["Ticker","Nombre","Perfil","Cantidad","Costo promedio US$","Precio US$","Valor US$","Valor CLP","Ganancia US$","Ganancia %"]].concat(S.holdings.map(function(h){ var v=A.holdValue(h), r=function(x){ return isFinite(x)?Math.round(x*100)/100:""; }; return [h.ticker,v.q&&v.q.name||h.name||"",h.profile||"",v.qty,r(A.num(h.avgCostUsd)),r(v.px),r(v.vUsd),isFinite(v.vClp)?Math.round(v.vClp):"",r(v.pl),r(v.plPct)]; }))); };
if(cg) cg.onclick=function(){ csv("movimientos",[["Fecha","Comercio","Categoría","Tipo","Monto","Moneda","Cuenta"]].concat(S.gastos.slice().sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }).map(function(g){ return [String(g.date||"").slice(0,10),g.merchant||"",g.category||"",g.kind||"",A.num(g.amount),g.currency||"CLP",g.source||""]; }))); };
})();
