/* Tu próxima compra, dentro de la guía: cuánto, cuándo y en qué. La app solo lleva la cuenta y prepara el pedido; la orden la confirma
   el usuario en Claude con su conector de trii. Aquí no hay accesos a ningún bróker. Se guarda en settings/compras. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO; if(!A||!V) return;
var S=A.S, el=A.el, D=document, box=el("div",{id:"compras"});
var MCP="https://mcp.trii.ws/mcp", FR={mes:"Cada mes",quin:"Cada dos semanas",sem:"Cada semana",fechas:"En partes, con fecha"}, DS=["","lunes","martes","miércoles","jueves","viernes"], ED=null, verTodo=false, otro=0, abierto=false, simN=1, arr=false;
function plan(){ return S.settings.filter(function(x){ return x.__id==="compras"; })[0]||null; }
function iso(d){ return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function dia(s){ var p=String(s).slice(0,10).split("-"); return new Date(+p[0],p[1]-1,+p[2],12); }
function hoy(){ return dia(iso(new Date())); }
function habil(d){ d=new Date(d); for(var i=0;i<9;i++){ var F=V.feriados(d.getFullYear()); if(d.getDay()%6&&!F[F.k(d)]) break; d.setDate(d.getDate()+1); } return d; }
/* la fecha que toca según el calendario (sin correrla por feriados). Cada compra anotada guarda en p la fecha que cubrió:
   así da lo mismo si se hizo antes o después, y si pasó tanto que ya venció otra, no se acumulan */
function sigue(p,d,n){ d=new Date(d); if(p.frec==="mes") return new Date(d.getFullYear(),d.getMonth()+(d.getDate()<p.dia&&!n?0:1),p.dia,12); var paso=p.frec==="sem"?7:14; d.setDate(d.getDate()+(n?paso-3:1)); while(d.getDay()!==p.dia) d.setDate(d.getDate()+1); return d; }
/* aporte en partes: cada cuota tiene su fecha y su monto; toca la primera que no esté cubierta en el historial */
function cuotas(p){ return (p.cuotas||[]).filter(function(x){ return x.f&&A.num(x.m)>0; }).slice().sort(function(a,b){ return a.f<b.f?-1:1; }); }
function hecha(p,f){ return (p.hist||[]).some(function(h){ return h.p===f; }); }
function cuota(p){ return cuotas(p).filter(function(x){ return !hecha(p,x.f); })[0]||null; }
function vale(p){ return !!p&&(p.frec==="fechas"?cuotas(p).length>0:p.monto>0); }
/* el plan con el monto que toca ahora */
function deHoy(p){ if(p.frec!=="fechas") return p; var x=cuota(p), o={}; for(var k in p) o[k]=p[k]; o.monto=x?A.num(x.m):0; return o; }
function cruda(p){ if(p.frec==="fechas"){ var c0=cuota(p); return c0?dia(c0.f):null; } var h=(p.hist||[]).slice().sort(function(a,b){ return (a.p||a.f)<(b.p||b.f)?1:-1; })[0], d; if(!h){ d=dia(p.desde||iso(new Date())); d.setDate(d.getDate()-1); return sigue(p,d); }
  d=sigue(p,dia(h.p||h.f),true); while(d<=dia(h.f)) d=sigue(p,d,true); return d; }
function proxima(p){ var d=cruda(p); return d?habil(d):null; }
function guia(){ try{ var g=A.latestGuide(), m=g.profiles[0].monthly; return (m.split||[]).filter(function(x){ return x.ticker&&A.num(x.pct)>0; }).map(function(x){ return {t:String(x.ticker).toUpperCase(),p:Math.round(A.num(x.pct))}; }); }catch(e){ return []; } }
function nota(){ try{ return A.latestGuide().profiles[0].monthly.note||""; }catch(e){ return ""; } }
function reparto(p){ var g=guia(); return p.guia&&g.length?g:(p.split||[]); }
function cuando(n){ return n===0?"hoy":n===1?"mañana":n===-1?"ayer":n>0?"en "+n+" días":"hace "+(-n)+" días"; }
function largo(d){ return d.toLocaleDateString("es-CL",{weekday:"long",day:"numeric",month:"long"}); }
function guarda(p,t){ if(!S.db){ A.toast("Sin conexión: no se pudo guardar."); return; } var c={}; for(var k in p) if(k!=="__id"&&k!=="id") c[k]=p[k]; c.updatedAt=new Date().toISOString(); S.db.collection("settings").doc("compras").set(c).then(function(){ if(t) t(); }).catch(function(){ A.toast("No se pudo guardar el plan."); }); }

