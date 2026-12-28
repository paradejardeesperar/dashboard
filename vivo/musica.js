/* Música de fondo: una canción que el usuario elige de su teléfono. El archivo queda solo en este dispositivo (IndexedDB);
   nunca se sube a Supabase ni al repositorio. Suena con Web Audio y no con un reproductor <audio>: con uno, iOS la trata como una
   canción y pone su tarjeta de reproducción en la pantalla bloqueada. */
(function(){
"use strict";
var A=window.LAB, V=window.VIVO, box=document.getElementById("musica"); if(!A||!V||!box||!window.indexedDB) return;
var el=A.el, D=document, MAX=60*1024*1024, buf=null, src=null, pos=0, ini=0, armando=null, ctx=null, gan=null, pide=false, tp=0;
var IOS=!!(navigator.audioSession&&window.CSS&&CSS.supports&&CSS.supports("-webkit-touch-callout","none"));
/* versiones anteriores dejaban título y botones en el reproductor del sistema */
try{ if(navigator.mediaSession){ navigator.mediaSession.metadata=null; navigator.mediaSession.playbackState="none"; ["play","pause"].forEach(function(k){ navigator.mediaSession.setActionHandler(k,null); }); } }catch(e){}
var EST={hay:lee("mesa_mus_nom")!==null,nom:lee("mesa_mus_nom")||"",on:lee("mesa_mus_on")==="1",vol:lee("mesa_mus_vol")===null?35:Math.max(0,Math.min(100,+lee("mesa_mus_vol")||0)),suena:false};
function lee(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function pon(k,v){ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,String(v)); }catch(e){} }
/* ── la base del teléfono ── */
function base(modo,f){ return new Promise(function(si,no){ var r=indexedDB.open("mesa_musica",1); r.onupgradeneeded=function(){ r.result.createObjectStore("c"); }; r.onerror=function(){ no(r.error); };
  r.onsuccess=function(){ var db=r.result, t, q; try{ t=db.transaction("c",modo); q=f(t.objectStore("c")); }catch(e){ db.close(); no(e); return; } t.oncomplete=function(){ db.close(); si(q&&q.result); }; t.onabort=t.onerror=function(){ db.close(); no(t.error); }; }; }); }
/* se guarda como bytes: algunas versiones de Safari pierden los Blob al reabrir */
function guarda(f,d){ return f.arrayBuffer().then(function(b){ return base("readwrite",function(s){ return s.put({b:b,t:f.type||"audio/mpeg",d:d},"cancion"); }); }); }
function carga(){ return base("readonly",function(s){ return s.get("cancion"); }); }
/* ── sonar ── */
function sube(a,seg){ if(!gan) return; var t=ctx.currentTime; gan.gain.cancelScheduledValues(t); gan.gain.setValueAtTime(gan.gain.value,t); gan.gain.linearRampToValueAtTime(a,t+seg); }
/* el oído es logarítmico: a mitad de la barra debe sonar a la mitad, no casi igual */
function nivel(){ return Math.pow(EST.vol/100,2); }
function sesion(){ if(window.sesionAudio) sesionAudio(true); }
/* se decodifica una vez, a una calidad que no pase de unos 60 MB en memoria: 4 minutos quedan a 33 kHz, de sobra para música de fondo */
function decodifica(b,d){ var hz=Math.round(Math.max(16000,Math.min(44100,6e7/(8*(d>0?d:240))))), OC=window.OfflineAudioContext||window.webkitOfflineAudioContext, o;
  try{ o=new OC(2,1,hz); }catch(e){ o=new OC(2,1,44100); } return new Promise(function(si,no){ var p=o.decodeAudioData(b,si,no); if(p&&p.then) p.then(si,no); }); }
function arma(){ if(buf) return Promise.resolve(true); if(armando) return armando; armando=carga().then(function(x){ if(!x||!x.b){ olvida(); return false; } return (x.d>0?Promise.resolve(x.d):sirve(new Blob([x.b],{type:x.t}))).then(function(d){ return decodifica(x.b,d||0); }).then(function(b){ buf=b; return true; }); }).then(function(r){ armando=null; return r; },function(){ armando=null; return false; }); return armando; }
/* el permiso para sonar se pide dentro del mismo toque: si hay una espera entre medio, el iPhone lo rechaza */
function abre(){ if(!ctx){ var AC=window.AudioContext||window.webkitAudioContext; if(!AC) return false; ctx=new AC(); gan=ctx.createGain(); gan.gain.value=0; gan.connect(ctx.destination); } if(ctx.state!=="running") ctx.resume().catch(function(){}); return true; }
function toca(){ if(!EST.on||!EST.hay||D.hidden) return Promise.resolve(false); pide=true; clearTimeout(tp); sesion(); if(!abre()) return Promise.resolve(false);
  return arma().then(function(ok){ if(!ok) return false; return new Promise(function(si){ var n=0; (function mira(){ if(!EST.on||D.hidden) return si(false); if(ctx.state==="running") return si(true); if(++n>9) return si(false); setTimeout(mira,100); })(); }); }).then(function(ok){ if(!ok||!buf) return false; pide=false; if(!src){ src=ctx.createBufferSource(); src.buffer=buf; src.loop=true; src.connect(gan); src.start(0,pos%buf.duration); ini=ctx.currentTime-pos; } EST.suena=true; sube(nivel(),1.6); pinta(); return true; }).catch(function(){ return false; }); }
/* al parar se suelta todo: sin nada sonando, el iPhone no tiene qué mostrar */
function para(){ clearTimeout(tp); if(src){ pos=(ctx.currentTime-ini)%buf.duration; try{ src.stop(); src.disconnect(); }catch(e){} src=null; } if(gan){ gan.gain.cancelScheduledValues(ctx.currentTime); gan.gain.value=0; } if(ctx&&ctx.state==="running") ctx.suspend().catch(function(){}); if(EST.suena){ EST.suena=false; pinta(); } }
function calla(seg){ pide=false; if(!src) return; sube(0,seg); clearTimeout(tp); tp=setTimeout(para,seg*1000+40); }
function prende(x){ EST.on=!!x; pon("mesa_mus_on",x?"1":"0"); if(x) toca(); else calla(.35); pinta(); }
/* iOS exige un toque antes de sonar: si no partió sola, parte con el primero */
["pointerup","touchend","click","keydown"].forEach(function(k){ D.addEventListener(k,function(e){ if(!pide||!EST.on||(e.target&&e.target.closest&&e.target.closest("#musica .sw"))) return; toca(); },{capture:true,passive:true}); });
D.addEventListener("visibilitychange",function(){ if(D.hidden) para(); else if(EST.on) toca(); });
addEventListener("pagehide",para);
/* ── elegir y quitar ── */
function olvida(){ para(); buf=null; pos=0; EST.hay=false; EST.nom=""; EST.on=false; pide=false; ["mesa_mus_nom","mesa_mus_on"].forEach(function(k){ pon(k,null); }); pinta(); }
function sirve(f){ return new Promise(function(si){ var a=new Audio(), u=URL.createObjectURL(f), t=setTimeout(function(){ fin(0); },8000); function fin(x){ clearTimeout(t); a.onloadedmetadata=a.onerror=null; a.removeAttribute("src"); URL.revokeObjectURL(u); si(x); } a.preload="metadata"; a.onloadedmetadata=function(){ fin(isFinite(a.duration)&&a.duration>0?a.duration:240); }; a.onerror=function(){ fin(0); }; a.src=u; a.load(); }); }
function elige(f){ if(!f) return; if(f.size>MAX){ A.toast("Ese archivo pesa más de 60 MB. Prueba con un MP3 o M4A."); return; } box.classList.add("cargando");
  sirve(f).then(function(d){ if(!d){ A.toast("No se puede reproducir ese archivo. Prueba con un MP3 o M4A sin protección."); return; } if(d>900){ A.toast("Esa canción dura más de 15 minutos. Elige una más corta."); return; }
    return guarda(f,d).then(function(){ EST.nom=String(f.name||"Tu canción").replace(/\.[a-z0-9]{2,4}$/i,"").replace(/_/g," ").trim().slice(0,80)||"Tu canción"; EST.hay=true; pon("mesa_mus_nom",EST.nom); para(); buf=null; pos=0; try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){} prende(true); A.toast("Lista: "+EST.nom); },
      function(){ A.toast("No hay espacio en el teléfono para guardar la canción."); }); }).then(function(){ box.classList.remove("cargando"); }); }
