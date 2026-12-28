/* Radar de la watchlist: cada acción es un punto, más lejos del centro si más se movió. El barrido pasa a la siguiente cada
   2 segundos y enciende su fila en la lista de abajo, que tiene el nombre, el gráfico y el precio. El tiempo lo lleva la barra (una animación CSS): al terminar pasa a la siguiente, y se congela si no se está viendo. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO, box=document.getElementById("radar"), lst=document.getElementById("watch"); if(!A||!V||!box||!lst) return;
var S=A.S, el=A.el, D=document, firma="", L=[], cual="", giro=0, pausa=false, N=null;
function up(t){ return String(t||"").trim().toUpperCase(); }
function lista(){ var ya={}, o=[]; S.watch.forEach(function(w){ var tk=up(w.ticker||w.__id), q=S.quotes[tk]; if(ya[tk]||!q||!(A.num(q.price)>0)) return; ya[tk]=1; o.push({tk:tk,n:String(q.name||w.name||""),px:A.num(q.price),cp:A.num(q.changePct)||0}); });
  return o.sort(function(a,b){ return Math.abs(b.cp)-Math.abs(a.cp)||(a.tk<b.tk?-1:1); }); }
/* la que más se movió va arriba, a las 12, y las demás siguen el reloj. La distancia va suavizada para que una muy movida no junte al resto */
function sitio(i){ var m=Math.max.apply(null,L.map(function(x){ return Math.abs(x.cp); }).concat([1])), a=i/L.length*2*Math.PI, r=42*(.2+.8*Math.pow(Math.abs(L[i].cp)/m,.6)); return [50+r*Math.sin(a),50-r*Math.cos(a)]; }
function idx(){ for(var i=0;i<L.length;i++) if(L[i].tk===cual) return i; return 0; }
function ficha(o){ V.abreFicha(o.tk,null,{n:o.n||o.tk}); }
function marca(){ var o=L[idx()], i=idx(); if(!o||!N) return; cual=o.tk;
  var meta=i/L.length*360; giro+=((meta-giro)%360+360)%360; N.haz.style.transform="rotate("+giro+"deg)";
  N.p.forEach(function(p,k){ p.classList.toggle("on",k===i); });
  var n=el("button",{type:"button",class:"rdf nz","aria-label":"Ver la ficha de "+o.tk},[el("span",{class:"rdt"},[A.coin(o.tk,null,34),el("b",{text:o.tk})]),el("b",{class:"rdv "+(o.cp>=0?"up":"dn"),text:V.mpct(o.cp)})]);
  n.onclick=function(){ ficha(o); }; A.clear(N.f); N.f.appendChild(n); N.c.textContent=(i+1)+" de "+L.length; fila(); barra(); }