/* lo que se lleva a Claude: simular primero, mostrar todo y esperar el sí de cada orden */
function pedido(p){ var fx=A.fxRate(), r=reparto(p);
  return "Usa mi conector de trii para preparar la compra de mi plan de inversión.\n\nTotal: "+A.clp(p.monto)+(fx>0?" (cerca de US"+A.usd(p.monto/fx)+")":"")+"\n"+r.map(function(x){ return "- "+x.t+": "+x.p+"%, "+(fx>0?"US"+A.usd(p.monto*x.p/100/fx)+" ("+A.clp(Math.round(p.monto*x.p/100))+")":A.clp(Math.round(p.monto*x.p/100))); }).join("\n")+
  "\n\n1. Mira cuántos dólares tengo disponibles. El conector no cambia moneda: si no alcanza, dime cuántos pesos me conviene cambiar en la app de trii y para ahí.\n2. Simula cada compra y muéstrame en una tabla: acción, monto en dólares, precio, comisión y total.\n3. No envíes ninguna orden hasta que yo confirme cada una.\n4. No vendas ni canceles nada, y no compres nada fuera de esta lista.\n5. Si la bolsa está cerrada, avísame antes de seguir."; }
function lleva(t,m){ try{ navigator.clipboard.writeText(t).catch(function(){}); }catch(e){} window.open("https://claude.ai/new?q="+encodeURIComponent(t),"_blank","noopener"); A.toast(m); }
function aClaude(p){ lleva(pedido(p),"Se abrió en Claude. Al volver, anota la compra."); }
function caja(){ var a=S.accounts.filter(function(x){ return x.source==="trii"&&x.unit==="usd"; })[0]; return a?A.num(a.balanceUsd):NaN; }
function enTrii(tk){ return S.holdings.filter(function(h){ return h.account==="trii"&&String(h.ticker||"").toUpperCase()===tk; }).reduce(function(a,h){ return a+(A.num(h.qty)||0); },0); }
/* una orden suelta: la app la escribe, Claude la simula en trii y no sale nada hasta que la persona confirma */
function textoOrden(o){ return "Usa mi conector de trii para preparar esta orden.\n\n"+(o.vende?"Vender":"Comprar")+" "+o.tk+(o.todo?": todo lo que tengo en trii":" por US"+A.usd(o.usd))+"\nTipo: "+(o.lim>0?"límite a US"+A.usd(o.lim)+" por acción":"a mercado")+"\n\n1. Simúlala primero y muéstrame precio, acciones, comisión y total.\n2. "+(o.vende?"Confirma cuánto tengo de "+o.tk+" en trii y cuánto me queda después.":"Confirma que me alcanzan los dólares. Si no, dime cuánto falta y para ahí.")+"\n3. No la envíes hasta que yo te lo confirme con los datos a la vista. Si el precio cambió mucho entre medio, vuelve a mostrármela.\n4. No hagas ninguna otra operación."; }
function orden(tk){ var o={tk:tk,vende:false,usd:0,lim:0,todo:false}, tiene=enTrii(tk), px=A.num((S.quotes[tk]||{}).price), cj=caja(), f=el("form",{class:"cpe cpo2"});
  function seg(l,ini,fn){ var g=el("div",{class:"seg3",role:"group"}); l.forEach(function(x){ var b=el("button",{type:"button",class:"nz","aria-pressed":x[0]===ini?"true":"false",text:x[1]}); if(x[2]) b.disabled=true; b.onclick=function(){ [].forEach.call(g.children,function(n){ n.setAttribute("aria-pressed",n===b?"true":"false"); }); A.tick(); fn(x[0]); }; g.appendChild(b); }); return g; }
  var m=el("input",{type:"text",inputmode:"decimal","aria-label":"Monto en dólares",placeholder:"20"}), l=el("input",{type:"text",inputmode:"decimal","aria-label":"Precio límite en dólares",placeholder:px>0?px.toFixed(2):""}), fm=el("div",{class:"f"},[el("label",{text:"Cuánto (US$)"}),m]), fl=el("div",{class:"f",hidden:""},[el("label",{text:"Precio límite (US$)"}),l]), av=el("p",{class:"hint"}), ok=el("button",{class:"go",type:"submit",text:"Revisar en Claude"}), tipo="m";
  function nro(i){ var x=i.value.replace(",",".").replace(/[^0-9.]/g,"").replace(/(\..*)\./g,"$1"); if(x!==i.value) i.value=x; return Number(x)||0; }
  var tod=el("button",{type:"button",class:"mini nz",text:"Vender todo"}); tod.hidden=true; tod.onclick=function(){ o.todo=!o.todo; tod.textContent=o.todo?"Vender solo una parte":"Vender todo"; est(); };
  function est(){ o.usd=nro(m); o.lim=tipo==="l"?nro(l):0; fm.hidden=o.todo; fl.hidden=tipo!=="l"; tod.hidden=!o.vende; var p=o.lim||px, t="";
    if(!o.vende&&o.usd>0&&isFinite(cj)&&o.usd>cj) t="Tienes US"+A.usd(cj)+" en trii: te faltan US"+A.usd(o.usd-cj)+". Deposita y cambia a dólares en la app de trii.";
    else if(o.vende&&!o.todo&&p>0&&o.usd>tiene*p) t="En trii tienes cerca de US"+A.usd(tiene*p)+" de "+tk+".";
    else if(o.usd>0&&p>0) t="Cerca de "+(o.usd/p).toLocaleString("es-CL",{maximumFractionDigits:4})+" acciones a US"+A.usd(p)+".";
    else t=o.vende?"Solo lo que tienes en trii. Lo de Racional se vende allá.":isFinite(cj)?"Tienes US"+A.usd(cj)+" disponibles en trii, según la última lectura.":"";
    av.textContent=t; ok.disabled=!(o.todo||o.usd>0)||(tipo==="l"&&!(o.lim>0)); }
  m.oninput=l.oninput=est; f.appendChild(el("div",{class:"cpg"},[seg([[0,"Comprar"],[1,"Vender",!(tiene>0)]],0,function(x){ o.vende=!!x; o.todo=false; tod.textContent="Vender todo"; est(); }),seg([["m","A mercado"],["l","Límite"]],"m",function(x){ tipo=x; est(); })]));
  [fm,fl,av,tod,ok,el("p",{class:"hint",text:"Aquí no se envía nada. Claude la simula en trii y te pide confirmar antes de mandarla."})].forEach(function(n){ f.appendChild(n); });
  f.onsubmit=function(e){ e.preventDefault(); est(); if(ok.disabled) return; lleva(textoOrden(o),"Se abrió en Claude. Ahí la confirmas."); var x=D.querySelector("#modal .modalx"); if(x) x.click(); };
  est(); A.info("Orden de "+tk+" en trii",[f]); }
