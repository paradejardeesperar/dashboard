/* Análisis de la cartera: tú contra el S&P 500, cuánta diversificación real hay y rayos X de los ETF.
   Todo se calcula en el equipo con los precios que la app ya tiene. Se dibuja dentro de #risk. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V) return;
var S=A.S, el=A.el, D=document, NS="http://www.w3.org/2000/svg", rango=252, todas=false;
function sv(t,a){ var n=D.createElementNS(NS,t); for(var k in a) n.setAttribute(k,a[k]); return n; }
function pc(x){ return Math.abs(x).toLocaleString("es-CL",{minimumFractionDigits:1,maximumFractionDigits:1})+"%"; }
function sg(x){ return (x>=0?"+":"−")+pc(x); }
function tenencias(){ var o={}; S.holdings.forEach(function(h){ var v=A.holdValue(h), t=String(h.ticker||"").toUpperCase(); if(!(v.vUsd>0)) return; var p=o[t]||(o[t]={tk:t,usd:0,qty:0,px:v.px}); p.usd+=v.vUsd; p.qty+=v.qty; }); return Object.keys(o).map(function(k){ return o[k]; }).sort(function(a,b){ return b.usd-a.usd; }); }

/* series alineadas: mismo último cierre que VOO y al menos un trimestre de historia */
function series(){ var hv=S.history.VOO, voo=A.closesOf("VOO"); if(!hv||voo.length<64) return null; var ts=tenencias(), con=[], fuera=[];
  ts.forEach(function(t){ var h=S.history[t.tk], c=A.closesOf(t.tk); if(h&&h.to===hv.to&&c.length>=64) con.push({t:t,c:c}); else fuera.push(t.tk); }); if(!con.length) return null;
  var n=con.reduce(function(m,o){ return Math.min(m,o.c.length); },voo.length); return {con:con,fuera:fuera,n:n,voo:voo.slice(-n),hoy:A.num((S.quotes.VOO||{}).price),to:hv.to}; }

