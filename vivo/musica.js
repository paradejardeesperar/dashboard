/* Música de fondo: una canción que el usuario elige de su teléfono. El archivo queda solo en este dispositivo (IndexedDB);
   nunca se sube a Supabase ni al repositorio. El volumen va por Web Audio porque iOS ignora audio.volume. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO, box=document.getElementById("musica"); if(!A||!V||!box||!window.indexedDB) return;
var el=A.el, D=document, MAX=60*1024*1024, au=null, ctx=null, gan=null, url="", pide=false, tp=0;
var EST={hay:lee("mesa_mus_nom")!==null,nom:lee("mesa_mus_nom")||"",on:lee("mesa_mus_on")==="1",vol:lee("mesa_mus_vol")===null?35:Math.max(0,Math.min(100,+lee("mesa_mus_vol")||0)),suena:false};
function lee(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function pon(k,v){ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,String(v)); }catch(e){} }
/* ── la base del teléfono ── */
function base(modo,f){ return new Promise(function(si,no){ var r=indexedDB.open("mesa_musica",1); r.onupgradeneeded=function(){ r.result.createObjectStore("c"); }; r.onerror=function(){ no(r.error); };
  r.onsuccess=function(){ var db=r.result, t, q; try{ t=db.transaction("c",modo); q=f(t.objectStore("c")); }catch(e){ db.close(); no(e); return; } t.oncomplete=function(){ db.close(); si(q&&q.result); }; t.onabort=t.onerror=function(){ db.close(); no(t.error); }; }; }); }
/* se guarda como bytes: algunas versiones de Safari pierden los Blob al reabrir */
function guarda(f){ return f.arrayBuffer().then(function(b){ return base("readwrite",function(s){ return s.put({b:b,t:f.type||"audio/mpeg"},"cancion"); }); }); }
function carga(){ return base("readonly",function(s){ return s.get("cancion"); }).then(function(x){ return x&&x.b?new Blob([x.b],{type:x.t}):null; }); }
/* ── sonar ── */
function sube(a,seg){ if(!gan) return; var t=ctx.currentTime; gan.gain.cancelScheduledValues(t); gan.gain.setValueAtTime(gan.gain.value,t); gan.gain.linearRampToValueAtTime(a,t+seg); }
/* el oído es logarítmico: a mitad de la barra debe sonar a la mitad, no casi igual */
function nivel(){ return Math.pow(EST.vol/100,2); }
function arma(blob){ if(au){ au.pause(); URL.revokeObjectURL(url); } if(!au){ au=new Audio(); au.loop=true; au.setAttribute("playsinline",""); au.addEventListener("playing",function(){ EST.suena=true; pinta(); }); au.addEventListener("pause",function(){ EST.suena=false; pinta(); }); }
  url=URL.createObjectURL(blob); au.src=url; }
function sesion(){ try{ if(navigator.audioSession) navigator.audioSession.type="playback"; }catch(e){} }
/* la canción se deja cargada apenas abre la app. Con ella lista, todo parte dentro del mismo toque: si hay una espera entre medio, el iPhone lo rechaza */
function toca(){ if(!EST.on||!EST.hay||D.hidden) return Promise.resolve(false); pide=true; if(au&&au.src) return arranca();
  return carga().then(function(b){ if(!b){ olvida(); return false; } if(!au||!au.src) arma(b); return arranca(); }).catch(function(){ return false; }); }
function arranca(){ if(!EST.on||D.hidden) return Promise.resolve(false); clearTimeout(tp); sesion();
  if(!ctx){ var AC=window.AudioContext||window.webkitAudioContext; if(AC){ ctx=new AC(); gan=ctx.createGain(); gan.gain.value=0; ctx.createMediaElementSource(au).connect(gan); gan.connect(ctx.destination); } }
  var r=ctx&&ctx.state!=="running"?ctx.resume():null, p=au.play();
  return Promise.all([p,r&&Promise.race([r,new Promise(function(si){ setTimeout(si,900); })])]).then(function(){ if(!EST.on||D.hidden||(ctx&&ctx.state!=="running")){ au.pause(); return false; } pide=false; sube(nivel(),1.6); ficha(); return true; }).catch(function(){ return false; }); }
