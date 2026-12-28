/* Avisos en el teléfono, en Ajustes. El permiso se pide solo al tocar. Cada equipo se guarda en la colección "avisos" con sus
   preferencias; quién y cuándo avisar lo decide la función mesa-avisos en Supabase. Aquí no hay claves secretas. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO, box=document.getElementById("avisos"); if(!A||!V||!box) return;
var S=A.S, el=A.el, D=document, N=navigator, W=window, M=W.mesaAuth;
var TIPOS=[["noticia","Noticia fuerte","Solo si mueve de verdad tu cartera"],["compra","Compra del plan","El día que toca, desde las 9:00"],["salida","Precio de salida","Cuando una acción tuya se acerca o baja de lo que fija tu guía"],["gasto","Gasto fuera de lo normal","Mucho más grande que los de siempre"],["suscr","Suscripciones","El día antes del cobro, y si te cobra una que no ibas a renovar"],["cierre","Cierre del día","Cómo quedó tu cartera, de lunes a viernes"]];
var docs=null, oyendo=false, ocupado="", error="", revisado=false, NF="mesa_avisos";
function lee(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function pon(k,v){ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }
var ios=/iPhone|iPad|iPod/.test(N.userAgent)||(N.platform==="MacIntel"&&N.maxTouchPoints>1);
function instalada(){ return N.standalone===true||matchMedia("(display-mode: standalone)").matches; }
function puede(){ return "serviceWorker" in N&&"PushManager" in W&&"Notification" in W; }
function permiso(){ try{ return Notification.permission; }catch(e){ return "default"; } }
function yo(){ return lee("mesa_aviso_id"); }
function mio(){ var i=yo(); return i&&docs?docs.filter(function(d){ return d.__id===i; })[0]||null:null; }
function limpio(o,x){ var c={}, k; for(k in o) if(k!=="__id"&&k!=="id") c[k]=o[k]; for(k in x) if(x[k]===undefined) delete c[k]; else c[k]=x[k]; return c; }
function guarda(x){ var m=mio(); if(!m||!S.db) return Promise.reject(new Error("x")); return S.db.collection("avisos").doc(yo()).set(limpio(m,x)); }

/* ── hablar con la función ── el panel de Supabase cambia el guion por guion bajo: se prueban los dos nombres */
function pide(q,o){ if(!M||!M.fnUrl) return Promise.reject(new Error("fn")); var ns=[NF,NF==="mesa_avisos"?"mesa-avisos":"mesa_avisos"];
  function una(i){ var h={apikey:M.anonKey}; for(var k in (o.headers||{})) h[k]=o.headers[k]; return fetch(M.fnUrl+ns[i]+q,{method:o.method,headers:h,body:o.body}).then(function(r){ if(r.status===404&&!i&&q) return una(1); if(r.status===401&&q) throw new Error("jwt"); if(r.status===404&&q) throw new Error("fn"); if(r.status>=500) throw new Error("secreto"); NF=ns[i]; return r.json(); },function(){ if(!i&&N.onLine!==false) return una(1); throw new Error(N.onLine===false?"red":"fn"); }); }
  return una(0); }
function clave(){ return pide("?clave=1",{method:"GET"}).then(function(j){ if(!j||!j.clave) throw new Error("fn"); return j.clave; }); }
function bytes(s){ var t=atob(s.replace(/-/g,"+").replace(/_/g,"/")), o=new Uint8Array(t.length); for(var i=0;i<t.length;i++) o[i]=t.charCodeAt(i); return o; }
function sw(){ return Promise.race([N.serviceWorker.ready,new Promise(function(_,no){ setTimeout(function(){ no(new Error("sw")); },8000); })]); }
/* registra este equipo; si la clave cambió, hay que soltar la suscripción anterior y pedir otra */
function suscribe(k){ return sw().then(function(r){ return r.pushManager.getSubscription().then(function(s){ var m=mio(); if(s&&m&&m.clave===k&&m.endpoint===s.endpoint) return s; return (s?s.unsubscribe():Promise.resolve()).then(function(){ return r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(k)}); }); }); }); }
function equipo(){ return /iPhone/.test(N.userAgent)?"iPhone":/iPad/.test(N.userAgent)||ios?"iPad":/Android/.test(N.userAgent)?"Android":/Mac/.test(N.userAgent)?"Mac":/Windows/.test(N.userAgent)?"Windows":"Otro equipo"; }
function registra(s,k){ var j=s.toJSON(), m=mio(), i=yo(); if(!i){ i="d_"+Math.random().toString(36).slice(2,10)+Date.now().toString(36); pon("mesa_aviso_id",i); }
  var d=m?limpio(m,{falla:undefined}):{on:true,creado:new Date().toISOString(),nombre:equipo(),ocultar:false,prefs:{noticia:true,compra:true,salida:true,gasto:true,suscr:true,cierre:false}};
  d.on=true; d.endpoint=j.endpoint; d.keys={p256dh:j.keys.p256dh,auth:j.keys.auth}; d.clave=k; d.visto=new Date().toISOString(); return S.db.collection("avisos").doc(i).set(d); }
