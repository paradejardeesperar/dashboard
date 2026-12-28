/* Suscripciones: qué cobros son suscripciones, cuáles se mantienen y cuáles no se renuevan. Se detectan solas por la categoría
   (la que pone el usuario o la que aprende gxAprende con los cobros mensuales iguales). Lo que decide el usuario vive en
   settings/suscripciones: {items:{<llave>:{estado:"si"|"no"|"fuera",desde,nombre,monto,ciclo:"mes"|"ano",dia,prox:"AAAA-MM-DD",manual}}}.
   Marcar aquí no cancela nada en la empresa: solo lleva la cuenta. */
(function(){
"use strict";
var A=window.LAB, D=document, box=D.getElementById("suscr"); if(!A||!A.gxLlave||!box) return;
var S=A.S, el=A.el, abre="", CAT="Suscripciones";
function doc(){ return S.settings.filter(function(x){ return x&&x.__id==="suscripciones"; })[0]||{}; }
function items(){ return doc().items||{}; }
function iso(d){ return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function hoy(){ var d=new Date(); return new Date(d.getFullYear(),d.getMonth(),d.getDate(),12); }
function dias(a,b){ return Math.round((b-a)/864e5); }
function fecha(d){ return d.toLocaleDateString("es-CL",{day:"numeric",month:"long"}); }
/* mismo día n períodos después; el 31 cae en el último día de los meses cortos */
function suma(d,ciclo,n,dia){ var m=d.getMonth()+(ciclo==="ano"?12*n:n), u=new Date(d.getFullYear(),m+1,0).getDate(); return new Date(d.getFullYear(),m,Math.min(dia,u),12); }
function cobros(k){ return S.gastos.filter(function(g){ return g.kind==="gasto"&&g.parsed&&g.category===CAT&&A.gxLlave(g)===k&&isFinite(A.gxAmt(g)); }).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }); }
function arma(k,cs){ var i=items()[k]||{}, u=cs[0], ciclo=i.ciclo==="ano"?"ano":"mes", H=hoy(), o={k:k,n:i.nombre||(u?A.gxName(u):k),estado:i.estado==="no"?"no":"si",suya:!!i.estado,manual:!!i.manual,ciclo:ciclo,cobros:cs,desde:i.desde||"",g:u||null};
  o.m=u?A.gxAmt(u):A.num(i.monto)||0; o.pagado=cs.reduce(function(a,g){ return a+A.gxAmt(g); },0);
  var ini=u?new Date(u.date):null, dia; if(ini) ini=new Date(ini.getFullYear(),ini.getMonth(),ini.getDate(),12);
  var n=1; if(!ini&&i.prox){ var q=String(i.prox).split("-"); ini=new Date(+q[0],q[1]-1,+q[2],12); dia=+i.dia||ini.getDate(); n=0; }
  if(ini){ dia=dia||ini.getDate(); var f=suma(ini,ciclo,n,dia); while(f<H&&n<600) f=suma(ini,ciclo,++n,dia); o.f=f; o.ini=ini; o.dia=dia; o.paso=n; }
  /* si ya debería haber cobrado y no lo hizo, probablemente terminó: sale del total hasta que cobre de nuevo */
  o.dormida=!!u&&!i.manual&&dias(ini,H)>(ciclo==="ano"?400:45);
  /* marcada como no renovar y volvió a cobrar después */
  o.volvio=o.estado==="no"&&o.desde?cs.filter(function(g){ return new Date(g.date)>new Date(o.desde); }):[];
  o.mes=ciclo==="ano"?o.m/12:o.m; o.ano=ciclo==="ano"?o.m:o.m*12; return o; }
function lista(){ var it=items(), ks={}, r=[]; S.gastos.forEach(function(g){ if(g.kind==="gasto"&&g.parsed&&g.category===CAT) ks[A.gxLlave(g)]=1; });
  Object.keys(it).forEach(function(k){ if(it[k]&&(it[k].manual||it[k].estado==="no")) ks[k]=1; });
  Object.keys(ks).forEach(function(k){ if((it[k]||{}).estado==="fuera") return; var o=arma(k,cobros(k)); if(o.m>0) r.push(o); });
  return r.sort(function(a,b){ return b.mes-a.mes; }); }
function activas(){ return lista().filter(function(o){ return o.estado==="si"&&!o.dormida; }); }
function total(){ var l=activas(), no=lista().filter(function(o){ return o.estado==="no"&&!o.volvio.length; }), s=function(l,c){ return l.reduce(function(a,o){ return a+o[c]; },0); }; return {n:l.length,mes:s(l,"mes"),ano:s(l,"ano"),ahorro:s(no,"ano")}; }
function proximas(n){ var H=hoy(), r=[]; activas().forEach(function(o){ if(!o.f) return; for(var i=o.paso,f=o.f;dias(H,f)<=(n||30)&&i<o.paso+60;f=suma(o.ini,o.ciclo,++i,o.dia)) r.push({k:o.k,n:o.n,m:o.m,f:iso(f),estado:o.estado}); }); return r.sort(function(a,b){ return a.f<b.f?-1:a.f>b.f?1:0; }); }

/* ── guardar, siempre con deshacer ── */
function sube(it){ if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return Promise.reject(); } return S.db.collection("settings").doc("suscripciones").set({items:it,updatedAt:new Date().toISOString()}).catch(function(e){ A.toast("No se pudo guardar."); throw e; }); }
function copia(){ return JSON.parse(JSON.stringify(items())); }
function cambia(k,parche,dice,listo){ var antes=copia(), it=copia(), x=it[k]||(it[k]={}); for(var c in parche) if(parche[c]===null) delete x[c]; else x[c]=parche[c];
  return sube(it).then(function(){ if(listo) listo(); A.toast(dice,"Deshacer",function(){ sube(antes).then(function(){ A.toast("Quedó como estaba."); }).catch(function(){}); }); }).catch(function(){}); }