/* la mezcla de hoy mantenida todo el período: el mismo criterio que usa la guía */
function mezcla(s){ var tot=s.con.reduce(function(a,o){ return a+o.t.usd; },0), v=[1], c=s.con.map(function(o){ return {w:o.t.usd/tot,c:o.c.slice(-s.n).concat([o.t.px])}; }); for(var i=1;i<=s.n;i++) v.push(v[i-1]*(1+c.reduce(function(a,o){ return a+o.w*(o.c[i]/o.c[i-1]-1); },0))); return v; }
function caida(v){ var m=0, p=0; v.forEach(function(x){ m=Math.max(m,x); p=Math.min(p,x/m-1); }); return p*100; }
/* ── tú contra el S&P 500 ── */
function contra(s){
  var v=mezcla(s); var b=s.voo.concat([s.hoy>0?s.hoy:s.voo[s.n-1]]);
  var W=600, HH=210, tit=el("h3"), sub=el("p"), gr=el("div",{class:"vsg"}), rg=el("div",{class:"seg3",role:"group","aria-label":"Período"}), caja=el("div",{class:"an vs"},[el("div",{class:"anh"},[tit,rg]),sub,gr]);
  function pinta(anim){ A.clear(gr); var n=Math.min(rango,v.length-1), a=v.slice(-n-1), z=b.slice(-n-1), p=a.map(function(x){ return (x/a[0]-1)*100; }), q=z.map(function(x){ return (x/z[0]-1)*100; }), f=p[n], g=q[n], d=f-g;
    tit.textContent=Math.abs(d)<.5?"Vas pegado al S&P 500":(d>0?"Le vas ganando al S&P 500 por ":"El S&P 500 te va ganando por ")+Math.abs(d).toLocaleString("es-CL",{maximumFractionDigits:Math.abs(d)<10?1:0})+" puntos";
    var lo=Math.min(0,Math.min.apply(null,p),Math.min.apply(null,q)), hi=Math.max(0,Math.max.apply(null,p),Math.max.apply(null,q)), X=function(k){ return k/n*W; }, Y=function(x){ return 10+(HH-20)*(1-(x-lo)/((hi-lo)||1)); };
    function txt(k){ A.clear(sub); sub.appendChild(el("span",{class:"yo"},[el("i"),D.createTextNode("Tus acciones "),el("b",{text:sg(p[k])})])); sub.appendChild(el("span",{class:"sp"},[el("i"),D.createTextNode("S&P 500 "),el("b",{text:sg(q[k])})])); if(k<n) sub.appendChild(el("span",{class:"cu",text:n-k===1?"al último cierre":"hace "+(n-k)+" sesiones"})); }
    var s1=sv("svg",{viewBox:"0 0 "+W+" "+HH,preserveAspectRatio:"none",role:"img","aria-label":tit.textContent+": tus acciones "+sg(f)+", el S&P 500 "+sg(g)}), dd=function(o){ return o.map(function(x,k){ return (k?"L":"M")+X(k).toFixed(1)+" "+Y(x).toFixed(1); }).join(""); };
    s1.appendChild(sv("path",{class:"cero",d:"M0 "+Y(0)+"H"+W})); s1.appendChild(sv("path",{class:"brecha",d:dd(p)+q.map(function(x,k){ return "L"+X(n-k).toFixed(1)+" "+Y(q[n-k]).toFixed(1); }).join("")+"Z"})); s1.appendChild(sv("path",{class:"lsp",d:dd(q)})); s1.appendChild(sv("path",{class:"lyo"+(anim&&V.mov?" tra":""),pathLength:1,d:dd(p)})); gr.appendChild(s1);
    var ln=el("i",{class:"mira"}), p1=el("i",{class:"pyo"}), p2=el("i",{class:"psp"}); [ln,p1,p2].forEach(function(x){ gr.appendChild(x); });
    function pos(k){ var x=X(k)/W*100+"%"; ln.style.left=p1.style.left=p2.style.left=x; p1.style.top=Y(p[k])/HH*100+"%"; p2.style.top=Y(q[k])/HH*100+"%"; txt(k); } pos(n); ln.hidden=true;
    gr.onpointermove=gr.onpointerdown=function(e){ var r=gr.getBoundingClientRect(), k=Math.max(0,Math.min(n,Math.round((e.clientX-r.left)/r.width*n))); ln.hidden=false; pos(k); }; gr.onpointerleave=gr.onpointerup=gr.onpointercancel=function(){ ln.hidden=true; pos(n); };
    [].forEach.call(rg.children,function(x){ x.setAttribute("aria-pressed",+x.getAttribute("data-n")===rango?"true":"false"); }); }
  [["3M",63],["6M",126],["1A",252]].forEach(function(r){ var x=el("button",{type:"button",class:"nz","data-n":r[1],text:r[0]}); x.onclick=function(){ rango=r[1]; A.pick(); pinta(true); }; rg.appendChild(x); });
  pinta(false); return caja; }