function anota(p,v){ var f=iso(new Date()), q={}; for(var k in p) q[k]=p[k]; q.hist=(p.hist||[]).concat([{f:f,p:iso(cruda(p)),m:v||deHoy(p).monto,s:reparto(p)}]).slice(-60); delete q.paso; guarda(q,function(){ A.pick(); A.toast("Compra anotada.","Deshacer",function(){ guarda(p); }); }); }

/* ── la compra en cuatro pasos ── settings/compras.paso = {f: la fecha que cubre, n: 0 a 3, at}. Si trii ya tiene los dólares,
   los dos primeros salen hechos, salvo que la persona haya vuelto atrás después de esa lectura */
function lectura(){ var a=S.accounts.filter(function(x){ return x.source==="trii"&&x.unit==="usd"; })[0]; return a?String(a.asof||""):""; }
/* una lectura anterior a la última compra anotada ya no sirve: esos dólares se gastaron */
function vieja(){ var p=plan(), u=((p&&p.hist)||[]).reduce(function(a,x){ return x.f>a?x.f:a; },""), l=lectura(); return !!(u&&l&&iso(new Date(l))<u); }
function falta(m){ var fx=A.fxRate(), cj=vieja()?NaN:caja(), nec=fx>0?m/fx:NaN; if(!isFinite(cj)||!(nec>0)) return {usd:nec,clp:m,sabe:false,ok:false}; var f=Math.max(0,nec-cj); return {usd:f,clp:Math.round(f*fx),sabe:true,ok:cj>=nec*.995,caja:cj}; }
function paso(p,m){ var f=iso(cruda(p)), x=p.paso&&p.paso.f===f?p.paso:null, n=x?Math.max(0,Math.min(3,A.num(x.n)||0)):0; if(falta(m).ok&&n<2&&!(x&&String(x.at||"")>lectura())) n=2; return n; }
function ponPaso(todo,n){ var q={}; for(var k in todo) q[k]=todo[k]; q.paso={f:iso(cruda(todo)),n:n,at:new Date().toISOString()}; guarda(q); }
function pasos(todo,q,m,toca,r){ var n=paso(todo,m), x=falta(m), ts=r.map(function(y){ return y.t; }), quienes=ts.length>1?ts.slice(0,-1).join(", ")+" y "+ts[ts.length-1]:ts[0]||"", w=el("div",{class:"cpas"}), ol=el("ol"), sig=cuotas(todo).filter(function(y){ return !hecha(todo,y.f); })[1];
  var parcial=x.sabe&&x.caja>1&&!x.ok, L=[["Deposita en trii",(parcial?"Te faltan "+A.clp(x.clp):A.clp(m))+" desde tu banco","Ya deposité"],["Cambia a dólares",x.usd>0?"Unos US"+A.usd(x.usd)+" al último dólar observado":"Se hace en la app de trii","Ya cambié"],["Compra en Claude",quienes?quienes+". Tú confirmas cada orden":"Tú confirmas cada orden",toca?"Abrir en Claude":"Adelantar en Claude"],["Queda anotada",todo.frec==="fechas"?(sig?"La próxima es el "+habil(dia(sig.f)).toLocaleDateString("es-CL",{day:"numeric",month:"long"}):"Es la última de tu plan"):"Y la fecha pasa a la próxima","Ya compré"]];
  if(x.ok&&n>=2){ L[0][1]="Ya están en trii"; L[1][1]="Tienes US"+A.usd(x.caja); }
  L.forEach(function(l,i){ ol.appendChild(el("li",{class:i<n?"ok":i===n?"va":"","aria-current":i===n?"step":null},[el("i",{"aria-hidden":"true",text:i<n?"":String(i+1)}),el("span",{},[el("b",{text:l[0]}),el("small",{text:l[1]})])])); }); w.appendChild(ol);
  function real(){ var o={}; for(var k in q) o[k]=q[k]; o.monto=m; return o; }
  function compre(){ var v=m; otro=0; anota(todo,v); }
  var b=el("button",{type:"button",class:"go"+(toca||n!==2?"":" sec"),text:L[n][2]}); b.onclick=function(){ if(n===2) aClaude(real()); if(n===3){ compre(); return; } A.pick(); ponPaso(todo,n+1); }; w.appendChild(el("div",{class:"cpb"},[b]));
  var z=el("div",{class:"cpz"}); function li(t,f){ var y=el("button",{type:"button",class:"mini nz",text:t}); y.onclick=f; z.appendChild(y); }
  if(n>0) li("Volver un paso",function(){ A.tick(); ponPaso(todo,n-1); }); if(n===3) li("Abrir otra vez en Claude",function(){ aClaude(real()); }); if(n<3) li("Ya compré",compre); w.appendChild(z); return w; }