function trabaja(t,p){ ocupado=t; error=""; pinta(); return p.then(function(x){ ocupado=""; pinta(); return x; },function(e){ ocupado=""; error=String(e&&e.message||e); pinta(); throw e; }); }
function enciende(){ if(ocupado) return; A.tick();
  /* el iPhone exige pedir el permiso dentro del mismo toque: va primero, antes de cualquier espera */
  var pr; try{ pr=Notification.requestPermission(); }catch(e){ pr=Promise.resolve(permiso()); }
  trabaja("Activando…",Promise.resolve(pr).then(function(r){ if(r!=="granted") throw new Error(r==="denied"?"no":"cerro"); return clave(); }).then(function(k){ return suscribe(k).then(function(s){ return registra(s,k); }); })).then(function(){ A.pick(); A.toast("Avisos activados."); }).catch(function(){}); }
function apaga(){ if(ocupado) return; A.tick(); var i=yo(), m=mio();
  trabaja("Apagando…",Promise.resolve(S.db.collection("avisos").doc(i).delete()).then(function(){ pon("mesa_aviso_id",null); return sw().then(function(r){ return r.pushManager.getSubscription(); }).then(function(s){ return s&&s.unsubscribe(); }).catch(function(){}); })).then(function(){ A.toast("Avisos apagados en este equipo."); }).catch(function(){ A.toast("No se pudo apagar. Inténtalo de nuevo."); }); return m; }
function prueba(){ if(ocupado) return; A.tick(); trabaja("Enviando…",clave().then(function(){ return M.token(); }).then(function(t){ return pide("",{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:JSON.stringify({prueba:true,id:yo()})}); }).then(function(j){ if(!j.ok){ if(j.motivo==="clave"){ revisado=false; revisaSub(); } throw new Error("envio"); } })).then(function(){ A.toast("Enviado. Debería llegar en unos segundos."); }).catch(function(){}); }
/* al abrir: si el teléfono cambió o perdió la suscripción, se repone sola */
function revisaSub(){ var m=mio(); if(revisado||!m||!puede()||permiso()!=="granted"||N.onLine===false) return; revisado=true;
  sw().then(function(r){ return r.pushManager.getSubscription(); }).then(function(s){ if(s&&s.endpoint===m.endpoint&&!m.falla) return; return clave().then(function(k){ return suscribe(k).then(function(x){ return registra(x,k); }); }); }).catch(function(e){ console.warn("avisos",e); }); }