/* ── ajustes ── */
var inp=el("input",{type:"file",accept:"audio/*,.mp3,.m4a,.aac,.wav",hidden:"","aria-label":"Elegir una canción"}); inp.onchange=function(){ var f=inp.files&&inp.files[0]; elige(f); inp.value=""; };
var nom=el("small"), bt=el("button",{type:"button",class:"mini"}), sw=el("button",{type:"button",class:"sw nz",role:"switch","aria-label":"Reproducir la música de fondo"},[el("i")]);
var ra=el("input",{type:"range",min:0,max:100,step:1,"aria-label":"Volumen de la música",value:EST.vol}), qu=el("button",{type:"button",class:"mini",text:"Quitar"}), ca=el("button",{type:"button",class:"mini",text:"Cambiar"}), pie=el("div",{class:"musp"},[el("label",{class:"musv"},[V.svg(["M4.500 9.500v5h3.500l4.500 4V5.500l-4.500 4z","M16 9.200a4 4 0 0 1 0 5.600","M18.600 6.600a7.600 7.600 0 0 1 0 10.800"]),ra]),el("div",{class:"musb"},[ca,qu])]), nota=el("p",{class:"ajn"});
bt.onclick=ca.onclick=function(){ inp.click(); }; sw.onclick=function(){ if(EST.on&&!EST.suena&&pide) toca(); else prende(!EST.on); A.tick(); };
ra.oninput=function(){ EST.vol=+ra.value; pon("mesa_mus_vol",EST.vol); ra.style.setProperty("--v",EST.vol+"%"); if(gan&&EST.suena) sube(nivel(),.08); };
qu.onclick=function(){ calla(.2); var n=EST.nom; setTimeout(function(){ olvida(); base("readwrite",function(s){ return s.delete("cancion"); }).catch(function(){}); A.toast("Se quitó «"+n+"»."); },260); };
box.appendChild(el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Música de fondo"),nom]),bt,sw])); box.appendChild(pie); box.appendChild(nota); box.appendChild(inp);
function pinta(){ nom.textContent=EST.hay?EST.nom:"Una canción de tu teléfono"; bt.hidden=EST.hay; bt.textContent="Elegir"; sw.hidden=pie.hidden=!EST.hay; sw.setAttribute("aria-checked",EST.on?"true":"false"); ra.value=EST.vol; ra.style.setProperty("--v",EST.vol+"%"); box.classList.toggle("suena",EST.suena); if(window.pintaSilencio) pintaSilencio();
  nota.textContent=EST.hay?(EST.on&&!EST.suena?"Parte con tu primer toque: el iPhone no deja que suene sola.":(IOS&&!(window.sesionAudio&&sesionAudio.silencio())?"Con el iPhone en silencio no suena. Se detiene al salir de la app.":"Se guarda solo en este dispositivo y se detiene al salir de la app.")):"Sirve un MP3 o M4A que tengas en Archivos. Queda solo en este dispositivo."; }
window.MUSICA={pinta:pinta,hay:function(){ return EST.hay; },activa:function(){ return EST.hay&&EST.on; },sesion:sesion,cambia:function(){ if(!EST.hay){ A.show("ajustes"); setTimeout(function(){ box.scrollIntoView({block:"center"}); },500); return; } prende(!EST.on); A.toast(EST.on?"Suena «"+EST.nom+"».":"Música en pausa."); },estado:function(){ return {hay:EST.hay,on:EST.on,suena:EST.suena,vol:EST.vol,gan:gan?gan.gain.value:null}; }};
pinta(); if(EST.on) setTimeout(toca,600);
})();