/* la fila de la lista que corresponde al punto encendido */
function fila(){ [].forEach.call(lst.querySelectorAll(".wrow"),function(n){ var si=!!N&&n.getAttribute("data-tk")===cual; n.classList.toggle("rdq",si); n.classList.toggle("neg",si&&!!L[idx()]&&L[idx()].cp<0); }); }
/* reinicia los 2 segundos */
function barra(){ var b=el("i",{class:"rdb"}); b.addEventListener("animationend",function(){ if(V.ocupado()) barra(); else pasa(1); }); A.clear(N.b); N.b.appendChild(b); }
function pasa(k){ if(L.length<2) return; cual=L[(idx()+k+L.length)%L.length].tk; marca(); }
function arma(){ A.clear(box); box.hidden=!L.length; N=null; if(!L.length) return;
  var haz=el("i",{class:"rdh"}), pts=L.map(function(o,i){ var s=sitio(i); return el("i",{class:"rdo"+(o.cp<0?" dn":""),style:"left:"+s[0].toFixed(2)+"%;top:"+s[1].toFixed(2)+"%"}); });
  var pan=el("div",{class:"rds",role:"img","aria-label":"Radar de tu watchlist. Más lejos del centro, más se movió. "+L.map(function(o){ return o.tk+" "+V.mpct(o.cp); }).join(", ")},[el("i",{class:"rd2"}),el("i",{class:"rd3"}),haz].concat(pts));
  /* se toca cerca de un punto: el dedo es más grande que los puntos del centro */
  function cerca(e){ var r=pan.getBoundingClientRect(), x=(e.clientX-r.left)/r.width*100, y=(e.clientY-r.top)/r.height*100, m=1e9, k=-1; L.forEach(function(_,i){ var s=sitio(i), d=Math.hypot(s[0]-x,s[1]-y); if(d<m){ m=d; k=i; } }); return m*r.width/100<30?k:-1; }
  pan.onclick=function(e){ var k=cerca(e); if(k<0) return; A.pick(); cual=L[k].tk; marca(); ficha(L[k]); };
  if(V.fino){ pan.onpointermove=function(e){ var k=cerca(e); pan.style.cursor=k<0?"":"pointer"; if(k>=0&&L[k].tk!==cual){ cual=L[k].tk; marca(); } }; }
  var f=el("div",{class:"rdc"}), b=el("div",{class:"rdl","aria-hidden":"true"}), c=el("span",{class:"rdn"});
  var pp=el("button",{type:"button",class:"rdk nz"}), sg=el("button",{type:"button",class:"rdk nz","aria-label":"Siguiente acción"},[V.svg(["M9.500 6l6 6-6 6"])]);
  function pone(){ box.classList.toggle("quieto",pausa); A.clear(pp); pp.appendChild(V.svg(pausa?["M8.500 6v12l9.500-6z"]:["M9 6.500v11","M15 6.500v11"])); pp.setAttribute("aria-label",pausa?"Seguir pasando":"Detener"); }
  pp.onclick=function(){ pausa=!pausa; A.pick(); pone(); }; sg.onclick=function(){ A.tick(); pasa(1); }; pp.hidden=sg.hidden=L.length<2||false; if(!V.mov) pp.hidden=true;
  N={haz:haz,p:pts,f:f,b:b,c:c}; haz.style.transform="rotate("+giro+"deg)"; box.appendChild(pan); box.appendChild(el("div",{class:"rdd"},[f,b,el("div",{class:"rdz"},[c,pp,sg])])); pone(); marca(); }
function revisa(){ var l=lista(), k=l.map(function(o){ return o.tk+o.cp+"/"+o.px+o.n; }).join("|"); if(k===firma){ fila(); return; } firma=k; L=l; if(!L.some(function(o){ return o.tk===cual; })) cual=L[0]?L[0].tk:""; arma(); if(!N) fila(); }
/* fuera de la vista no corre nada */
if(window.IntersectionObserver) new IntersectionObserver(function(e){ box.classList.toggle("fuera",!e[e.length-1].isIntersecting); },{threshold:.25}).observe(box);
/* con el dedo encima no cambia: si no, se toca una acción y se abre la siguiente */
var tt=0; [box,lst].forEach(function(c){ c.addEventListener("pointerdown",function(){ clearTimeout(tt); box.classList.add("dedo"); }); });
/* con mouse, la fila bajo el cursor manda y el barrido espera ahí */
if(V.fino){ lst.addEventListener("pointerover",function(e){ var n=e.target.closest&&e.target.closest(".wrow"), tk=n&&n.getAttribute("data-tk"); box.classList.add("encima"); if(!tk||tk===cual||!L.some(function(o){ return o.tk===tk; })) return; cual=tk; marca(); }); lst.addEventListener("pointerleave",function(){ box.classList.remove("encima"); }); } ["pointerup","pointercancel"].forEach(function(k){ D.addEventListener(k,function(){ clearTimeout(tt); tt=setTimeout(function(){ box.classList.remove("dedo"); },300); }); });
D.addEventListener("visibilitychange",function(){ box.classList.toggle("oc2",D.hidden); });
window.RADAR={pasa:pasa,cual:function(){ return cual; }};
var antes=window.LABR; window.LABR=function(){ antes(); revisa(); }; revisa();
})();
