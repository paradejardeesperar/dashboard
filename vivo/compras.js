/* Plan de compras: cuánto, cada cuánto y en qué. La app solo lleva la cuenta y prepara el pedido; la orden la confirma
   el usuario en Claude con su conector de trii. Aquí no hay accesos a ningún bróker. Se guarda en settings/compras. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V) return;
var S=A.S, el=A.el, D=document, box=D.getElementById("compras"); if(!box) return;
var MCP="https://mcp.trii.ws/mcp", FR={mes:"Cada mes",quin:"Cada dos semanas",sem:"Cada semana"}, DS=["","lunes","martes","miércoles","jueves","viernes"], ED=null, verTodo=false;
function plan(){ return S.settings.filter(function(x){ return x.__id==="compras"; })[0]||null; }
function iso(d){ return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function dia(s){ var p=String(s).slice(0,10).split("-"); return new Date(+p[0],p[1]-1,+p[2],12); }
function hoy(){ return dia(iso(new Date())); }
function habil(d){ d=new Date(d); for(var i=0;i<9;i++){ var F=V.feriados(d.getFullYear()); if(d.getDay()%6&&!F[F.k(d)]) break; d.setDate(d.getDate()+1); } return d; }
/* la fecha que toca según el calendario (sin correrla por feriados). Cada compra anotada guarda en p la fecha que cubrió:
   así da lo mismo si se hizo antes o después, y si pasó tanto que ya venció otra, no se acumulan */
function sigue(p,d,n){ d=new Date(d); if(p.frec==="mes") return new Date(d.getFullYear(),d.getMonth()+(d.getDate()<p.dia&&!n?0:1),p.dia,12); var paso=p.frec==="sem"?7:14; d.setDate(d.getDate()+(n?paso-3:1)); while(d.getDay()!==p.dia) d.setDate(d.getDate()+1); return d; }
function cruda(p){ var h=(p.hist||[]).slice().sort(function(a,b){ return (a.p||a.f)<(b.p||b.f)?1:-1; })[0], d; if(!h){ d=dia(p.desde||iso(new Date())); d.setDate(d.getDate()-1); return sigue(p,d); }
  d=sigue(p,dia(h.p||h.f),true); while(d<=dia(h.f)) d=sigue(p,d,true); return d; }
function proxima(p){ return habil(cruda(p)); }
function guia(){ try{ var g=A.latestGuide(), m=g.profiles[0].monthly; return (m.split||[]).filter(function(x){ return x.ticker&&A.num(x.pct)>0; }).map(function(x){ return {t:String(x.ticker).toUpperCase(),p:Math.round(A.num(x.pct))}; }); }catch(e){ return []; } }
function reparto(p){ var g=guia(); return p.guia&&g.length?g:(p.split||[]); }
function cuando(n){ return n===0?"hoy":n===1?"mañana":n===-1?"ayer":n>0?"en "+n+" días":"hace "+(-n)+" días"; }
function largo(d){ return d.toLocaleDateString("es-CL",{weekday:"long",day:"numeric",month:"long"}); }
function guarda(p,t){ if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return; } var c={}; for(var k in p) if(k!=="__id"&&k!=="id") c[k]=p[k]; c.updatedAt=new Date().toISOString(); S.db.collection("settings").doc("compras").set(c).then(function(){ if(t) t(); }).catch(function(){ A.toast("No se pudo guardar el plan."); }); }

/* lo que se lleva a Claude: simular primero, mostrar todo y esperar el sí de cada orden */
function pedido(p){ var fx=A.fxRate(), r=reparto(p);
  return "Usa mi conector de trii para preparar la compra de mi plan de inversión.\n\nTotal: "+A.clp(p.monto)+(fx>0?" (cerca de US"+A.usd(p.monto/fx)+")":"")+"\n"+r.map(function(x){ return "- "+x.t+": "+x.p+"%, "+A.clp(Math.round(p.monto*x.p/100)); }).join("\n")+
  "\n\n1. Mira mi saldo disponible en pesos y en dólares. Si no alcanza, dime cuánto falta y para ahí.\n2. Simula cada compra y muéstrame en una tabla: acción, monto, precio, comisión, tipo de cambio si aplica y total.\n3. No envíes ninguna orden hasta que yo confirme cada una.\n4. No vendas ni canceles nada, y no compres nada fuera de esta lista.\n5. Si la bolsa está cerrada, avísame antes de seguir."; }