/* el movimiento tal como está guardado, sin lo que la app dedujo */
function crudo(g){ var o={}; for(var c in g) if(c.charAt(0)!=="_") o[c]=g[c]; if("_base" in g) o.category=g._base; return o; }
function vuelve(gs){ return Promise.all(gs.map(function(x){ return S.db.collection("gastos").doc(x[0]).set(x[1]); })); }
/* cambia la categoría de los cobros y la decisión en un solo paso, para que se deshagan juntos */
function mueve(k,gs,cat,estado,dice){ if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return; } var antes=copia(), it=copia(), v=gs.map(function(g){ return [g.__id,crudo(g)]; }); it[k]=it[k]||{}; it[k].estado=estado; it[k].desde=new Date().toISOString();
  Promise.all(gs.map(function(g){ return A.gxSave(g,cat); }).concat([sube(it)])).then(function(){ A.pick(); A.toast(dice,"Deshacer",function(){ Promise.all([vuelve(v),sube(antes)]).then(function(){ A.toast("Quedó como estaba."); }).catch(function(){}); }); }).catch(function(){ A.toast("No se pudo guardar."); }); }
function esSuscripcion(g){ var k=A.gxLlave(g); mueve(k,[g],CAT,"si",A.gxName(g)+" quedó como suscripción."); }
function noEs(o,cat){ mueve(o.k,o.cobros,cat,"fuera",o.n+" ya no cuenta como suscripción."); }
function borra(o){ var antes=copia(), it=copia(); delete it[o.k]; sube(it).then(function(){ A.pick(); A.toast(o.n+" se eliminó.","Deshacer",function(){ sube(antes).catch(function(){}); }); }).catch(function(){}); }