function calla(seg){ pide=false; if(!au||au.paused) return; sube(0,seg); clearTimeout(tp); tp=setTimeout(function(){ au.pause(); },seg*1000+40); }
function ficha(){ try{ if(!navigator.mediaSession) return; if(window.MediaMetadata) navigator.mediaSession.metadata=new MediaMetadata({title:EST.nom,artist:"Dashboard"}); navigator.mediaSession.setActionHandler("play",function(){ prende(true); }); navigator.mediaSession.setActionHandler("pause",function(){ prende(false); }); }catch(e){} }
function prende(x){ EST.on=!!x; pon("mesa_mus_on",x?"1":"0"); if(x) toca(); else calla(.35); pinta(); }
/* iOS exige un toque antes de sonar: si no partió sola, parte con el primero */
["pointerup","touchend","click","keydown"].forEach(function(k){ D.addEventListener(k,function(e){ if(!pide||!EST.on||(e.target&&e.target.closest&&e.target.closest("#musica .sw"))) return; toca(); },{capture:true,passive:true}); });
D.addEventListener("visibilitychange",function(){ if(D.hidden){ clearTimeout(tp); if(au&&!au.paused){ if(gan) gan.gain.value=0; au.pause(); } } else if(EST.on) toca(); });
addEventListener("pagehide",function(){ if(au) au.pause(); });
/* ── elegir y quitar ── */
function olvida(){ if(au){ au.pause(); au.removeAttribute("src"); URL.revokeObjectURL(url); } EST.hay=false; EST.nom=""; EST.on=false; pide=false; ["mesa_mus_nom","mesa_mus_on"].forEach(function(k){ pon(k,null); }); pinta(); }
function sirve(f){ return new Promise(function(si){ var a=new Audio(), u=URL.createObjectURL(f), t=setTimeout(function(){ fin(false); },8000); function fin(x){ clearTimeout(t); a.onloadedmetadata=a.onerror=null; a.removeAttribute("src"); URL.revokeObjectURL(u); si(x); } a.preload="metadata"; a.onloadedmetadata=function(){ fin(true); }; a.onerror=function(){ fin(false); }; a.src=u; a.load(); }); }
function elige(f){ if(!f) return; if(f.size>MAX){ A.toast("Ese archivo pesa más de 60 MB. Prueba con un MP3 o M4A."); return; } box.classList.add("cargando");
  sirve(f).then(function(ok){ if(!ok){ A.toast("No se puede reproducir ese archivo. Prueba con un MP3 o M4A sin protección."); return; }
    return guarda(f).then(function(){ EST.nom=String(f.name||"Tu canción").replace(/\.[a-z0-9]{2,4}$/i,"").replace(/_/g," ").trim().slice(0,80)||"Tu canción"; EST.hay=true; pon("mesa_mus_nom",EST.nom); arma(f); try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){} prende(true); A.toast("Lista: "+EST.nom); },
      function(){ A.toast("No hay espacio en el teléfono para guardar la canción."); }); }).then(function(){ box.classList.remove("cargando"); }); }
/* ── ajustes ── */
var inp=el("input",{type:"file",accept:"audio/*,.mp3,.m4a,.aac,.wav",hidden:"","aria-label":"Elegir una canción"}); inp.onchange=function(){ var f=inp.files&&inp.files[0]; elige(f); inp.value=""; };
var nom=el("small"), bt=el("button",{type:"button",class:"mini"}), sw=el("button",{type:"button",class:"sw nz",role:"switch","aria-label":"Reproducir la música de fondo"},[el("i")]);
var ra=el("input",{type:"range",min:0,max:100,step:1,"aria-label":"Volumen de la música",value:EST.vol}), qu=el("button",{type:"button",class:"mini",text:"Quitar"}), ca=el("button",{type:"button",class:"mini",text:"Cambiar"}), pie=el("div",{class:"musp"},[el("label",{class:"musv"},[V.svg(["M4.500 9.500v5h3.500l4.500 4V5.500l-4.500 4z","M16 9.200a4 4 0 0 1 0 5.600","M18.600 6.600a7.600 7.600 0 0 1 0 10.800"]),ra]),el("div",{class:"musb"},[ca,qu])]), nota=el("p",{class:"ajn"});
bt.onclick=ca.onclick=function(){ inp.click(); }; sw.onclick=function(){ if(EST.on&&!EST.suena&&pide) toca(); else prende(!EST.on); A.tick(); };
ra.oninput=function(){ EST.vol=+ra.value; pon("mesa_mus_vol",EST.vol); ra.style.setProperty("--v",EST.vol+"%"); if(gan&&EST.suena) sube(nivel(),.08); };
qu.onclick=function(){ calla(.2); var n=EST.nom; setTimeout(function(){ olvida(); base("readwrite",function(s){ return s.delete("cancion"); }).catch(function(){}); A.toast("Se quitó «"+n+"»."); },260); };
box.appendChild(el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Música de fondo"),nom]),bt,sw])); box.appendChild(pie); box.appendChild(nota); box.appendChild(inp);
function pinta(){ nom.textContent=EST.hay?EST.nom:"Una canción de tu teléfono"; bt.hidden=EST.hay; bt.textContent="Elegir"; sw.hidden=pie.hidden=!EST.hay; sw.setAttribute("aria-checked",EST.on?"true":"false"); ra.value=EST.vol; ra.style.setProperty("--v",EST.vol+"%"); box.classList.toggle("suena",EST.suena);
  nota.textContent=EST.hay?(EST.on&&!EST.suena?"Parte con tu primer toque: el iPhone no deja que suene sola.":"Se guarda solo en este dispositivo y se detiene al salir de la app."):"Sirve un MP3 o M4A que tengas en Archivos. Queda solo en este dispositivo."; }
window.MUSICA={activa:function(){ return EST.hay&&EST.on; },sesion:sesion,cambia:function(){ if(!EST.hay){ A.show("ajustes"); setTimeout(function(){ box.scrollIntoView({block:"center"}); },500); return; } prende(!EST.on); A.toast(EST.on?"Suena «"+EST.nom+"».":"Música en pausa."); },estado:function(){ return {hay:EST.hay,on:EST.on,suena:EST.suena,vol:EST.vol,gan:gan?gan.gain.value:null}; }};
pinta(); if(EST.on) setTimeout(toca,600);
})();