function aClaude(p){ var t=pedido(p); try{ navigator.clipboard.writeText(t); }catch(e){} window.open("https://claude.ai/new?q="+encodeURIComponent(t),"_blank","noopener"); A.toast("Pedido copiado y abierto en Claude. Al volver, anota la compra."); }
function anota(p){ var f=iso(new Date()), q={}; for(var k in p) q[k]=p[k]; q.hist=(p.hist||[]).concat([{f:f,p:iso(cruda(p)),m:p.monto,s:reparto(p)}]).slice(-60); guarda(q,function(){ A.pick(); A.toast("Compra anotada.","Deshacer",function(){ guarda(p); }); }); }

function filas(r,m){ var w=el("div",{class:"cps"}), fx=A.fxRate(); r.forEach(function(x){ var v=m*x.p/100; w.appendChild(el("button",{type:"button",class:"cpf nz","data-tk":x.t},[A.coin(x.t,null,34),el("span",{},[el("b",{text:x.t}),el("u",{},[el("i",{style:"width:"+x.p+"%"})])]),el("em",{},[el("b",{text:A.clp(v)}),el("small",{text:x.p+"%"+(fx>0?", US"+A.usd(v/fx):"")})])])); w.lastChild.onclick=function(){ V.abreFicha(x.t,null); }; }); return w; }

function conecta(){ var c=el("button",{type:"button",class:"mini nz",text:"Copiar dirección"}); c.onclick=function(){ try{ navigator.clipboard.writeText(MCP).then(function(){ c.textContent="Copiada"; }); }catch(e){} A.tick(); };
  return el("details",{class:"mas"},[el("summary",{text:"Conectar trii con Claude"}),el("ol",{class:"cpo"},["En Claude, abre Configuración y entra a Conectores.","Elige «Agregar conector personalizado» y pega la dirección de abajo.","Toca Conectar e inicia sesión en trii. Tu clave no pasa por Claude ni por esta app.","Da permiso de lectura. El de enviar órdenes es aparte: actívalo solo si quieres confirmar las compras ahí."].map(function(t){ return el("li",{text:t}); })),el("div",{class:"cpm"},[el("code",{text:MCP}),c]),el("p",{class:"hint",text:"Si das permiso de órdenes, deja en Claude las herramientas de órdenes en «Pedir aprobación». Los pesos se depositan en trii: el conector no los mueve."})]); }