/* ── diversificación real: si cada acción fuera por su lado, el conjunto se movería mucho menos ── */
var MEMO={k:"",v:null};
function mide(s){ var m=Math.min(s.n-1,251), tot=s.con.reduce(function(a,o){ return a+o.t.usd; },0), k=s.to+"|"+s.con.map(function(o){ return o.t.tk+Math.round(o.t.usd/tot*200); }).join(); if(MEMO.k===k) return MEMO.v;
  function ret(c){ var o=[], i, q=c.slice(-m-1); for(i=1;i<q.length;i++) o.push(q[i]/q[i-1]-1); var me=o.reduce(function(a,b){ return a+b; },0)/o.length; return o.map(function(x){ return x-me; }); }
  function cv(a,b){ var t=0; for(var i=0;i<a.length;i++) t+=a[i]*b[i]; return t/(a.length-1); }
  var R=s.con.map(function(o){ return ret(o.c); }), w=s.con.map(function(o){ return o.t.usd/tot; }), sd=R.map(function(r){ return Math.sqrt(cv(r,r)); }), P=R[0].map(function(_,i){ return R.reduce(function(a,r,j){ return a+r[i]*w[j]; },0); }), M=ret(s.voo), sp=Math.sqrt(cv(P,P)), dr=sd.reduce(function(a,x,j){ return a+x*w[j]; },0)/sp, par=null;
  for(var i=0;i<R.length;i++) for(var j=i+1;j<R.length;j++){ if(w[i]<.04||w[j]<.04) continue; var c=cv(R[i],R[j])/(sd[i]*sd[j]); if(!par||c>par.c) par={a:s.con[i].t.tk,b:s.con[j].t.tk,c:c}; }
  MEMO={k:k,v:{n:Math.max(1,dr*dr),beta:cv(P,M)/cv(M,M),par:par,de:s.con.length}}; return MEMO.v; }
function real(s){ var m=mide(s), n=Math.min(m.de,Math.max(1,Math.round(m.n))), pts=el("div",{class:"flota","aria-hidden":"true"}), t=el("p"), i; if(m.de<3) return null;
  for(i=0;i<m.de;i++) pts.appendChild(el("i",{class:i<n?"si":"",style:"--d:"+i*35+"ms"}));
  if(m.par&&m.par.c>.5){ A.tkText(t,m.par.a+" y "+m.par.b); t.appendChild(D.createTextNode((m.par.c>.75?" están casi calcadas":" se mueven bien correlacionadas")+" ("+m.par.c.toLocaleString("es-CL",{maximumFractionDigits:2})+"). ")); }
  t.appendChild(D.createTextNode("Tu beta es "+m.beta.toLocaleString("es-CL",{maximumFractionDigits:2})+": si el S&P 500 cae 1%, tú caes cerca de "+pc(m.beta)+"."));
  return el("div",{class:"an"},[el("h3",{text:n>=m.de?m.de+" posiciones, "+m.de+" apuestas distintas":m.de+" posiciones, "+(n===1?"una sola apuesta":n+" apuestas")}),pts,t]); }

/* ── rayos X: lo directo más lo que va dentro de los ETF ── */
var IGUAL={GOOG:"GOOGL","BRK.A":"BRK.B",FOX:"FOXA",NWS:"NWSA"};
function rayos(){ var ts=tenencias(), tot=ts.reduce(function(a,t){ return a+t.usd; },0), o={}, etf=[]; if(!(tot>0)) return null;
  function pon(tk,x,k,n){ tk=IGUAL[tk]||tk; var p=o[tk]||(o[tk]={tk:tk,d:0,e:0}); p[k]+=x; if(n) p.n=n; }
  ts.forEach(function(t){ var s=S.sectors[t.tk], top=s&&s.kind==="etf"&&Array.isArray(s.top)?s.top:null; if(s&&s.kind==="etf"){ if(top&&top.length){ etf.push(t.tk); top.forEach(function(x){ if(x.t&&A.num(x.pct)>0) pon(String(x.t).toUpperCase(),t.usd*A.num(x.pct)/100,"e",x.n||x.name); }); } } else pon(t.tk,t.usd,"d"); });
  if(!etf.length) return null; var l=Object.keys(o).map(function(k){ var p=o[k]; p.t=(p.d+p.e)/tot*100; return p; }).sort(function(a,b){ return b.t-a.t; }).slice(0,todas?20:7), mx=l[0].t, cajas=el("div",{class:"rxs"});
  l.forEach(function(p){ var q=S.quotes[p.tk]||{}, b=el("button",{type:"button",class:"rx nz","data-tk":p.tk,"aria-label":p.tk+": "+pc(p.t)+" de tus acciones, "+pc(p.d/tot*100)+" directo y "+pc(p.e/tot*100)+" dentro de tus ETF"},[A.coin(p.tk,null,32),el("span",{},[el("b",{text:p.tk}),el("u",{},[el("i",{class:"d",style:"width:"+p.d/tot*100/mx*100+"%"}),el("i",{class:"e",style:"width:"+p.e/tot*100/mx*100+"%"})])]),el("em",{text:pc(p.t)})]); b.onclick=function(){ V.abreFicha(p.tk,null,{n:q.name||p.n||p.tk}); }; cajas.appendChild(b); });
  var sor=l.filter(function(p){ return !p.d; })[0], tx=el("p"); if(sor){ tx.appendChild(D.createTextNode("Nunca compraste "+sor.tk+" y ya es el "+pc(sor.t)+" de tu exposición.")); } else tx.textContent="Lo que compraste directo más lo que traen tus ETF adentro.";
  var mas=el("button",{type:"button",class:"hmore nz",text:todas?"Ver menos":"Ver más empresas"}); mas.onclick=function(){ todas=!todas; A.tick(); pinta(); };
  return el("div",{class:"an"},[el("h3",{text:"Tu exposición real"}),tx,el("div",{class:"rxl"},[el("span",{class:"d",text:"Directo"}),el("span",{class:"e",text:"Dentro de "+etf.join(", ").replace(/, ([^,]*)$/," y $1")})]),cajas,mas]); }