function formulario(o){ var f=el("form",{class:"susf"}), n=el("input",{type:"text",maxlength:"40",autocomplete:"off",value:o?o.n:"",placeholder:"Gimnasio"}), m=el("input",{type:"text",inputmode:"numeric",value:o?Math.round(o.m).toLocaleString("es-CL"):"",placeholder:"19.990"}), d=el("input",{type:"date",value:o&&o.f?iso(o.f):""}), ci=o?o.ciclo:"mes", ok=el("button",{class:"go",type:"submit",text:o?"Guardar":"Agregar"});
  var sg=ciclos(ci,function(c){ ci=c; });
  function v(){ return Number(m.value.replace(/\D/g,"").slice(0,9))||0; } function est(){ ok.disabled=!(n.value.trim()&&v()>0&&d.value); }
  m.oninput=function(){ m.value=v()?v().toLocaleString("es-CL"):""; est(); }; n.oninput=d.onchange=d.oninput=est;
  [["Nombre",n],["Cuánto cobra (CLP)",m],["Cada cuánto",sg],["Próximo cobro",d]].forEach(function(x){ f.appendChild(el("div",{class:"f"},[el("label",{text:x[0]}),x[1]])); }); f.appendChild(ok); est();
  f.onsubmit=function(e){ e.preventDefault(); if(ok.disabled) return; var nm=n.value.trim(), k=o?o.k:nm.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"")||"s"+Date.now().toString(36), p=d.value.split("-");
    if(!o&&lista().some(function(x){ return x.k===k; })){ A.toast(nm+" ya está en la lista."); return; }
    cambia(k,{estado:o?o.estado:"si",desde:o&&o.desde||new Date().toISOString(),nombre:nm,monto:v(),ciclo:ci,dia:+p[2],prox:d.value,manual:true},o?nm+" quedó al día.":nm+" se agregó.",function(){ var x=D.querySelector("#modal .modalx"); if(x) x.click(); A.pick(); }); };
  A.info(o?"Editar "+o.n:"Agregar una suscripción",[f]); }
function ciclos(v,fn){ var g=el("div",{class:"seg3",role:"group","aria-label":"Cada cuánto cobra"}); [["mes","Cada mes"],["ano","Cada año"]].forEach(function(x){ var b=el("button",{type:"button",class:"nz","aria-pressed":x[0]===v?"true":"false",text:x[1]}); b.onclick=function(){ [].forEach.call(g.children,function(q){ q.setAttribute("aria-pressed",q===b?"true":"false"); }); A.tick(); fn(x[0]); }; g.appendChild(b); }); return g; }

function pie(o){ if(o.volvio.length) return "Volvió a cobrar "+A.clp(A.gxAmt(o.volvio[0]))+" el "+fecha(new Date(o.volvio[0].date));
  if(o.estado==="no") return o.f&&!o.dormida?"Cancélala antes del "+fecha(o.f):"Sin cobros desde entonces";
  if(o.dormida) return "No cobra desde el "+fecha(o.ini);
  if(!o.f) return ""; var n=dias(hoy(),o.f); return n===0?"Cobra hoy":n===1?"Cobra mañana":"Cobra cerca del "+fecha(o.f); }