/* ── así queda tu cartera ── las posiciones de hoy más los aportes que faltan, sin suponer que nada sube ni baja */
function aportes(p,m){ if(!p) return [m,m,m,m]; if(p.frec!=="fechas") return [m,m,m,m,m,m]; return cuotas(p).filter(function(x){ return !hecha(p,x.f); }).map(function(x,i){ return i===0?m:A.num(x.m); }); }
function pesos(r,ms,n){ var by={}, t=0, nuevo=0; S.holdings.forEach(function(h){ var v=A.holdValue(h).vClp, k=String(h.ticker||"").toUpperCase(); if(v>0){ by[k]=(by[k]||0)+v; t+=v; } });
  ms.slice(0,n).forEach(function(x){ nuevo+=x; }); r.forEach(function(x){ by[x.t]=(by[x.t]||0)+nuevo*x.p/100; }); t+=nuevo; var en={}, o=[]; r.forEach(function(x){ en[x.t]=1; o.push({k:x.t,v:by[x.t],plan:true}); });
  var rs=Object.keys(by).filter(function(k){ return !en[k]; }).sort(function(a,b){ return by[b]-by[a]; }); if(rs[0]) o.push({k:rs[0],v:by[rs[0]]}); var q=rs.slice(1).reduce(function(a,k){ return a+by[k]; },0); if(rs.length>1) o.push({k:rs.length===2?rs[1]:"Las otras "+(rs.length-1),v:q,otras:true});
  return {t:t,f:o.map(function(x){ x.p=t>0?x.v/t*100:0; return x; })}; }