/* ── pantalla ── */
var ERR={fn:"Falta el último paso: pegar la función mesa-avisos en Supabase. El código y los pasos están en el repositorio, en SETUP.md.",jwt:"La función existe, pero tiene encendida la opción «Verify JWT». Apágala en Supabase y vuelve a intentarlo.",secreto:"La función existe, pero no pudo partir. Revisa en Supabase que siga el secreto MESA_OWNER.",red:"Sin conexión. Inténtalo cuando vuelva la red.",no:"",cerro:"Cerraste la pregunta sin responder. Toca de nuevo cuando quieras.",sw:"La app todavía se está instalando. Ciérrala, ábrela y prueba otra vez.",envio:"El aviso no salió. Espera un minuto y prueba otra vez; si sigue igual, apaga los avisos y enciéndelos de nuevo.","Sin conexion":"Sin conexión. Inténtalo cuando vuelva la red."};
function nota(t,c){ return el("p",{class:"ajn"+(c?" "+c:""),text:t}); }
function pasos(l){ return el("ol",{class:"avp"},l.map(function(t){ return el("li",{text:t}); })); }
function inter(t,s,on,f){ var b=el("button",{type:"button",class:"sw nz",role:"switch","aria-checked":on?"true":"false","aria-label":t},[el("i")]); b.onclick=function(){ var x=b.getAttribute("aria-checked")!=="true"; b.setAttribute("aria-checked",x?"true":"false"); A.tick(); f(x).catch(function(){ b.setAttribute("aria-checked",x?"false":"true"); }); }; return el("div",{class:"ajr"},[el("span",{},[D.createTextNode(t),s?el("small",{text:s}):null]),b]); }
function hace(t){ var m=Math.round((Date.now()-new Date(t))/6e4); return !(m>=0)?"":m<2?"recién":m<60?"hace "+m+" min":m<1440?"hace "+Math.round(m/60)+" h":"hace "+Math.round(m/1440)+(m<2160?" día":" días"); }
function estado(){ return !puede()?(ios&&!instalada()?"instala":"viejo"):permiso()==="denied"?"bloqueado":mio()&&permiso()==="granted"?"activo":"apagado"; }
var firma="";
function pinta(){ var e=estado(), m=mio(), st=(docs||[]).filter(function(d){ return d.__id==="estado"; })[0]||{}, f=JSON.stringify([e,m,st.ultima,ocupado,error,!!S.db,docs===null]); if(f===firma) return; firma=f; A.clear(box); box.setAttribute("data-e",e);
  function p(n){ box.appendChild(n); return n; }
  var cab=function(t,b){ p(el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Avisos en este equipo"),el("small",{text:t})]),b])); };
  if(e==="instala"){ cab("Primero agrega la app a tu inicio"); p(nota("El iPhone solo permite avisos en apps que están en la pantalla de inicio.")); p(pasos(["En Safari, toca Compartir.","Elige «Agregar a inicio».","Abre la app desde ese icono y vuelve aquí."])); return; }
  if(e==="viejo"){ cab("Este navegador no los permite"); p(nota(ios?"Necesitas iOS 16.4 o más nuevo. Actualiza el iPhone en Ajustes, General.":"Prueba con Chrome, Edge, Firefox o Safari actualizados.")); return; }
  if(e==="bloqueado"){ cab("El permiso está bloqueado"); p(nota("La app no puede volver a preguntar. Se cambia así:")); p(pasos(ios?["Abre Ajustes del iPhone y entra a Notificaciones.","Busca Dashboard y activa «Permitir notificaciones».","Vuelve a la app."]:["Toca el candado junto a la dirección.","Permite las notificaciones.","Recarga la página."])); return; }
  if(e==="apagado"){ var b=el("button",{type:"button",class:"mini",text:ocupado||"Activar"}); b.disabled=!!ocupado||!S.db||docs===null; b.onclick=enciende; cab("Apagados",b); p(nota("Te avisa cuando toca comprar, si una acción baja de tu precio de salida o si aparece un cobro raro. Tú eliges cuáles. Máximo cinco al día y nada entre las 22:30 y las 8:00.")); if(ERR[error]) p(nota(ERR[error],"ave")); else if(error&&error!=="no") p(nota("No se pudieron activar. Inténtalo de nuevo.","ave")); return; }
  cab(st.ultima?"Última revisión "+hace(st.ultima):"Activos");
  TIPOS.forEach(function(t){ p(inter(t[1],t[2],t[0]==="noticia"?(m.prefs||{}).noticia!==false:!!(m.prefs||{})[t[0]],function(x){ var q={}; for(var k in (m.prefs||{})) q[k]=m.prefs[k]; q[t[0]]=x; return guarda({prefs:q}); })); });
  p(inter("Ocultar montos","El aviso llega sin cifras en pesos",!!m.ocultar,function(x){ return guarda({ocultar:x}); }));
  if(st.ultima&&Date.now()-new Date(st.ultima)>36e5) p(nota("Hace más de una hora que no se revisan tus datos, así que podrías no recibir avisos. El reloj se instala una vez en Supabase: está en supabase/reloj.sql del repositorio.","ave"));
  if(ERR[error]) p(nota(ERR[error],"ave"));
  var x=el("button",{type:"button",class:"go",text:ocupado==="Enviando…"?ocupado:"Probar"}), y=el("button",{type:"button",class:"go sec nz",text:ocupado==="Apagando…"?ocupado:"Apagar"}); x.disabled=y.disabled=!!ocupado; x.onclick=prueba; y.onclick=apaga; p(el("div",{class:"ajb avb"},[x,y])); }
function oye(){ if(oyendo||!S.db) return; oyendo=true; S.db.collection("avisos").onSnapshot(function(r){ docs=(Array.isArray(r)?r:r&&r.docs||[]).map(function(d){ var v=d&&typeof d.data==="function"?d.data():d, o=limpio(v||{}); o.__id=d.id; return o; }); pinta(); revisaSub(); }); }
var antes=W.LABR; W.LABR=function(){ if(antes) antes(); oye(); pinta(); };
D.addEventListener("visibilitychange",function(){ if(!D.hidden) pinta(); });
/* al tocar un aviso con la app ya abierta */
if("serviceWorker" in N) N.serviceWorker.addEventListener("message",function(ev){ var d=ev.data; if(!d||!d.mesaIr) return; A.show(d.mesaIr); if(d.tk&&/^[A-Z0-9.\-]{1,10}$/.test(d.tk)) setTimeout(function(){ V.abreFicha(d.tk,null); },700); });
/* al cerrar sesión este equipo deja de recibir avisos: la dirección muere y la función la borra */
var so=D.getElementById("sessOut"); if(so) so.addEventListener("click",function(){ if(!yo()||!puede()) return; pon("mesa_aviso_id",null); sw().then(function(r){ return r.pushManager.getSubscription(); }).then(function(s){ return s&&s.unsubscribe(); }).catch(function(){}); },true);
W.AVISOS={estado:estado,pinta:function(){ firma=""; pinta(); }}; oye(); pinta();
})();