function fila(o){ var d=el("details",{class:"gxrow sus"+(o.estado==="no"?" nov":"")+(o.volvio.length?" ojo":"")}); d.open=abre===o.k; d._k=o.k;
  d.appendChild(el("summary",{},[A.gxIcon(CAT),el("span",{class:"gxm"},[el("b",{text:o.n}),el("small",{text:pie(o)})]),el("span",{class:"gxa"},[D.createTextNode(A.clp(o.m)),el("small",{text:o.ciclo==="ano"?"al año":"al mes"})])]));
  var c=el("div",{class:"susd"}), sg=el("div",{class:"seg3",role:"group","aria-label":"Qué harás con "+o.n});
  [["si","La mantengo"],["no","No la renuevo"]].forEach(function(x){ var b=el("button",{type:"button",class:"nz","aria-pressed":o.estado===x[0]?"true":"false",text:x[1]}); b.onclick=function(){ if(o.estado===x[0]) return; A.pick(); cambia(o.k,{estado:x[0],desde:new Date().toISOString()},x[0]==="no"?o.n+": no la renuevas.":o.n+": la mantienes."); }; sg.appendChild(b); }); c.appendChild(sg);
  if(o.volvio.length) c.appendChild(el("p",{class:"susa",text:"La marcaste como «No la renuevo» y volvió a cobrar. Revisa que esté cancelada en la empresa."}));
  else if(o.estado==="no") c.appendChild(el("p",{class:"susn",text:"Marcarla aquí no la cancela. Hazlo en la página o la app de "+o.n+". Si vuelve a cobrar, te aviso en esta tarjeta."}));
  else if(o.dormida) c.appendChild(el("p",{class:"susn",text:"Ya debería haber cobrado de nuevo, así que no la sumo al total."}));
  var kv=el("div",{class:"gxdt"}); if(!o.manual) kv.appendChild(el("div",{},[el("span",{text:"Cobra"}),ciclos(o.ciclo,function(x){ cambia(o.k,{ciclo:x,estado:o.estado,desde:o.desde||new Date().toISOString()},o.n+" cobra cada "+(x==="ano"?"año.":"mes.")); })]));
  if(o.cobros.length) kv.appendChild(el("div",{},[el("span",{text:"Llevas pagado"}),el("b",{text:A.clp(o.pagado)+" en "+o.cobros.length+(o.cobros.length===1?" cobro":" cobros")})]));
  if(kv.firstChild) c.appendChild(kv);
  var ac=el("div",{class:"susx"}); if(o.manual){ var e=el("button",{type:"button",class:"mini",text:"Editar"}), x=el("button",{type:"button",class:"mini",text:"Eliminar"}); e.onclick=function(){ formulario(o); }; x.onclick=function(){ borra(o); }; ac.appendChild(e); if(!o.cobros.length) ac.appendChild(x); }
  if(o.cobros.length){ var q=el("button",{type:"button",class:"mini","aria-haspopup":"menu",text:"No es suscripción"}); q.onclick=function(){ A.pop(q,[{t:"¿Qué es entonces?",o:A.gxCats().filter(function(z){ return z!==CAT&&z!=="Ingresos"&&z!=="Transferencias"; }).map(function(z){ return {t:z,f:function(){ noEs(o,z); }}; })}]); }; ac.appendChild(q); }
  c.appendChild(ac); d.appendChild(c); d.addEventListener("toggle",function(){ if(d.open){ if(abre&&abre!==o.k) [].forEach.call(box.querySelectorAll("details[open]"),function(z){ if(z!==d) z.open=false; }); abre=o.k; } else if(abre===o.k&&d.isConnected) abre=""; }); return d; }

function pinta(){ var l=lista(), si=l.filter(function(o){ return o.estado==="si"; }), no=l.filter(function(o){ return o.estado==="no"; }), t=total(), foco=D.activeElement&&box.contains(D.activeElement); if(foco&&/INPUT|SELECT/.test(D.activeElement.tagName)) return; A.clear(box);
  if(l.length) box.appendChild(el("div",{class:"sush"},[el("div",{},[el("div",{class:"gxbig",text:A.clp(t.mes)}),el("p",{class:"gxcmp",text:"al mes. Son "+A.clp(t.ano)+" al año."})]),t.ahorro>0?el("div",{class:"gxside"},[el("div",{},[el("span",{text:"Dejas de pagar"}),el("b",{class:"up",text:A.clp(t.ahorro)}),el("span",{text:"al año"})])]):null]));
  else box.appendChild(el("p",{class:"empty",text:"Todavía no hay suscripciones. Las reconozco por la categoría de cada gasto o porque cobran lo mismo cada mes."}));
  si.forEach(function(o){ box.appendChild(fila(o)); });
  if(no.length){ box.appendChild(el("h4",{class:"gxd",text:"No las renuevas"})); no.forEach(function(o){ box.appendChild(fila(o)); }); }
  var b=el("button",{type:"button",class:"ajmas nz",text:"Agregar una suscripción"}); b.onclick=function(){ A.tick(); formulario(null); }; box.appendChild(b); }

window.SUSCR={lista:lista,proximas:proximas,total:total,es:function(g){ return g.kind==="gasto"&&g.category===CAT; },marca:esSuscripcion,llaves:function(){ var o={}; lista().forEach(function(x){ o[x.k]=1; }); return o; }};
var antes=window.LABR; window.LABR=function(){ if(antes) antes(); pinta(); }; pinta();
})();