function simula(p,r,m){ var ms=aportes(p,m), N=ms.length, base=pesos(r,ms,0); if(!N||!r.length||!(base.t>0)) return null; var fe=p&&p.frec==="fechas", ya=fe?cuotas(p).length-N:0, tot=fe?ya+N:N; simN=Math.min(simN,N);
  var ra=el("input",{type:"range",min:0,max:N,step:1,value:simN,"aria-label":fe?"Partes compradas":"Aportes hechos"}), tx=el("small",{"aria-live":"polite"}), fs=base.f.map(function(x){ var b=el("b"), i=el("i"); return {n:el("div",{class:"cpw"+(x.plan?" pl":x.otras?" ot":"")},[el("span",{text:x.k}),b,el("u",{},[i])]),b:b,i:i}; });
  function est(){ simN=+ra.value; var z=pesos(r,ms,simN); ra.style.setProperty("--v",simN/N*100+"%"); tx.textContent=!simN?"hoy":fe?(ya+simN===tot?"con las "+tot+" partes":ya+simN===1?"con la parte 1":"hasta la parte "+(ya+simN)):simN===1?"con un aporte":"con "+simN+" aportes"; z.f.forEach(function(x,i){ fs[i].b.textContent=x.p.toLocaleString("es-CL",{minimumFractionDigits:1,maximumFractionDigits:1})+"%"; fs[i].i.style.width=x.p.toFixed(2)+"%"; }); }
  ra.oninput=function(){ est(); A.tick(); }; ra.addEventListener("pointerdown",function(){ arr=true; }); ["pointerup","pointercancel","change"].forEach(function(k){ ra.addEventListener(k,function(e){ arr=false; if(k!=="change"||e.pointerId!==undefined) ra.blur(); }); });
  var w=el("div",{class:"cpsim"},[el("div",{class:"cpsh"},[el("h4",{text:"Así queda tu cartera"}),tx]),ra]); fs.forEach(function(x){ w.appendChild(x.n); }); est(); w.appendChild(el("p",{class:"hint",text:"Tus acciones de hoy más los aportes, sin suponer que suben ni bajan."})); return w; }

function filas(r,m){ var w=el("div",{class:"cps"}), fx=A.fxRate(); r.forEach(function(x){ var v=m*x.p/100; w.appendChild(el("button",{type:"button",class:"cpf nz","data-tk":x.t},[A.coin(x.t,null,34),el("span",{},[el("b",{text:x.t}),el("u",{},[el("i",{style:"width:"+x.p+"%"})])]),el("em",{},[el("b",{text:A.clp(v)}),el("small",{text:x.p+"%"+(fx>0?", US"+A.usd(v/fx):"")})])])); w.lastChild.onclick=function(){ V.abreFicha(x.t,null); }; }); return w; }

function conecta(){ var c=el("button",{type:"button",class:"mini nz",text:"Copiar dirección"}); c.onclick=function(){ try{ navigator.clipboard.writeText(MCP).then(function(){ c.textContent="Copiada"; }).catch(function(){ A.toast("No se pudo copiar. Mantén el dedo sobre la dirección."); }); }catch(e){} A.tick(); };
  return el("details",{class:"mas"},[el("summary",{text:"Conectar trii con Claude"}),el("ol",{class:"cpo"},["En Claude, abre Configuración y entra a Conectores.","Elige «Agregar conector personalizado» y pega la dirección de abajo.","Toca Conectar e inicia sesión en trii. Tu clave no pasa por Claude ni por esta app.","Da permiso de lectura y, si quieres operar, también el de enviar órdenes.","En el conector, deja las herramientas de órdenes (place, cancel y close) en «Pedir aprobación». Nunca en «Permitir siempre»."].map(function(t){ return el("li",{text:t}); })),el("div",{class:"cpm"},[el("code",{text:MCP}),c]),el("p",{class:"hint",text:"Los depósitos y el cambio de pesos a dólares se hacen en la app de trii: el conector no puede."})]); }