function editor(p){ var n=ED, f=el("form",{class:"cpe"}), g=guia();
  function campo(t,x){ return el("div",{class:"f"},[el("label",{text:t}),x]); }
  var m=el("input",{type:"text",inputmode:"numeric","aria-label":"Monto en pesos",value:n.monto?n.monto.toLocaleString("es-CL"):"",placeholder:"200.000"}); m.oninput=function(){ n.monto=Number(m.value.replace(/\D/g,"").slice(0,9))||0; m.value=n.monto?n.monto.toLocaleString("es-CL"):""; pinta2(); };
  var fr=el("select",{"aria-label":"Frecuencia"}), di=el("select",{"aria-label":"Día"}); Object.keys(FR).forEach(function(k){ fr.appendChild(el("option",{value:k,text:FR[k]})); }); fr.value=n.frec;
  function dias(){ A.clear(di); if(n.frec==="mes"){ for(var i=1;i<=28;i++) di.appendChild(el("option",{value:String(i),text:"El día "+i})); } else for(i=1;i<=5;i++) di.appendChild(el("option",{value:String(i),text:"Los "+DS[i]+(i===5||i<5?"":"s")})); if(n.frec!=="mes"&&n.dia>5) n.dia=1; di.value=String(n.dia); } dias();
  fr.onchange=function(){ n.frec=fr.value; dias(); n.dia=+di.value; }; di.onchange=function(){ n.dia=+di.value; };
  f.appendChild(campo("Cuánto (CLP)",m)); f.appendChild(el("div",{class:"frow"},[campo("Cada cuánto",fr),campo("Cuándo",di)]));
  if(g.length){ var sw=el("button",{type:"button",class:"sw nz",role:"switch","aria-checked":n.guia?"true":"false","aria-label":"Seguir el reparto de la guía"},[el("i")]); sw.onclick=function(){ n.guia=!n.guia; if(!n.guia&&!n.split.length) n.split=g.slice(); sw.setAttribute("aria-checked",n.guia?"true":"false"); A.tick(); pinta2(); }; f.appendChild(el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Seguir el reparto de la guía"),el("small",{text:"Cambia solo cuando la guía cambia"})]),sw])); }
  var z=el("div"), av=el("p",{class:"hint"}), ok=el("button",{class:"go",type:"submit",text:"Guardar plan"}); f.appendChild(z); f.appendChild(av);
  function suma(){ return reparto(n).reduce(function(a,x){ return a+x.p; },0); }
  function estado(){ var s=suma(), r=reparto(n), b=!r.length||r.some(function(x){ return !x.t||!(x.p>0); }); ok.disabled=!(n.monto>0)||s!==100||b; av.textContent=n.guia?"":s===100?"Suma 100%.":"Suma "+s+"%. Tiene que dar 100%."; }
  function pinta2(){ A.clear(z); if(n.guia&&g.length){ z.appendChild(filas(g,n.monto)); estado(); return; }
    n.split.forEach(function(x,i){ var t=el("input",{type:"text",maxlength:"8",autocapitalize:"characters",spellcheck:"false","aria-label":"Ticker",value:x.t,placeholder:"VOO"}), q=el("input",{type:"text",inputmode:"numeric","aria-label":"Porcentaje",value:x.p||"",placeholder:"%"}), b=el("button",{type:"button",class:"del nz","aria-label":"Quitar "+(x.t||"fila"),text:"×"});
      t.oninput=function(){ x.t=t.value=t.value.toUpperCase().replace(/[^A-Z0-9.]/g,""); estado(); }; q.oninput=function(){ x.p=Math.min(100,Number(q.value.replace(/\D/g,""))||0); q.value=x.p||""; estado(); }; b.onclick=function(){ n.split.splice(i,1); A.tick(); pinta2(); }; z.appendChild(el("div",{class:"cpr f"},[t,q,b])); });
    var mas=el("button",{type:"button",class:"ajmas nz",text:"Agregar otra"}); mas.onclick=function(){ n.split.push({t:"",p:Math.max(0,100-suma())}); pinta2(); var l=z.querySelectorAll(".cpr input"); if(l.length) l[l.length-2].focus(); }; z.appendChild(mas); estado(); }
  var no=el("button",{class:"go sec nz",type:"button",text:"Cancelar"}); no.onclick=function(){ ED=null; A.tick(); pinta(); }; f.appendChild(el("div",{class:"ajb"},[no,ok]));
  f.onsubmit=function(e){ e.preventDefault(); if(ok.disabled) return; var q=ED; ED=null; guarda(q,function(){ A.pick(); A.toast(p?"Plan actualizado.":"Plan armado. Te aviso en Inicio cuando toque."); }); pinta(); };
  pinta2(); return f; }
function edita(p){ var i=S.settings.filter(function(x){ return x.__id==="investor"; })[0]||{}, g=guia(); ED=p?JSON.parse(JSON.stringify(p)):{monto:A.num(i.monthlyClp)>0?A.num(i.monthlyClp):0,frec:"mes",dia:Math.min(28,new Date().getDate()),guia:g.length>0,split:[],desde:iso(new Date()),hist:[]}; if(!Array.isArray(ED.split)) ED.split=[]; A.tick(); pinta(); }

function pinta(){ if(ED&&box.contains(D.activeElement)&&box.querySelector(".cpe")) return; A.clear(box); var p=plan();
  if(ED){ box.appendChild(el("h3",{text:p?"Editar el plan":"Arma tu plan"})); box.appendChild(editor(p)); return; }
  if(!p||!(p.monto>0)){ var b=el("button",{type:"button",class:"go",text:"Armar mi plan"}); b.onclick=function(){ edita(null); }; box.appendChild(el("h3",{text:"Compra con fecha fija y confirma tú"})); box.appendChild(el("p",{class:"cpt",text:"Eliges monto, fecha y reparto. Cuando toca, la app te arma el pedido, Claude lo simula en trii y tú confirmas cada orden."})); box.appendChild(b); box.appendChild(conecta()); return; }
  var r=reparto(p), d=proxima(p), n=Math.round((d-hoy())/864e5), toca=n<=0, h=(p.hist||[]).slice().sort(function(a,b){ return a.f<b.f?1:-1; });
  box.appendChild(el("div",{class:"cph"+(toca?" toca":"")},[el("div",{},[el("small",{text:toca?(n===0?"Hoy toca comprar":"Pendiente desde "+cuando(n)):"Próxima compra "+cuando(n)}),el("b",{text:A.clp(p.monto)}),el("span",{text:largo(d).replace(/^./,function(c){ return c.toUpperCase(); })+". "+FR[p.frec]+(p.guia&&guia().length?", con el reparto de la guía.":".")})])]));
  box.appendChild(filas(r,p.monto));
  var c=el("button",{type:"button",class:"go"+(toca?"":" sec"),text:toca?"Abrir en Claude":"Adelantarla"}), y=el("button",{type:"button",class:"go sec nz",text:"Ya compré"}); c.onclick=function(){ aClaude(p); }; y.onclick=function(){ anota(p); }; box.appendChild(el("div",{class:"ajb cpb"},[c,y]));
  if(h.length){ var tot=h.reduce(function(a,x){ return a+(A.num(x.m)||0); },0); box.appendChild(el("h4",{text:h.length===1?"Una compra anotada":h.length+" compras, "+A.clp(tot)+" en total"})); h.slice(0,verTodo?60:3).forEach(function(x){ var q=el("button",{type:"button",class:"del nz","aria-label":"Quitar la compra del "+A.dstr(x.f),text:"×"}); q.onclick=function(){ var z={}; for(var k in p) z[k]=p[k]; var i=p.hist.indexOf(x); z.hist=p.hist.filter(function(_,j){ return j!==i; }); guarda(z,function(){ A.toast("Se quitó del historial.","Deshacer",function(){ guarda(p); }); }); };
      box.appendChild(el("div",{class:"cpl"},[el("span",{},[el("b",{text:A.dstr(x.f)}),el("small",{text:(x.s||[]).map(function(y){ return y.t; }).join(", ")})]),el("em",{text:A.clp(x.m)}),q])); });
    if(h.length>3){ var vm=el("button",{type:"button",class:"hmore nz",text:verTodo?"Ver menos":"Ver todas"}); vm.onclick=function(){ verTodo=!verTodo; A.tick(); pinta(); }; box.appendChild(vm); } }
  var e=el("button",{type:"button",class:"mini",text:"Editar plan"}), x=el("button",{type:"button",class:"mini",text:"Eliminar"}); e.onclick=function(){ edita(p); }; x.onclick=function(){ var c={}; for(var k in p) if(k!=="__id"&&k!=="id") c[k]=p[k]; S.db.collection("settings").doc("compras").delete().then(function(){ A.toast("Plan eliminado.","Deshacer",function(){ guarda(c); }); }); }; box.appendChild(el("div",{class:"cpx"},[e,x])); box.appendChild(conecta()); }
window.COMPRAS={proxima:function(){ var p=plan(); return p&&p.monto>0?{f:iso(proxima(p)),m:p.monto}:null; },pedido:function(){ var p=plan(); return p?pedido(p):""; },_prox:function(p){ return iso(proxima(p)); }};
var antes=window.LABR; window.LABR=function(){ antes(); pinta(); }; pinta();
})();
