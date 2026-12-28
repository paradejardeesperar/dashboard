/* La agenda de Inicio: todo lo que viene, junto por día. Las compras salen del plan (vivo/compras.js), la revisión de la guía,
   el pago de los ahorros, las suscripciones (vivo/suscr.js, si está) y lo demás del calendario del reporte. Solo lee. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V) return;
var S=A.S, el=A.el, D=document, DIAS=45, VER=7, filtro=0, todo=false, F=["Todo","Mi plata","Mercado"];
function may(t){ return t.charAt(0).toUpperCase()+t.slice(1); }
function lista(){ var o=[], h=new Date(); h=new Date(h.getFullYear(),h.getMonth(),h.getDate());
  function pon(f,t,mia,ir,tarde){ var p=String(f||"").slice(0,10).split("-"); if(p.length<3||!t) return; var d=new Date(+p[0],p[1]-1,+p[2]), n=Math.round((d-h)/864e5); if(tarde&&n<0){ n=0; d=h; } if(n>=0&&n<=DIAS) o.push({d:d,n:n,t:may(String(t).replace(/^EE\.UU\.:\s*/,"")),mia:!!mia,ir:ir}); }
  var C=window.COMPRAS, cs=C&&C.cuotas?C.cuotas():[], en=C&&C.reparto?C.reparto().map(function(x){ return x.t; }):[], pend=cs.filter(function(c){ return !c.hecha; });
  cs.forEach(function(c,i){ if(c.hecha) return; var a=c===pend[0]&&en.length?" a "+(en.length>1?en.slice(0,-1).join(", ")+" y "+en[en.length-1]:en[0]):"";
    pon(c.f,(cs.length>1?(i===cs.length-1?"Última parte: ":"Parte "+(i+1)+" de "+cs.length+": "):"Toca tu compra: ")+A.clp(c.m)+a,true,"plan",true); });
  var g=A.latestGuide(); if(g&&g.nextReview) pon(g.nextReview,"Se renueva tu guía",true,"plan");
  S.accounts.forEach(function(a){ if(a.payDate) pon(a.payDate,"Te pagan el interés de "+(a.name||"tu ahorro"),true); });
  try{ (window.SUSCR&&SUSCR.proximas?SUSCR.proximas(DIAS):[]).forEach(function(x){ pon(x.f,x.n+", cerca de "+A.clp(x.m),true,"gastos"); });
    /* las que no se renuevan: un recordatorio dos días antes del cobro */
    if(window.SUSCR&&SUSCR.lista) SUSCR.lista().forEach(function(x){ if(x.estado!=="no"||!x.f) return; var c=new Date(x.f), q=new Date(c.getFullYear(),c.getMonth(),c.getDate()-2), h=new Date(); if(+q<+new Date(h.getFullYear(),h.getMonth(),h.getDate())) q=new Date(h.getFullYear(),h.getMonth(),h.getDate()); if(c<new Date(h.getFullYear(),h.getMonth(),h.getDate())) return;
      pon(q.getFullYear()+"-"+("0"+(q.getMonth()+1)).slice(-2)+"-"+("0"+q.getDate()).slice(-2),"Cancela "+x.n+" si aún no lo haces: cobra cerca del "+c.toLocaleDateString("es-CL",{day:"numeric",month:"long"}),true,"gastos"); }); }catch(e){}
  /* el reporte repite las partes del plan y la revisión de la guía: mandan las de arriba */
  ((S.brief&&S.brief.calendar)||[]).forEach(function(c){ var t=String(c.what||""); if(cs.length&&/^tus?\s.*\b(parte|compra|aporte)\b/i.test(t)) return; if(g&&g.nextReview&&/\b(revisi[oó]n|renueva).*\bgu[ií]a\b/i.test(t)) return; pon(c.date,t,/^tus?\s/i.test(t)); });
  return o.sort(function(a,b){ return a.d-b.d||b.mia-a.mia; }); }
function dias(k){ var o=[]; lista().forEach(function(x){ if(k===1&&!x.mia||k===2&&x.mia) return; var u=o[o.length-1]; if(!u||u.n!==x.n){ u={d:x.d,n:x.n,l:[]}; o.push(u); } if(!u.l.some(function(y){ return y.t===x.t; })){ u.l.push(x); if(x.mia) u.pl=true; } }); return o; }
function rotulo(x){ return x.n===0?"Hoy":x.n===1?"Mañana":x.n<7?may(x.d.toLocaleDateString("es-CL",{weekday:"long"})):may(x.d.toLocaleDateString("es-CL",{weekday:"long"}))+", en "+x.n+" días"; }
function pinta(){ var c=D.getElementById("hoy"); if(!c) return; var v=c.querySelector(".prox"); if(v) v.remove(); if(!lista().length) return;
  var n=el("div",{class:"prox"}), l=dias(filtro), sg=el("div",{class:"seg3",role:"group","aria-label":"Qué mostrar"}); n.appendChild(el("h3",{text:"Lo que viene"}));
  F.forEach(function(t,i){ var b=el("button",{type:"button",class:"nz","aria-pressed":i===filtro?"true":"false",text:t}); b.onclick=function(){ if(filtro===i) return; filtro=i; todo=false; A.tick(); pinta(); }; sg.appendChild(b); }); n.appendChild(sg);
  if(!l.length) n.appendChild(el("p",{class:"nada",text:filtro===1?"Nada tuyo en los próximos "+DIAS+" días.":"Sin fechas de mercado por ahora."}));
  l.slice(0,todo?99:VER).forEach(function(x){ var q=el("div",{},[el("small",{text:rotulo(x)})]);
    x.l.forEach(function(y){ var t=el(y.ir?"button":"span",y.ir?{type:"button",class:"px2 nz"+(y.mia?" mia":"")}:{class:"px2"+(y.mia?" mia":"")}); if(y.ir){ t.textContent=y.t; t.onclick=function(){ A.show(y.ir); if(y.ir==="plan"){ var s=D.querySelector('#v-plan [data-sub="s-guide"]'); if(s) s.click(); } }; } else A.tkText(t,y.t); q.appendChild(t); });
    n.appendChild(el("div",{class:"pxr"+(x.pl?" pl":"")},[el("i",{class:x.n===0?"hoy":""},[el("b",{text:String(x.d.getDate())}),el("small",{text:x.d.toLocaleDateString("es-CL",{month:"short"}).replace(".","").slice(0,3)})]),q])); });
  if(l.length>VER){ var b=el("button",{type:"button",class:"hmore nz",text:todo?"Ver menos":"Ver todo"}); b.onclick=function(){ todo=!todo; A.tick(); pinta(); }; n.appendChild(b); }
  c.insertBefore(n,c.querySelector(".hlinks")); }
window.AGENDA={lista:lista,dias:dias,abre:function(){ A.show("inicio"); function va(s){ var n=D.querySelector("#hoy .prox"), v=D.getElementById("v-inicio"), d=n?n.getBoundingClientRect().top-88:0; if(n&&v&&Math.abs(d)>8) v.scrollTo({top:v.scrollTop+d,behavior:s?"smooth":"auto"}); }
  setTimeout(function(){ va(V.mov); setTimeout(function(){ va(V.mov); },750); },V.mov?480:30); }};
var antes=window.LABR; window.LABR=function(){ antes(); pinta(); }; pinta();
})();