function editor(p){ var n=ED, f=el("form",{class:"cpe"}), g=guia();
  function campo(t,x){ return el("div",{class:"f"},[el("label",{text:t}),x]); }
  var m=el("input",{type:"text",inputmode:"numeric","aria-label":"Monto en pesos",value:n.monto?n.monto.toLocaleString("es-CL"):"",placeholder:"200.000"}); m.oninput=function(){ n.monto=Number(m.value.replace(/\D/g,"").slice(0,9))||0; m.value=n.monto?n.monto.toLocaleString("es-CL"):""; pinta2(); };
  var fr=el("select",{"aria-label":"Frecuencia"}), di=el("select",{"aria-label":"Día"}); Object.keys(FR).forEach(function(k){ fr.appendChild(el("option",{value:k,text:FR[k]})); }); fr.value=n.frec;
  function dias(){ A.clear(di); if(n.frec==="mes"){ for(var i=1;i<=28;i++) di.appendChild(el("option",{value:String(i),text:"El día "+i})); } else for(i=1;i<=5;i++) di.appendChild(el("option",{value:String(i),text:"Los "+DS[i]+(i===5||i<5?"":"s")})); if(n.frec!=="mes"&&n.dia>5) n.dia=1; di.value=String(n.dia); } dias();
  fr.onchange=function(){ n.frec=fr.value; if(n.frec!=="fechas"){ dias(); n.dia=+di.value; } forma(); pinta2(); }; di.onchange=function(){ n.dia=+di.value; };
  var cm=campo("Cuánto (CLP)",m), cd=campo("Cuándo",di), cq=el("div"); f.appendChild(campo("Cada cuánto",fr)); f.appendChild(el("div",{class:"frow cpfr"},[cm,cd])); f.appendChild(cq);
  function forma(){ var x=n.frec==="fechas"; f.querySelector(".cpfr").hidden=x; A.clear(cq); if(!x) return; if(!Array.isArray(n.cuotas)||!n.cuotas.length) n.cuotas=[{f:iso(hoy()),m:n.monto||0}];
    n.cuotas.forEach(function(k,i){ var a=el("input",{type:"date","aria-label":"Fecha",value:k.f}), b=el("input",{type:"text",inputmode:"numeric","aria-label":"Monto en pesos",value:k.m?Math.round(k.m).toLocaleString("es-CL"):"",placeholder:"500.000"}), z=el("button",{type:"button",class:"del nz","aria-label":"Quitar esta parte",text:"×"}); a.onchange=function(){ k.f=a.value; estado(); }; b.oninput=function(){ k.m=Number(b.value.replace(/\D/g,"").slice(0,9))||0; b.value=k.m?k.m.toLocaleString("es-CL"):""; pinta2(); }; z.onclick=function(){ n.cuotas.splice(i,1); A.tick(); forma(); pinta2(); }; cq.appendChild(el("div",{class:"cpr cpq f"},[a,b,z])); });
    var y=el("button",{type:"button",class:"ajmas nz",text:"Agregar una parte"}); y.onclick=function(){ var u=n.cuotas[n.cuotas.length-1], d=u&&u.f?dia(u.f):hoy(); d.setDate(d.getDate()+14); n.cuotas.push({f:iso(d),m:u?u.m:0}); A.tick(); forma(); pinta2(); }; cq.appendChild(y); }
  function monto(){ return n.frec==="fechas"?cuotas(n).reduce(function(a,x){ return a+A.num(x.m); },0):n.monto; }
  if(g.length){ var sw=el("button",{type:"button",class:"sw nz",role:"switch","aria-checked":n.guia?"true":"false","aria-label":"Seguir el reparto de la guía"},[el("i")]); sw.onclick=function(){ n.guia=!n.guia; if(!n.guia&&!n.split.length) n.split=g.slice(); sw.setAttribute("aria-checked",n.guia?"true":"false"); A.tick(); pinta2(); }; f.appendChild(el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Seguir el reparto de la guía"),el("small",{text:"Cambia solo cuando la guía cambia"})]),sw])); }
  var z=el("div"), av=el("p",{class:"hint"}), ok=el("button",{class:"go",type:"submit",text:"Guardar plan"}); f.appendChild(z); f.appendChild(av);
  function suma(){ return reparto(n).reduce(function(a,x){ return a+x.p; },0); }
  function estado(){ var s=suma(), r=reparto(n), b=!r.length||r.some(function(x){ return !x.t||!(x.p>0); }); var fx0=(n.cuotas||[]).map(function(x){ return x.f; }); ok.disabled=!(monto()>0)||s!==100||b||(n.frec==="fechas"&&(cuotas(n).length!==n.cuotas.length||fx0.some(function(x,i){ return fx0.indexOf(x)!==i; }))); av.textContent=n.guia?"":s===100?"Suma 100%.":"Suma "+s+"%. Tiene que dar 100%."; }
  function pinta2(){ A.clear(z); if(n.guia&&g.length){ z.appendChild(filas(g,monto())); estado(); return; }
    n.split.forEach(function(x,i){ var t=el("input",{type:"text",maxlength:"8",autocapitalize:"characters",spellcheck:"false","aria-label":"Ticker",value:x.t,placeholder:"VOO"}), q=el("input",{type:"text",inputmode:"numeric","aria-label":"Porcentaje",value:x.p||"",placeholder:"%"}), b=el("button",{type:"button",class:"del nz","aria-label":"Quitar "+(x.t||"fila"),text:"×"});
      t.oninput=function(){ x.t=t.value=t.value.toUpperCase().replace(/[^A-Z0-9.]/g,""); estado(); }; q.oninput=function(){ x.p=Math.min(100,Number(q.value.replace(/\D/g,""))||0); q.value=x.p||""; estado(); }; b.onclick=function(){ n.split.splice(i,1); A.tick(); pinta2(); }; z.appendChild(el("div",{class:"cpr f"},[t,q,b])); });
    var mas=el("button",{type:"button",class:"ajmas nz",text:"Agregar otra"}); mas.onclick=function(){ n.split.push({t:"",p:Math.max(0,100-suma())}); pinta2(); var l=z.querySelectorAll(".cpr input"); if(l.length) l[l.length-2].focus(); }; z.appendChild(mas); estado(); }
  var no=el("button",{class:"go sec nz",type:"button",text:"Cancelar"}); no.onclick=function(){ ED=null; A.tick(); pinta(); }; f.appendChild(el("div",{class:"ajb"},[no,ok]));
  f.onsubmit=function(e){ e.preventDefault(); if(ok.disabled) return; var q=ED; ED=null; guarda(q,function(){ A.pick(); A.toast(p?"Plan actualizado.":"Plan armado. Te aviso en Inicio cuando toque."); }); pinta(); };
  forma(); pinta2(); return f; }
function edita(p){ var i=S.settings.filter(function(x){ return x.__id==="investor"; })[0]||{}, g=guia(); ED=p?JSON.parse(JSON.stringify(p)):{monto:A.num(i.monthlyClp)>0?A.num(i.monthlyClp):0,frec:"mes",dia:Math.min(28,new Date().getDate()),guia:g.length>0,split:[],desde:iso(new Date()),hist:[]}; if(!Array.isArray(ED.split)) ED.split=[]; A.tick(); pinta(); }

/* el monto se puede cambiar para ver el reparto; el pedido y la compra anotada salen con el que se ve */
function monto2(base,alCambiar){ var inp=el("input",{type:"text",inputmode:"numeric","aria-label":"Monto de la compra en pesos",value:Math.round(otro||base).toLocaleString("es-CL")}), rs=el("button",{type:"button",class:"mini nz",text:"Volver a "+A.clp(base)});
  function est(){ rs.hidden=!otro||otro===base; alCambiar(otro||base); }
  inp.oninput=function(){ var v=Number(inp.value.replace(/\D/g,"").slice(0,9)); inp.value=v?v.toLocaleString("es-CL"):""; otro=v||0; est(); }; rs.onclick=function(){ otro=0; inp.value=Math.round(base).toLocaleString("es-CL"); A.tick(); est(); };
  return {n:el("label",{class:"gapo"},[el("span",{text:"$"}),inp]),rs:rs,est:est}; }
function cuelga(){ var h=D.getElementById("cmpHost"); if(h&&box.parentNode!==h) h.appendChild(box); }
function pinta(){ cuelga(); if(ED&&box.contains(D.activeElement)&&box.querySelector(".cpe")) return; if(arr||D.activeElement&&box.contains(D.activeElement)&&D.activeElement.tagName==="INPUT"&&D.activeElement.type!=="range") return; A.clear(box); var todo=plan(), p=todo, hay=vale(p);
  function mete(n){ box.appendChild(n); return n; }
  if(ED){ mete(el("h3",{text:p?"Editar el plan":"Arma tu plan"})); mete(editor(p)); return; }
  var g=guia(), qs=hay&&p.frec==="fechas"?cuotas(p):null, fin=qs&&!cuota(p), h=((p&&p.hist)||[]).slice().sort(function(a,b){ return a.f<b.f?1:-1; });
  if(!hay&&!g.length){ mete(el("h3",{text:"Tu próxima compra"})); mete(el("p",{class:"cpt",text:"Eliges monto, fecha y reparto. Cuando toca, la app arma el pedido, Claude lo simula en trii y tú confirmas cada orden."})); var b0=mete(el("button",{type:"button",class:"go",text:"Armar mi plan"})); b0.onclick=function(){ edita(null); }; mete(conecta()); return; }
  if(fin){ mete(el("h3",{text:"Plan completo"})); mete(el("p",{class:"cpt",text:"Hiciste los "+qs.length+" aportes, "+A.clp(qs.reduce(function(a,x){ return a+A.num(x.m); },0))+" en total."})); }
  else {
    var q=hay?deHoy(p):null, base=q?q.monto:0; if(!q){ try{ base=A.num(A.latestGuide().profiles[0].monthly.clp)||200000; }catch(e){ base=200000; } }
    var d=hay?proxima(p):null, n=d?Math.round((d-hoy())/864e5):1, toca=hay&&n<=0, r=hay?reparto(q):g, cont=el("div"), pie=el("div"), sim=el("div"), ult=h.filter(function(x){ return x.f===iso(new Date()); })[0];
    var m=monto2(base,function(v){ A.clear(cont); cont.appendChild(filas(r,v)); A.clear(pie); if(hay) pie.appendChild(pasos(todo,q,v,toca,r)); A.clear(sim); var z=simula(hay?todo:null,r,v); if(z) sim.appendChild(z); });
    if(ult) mete(el("p",{class:"cpya",text:"Anotada hoy: "+A.clp(ult.m)}));
    mete(el("div",{class:"cph"+(toca?" toca":"")},[el("small",{text:!hay?"Tu próxima compra":toca?(n===0?"Hoy toca comprar":"Pendiente desde "+cuando(n)):"Próxima compra "+cuando(n)}),m.n,el("div",{class:"gapn"},[el("span",{text:hay?largo(d).replace(/^./,function(c){ return c.toUpperCase(); })+". "+(qs?"Parte "+(qs.filter(function(x){ return hecha(todo,x.f); }).length+1)+" de "+qs.length:FR[p.frec])+".":"Cambia el monto y mira el reparto"}),m.rs])]));
    mete(cont); if((!hay||p.guia)&&nota()) mete(A.tkText(el("p",{class:"cpt cpnota"}),nota())); mete(pie); m.est();
    if(!hay){ var b1=mete(el("button",{type:"button",class:"go",text:"Ponerle fechas"})); b1.onclick=function(){ edita(null); if(ED&&otro) ED.monto=otro; }; }
    mete(sim);
  }
  /* lo que se mira de vez en cuando va plegado */
  var det=el("details",{class:"mas cpmas"},[el("summary",{text:hay?"Fechas, historial y ajustes":"Conectar trii con Claude"})]); det.open=hay&&abierto; det.addEventListener("toggle",function(){ if(hay) abierto=det.open; });
  if(qs){ var l=el("ol",{class:"cpt4"}), ya=cuota(todo); qs.forEach(function(x){ var o=hecha(todo,x.f); l.appendChild(el("li",{class:o?"ok":ya&&ya.f===x.f?"ya":""},[el("i",{"aria-hidden":"true"}),el("span",{text:largo(habil(dia(x.f))).replace(/^./,function(c){ return c.toUpperCase(); })}),el("em",{text:A.clp(x.m)})])); }); det.appendChild(l); }
  if(h.length){ var tot=h.reduce(function(a,x){ return a+(A.num(x.m)||0); },0); det.appendChild(el("h4",{text:h.length===1?"Una compra anotada":h.length+" compras, "+A.clp(tot)+" en total"})); h.slice(0,verTodo?60:3).forEach(function(x){ var z0=el("button",{type:"button",class:"del nz","aria-label":"Quitar la compra del "+A.dstr(x.f),text:"×"}); z0.onclick=function(){ var z={}; for(var k in todo) z[k]=todo[k]; var i=todo.hist.indexOf(x); z.hist=todo.hist.filter(function(_,j){ return j!==i; }); guarda(z,function(){ A.toast("Se quitó del historial.","Deshacer",function(){ guarda(todo); }); }); };
      det.appendChild(el("div",{class:"cpl"},[el("span",{},[el("b",{text:A.dstr(x.f)}),el("small",{text:(x.s||[]).map(function(y){ return y.t; }).join(", ")})]),el("em",{text:A.clp(x.m)}),z0])); });
    if(h.length>3){ var vm=el("button",{type:"button",class:"hmore nz",text:verTodo?"Ver menos":"Ver todas"}); vm.onclick=function(){ verTodo=!verTodo; A.tick(); pinta(); }; det.appendChild(vm); } }
  if(hay){ var e=el("button",{type:"button",class:"mini",text:"Editar plan"}), x=el("button",{type:"button",class:"mini",text:"Eliminar"}); e.onclick=function(){ otro=0; edita(todo); }; x.onclick=function(){ var c={}; for(var k in todo) if(k!=="__id"&&k!=="id") c[k]=todo[k]; S.db.collection("settings").doc("compras").delete().then(function(){ A.toast("Plan eliminado.","Deshacer",function(){ guarda(c); }); }); }; det.appendChild(el("div",{class:"cpx"},[e,x])); }
  var cn=conecta(); if(hay) det.appendChild(cn); else [].slice.call(cn.childNodes,1).forEach(function(k){ det.appendChild(k); });
  mete(det); }
window.COMPRAS={orden:orden,_txt:textoOrden,proxima:function(){ var p=plan(); var d=vale(p)?proxima(p):null; return d?{f:iso(d),m:deHoy(p).monto}:null; },pedido:function(){ var p=plan(); return p?pedido(deHoy(p)):""; },
  /* las partes del plan con su fecha hábil (una sola, la próxima, si es periódico) */
  cuotas:function(){ var p=plan(); if(!vale(p)) return []; if(p.frec!=="fechas"){ var d=proxima(p); return d?[{f:iso(d),m:A.num(p.monto),hecha:false}]:[]; } return cuotas(p).map(function(x){ return {f:iso(habil(dia(x.f))),m:A.num(x.m),hecha:hecha(p,x.f)}; }); },
  reparto:function(){ var p=plan(); return p?reparto(p):guia(); },_pesos:function(n){ var p=plan(); p=vale(p)?p:null; var b=p?deHoy(p).monto:otro||2e6; return pesos(p?reparto(p):guia(),aportes(p,otro||b),n); },_prox:function(p){ var d=proxima(p); return d?iso(d):null; }};
var antes=window.LABR; window.LABR=function(){ antes(); pinta(); }; pinta();
})();