function pinta(){ var c=D.getElementById("risk"); if(!c||!S.holdings.length) return; [].forEach.call(c.querySelectorAll(".an"),function(n){ n.remove(); }); var pr=c.firstChild, s=series(); [s&&contra(s),s&&real(s),rayos()].forEach(function(n){ if(n) c.insertBefore(n,pr); });
  var u=c.querySelector(".rtiles .rtile:last-child"); if(s&&u){ var d=caida(mezcla(s)); u.querySelector(".k").textContent="Drawdown máximo"; u.querySelector(".v").textContent=sg(d); u.querySelector(".v").className="v dn"; u.querySelector(".n").textContent="de techo a piso, último año"; var m=u.querySelector(".m"); A.clear(m); m.appendChild(el("b",{style:"width:"+Math.min(100,-d)+"%;background:var(--dn)"})); } }
/* la conclusión del análisis, al inicio de Cartera */
var conc=el("button",{type:"button",class:"card conc nz",hidden:""});
conc.onclick=function(){ A.tick(); var b=D.querySelector('#v-cartera .subtabs [data-sub="s-risk"]'), r=D.getElementById("s-risk"); if(b&&b.offsetParent) b.click(); else if(r) r.scrollIntoView({block:"start",behavior:V.mov?"smooth":"auto"}); };
function conclusion(){ var h=D.getElementById("s-pos"), s=S.holdings.length?series():null, m=s?mide(s):null; if(h&&conc.parentNode!==h) h.insertBefore(conc,h.firstChild); conc.hidden=!m||m.de<3; if(conc.hidden) return;
  var n=Math.min(m.de,Math.max(1,Math.round(m.n))), f=el("span",{class:"flota","aria-hidden":"true"}), i; for(i=0;i<m.de;i++) f.appendChild(el("i",{class:i<n?"si":""}));
  A.clear(conc); conc.appendChild(el("span",{},[el("b",{text:n>=m.de?m.de+" posiciones, "+m.de+" apuestas distintas":m.de+" posiciones, "+(n===1?"una sola apuesta":n+" apuestas")}),f,el("small",{text:"Si el S&P 500 cae 1%, tú caes cerca de "+pc(m.beta)+"."})])); conc.appendChild(el("em",{"aria-hidden":"true",text:"›"})); }
var antes=window.LABR; window.LABR=function(){ antes(); pinta(); conclusion(); }; pinta(); conclusion();
window.ANALISIS={mide:function(){ var s=series(); return s&&mide(s); }};
})();
