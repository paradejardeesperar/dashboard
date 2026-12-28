/* La capa viva de la app. LEE los datos por window.LAB; lo único que escribe es tu meta (settings/meta), al guardarla.
   Piezas: cielo vivo · dial de números · viaje en el tiempo (el sol) · ficha de empresa · Tu día · ¿Y si cae? */
(function(){
"use strict";
var A=window.LAB; if(!A) return; A.vivo=true; /* el total lo cuenta el dial: el contador base no corre escondido */
var S=A.S, el=function(t,a,k){ var n=A.el(t,a,k); if(t==="button") n.classList.add("nz"); return n; }, /* sin el neón de la app */ D=document, H=D.documentElement, MOV=!!(window.MOTION&&MOTION.on), G=window.gsap;
if(!MOV) H.classList.add("labquieto");
function $(id){ return D.getElementById(id); }
function lim(v,a,b){ return v<a?a:v>b?b:v; }
function mez(a,b,t){ return a+(b-a)*t; }
function suave(a,b,x){ var t=lim((x-a)/(b-a),0,1); return t*t*(3-2*t); }
function svg(d){ var s=D.createElementNS("http://www.w3.org/2000/svg","svg"); s.setAttribute("viewBox","0 0 24 24"); s.setAttribute("fill","none");
  s.setAttribute("stroke","currentColor"); s.setAttribute("stroke-width","1.9"); s.setAttribute("stroke-linecap","round"); s.setAttribute("stroke-linejoin","round");
  s.setAttribute("aria-hidden","true"); d.forEach(function(p){ var n=D.createElementNS(s.namespaceURI,"path"); n.setAttribute("d",p); s.appendChild(n); }); return s; }
function sg(n){ return n>=0?"+":"−"; }
function mclp(n){ return sg(n)+A.clp(Math.abs(n)); }
function mpct(n){ return sg(n)+A.pct(Math.abs(n)); }
function lee1(k){ try{ return JSON.parse(localStorage.getItem("mesa_lab_"+k)); }catch(e){ return null; } }
function guarda1(k,v){ try{ if(v==null) localStorage.removeItem("mesa_lab_"+k); else localStorage.setItem("mesa_lab_"+k,JSON.stringify(v)); }catch(e){} }
var CERRAR=["M6 6l12 12","M18 6L6 18"];

/* ═════════ un solo reloj para todo: se duerme cuando nada se mueve ═════════ */
var tareas=[], raf=0, ant=0, siesta=0;
/* cada tarea devuelve true (sigue en el próximo cuadro), un número (vuelve en tantos ms) o false (nada que hacer) */
function reloj(ts){ raf=0; var dt=ant?Math.min(50,ts-ant):16, vivo=false, esp=1e9; ant=ts;
  for(var i=0;i<tareas.length;i++){ var q=tareas[i](dt,ts); if(typeof q==="number") esp=Math.min(esp,q); else if(q) vivo=true; }
  if(D.hidden){ ant=0; return; }
  if(vivo) raf=requestAnimationFrame(reloj); else if(esp<1e9) siesta=setTimeout(function(){ siesta=0; if(!raf) raf=requestAnimationFrame(reloj); },Math.max(0,esp-9)); else ant=0; }
function despierta(){ if(siesta){ clearTimeout(siesta); siesta=0; } if(!raf&&!D.hidden) raf=requestAnimationFrame(reloj); }
D.addEventListener("visibilitychange",function(){ if(!D.hidden) despierta(); });

/* ═════════ dial: cada dígito es una rueda que gira y arrastra a la siguiente ═════════ */
function Dial(host,fmt){
  this.n=el("span",{class:"odo",role:"img"}); host.insertBefore(this.n,host.firstChild);
  this.f=fmt; this.v=0; this.t=0; this.vel=0; this.k=0.0075; this.sig=""; this.ruedas=[]; var yo=this;
  tareas.push(function(dt){ return yo.paso(dt); });
}
Dial.prototype={
  a:function(v,ya){ if(!isFinite(v)) return; if(this.gira){ if(v===this.t) return; this.para(); } this.t=v; if(ya||!MOV) this.v=v; this.anda(this.v!==this.t); this.n.setAttribute("aria-label",this.f.txt(v)); this.pinta(); despierta(); },
  anda:function(si){ if(this._a!==si){ this._a=si; this.n.classList.toggle("anda",si); } }, /* capa propia solo mientras giran */
  para:function(){ (this.gira||[]).forEach(function(x){ x.cancel(); }); this.gira=null; this.anda(false); },
  /* de cero al valor, al entrar. El recorrido de cada rueda se calcula una vez y lo mueve la tarjeta gráfica: no se
     traba aunque la app esté ocupada armando el resto. El número tiene todos sus dígitos desde el principio, así
     nada se corre. Las cifras grandes se asientan primero; pesos y decenas giran más y frenan al final */
  rueda:function(v,ms){
    this.a(v,true); if(!MOV||!this.ruedas[0]||!this.ruedas[0].animate) return;
    var yo=this, c=this.ruedas.length, x=Math.round(Math.abs(v)*Math.pow(10,this.f.dec||0)), g=[];
    this.ruedas.forEach(function(b,i){
      var h=c>1?i/(c-1):1, fin=Math.floor(x/Math.pow(10,i)+1e-9)%10+10*Math.round((1-h)*3), dur=ms*(1-.36*h), n=Math.ceil(dur/30), kf=[], ant=0, j;
      function pon(p,u){ kf.push({transform:"translate3d(0,"+(-p*1.18).toFixed(4)+"em,0)",offset:u}); }
      if(!fin) return;
      for(j=0;j<=n;j++){ var u=j/n, p=fin*(1-Math.pow(1-u,3.4)), w=Math.floor(p/10+1e-9), a=Math.floor(ant/10+1e-9);
        if(w>a){ var uc=1-Math.pow(1-w*10/fin,1/3.4); if(uc<=u){ pon(10,uc); pon(0,uc); } } /* da la vuelta: del 0 de abajo al de arriba, que son iguales */
        pon(p-w*10,u); ant=p; }
      g.push(b.animate(kf,{duration:dur,easing:"linear"})); });
    this.gira=g; this.anda(true); var ult=g[0]; g.forEach(function(q){ if(q.effect.getTiming().duration>ult.effect.getTiming().duration) ult=q; }); if(ult) ult.onfinish=function(){ if(yo.gira===g){ yo.gira=null; yo.anda(false); } }; },
  paso:function(dt){
    if(this.v===this.t) return false;
    var u=this.f.dec?0.005:0.5, d=this.t-this.v;
    this.v+=d*(1-Math.exp(-dt*this.k)); if(Math.abs(this.t-this.v)<u*0.6) this.v=this.t;
    this.pinta(); if(this.v===this.t) this.anda(false); return this.v!==this.t; },
  pinta:function(){
    var dec=this.f.dec||0, x=Math.abs(this.v)*Math.pow(10,dec), meta=Math.round(Math.abs(this.t)*Math.pow(10,dec)), fijo=this.v===this.t; if(fijo) x=Math.round(x);
    var cifras=Math.max(dec+1,String(Math.floor(x+1e-6)).length), neg=this.v<0&&x>=1, sig=cifras+(neg?"n":"p"), i;
    if(sig!==this.sig){ this.sig=sig; this.arma(cifras,neg); }
    for(i=0;i<cifras;i++){
      var p=Math.pow(10,i), base=Math.floor(x/p+1e-9)%10, resto=(x%p)/p, pos;
      if(i===0) pos=x%10; else pos=base+Math.max(0,resto*Math.pow(10,Math.min(i,1))-(Math.pow(10,Math.min(i,1))-1));
      /* al acercarse al destino, cada rueda se va asentando derecha en su dígito */
      var fin=Math.floor(meta/p+1e-9)%10, cerca=lim(Math.abs(meta-x)/(p*.1),0,1), dif=((pos-fin+15)%10)-5; pos=(fin+dif*cerca+10)%10;
      this.ruedas[i].style.transform="translateY("+(-pos*1.18).toFixed(3)+"em)";
    } },
  arma:function(c,neg){
    var n=this.n, i; A.clear(n); this.ruedas=[]; n.appendChild(el("i",{text:(neg?"−":this.f.mas&&this.t>0?"+":"")+"$"}));
    for(i=c-1;i>=0;i--){
      var b=el("b"); for(var j=0;j<11;j++) b.appendChild(el("u",{text:String(j%10)}));
      n.appendChild(el("i",{class:"r"},[b])); this.ruedas[i]=b;
      var e=i-(this.f.dec||0); if(this.f.dec&&e===0) n.appendChild(el("i",{text:this.f.coma}));
      else if(e>0&&e%3===0) n.appendChild(el("i",{text:this.f.miles}));
    } }
};
var FCLP={txt:A.clp,miles:"."}, FUSD={txt:A.usd,dec:2,coma:".",miles:","}, FDIF={txt:mclp,miles:".",mas:true};

/* ═════════ cielo: un shader. Hora real, clima según tu cartera ═════════ */
var cielo=el("div",{id:"cielo","aria-hidden":"true"}), lz=el("canvas"),
    mz=el("canvas"), MAR=window.MAR, mar=!!(MAR&&MAR.inicia(mz)), /* palmeras, velero e isla: vivo/mar.js. Sin WebGL quedan las imágenes de antes */
    pd=el("div",{class:"palma pd"},mar?[]:[el("img",{src:"vivo/palma-der.webp",alt:""})]),
    pi=el("div",{class:"palma pi"},mar?[]:[el("img",{src:"vivo/palma-izq.webp",alt:""})]), velo=el("div",{class:"velo"}), lienzos=el("div",{class:"lienzos"});
if(mar){ H.classList.add("conmar"); mz.addEventListener("webglcontextlost",function(e){ e.preventDefault(); MAR.pierde(); }); mz.addEventListener("webglcontextrestored",function(){ MAR.inicia(mz); mide(); }); }
(mar?[lz,mz]:[lz,pi,pd]).forEach(function(n){ lienzos.appendChild(n); }); cielo.appendChild(lienzos); cielo.appendChild(velo); D.body.insertBefore(cielo,D.body.firstChild);
var FS=[
"precision highp float;uniform vec2 R;uniform float T,h0,tor,pan,est,ola,nub,A,tp;uniform vec2 sol;uniform vec3 c0,c1,c2,cs,cw;",
"float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
"float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}",
"float F(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*N(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}",
"vec3 cie(vec2 p,float dd){float y=clamp((p.y-tp)/max(h0-tp,.05),0.,1.);vec3 c=mix(c0,c1,smoothstep(0.,.66,y));c=mix(c,c2,smoothstep(.48,1.,y));",
" float d=length(p-sol);",
" if(est>.01){vec2 g=(p+vec2(pan*.1,0.))*46.;vec2 id=floor(g);float r=H(id);vec2 q=fract(g)-.5-(vec2(H(id+3.),H(id+7.))-.5)*.7;c+=est*step(.88,r)*smoothstep(.09,.0,length(q))*(.55+.45*sin(T*(.6+r)+r*60.))*(1.-y)*(1.-tor);}",
" c=1.-(1.-c)*(1.-cs*(.40*exp(-d*7.)+.26*exp(-d*2.3))*(1.-.8*tor));",
" vec2 u=vec2((p.x+pan*.3)*1.7+T*.012,p.y*6.2-T*.003);float w=F(u+vec2(0.,F(u*.6+T*.01)*1.1));",
" float a=smoothstep(mix(.60,.30,nub),mix(.86,.62,nub),w)*smoothstep(-.05,.3,y);",
" vec3 k=mix(mix(c1,c2,.62)+cs*.22*exp(-d*2.6),mix(vec3(.13,.15,.22),c0,.35)*(.7+.6*w),tor);",
" float disco=dd*smoothstep(.0605,.0570,d);c=mix(c,mix(vec3(1.,.992,.95),min(cs*vec3(1.03,.93,.80),1.),clamp((p.y-sol.y)*9.+.42,.05,.95)),disco*(1.-.85*tor));",
" return mix(c,k,a*mix(.5,.93,tor)*(1.-disco*.55));}",
"void main(){float y=(A-gl_FragCoord.y)/R.y;vec2 p=vec2(gl_FragCoord.x/R.y,y);vec3 c;",
" float hz=h0+ola*.006*sin(p.x*17.+T*1.3)+ola*.004*sin(p.x*31.-T*1.9);",
" if(y<hz)c=cie(p,1.);else{float t=(y-hz)/max(1.+tp-hz,.12);float z=1./(t+.045),u=min(t,1.);",
"  float r1=N(vec2(p.x*z*.9+T*.10,z*2.6+T*(.35+ola*.5))),r2=N(vec2(p.x*(z*2.3+5.)-T*.16,z*5.2+t*26.+T*(.5+ola*.8)));float r=mix(r1,r2,.6);",
"  vec2 q=vec2(p.x+(r-.5)*(.03+.16*u)*(1.+ola),hz-(y-hz)*.72-(r-.5)*.05*(1.+ola));",
"  c=mix(t>1.02?mix(c0,c1,.4):cie(vec2(q.x,max(q.y,0.)),0.),cw,clamp(.30+.62*t,0.,.95));",
"  float b=exp(-abs(p.x-sol.x)/(.028+.22*u));c+=cs*b*smoothstep(.52,.80,r2+.12*(1.-u))*(1.-u*.55)*.75*(1.-.85*tor);",
"  c+=vec3(.5,.55,.65)*ola*.16*smoothstep(.70,.86,r2)*(1.-u);float an=1.6/R.y;if(y-hz<an)c=mix(cie(vec2(p.x,hz),1.),c,(y-hz)/an);}",
" if(tor>.4){vec2 g=vec2(p.x*62.+y*9.,y*2.6-T*3.4+H(vec2(floor(p.x*62.+y*9.),1.))*9.);float l=smoothstep(.16,.0,abs(fract(g.x)-.5))*step(.80,H(floor(g)))*smoothstep(0.,.5,fract(g.y));c+=vec3(.55,.62,.75)*l*.22*smoothstep(.4,.8,tor);}",
" gl_FragColor=vec4(c+(H(gl_FragCoord.xy+fract(T))-.5)/160.,1.);}"].join("\n");
var gl=null, U={}, W=innerWidth, HH=innerHeight, esc=1, t0=performance.now();
function iniciaGL(){
  try{ gl=lz.getContext("webgl",{alpha:false,antialias:false,depth:false,powerPreference:FINO?"high-performance":"default"}); }catch(e){}
  if(!gl) return;
  try{ var ig=gl.getExtension("WEBGL_debug_renderer_info"); GPU=ig?String(gl.getParameter(ig.UNMASKED_RENDERER_WEBGL)):""; SOFT=/swiftshader|llvmpipe|basic render|software/i.test(GPU); }catch(e){}
  function sh(t,s){ var o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost()) console.warn("cielo",gl.getShaderInfoLog(o)); return o; }
  var p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)){ gl=null; return; } gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p,0,"a"); var l=gl.getAttribLocation(p,"a"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  ["R","T","h0","tor","pan","est","ola","nub","A","tp","sol","c0","c1","c2","cs","cw"].forEach(function(k){ U[k]=gl.getUniformLocation(p,k); });
}
lz.addEventListener("webglcontextlost",function(e){ e.preventDefault(); gl=null; });
lz.addEventListener("webglcontextrestored",function(){ iniciaGL(); mide(); });
/* en computador todo se mueve a la frecuencia del monitor; en el teléfono, en reposo, más lento para cuidar la batería */
/* en el teléfono la página la desliza el sistema y el cielo la seguía desde aquí, dos o tres cuadros atrás. Por eso los lienzos
   miden más que la pantalla (DES de sobra, para abajo) y una animación atada al scroll de Inicio los mueve al mismo paso del dedo.
   Aquí todo se calcula como se ve en pantalla y al dibujar se le suma lo que el lienzo ya subió: subido() */
var PLANO=false, DES=0, altoC=innerHeight;
var calidad=1, FINO=matchMedia("(hover:hover) and (pointer:fine)").matches, GPU="", SOFT=false, PLENO=false;
function mide(){ W=innerWidth; HH=innerHeight; var m=Math.sqrt(300000/(W*HH))*calidad; esc=Math.min(1,m); altoC=HH+(PLANO?DES:0); lz.width=Math.round(W*esc); lz.height=Math.round(altoC*esc);
  if(gl) gl.viewport(0,0,lz.width,lz.height); if(mar) MAR.mide(W,altoC,SOFT?.6:devicePixelRatio,altoC/HH); }
PLANO=!FINO&&!!(window.CSS&&CSS.supports&&CSS.supports("animation-timeline","--x")&&CSS.supports("timeline-scope","--x")&&CSS.supports("animation-range","0px 9px"));
function subido(sc){ return PLANO?lim(sc,0,DES):0; }
function largoPlano(hz){ if(!PLANO) return; var d=Math.ceil(lim(hz+HH*.09,HH*.5,HH*1.15)/16)*16; if(d===DES) return; DES=d; H.style.setProperty("--des",d+"px"); H.classList.add("cielofijo"); mide(); }
function sinPlano(){ if(!PLANO) return; PLANO=false; H.classList.remove("cielofijo"); mide(); toca(600); }
iniciaGL(); mide();

function rgb(h){ var n=parseInt(h.slice(1),16); return [(n>>16)/255,((n>>8)&255)/255,(n&255)/255]; }
/* [arriba, medio, horizonte, sol, mar, estrellas] */
var PAL={ noche:["#050a1e","#131a4a","#40306f","#dbe4ff","#050b1f",1], alba:["#141d5a","#6b459c","#f58f84","#ffd29a","#241a4a",.25],
  dia:["#0c3a88","#2c74bd","#6cb4d6","#fff0c4","#082f58",0], ocaso:["#1b2b94","#8a3cbf","#ff7a62","#ffc24a","#260f49",.12] };
Object.keys(PAL).forEach(function(k){ PAL[k]=PAL[k].map(function(c){ return typeof c==="string"?rgb(c):c; }); });
var MQL=matchMedia("(prefers-color-scheme: light)");
function claro(){ var t=H.getAttribute("data-theme"); return t==="light"||(t!=="dark"&&MQL.matches); }
/* en qué pestaña va la tira (con decimales). Se lee al moverse, no en cada cuadro: preguntarlo obliga a recalcular la página */
var TIRA=null; function tira(){ if(TIRA===null) TIRA=main.scrollLeft/Math.max(1,main.clientWidth); return TIRA; }
function paleta(){
  var d=new Date(), h=d.getHours()+d.getMinutes()/60, doy=(d-new Date(d.getFullYear(),0,0))/864e5, k=Math.cos((doy+10)/365.25*2*Math.PI);
  var sale=7.15-.6*k, pone=19.3+1.6*k; /* salida y puesta del sol en Santiago, aproximadas */
  var fijo=lee1("cielo"); if(fijo) h=fijo==="dia"?13:fijo==="ocaso"?pone:0; /* en Ajustes se puede dejar un momento fijo */
  var P=[[0,"noche"],[sale-1.4,"noche"],[sale,"alba"],[sale+2.2,"dia"],[pone-3,"dia"],[pone-.4,"ocaso"],[pone+.6,"ocaso"],[pone+1.9,"noche"],[24.1,"noche"]], i=0;
  while(i<P.length-2&&h>=P[i+1][0]) i++;
  var t=suave(P[i][0],P[i+1][0],h), a=PAL[P[i][1]], b=PAL[P[i+1][1]], L=claro()&&MODO!=="cuento"; /* de día claro el cielo es pastel; el cuento usa siempre los colores plenos */
  return a.map(function(c,j){ if(j===5) return L?0:mez(c,b[5],t);
    return c.map(function(z,m){ var q=mez(z,b[j][m],t); return L&&j!==3?mez(q,[.95,.97,1][m],j===4?.62:j===2?.5:.6):q; }); });
}
var palQ=paleta(), pal=palQ.map(function(c){ return typeof c==="number"?c:c.slice(); }), palT=0;

/* estado del cielo: lo que se ve (E) persigue a lo que se quiere (Q) */
var E={tor:0,nub:.15,ola:.1,h:.62,sx:.8,sy:.78,velo:0}, Q={tor:0,nub:.15,ola:.1,h:.62,sx:.8,sy:.5,velo:0};
var MODO="", CLIMA={tor:0,nub:.2}, main=D.querySelector("main"), vi=$("v-inicio"), abierto=false, ultimoTiempo=0, costo=[], activo=0;
function clima(p){ /* p: cambio del día en % */
  if(!isFinite(p)) return {tor:0,nub:.2,n:"Cielo tranquilo"};
  if(p>=1) return {tor:0,nub:0,n:"Cielo despejado"}; if(p>=0) return {tor:0,nub:.18,n:"Cielo claro"};
  if(p>-1) return {tor:.22,nub:.55,n:"Nublado"}; if(p>-2.5) return {tor:.55,nub:.85,n:"Lluvia"}; return {tor:.9,nub:1,n:"Tormenta"};
}
var SOL={i:0,x:240,y:100,salta:false}, MARGEN=[26,50];
var ESC={top:0,left:0,w:300,h:300,hz:200}; /* el escenario de la portada, medido una vez */
function mideEsc(){ var s=$("labStage"); if(!s) return; var y=0, x=0, n=s; /* con offset: las animaciones de entrada no lo mueven */
  while(n&&n!==vi){ y+=n.offsetTop; x+=n.offsetLeft; n=n.offsetParent; } if(!n){ y-=vi.offsetTop; x-=vi.offsetLeft; }
  MARGEN[1]=innerHeight<500?112:50; ESC={top:y,left:x,w:s.offsetWidth,h:s.offsetHeight}; ESC.hz=ESC.top+ESC.h-86; if(ESC.h>50) largoPlano(ESC.hz); }
/* la pantalla de carga usa el mismo horizonte; antes de que lleguen los datos la portada es más baja y no sirve */
var listoHz=false;
function avisaHz(){ if(!(ESC.h>50&&A.totals().all>0)) return; var y=Math.round(ESC.hz); H.style.setProperty("--ldhz",y+"px"); try{ localStorage.setItem("mesa_hz",JSON.stringify([innerWidth,innerHeight,y])); }catch(e){} }
var OBJ={}; /* metas forzadas por un modo (cuento, tormenta) */
function veloDe(sc,lejos){ return Math.max(lejos*.66,suave(.05,.62,sc/HH)*.62); }
function pinta(dt,ts){
  if(!gl){ return false; }
  var pos=tira(), lejos=Math.min(1,Math.abs(pos-2)), sc=vi.scrollTop;
  var hz=(ESC.hz-sc)/HH, asp=W/HH;
  Q.h=mez(hz,.3,lejos); var ix=(ESC.left+SOL.x)/HH, iy=(ESC.top+SOL.y-sc)/HH;
  Q.sx=ix+(2-pos)*asp*.16; Q.sy=mez(iy,.2,lejos);
  Q.velo=veloDe(sc,lejos); Q.tor=CLIMA.tor; Q.nub=CLIMA.nub; Q.ola=.12+CLIMA.tor*.5;
  if(H.getAttribute("data-view")==="ajustes") Q.velo=.6;
  for(var k in OBJ) Q[k]=OBJ[k];
  var a=1-Math.exp(-dt*.0042), b=MODO||SOL.salta?1-Math.exp(-dt*.0065):1;
  if(ts-ultimoTiempo<0||!MOV) a=b=1;
  ["tor","nub","ola"].forEach(function(z){ E[z]+=(Q[z]-E[z])*a; });
  ["h","sx","sy","velo"].forEach(function(z){ E[z]+=(Q[z]-E[z])*b; });
  if(ts-palT>60000||!palT){ palT=ts; palQ=paleta(); }
  palQ.forEach(function(c,j){ if(typeof c==="number") pal[j]+=(c-pal[j])*a; else c.forEach(function(z,m){ pal[j][m]+=(z-pal[j][m])*a; }); });
  var idx=E.h>-.35;
  velo.style.opacity=E.velo.toFixed(3);
  var py=(E.h*HH), s=subido(sc), tp=lejos*s/HH;
  if(mar) escenaMar(dt,ts,pos,lejos,sc,py);
  else{
  pd.style.transform="translate3d("+(lejos*36)+"px,"+(Math.min(0,(py-ESC.hz))*.55).toFixed(1)+"px,0)";
  pi.style.transform="translate3d("+(-lejos*46)+"px,"+(py-pi.offsetWidth*1.16).toFixed(1)+"px,0)";
  if(MOV){ var bz=ts/1000, b1=Math.sin(bz*.45), b2=Math.sin(bz*.37+1); pd.firstChild.style.transform="rotate("+(b1*1.25+.15).toFixed(3)+"deg) skewY("+(b1*.65).toFixed(3)+"deg)"; pi.firstChild.style.transform="rotate("+(b2*1.25+.15).toFixed(3)+"deg) skewY("+(b2*.65).toFixed(3)+"deg)";
    if(lejos<.5&&barco) barco.firstChild.style.transform="rotate("+(Math.sin(bz*.75)*5).toFixed(2)+"deg) translateY("+(Math.sin(bz*.75)*-1.3).toFixed(2)+"px)"; }
  }
  if(!idx) return false; /* bajo el agua ya no se dibuja */
  gl.uniform2f(U.R,lz.width,HH*esc); gl.uniform1f(U.A,lz.height); gl.uniform1f(U.tp,tp); gl.uniform1f(U.T,MOV?(ts-t0)/1000%4000:8); gl.uniform1f(U.h0,E.h+s/HH); gl.uniform1f(U.tor,E.tor*(claro()&&MODO!=="cuento"?.55:1)); gl.uniform1f(U.pan,pos-2);
  gl.uniform1f(U.est,pal[5]); gl.uniform1f(U.ola,E.ola); gl.uniform1f(U.nub,E.nub); gl.uniform2f(U.sol,E.sx,E.sy+s/HH);
  gl.uniform3fv(U.c0,pal[0]); gl.uniform3fv(U.c1,pal[1]); gl.uniform3fv(U.c2,pal[2]); gl.uniform3fv(U.cs,pal[3]); gl.uniform3fv(U.cw,pal[4]);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return true;
}
/* tamaños de la escena según la pantalla: s barco, i isla (medio ancho) */
function medMar(){ var c=HH<500, g=W>=700&&!c; return {s:c?50:g?104:66, i:c?56:g?126:64, g:g, c:c}; }
var MR={x:null,v:0,ya:-.42};
function escenaMar(dt,ts,pos,lejos,sc,py){
  var m=medMar(), T=MOV?ts/1000:9, corr=(2-pos)*W*.16, est=pal[5], L=claro()&&MODO!=="cuento", noche=lim(est*1.05+(est>.04?.1:0),0,1), dia=L?.86:1-suave(0,.11,est), hay=RUTA.n>0||META, tor=E.tor;
  var hx=bx===null?xBarco(.04):bx; if(MR.x===null||!MOV) MR.x=hx; var dx=(hx-MR.x)*(1-Math.exp(-dt*(MODO==="viaje"||MODO==="torm"?.006:.0021))); MR.x+=dx; MR.v+=(lim(dx/Math.max(1,dt)*14,-1,1)-MR.v)*.12;
  /* el velero gira para donde va y se escora con el viento y las olas */
  var quiere=MR.v<-.07?Math.PI+.42:-.42; if(MR.v<-.07||MR.v>.03||Math.abs(MR.v)<.004) MR.ya+=(quiere-MR.ya)*(1-Math.exp(-dt*.0032));
  var ola=1+E.ola*2.4+tor*2, bob=Math.sin(T*1.05)*m.s*.013*ola;
  if(barco&&Math.abs((MR.dom||-999)-MR.x)>.15){ MR.dom=MR.x; barco.style.transform="translate3d("+(MR.x-24).toFixed(1)+"px,0,0)"; }
  var s=subido(sc), sube=s*(1-lejos), arr=(py+sube-ESC.hz)*.18-sube; /* las palmeras están más cerca: se mueven menos que el mar al deslizar */
  var P=m.g?[{k:"alta",x:W*.062,y:py-HH*.36,s:HH*.2,ph:1},{k:"baja",x:W*.012,y:py-HH*.2,s:HH*.145,ph:3.2},{k:"cuelga",x:W*.992,y:-HH*.05,s:HH*.36,ph:5}]
    :[{k:"alta",x:W*(m.c?.05:.085),y:py-(m.c?150:196),s:m.c?66:92,ph:1},{k:"baja",x:-W*.02,y:py-(m.c?84:104),s:m.c?50:66,ph:3.2},{k:"cuelga",x:W*1.05,y:-HH*.055,s:m.c?130:168,ph:5}];
  P.forEach(function(p,i){ if(i<2) p.x-=lejos*W*.05; else{ p.x+=lejos*W*.05; p.y+=arr; } p.y+=s; p.b=L?.3:0; });
  MAR.dibuja({T:T,hz:py+s,sx:E.sx*HH,sy:E.sy*HH+s,pal:pal,dia:dia,noche:noche,tor:tor,quieto:!MOV,palmas:P,
    isla:E.h>1.15||!abierto?null:{x:ESC.left+ESC.w-m.i*.8+corr*.82,y:py+s+1.5,s:m.i},
    barco:E.h>1.15||!abierto||!hay?null:{x:ESC.left+MR.x+corr,y:py+s+m.s*.1+bob,s:m.s,ya:MR.ya+Math.sin(T*.33)*.07,ro:(Math.sin(T*.8)*.035+.05)*ola*(Math.cos(MR.ya)>0?1:-1),ca:Math.sin(T*1.05+.9)*.022*ola,vel:MR.v+(MR.v<0?-.12:.12)}});
}
/* en reposo va a ~24 cuadros por segundo; con el dedo encima, a todo lo que dé la pantalla */
var ultCielo=0, desliza=0, prueba=0, pruebas=0;
function toca(ms){ activo=Math.max(activo,performance.now()+(ms||900)); despierta(); }
var ABq=0, tapado=false; /* true cuando una ficha cubre todo */
tareas.push(function(dt,ts){
  if(tapado||AB||!MODO&&performance.now()<ABq) return false; /* con el menú abierto el cielo queda quieto: está oscurecido y así todo el cuadro es para el menú */
  var mov=PLENO||ts<activo||MODO==="viaje", d=ts-ultCielo;
  if(!MOV&&!mov) return false;
  if(!mov){ var cada=H.getAttribute("data-view")!=="inicio"?70:ts<desliza?32:41; if(d<cada-6) return cada-d; }
  ultCielo=ts; var sigue=pinta(Math.min(d,60),ts);
  return (mov&&(sigue||ts<activo))||MODO!==""?true:sigue?40:false;
});
main.addEventListener("scroll",function(e){ if(e.target===main){ TIRA=null; toca(700); } },{passive:true});
Array.prototype.forEach.call(D.querySelectorAll("main>.view"),function(v){ v.addEventListener("scroll",function(){ barra(v);
  if(PLANO&&v===vi&&pruebas<3){ clearTimeout(prueba); prueba=setTimeout(comprueba,350); }
  if(!PLANO||MODO||SOL.salta) return toca(300);
  if(v!==vi) return; /* las otras pestañas no mueven el cielo */
  var sc=vi.scrollTop; if(sc<0) return toca(300); /* el rebote de arriba no lo cubre la animación */
  desliza=performance.now()+300; if(H.getAttribute("data-view")==="inicio"&&OBJ.velo===undefined){ E.velo=veloDe(sc,Math.min(1,Math.abs(tira()-2))); velo.style.opacity=E.velo.toFixed(3); } despierta(); },{passive:true}); });
/* si el navegador dice que sabe atar la animación pero no lo hace, se vuelve al método de antes */
function comprueba(){ if(!PLANO||pruebas>=3) return; var sc=vi.scrollTop; if(sc<=40) return; pruebas++; var t=getComputedStyle(lienzos).transform, y=t==="none"?0:+(t.match(/-?[\d.]+(?=\)$)/)||[0])[0]; if(Math.abs(y+subido(sc))>3) sinPlano(); }
addEventListener("resize",function(){ TIRA=null; mide(); mideEsc(); trazaRuta(); toca(900); });
new MutationObserver(function(){ palT=0; toca(600); }).observe(H,{attributes:true,attributeFilter:["data-theme","data-view"]});

/* ═════════ portada ═════════ */
var hero=vi.querySelector("header.hero"), ltot=el("div",{class:"ltot num"}), cuando=el("div",{class:"lwhen","aria-live":"off"});
ltot.appendChild(el("small",{text:"CLP"})); hero.insertBefore(ltot,hero.firstChild); hero.insertBefore(cuando,$("dayLine"));
var total=new Dial(ltot,FCLP);
var NS="http://www.w3.org/2000/svg";
function sv(t,a){ var n=D.createElementNS(NS,t); for(var k in a) n.setAttribute(k,a[k]); return n; }
var ruta=sv("svg",{class:"ruta","aria-hidden":"true"}), base=sv("path",{class:"base"}), viva=sv("path",{class:"viva"}), cp=sv("clipPath",{id:"lcp"}), cpr=sv("rect",{x:0,y:-60,width:0,height:900});
cp.appendChild(cpr); ruta.appendChild(cp); viva.setAttribute("clip-path","url(#lcp)"); ruta.appendChild(base); ruta.appendChild(viva);
var bsol=el("button",{class:"lsol",type:"button",role:"slider","aria-label":"Volver en el tiempo"}), pista=el("div",{class:"lpista"}), rango=el("div",{class:"lrango",role:"group","aria-label":"Período"});
var bdia=el("button",{type:"button"},[D.createTextNode("Tu día")]), btor=el("button",{type:"button"},[D.createTextNode("¿Y si cae?")]);
bdia.insertBefore(svg(["M12 4v2","M5.6 6.6L7 8","M18.4 6.6L17 8","M7.5 15a4.5 4.5 0 0 1 9 0","M3 15h18","M7 19h10"]),bdia.firstChild);
btor.insertBefore(svg(["M7 15.5a4 4 0 0 1 .4-8A5.5 5.5 0 0 1 18 9a3.4 3.4 0 0 1-.4 6.5","M12.5 11l-2.5 4.5h3.5L11 20"]),btor.firstChild);
var esce=el("div",{class:"lstage",id:"labStage"},[ruta,rango,pista,bsol,el("div",{class:"lacc"},[bdia,btor])]); hero.appendChild(esce);

/* tu cartera de hoy, hacia atrás: mismas posiciones, mismo dólar y mismas cuentas, con los cierres de cada día */
function porTicker(){
  var m={}; S.holdings.forEach(function(h){ var tk=String(h.ticker||"").toUpperCase(), v=A.holdValue(h); if(!tk||!isFinite(v.qty)) return;
    var o=m[tk]||(m[tk]={tk:tk,qty:0,clp:0,usd:0,cost:0,pl:0,q:v.q,px:v.px,filas:0,cok:true}); o.qty+=v.qty; o.filas++;
    if(isFinite(v.vClp)) o.clp+=v.vClp; if(isFinite(v.vUsd)) o.usd+=v.vUsd; if(isFinite(v.cost)){ o.cost+=v.cost; o.pl+=v.pl||0; } else o.cok=false; });
  return Object.keys(m).map(function(k){ return m[k]; });
}
var RUTA={v:[],f:[],n:0}, RNG=252;
/* sesiones de la bolsa de Nueva York: así cada cierre calza con su día. Si la cuenta no coincide, la fecha se da como aproximada */
var FER={}, SES={};
function feriados(y){
  if(FER[y]) return FER[y]; var o={}, d=function(m,n){ return new Date(y,m,n,12); }, k=function(x){ return x.getFullYear()+"-"+x.getMonth()+"-"+x.getDate(); };
  function nth(m,wd,n){ var x=d(m,1); x.setDate(1+(wd-x.getDay()+7)%7+7*(n-1)); return x; }
  function obs(m,n){ var x=d(m,n), w=x.getDay(); if(w===6) x.setDate(n-1); if(w===0) x.setDate(n+1); return x; }
  var a=y%19,b=Math.floor(y/100),c=y%100,e=Math.floor(b/4),g=Math.floor((b-Math.floor((b+8)/25)+1)/3),h=(19*a+b-e-g+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),q=h+l-7*m+114;
  var vie=new Date(y,Math.floor(q/31)-1,q%31+1-2,12), may=d(4,31); may.setDate(31-(may.getDay()+6)%7);
  [nth(0,1,3),nth(1,1,3),vie,may,obs(5,19),obs(6,4),nth(8,1,1),nth(10,4,4),obs(11,25)].forEach(function(x){ o[k(x)]=1; });
  if(d(0,1).getDay()!==6) o[k(obs(0,1))]=1; o.k=k; return FER[y]=o; }
function sesiones(h){ if(!h||!h.from||!h.to||!h.c) return null; var id=h.from+h.to+h.c.length; if(id in SES) return SES[id];
  var x=new Date(h.from+"T12:00"), z=new Date(h.to+"T12:00"), o=[], F; if(isNaN(x)||isNaN(z)||z-x>2e11) return SES[id]=null;
  while(x<=z){ F=feriados(x.getFullYear()); if(x.getDay()%6&&!F[F.k(x)]) o.push(+x); x.setDate(x.getDate()+1); } return SES[id]=o.length===h.c.length?o:null; }
function historia(max){
  var fx=A.fxRate(), t=A.totals(), ps=porTicker().filter(function(p){ return p.clp>0; }), n=max, a=0, b=0;
  if(!isFinite(fx)||!(t.all>0)||!ps.length) return null;
  /* la curva de un mes usa tu total real apenas hay 20 días guardados; las más largas todavía se reconstruyen con lo que tienes hoy */
  if(max<=22){ var lim1=Date.now()-32*864e5, rl=(S.historia||[]).filter(function(h){ return A.num(h.t)>0&&+new Date(h.__id+"T12:00")>lim1; }).sort(function(p,q){ return p.__id<q.__id?-1:1; });
    if(rl.length>=20){ var rv=rl.map(function(h){ return A.num(h.t); }), rf=rl.map(function(h){ return +new Date(h.__id+"T12:00"); }); rv.push(t.all); rf.push(Date.now()); return {v:rv,f:rf,n:rv.length,ex:true,con:[],fx:fx,caja:t.cash,m:rv.length-1,real:true}; } }
  var con=ps.map(function(p){ return {p:p,c:A.closesOf(p.tk)}; });
  con.forEach(function(o){ if(o.c.length>=20) n=Math.min(n,o.c.length); });
  if(!con.some(function(o){ return o.c.length>=20; })) return null;
  con.forEach(function(o){ var h=S.history[o.p.tk]; if(h&&h.from&&h.to&&!b){ a=+new Date(h.from+"T12:00"); b=+new Date(h.to+"T12:00"); a=b-(b-a)*(n-1)/(o.c.length-1); } });
  var v=[], f=[], ex=null; con.forEach(function(o){ var z=o.c.length>=n&&sesiones(S.history[o.p.tk]); if(z&&!ex) ex=z.slice(-n); });
  for(var i=0;i<n;i++){ var s=t.cash; con.forEach(function(o){ s+= o.c.length>=20 ? o.p.qty*o.c[o.c.length-n+i]*fx : o.p.clp; }); v.push(s); f.push(ex?ex[i]:a+(b-a)*i/(n-1)); }
  v.push(t.all); f.push(Date.now()); return {v:v,f:f,n:v.length,ex:!!ex,con:con,fx:fx,caja:t.cash,m:n};
}

function px(i){ return MARGEN[0]+(ESC.w-MARGEN[0]-MARGEN[1])*(RUTA.n>1?i/(RUTA.n-1):1); }
function py(i){ var alto=54, bajo=ESC.h-86-52; if(!RUTA.n) return (alto+bajo)/2; var k=Math.floor(i), v=mez(RUTA.v[k],RUTA.v[Math.min(RUTA.n-1,k+1)],i-k); return bajo-(v-RUTA.lo)/((RUTA.hi-RUTA.lo)||1)*(bajo-alto); }
function trazaRuta(){
  if(!RUTA.n){ base.setAttribute("d",""); viva.setAttribute("d",""); SOL.x=ESC.w-MARGEN[1]; SOL.y=py(0); }
  else { var d="", paso=Math.max(1,RUTA.n/130); for(var i=0;i<RUTA.n-1;i+=paso) d+=(d?"L":"M")+px(i).toFixed(1)+" "+py(i).toFixed(1); d+="L"+px(RUTA.n-1).toFixed(1)+" "+py(RUTA.n-1).toFixed(1);
    base.setAttribute("d",d); viva.setAttribute("d",d); ponSol(SOL.i); }
  bsol.style.transform="translate3d("+SOL.x+"px,"+SOL.y+"px,0)";
}
function ponSol(i){ SOL.i=lim(i,0,RUTA.n-1); SOL.x=px(SOL.i); SOL.y=py(SOL.i); bsol.style.transform="translate3d("+SOL.x.toFixed(1)+"px,"+SOL.y.toFixed(1)+"px,0)";
  cpr.setAttribute("x",SOL.x); cpr.setAttribute("width",Math.max(0,ESC.w-SOL.x)); }
var FM=new Intl.DateTimeFormat("es-CL",{day:"numeric",month:"long"}), FY=new Intl.DateTimeFormat("es-CL",{month:"long",year:"numeric"});
var mesAnt="";
function leeViaje(){
  var i=Math.round(SOL.i), v=RUTA.v[i], hoy=RUTA.v[RUTA.n-1], f=new Date(RUTA.f[i]), d=hoy-v, p=v>0?d/v*100:0, fin=i>=RUTA.n-1;
  total.a(v); navega(v); A.clear(cuando);
  cuando.appendChild(D.createTextNode(fin?"Hoy":(RUTA.ex?"":"cerca del ")+FM.format(f)+(f.getFullYear()!==new Date().getFullYear()?" de "+f.getFullYear():"")));
  cuando.appendChild(el("span",{class:d>=0?"up":"dn",text:fin?"suelta para volver":"desde entonces "+mclp(d)+" ("+mpct(p)+")"}));
  viva.style.stroke=d>=0?"var(--up)":"var(--dn)";
  /* el clima de esos días: cuánto había caído desde su punto más alto */
  var alto=0; for(var k=0;k<=i;k++) alto=Math.max(alto,RUTA.v[k]); var c=(1-v/alto)*100; OBJ.tor=lim((c-1)/11,0,.92); OBJ.nub=lim(c/8,0,1); OBJ.ola=.1+OBJ.tor*.7;
  bsol.setAttribute("aria-valuenow",i); bsol.setAttribute("aria-valuetext",(fin?"Hoy":FM.format(f))+", "+A.clp(v));
  var m=FY.format(f); if(m!==mesAnt){ if(mesAnt) A.tick(); mesAnt=m; }
}
var vuelve=null, tViaje=0;
function empiezaViaje(){ if(!RUTA.n||MODO&&MODO!=="viaje") return false; if(vuelve){ vuelve.kill(); vuelve=null; } clearTimeout(tViaje); MODO="viaje"; guarda1("viajo",1); cuando.style.height=$("dayLine").offsetHeight+"px"; H.classList.add("viaje"); total.k=.016; mesAnt=""; toca(); return true; }
function terminaViaje(){
  function fin(){ vuelve=null; MODO=""; OBJ={}; H.classList.remove("viaje"); total.k=.0075; total.a(A.totals().all); toca(2500); }
  if(!MOV||!G){ ponSol(RUTA.n-1); fin(); return; }
  var o={i:SOL.i}, falta=(RUTA.n-1-SOL.i)/RUTA.n;
  vuelve=G.to(o,{i:RUTA.n-1,duration:.35+falta*1.1,ease:"power2.inOut",onUpdate:function(){ ponSol(o.i); leeViaje(); },onComplete:fin});
}
(function(){
  var dx=0, id=null;
  bsol.addEventListener("pointerdown",function(e){ if(!empiezaViaje()) return; id=e.pointerId; bsol.setPointerCapture(id); dx=e.clientX-SOL.x; leeViaje(); e.preventDefault(); });
  bsol.addEventListener("pointermove",function(e){ if(e.pointerId!==id) return; var w=ESC.w-MARGEN[0]-MARGEN[1]; ponSol((e.clientX-dx-MARGEN[0])/w*(RUTA.n-1)); leeViaje(); toca(); });
  function fin(e){ if(e.pointerId!==id) return; id=null; terminaViaje(); }
  bsol.addEventListener("pointerup",fin); bsol.addEventListener("pointercancel",fin);
  bsol.addEventListener("touchstart",function(e){ e.stopPropagation(); },{passive:true});
  bsol.addEventListener("keydown",function(e){ var k={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,PageDown:-21,PageUp:21}[e.key]; if(e.key==="Escape"||e.key==="End"){ if(MODO==="viaje") terminaViaje(); return; }
    if(!k) return; e.preventDefault(); if(!empiezaViaje()) return; ponSol(SOL.i+k); leeViaje(); clearTimeout(tViaje); tViaje=setTimeout(terminaViaje,2600); });
})();
[["1M",22],["6M",126],["1A",252]].forEach(function(r){ var b=el("button",{type:"button",text:r[0],"aria-pressed":r[1]===RNG?"true":"false"});
  b.onclick=function(){ if(MODO) return; RNG=r[1]; [].forEach.call(rango.children,function(x){ x.setAttribute("aria-pressed",x===b?"true":"false"); }); A.pick(); datosPortada(true); };
  rango.appendChild(b); });
var DIA={ch:0,p:NaN};
function delDia(){ return A.delDia(); }
var rAnt="";
function datosPortada(anima){
  var t=A.totals(); DIA=delDia(); var c=clima(DIA.pc); CLIMA=c;
  A.clear(pista); pista.appendChild(el("b",{text:c.n}));
  if(MODO==="viaje") return;
  var nr=historia(RNG); RUTA=nr||{v:[],f:[],n:0};
  if(RUTA.n){ RUTA.lo=Math.min.apply(null,RUTA.v); RUTA.hi=Math.max.apply(null,RUTA.v); bsol.setAttribute("aria-valuemin",0); bsol.setAttribute("aria-valuemax",RUTA.n-1); bsol.setAttribute("aria-valuenow",RUTA.n-1); bsol.setAttribute("aria-valuetext","Hoy, "+A.clp(t.all)); }
  if(window.UTIL) pista.appendChild(el("span",{class:"lbol",text:UTIL.bolsa()})); if(!lee1("viajo")&&RUTA.n) pista.appendChild(el("span",{text:"Arrastra el sol"}));
  bsol.style.display=RUTA.n?"":"none"; SOL.i=Math.max(0,RUTA.n-1); trazaRuta();
  if(anima&&MOV&&base.animate&&RUTA.n){ var L=base.getTotalLength(); base.animate([{strokeDasharray:L+" "+L,strokeDashoffset:-L},{strokeDasharray:L+" "+L,strokeDashoffset:0}],{duration:900,easing:"cubic-bezier(.4,0,.2,1)"}); }
  if(!MODO&&abierto) total.a(t.all); if(abierto) navega(t.all);
}
window.LABR=function(){ pegaK=""; leeMeta(); if(!abierto&&!listoHz&&A.totals().all>0){ listoHz=true; total.a(A.totals().all,true); } /* con su alto real desde ya */ mideEsc(); if(!abierto) avisaHz(); datosPortada(false); toca(1200);
  [].forEach.call(D.querySelectorAll("#hoy .hmv"),function(n){ n.setAttribute("role","button"); n.setAttribute("tabindex","0"); }); };
/* al entrar: amanece. El sol sale del mar mientras el total sube desde cero */
window.LABO=function(){
  if(abierto) return; abierto=true; leeMeta(); mideEsc(); avisaHz(); datosPortada(true); if(!MOV){ total.a(A.totals().all,true); toca(400); return; }
  E.h=(ESC.hz)/HH; E.sx=(ESC.left+SOL.x)/HH; E.sy=E.h+.1; E.tor=0; E.nub=.1; SOL.salta=true; total.rueda(A.totals().all,2500); toca(3400);
  setTimeout(function(){ SOL.salta=false; total.k=.0075; avisa(); },3200); setTimeout(function(){ if(!AB) armaAbanico(); },3700);
};
var fuentes=D.fonts&&D.fonts.ready; if(fuentes) fuentes.then(function(){ mideEsc(); trazaRuta(); });

/* ═════════ los efectos del video, adaptados: barra pegajosa con vidrio, foco de sol, inclinación ═════════ */
var pega=el("button",{class:"lpega",type:"button","aria-label":"Volver arriba"}), pegaA=el("b"), pegaB=el("span"), pegaT="", pegaK="", pegaOn=null;
pega.appendChild(pegaA); pega.appendChild(pegaB); pega.appendChild(svg(["M12 19V6","M6 11.5L12 5.5l6 6"])); D.body.appendChild(pega);
var NOM={mercado:"Mercado",cartera:"Cartera",inicio:"",plan:"Plan",gastos:"Gastos"};
function vista(){ return $("v-"+H.getAttribute("data-view")); }
function barra(v){
  if(v!==vista()) return; var k=H.getAttribute("data-view"), lim0=k==="inicio"?ESC.top-30:90, on=v.scrollTop>lim0&&!MODO;
  if(k==="inicio") H.classList.toggle("lbaja",vi.scrollTop>40);
  if(on!==pegaOn){ pegaOn=on; H.classList.toggle("pegada",on); } if(!on||pegaK===k) return; pegaK=k; var t=A.totals(), a=k==="inicio"?A.clp(t.all):NOM[k]||"", b=k==="inicio"?(isFinite(DIA.p)?mpct(DIA.p):""):A.clp(t.all);
  if(a+b+k!==pegaT){ pegaT=a+b+k; pegaA.textContent=a; pegaA.className=k==="inicio"?"plata":""; pegaB.textContent=b; pegaB.className=k==="inicio"?(DIA.p>=0?"up":"dn"):""; }
}
pega.onclick=function(){ var v=vista(); if(v) v.scrollTo({top:0,behavior:MOV?"smooth":"auto"}); };
new MutationObserver(function(){ var v=vista(); if(v&&NOM[H.getAttribute("data-view")]!==undefined) barra(v); else{ H.classList.remove("pegada"); pegaOn=null; } }).observe(H,{attributes:true,attributeFilter:["data-view"]});

(function(){
  if(!MOV) return;
  var fino=FINO, X=-999, Y=-999, sucio=false, prend=0, halo=null, hx=0, hy=0, hs=1, sobre=false, tarj=[], toque=0;
  /* foco: una luz de sol sigue al cursor (o al dedo) y enciende también los bordes de las tarjetas vecinas */
  /* las medidas se toman una vez por barrido, y las luces se mueven con transform: nada se vuelve a pintar */
  function visibles(){ var v=FI||MODO==="cuento"?null:vista(); tarj=v?[].filter.call(v.querySelectorAll("section>.card"),function(c){ var r=c._r=c.getBoundingClientRect(); return r.bottom>0&&r.top<innerHeight; }):[]; }
  function luz(){
    tarj.forEach(function(c){ var r=c._r, dx=Math.max(r.left-X,0,X-r.right), dy=Math.max(r.top-Y,0,Y-r.bottom), d=Math.sqrt(dx*dx+dy*dy), f=prend?lim(1-d/230,0,1):0, fz=c._foco;
      if(!f&&!(fz&&fz._f)&&!c._incl) return;
      if(!fz||!fz.isConnected){ fz=c._foco=el("i",{class:"lfoco","aria-hidden":"true"},[el("b"),el("u",{},[el("b")]),el("u",{},[el("b")]),el("u",{},[el("b")]),el("u",{},[el("b")]),el("s",{},[el("b")]),el("s",{},[el("b")]),el("s",{},[el("b")]),el("s",{},[el("b")])]); fz._r=parseFloat(getComputedStyle(c).borderTopLeftRadius)||0; fz.style.setProperty("--er",fz._r+"px"); c.appendChild(fz); }
      if(fz._f!==f){ fz._f=f; [].forEach.call(fz.querySelectorAll("b"),function(n){ n.style.opacity=f.toFixed(2); }); }
      if(f){ var x=X-r.left, y=Y-r.top, w=r.width, h=r.height, er=fz._r, q=fz.children; [[0,x,y],[1,x-er,y],[2,x-er,y-h+2],[3,x,y-er],[4,x-w+2,y-er],[5,x,y],[6,x-w+er,y],[7,x,y-h+er],[8,x-w+er,y-h+er]].forEach(function(z){ (z[0]?q[z[0]].firstChild:q[0]).style.transform="translate3d("+z[1].toFixed(0)+"px,"+z[2].toFixed(0)+"px,0)"; }); }
      /* inclinación hacia el cursor, solo en tarjetas chicas: inclinar una grande obliga a redibujarla entera */
      if(fino&&r.height<440){ var den=d===0&&prend, k=den?Math.min(4.5,1500/r.height):0, a=den?((Y-r.top)/r.height-.5)*-2:0, b=den?((X-r.left)/r.width-.5)*2:0, m=Math.sqrt(a*a+b*b), t=m*k>.05;
        if(t||c._incl){ if(t&&!c._incl){ c.style.willChange="rotate,transform"; c.parentNode.style.perspective="1100px"; } c.style.rotate=t?a.toFixed(3)+" "+b.toFixed(3)+" 0 "+(m*k).toFixed(2)+"deg":""; if(!t) setTimeout(function(){ if(!c._incl){ c.style.willChange=""; c.parentNode.style.perspective=""; } },400); c._incl=t; } } });
  }
  tareas.push(function(dt){
    var v=false; if(sucio){ sucio=false; luz(); }
    if(halo){ var k=1-Math.exp(-dt*.014), z=sobre?1.7:1; hx+=(X-hx)*k; hy+=(Y-hy)*k; hs+=(z-hs)*k; halo.style.transform="translate3d("+hx.toFixed(1)+"px,"+hy.toFixed(1)+"px,0) scale("+hs.toFixed(3)+")"; halo.style.opacity=prend?1:0; v=Math.abs(X-hx)+Math.abs(Y-hy)>.4||Math.abs(z-hs)>.01; }
    return v||sucio; });
  function va(x,y,t){ X=x; Y=y; if(!prend||performance.now()-toque>400){ toque=performance.now(); visibles(); } prend=1; sucio=true; if(halo) sobre=!!(t&&t.closest&&t.closest("button,a,.prow,.hmv,input,select,[role=button]")); despierta(); }
  function sale(){ prend=0; sucio=true; despierta(); }
  if(fino){ H.classList.add("fino"); halo=el("div",{class:"lhalo","aria-hidden":"true"}); D.body.appendChild(halo);
    addEventListener("pointermove",function(e){ if(e.pointerType!=="touch"){ if(!prend){ hx=e.clientX; hy=e.clientY; } va(e.clientX,e.clientY,e.target); } },{passive:true}); D.documentElement.addEventListener("pointerleave",sale); }
  addEventListener("touchstart",function(e){ var t=e.touches[0]; va(t.clientX,t.clientY,e.target); },{passive:true});
  addEventListener("touchmove",function(e){ var t=e.touches[0]; if(prend) va(t.clientX,t.clientY,null); },{passive:true});
  ["touchend","touchcancel"].forEach(function(k){ addEventListener(k,sale,{passive:true}); });
  main.addEventListener("scroll",function(){ tarj=[]; toque=0; },{passive:true});
})();

/* ═════════ arrastrar hacia abajo para cerrar ═════════ */
function tirar(asa,panel,cierra,clip){
  var y0=0,t=0,id=null,dy=0;
  asa.addEventListener("pointerdown",function(e){ if(e.target.closest("button")) return; id=e.pointerId; asa.setPointerCapture(id); y0=e.clientY; t=e.timeStamp; dy=0; panel.style.transition="none"; });
  asa.addEventListener("pointermove",function(e){ if(e.pointerId!==id) return; dy=Math.max(0,e.clientY-y0);
    if(clip){ var k=Math.min(1,dy/500); panel.style.transform="translateY("+dy*.7+"px) scale("+(1-k*.16)+")"; panel.style.clipPath=panel.style.webkitClipPath="inset(0 0 0 0 round "+(k*60+dy*.1).toFixed(0)+"px)"; } else panel.style.transform="translateY("+dy+"px)"; });
  function fin(e){ if(e.pointerId!==id) return; id=null; var v=dy/Math.max(1,e.timeStamp-t); panel.style.transition=""; if(dy>120||v>.55&&dy>30) cierra(); else { panel.style.transform=""; if(clip) panel.style.clipPath=panel.style.webkitClipPath="inset(0 0 0 0 round 0px)"; } }
  asa.addEventListener("pointerup",fin); asa.addEventListener("pointercancel",fin);
}

/* ═════════ ficha ═════════ */
var FI=null, FR=126;
function rectDe(n){ var r=n.getBoundingClientRect(); return "inset("+Math.max(0,r.top)+"px "+Math.max(0,innerWidth-r.right)+"px "+Math.max(0,innerHeight-r.bottom)+"px "+Math.max(0,r.left)+"px round 16px)"; }
var EXT={}; /* precio e historia de una empresa cualquiera: la función mesa-precios los lee y no guarda nada */
async function traer(tk){
  var e=EXT[tk]; if(e&&Date.now()-e.cuando<600000) return e; var M=window.mesaAuth; if(!M||!M.fnUrl) return {falta:1};
  var tok=await M.token(); if(!tok) return {error:1}; var o={headers:{"Authorization":"Bearer "+tok,"apikey":M.anonKey||""}}, r=await fetch(M.fnUrl+"mesa-precios?ver="+encodeURIComponent(tk),o);
  if(r.status===404){ var t=await r.text(); if(!/sin precio/.test(t)) r=await fetch(M.fnUrl+"mesa_precios?ver="+encodeURIComponent(tk),o); }
  if(r.status===405) return {falta:1}; if(!r.ok) return {error:1}; var j=await r.json(); if(!(A.num(j.price)>0)) return {error:1}; j.cuando=Date.now(); return EXT[tk]=j; }
/* sesiones de bolsa entre dos cierres, para comparar desde el mismo día */
function entre(a,b){ if(!a||!b||a>=b) return 0; var x=new Date(a+"T12:00"), z=new Date(b+"T12:00"), n=0, F; while(x<z&&n<400){ x.setDate(x.getDate()+1); F=feriados(x.getFullYear()); if(x.getDay()%6&&!F[F.k(x)]) n++; } return n; }
/* qué hacer con ella, según la guía de la semana. La app no opina por su cuenta: sin guía no hay recuadro */
var QUE={acumular:["Sumar con tus aportes","up"],mantener:["Mantener, sin sumar",""],esperar:["En pausa, sin plata nueva",""],recortar:["Tomar ganancias","wa"],salir:["Cerrar la posición","dn"]};
function frases(t){ var m=String(t||"").replace(/([a-záéíóúñ0-9%)][.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/g,"$1\n").split("\n"), a=m.shift()||""; while(m.length&&a.length<70) a+=" "+m.shift(); return [a,m.join(" ")]; }
function decide(p,g,tk){ if(!g||!g.action) return null; var k=String(g.action).toLowerCase(), q=QUE[k]; if(!q) return null; var s=A.salida(tk,p.px), w=A.num(g.weight), o=A.num(g.targetWeight), f=frases(g.why), gd=A.latestGuide();
  var n=el("div",{class:"fdec ent"},[el("div",{class:"fdt"},[el("h3",{class:q[1],text:k==="acumular"&&!p.qty?"Entrar con tus aportes":q[0]}),w>=0&&o>=0?el("span",{"aria-label":"Peso hoy "+Math.round(w)+"%, objetivo "+Math.round(o)+"%",text:Math.round(w)+"% → "+Math.round(o)+"%"}):null])]);
  if(s&&s.bajo) n.appendChild(el("p",{class:"fya",text:"Está bajo su precio de salida, US"+A.usd(s.p)+"."}));
  if(f[0]) n.appendChild(A.tkText(el("p"),f[0]));
  if(f[1]||g.watch){ var d=el("details",{class:"mas"},[el("summary",{text:"Leer más"})]); if(f[1]) d.appendChild(A.tkText(el("p"),f[1])); if(g.watch) d.appendChild(el("p",{},[el("b",{text:"Qué mirar: "}),D.createTextNode(String(g.watch))])); if(gd) d.appendChild(el("small",{text:"Guía del "+A.dstr(gd.date)})); n.appendChild(d); }
  return n; }
/* una sola escala de precio: salida, costo, toma de ganancias y hoy. Se arrastra para ver qué pasaría con la plata */
function siLlega(p,costo,x,fx){ var u=p.qty*x; return {usd:u,clp:u*fx,pl:isFinite(costo)?u-costo*p.qty:NaN,plp:isFinite(costo)&&costo>0?(x/costo-1)*100:NaN,hoy:(x/p.px-1)*100}; }
function escala(box,p,g,costo){
  var px=p.px, ex=g?A.num(g.exitBelow):NaN, tr=g?A.num(g.trimAbove):NaN, fx=A.fxRate(); A.clear(box); if(!(ex>0)) ex=NaN; if(!(tr>0)||tr>px*1.8) tr=NaN; box.hidden=!(px>0)||!(isFinite(ex)||isFinite(tr)||p.qty&&isFinite(costo)); if(box.hidden) return;
  var pts=[ex,isFinite(costo)&&costo>px*.35&&costo<px*2.6?costo:NaN,tr,px].filter(isFinite), lo=Math.min(Math.min.apply(null,pts)*.9,px*.8), hi=Math.max(Math.max.apply(null,pts)*1.06,px*1.25), paso=(hi-lo)/400; lo=px-Math.ceil((px-lo)/paso)*paso; hi=lo+Math.ceil((hi-lo)/paso)*paso;
  var P=function(z){ return (z-lo)/(hi-lo)*100; }, pista=el("div",{class:"fpi"}), ra=el("input",{type:"range",min:lo,max:hi,step:paso,value:px,"aria-label":"Mover el precio de "+p.tk}), tt=el("div",{class:"fte"}), vv=el("button",{type:"button",class:"mini nz",text:"Volver a hoy"});
  function tramo(a,b,cl){ if(b>a){ var n=el("i",{class:cl}); n.style.left=P(a)+"%"; n.style.width=(P(b)-P(a))+"%"; pista.appendChild(n); } }
  var ini=lo; if(isFinite(ex)){ tramo(lo,Math.min(ex,hi),"m"); ini=ex; } var med=isFinite(costo)?lim(costo,ini,hi):ini; tramo(ini,med,"r"); tramo(med,hi,isFinite(costo)?"b":"r");
  function marca(z,t,cl,ab){ if(!isFinite(z)||z<lo||z>hi) return; var n=el("span",{class:"fma "+cl+(ab?" ab":"")},[el("b",{text:t}),el("em",{text:A.usd(z)})]); n._x=P(z); pista.appendChild(n); var r=el("u",{class:cl+(ab?" ab":"")}); r.style.left=P(z)+"%"; pista.appendChild(r); }
  marca(ex,"Salida","sa"); marca(tr,"Toma de ganancias","to"); if(p.qty) marca(costo,"Pagaste","co",true); var hy=el("s"); hy.style.left=P(px)+"%"; pista.appendChild(hy); pista.appendChild(ra);
  function acomoda(){ var W=pista.clientWidth; if(!W) return; ["","ab"].forEach(function(l){ var u=-99; [].forEach.call(pista.querySelectorAll(".fma"),function(n){ if(n.classList.contains("ab")!==!!l) return; var w=n.offsetWidth, x=lim(n._x/100*W-w/2,0,W-w); if(x<u+10) x=Math.min(W-w,u+10); u=x+w; n.style.left=x+"px"; }); }); }
  function pinta(){ var x=+ra.value, hoy=Math.abs(x-px)<paso*.6; if(hoy) x=px; var r=siLlega(p,costo,x,fx), t=""; A.clear(tt); vv.hidden=hoy;
    tt.appendChild(el("div",{class:"fth"},[el("span",{text:hoy?"Hoy":"Si llega a"}),el("strong",{text:"US"+A.usd(x)}),hoy?null:el("em",{class:r.hoy>=0?"up":"dn",text:mpct(r.hoy)}),vv]));
    if(p.qty){ tt.appendChild(el("div",{class:"ftf"},[el("span",{text:hoy?"Tienes":"Tendrías"}),el("b",{class:"gr",text:isFinite(r.clp)?A.clp(r.clp):"US"+A.usd(r.usd)})])); if(isFinite(r.pl)) tt.appendChild(el("div",{class:"ftf"},[el("span",{text:r.pl>=0?"Ganancia":"Pérdida"}),el("b",{class:r.pl>=0?"up":"dn",text:sg(r.pl)+"US"+A.usd(Math.abs(r.pl))+" ("+mpct(r.plp)+")"})])); }
    if(isFinite(ex)) t=x<ex?"Bajo el precio de salida de la guía.":"Tiene que caer "+((1-ex/x)*100).toLocaleString("es-CL",{minimumFractionDigits:1,maximumFractionDigits:1})+"% para llegar a su salida."; if(isFinite(tr)&&x>=tr) t="Sobre este precio la guía toma ganancias.";
    if(!isFinite(ex)&&!t) t=g?"La guía no le fija precio de salida.":"";
    if(t) tt.appendChild(el("p",{class:isFinite(ex)&&x<ex?"dn":"",text:t})); ra.setAttribute("aria-valuetext","US"+A.usd(x)+(p.qty&&isFinite(r.clp)?", "+A.clp(r.clp):"")); }
  ra.oninput=pinta; vv.onclick=function(){ ra.value=px; A.tick(); pinta(); };
  box.appendChild(pista); box.appendChild(tt); pinta(); acomoda(); box._ac=acomoda; if(D.fonts&&D.fonts.ready) D.fonts.ready.then(acomoda); requestAnimationFrame(acomoda); }
function abreFicha(tk,fila,info){
  if(FI||MODO) return; var p=porTicker().filter(function(x){ return x.tk===tk; })[0], q0=S.quotes[tk]; if(!p&&q0) p={tk:tk,qty:0,clp:0,usd:0,cost:0,pl:0,q:q0,px:A.num(q0.price),cok:false}; if(!p&&info) p={tk:tk,qty:0,clp:0,usd:0,cost:0,pl:0,q:{name:info.n},px:NaN,cok:false}; if(!p) return;
  A.open(); var t=A.totals(), q=p.q||{}, c=A.closesOf(tk), H=S.history[tk]||{}; if(p.px>0) c=c.concat([p.px]);
  var x=el("button",{class:"fx",type:"button","aria-label":"Cerrar"},[svg(CERRAR)]), h2=el("h2",{text:tk}), gx=el("div",{class:"fpx num"}), sub=el("div",{class:"fsub"}), cv=el("canvas"), gr=el("div",{class:"fgr ent"},[cv]), rg=el("div",{class:"frg ent",role:"group","aria-label":"Período"});
  var cab=el("div",{class:"fcab"},[el("div",{class:"asa"}), el("div",{class:"f1"},[el("div",{class:"moneda"},[el("span",{class:"giro"},[A.coin(tk,null,62)])]), el("div",{},[h2, el("p",{text:q.name||""})]), x])]);
  /* a la vista van cuatro datos; el resto queda plegado */
  var dat=el("div",{class:"fdat"}), res=el("div",{class:"fdat"}), mas=el("details",{class:"mas fmas"},[el("summary",{text:"Más datos"}),res]), dts=el("div",{class:"fdts ent"},[dat,mas]), DT=[];
  function dato(k,v,cl){ if(v) DT.push([k,v,cl]); }
  var PRI=["Tienes","Ganancia","Pesa en tu total","Última sesión","Cantidad","Volatilidad anual"];
  function pintaDat(){ A.clear(dat); A.clear(res); /* lo que ya dice la escala no se repite */ var ya=p.qty&&!esc.hidden?["Tienes","Ganancia","Costo promedio"]:[], dd=DT.filter(function(d){ return ya.indexOf(d[0])<0; }), pr=PRI.map(function(k){ return dd.filter(function(d){ return d[0]===k; })[0]; }).filter(Boolean).slice(0,4), ot=dd.filter(function(d){ return pr.indexOf(d)<0; }); if(!p.qty||ot.length<3){ pr=pr.concat(ot); ot=[]; } [[dat,pr],[res,ot]].forEach(function(z){ z[1].forEach(function(d){ z[0].appendChild(el("div",{},[el("small",{text:d[0]}),el("b",{class:d[2]||"",text:d[1]})])); }); }); mas.hidden=!ot.length; }
  if(p.qty){ dato("Tienes",A.clp(p.clp)); dato("Cantidad",p.qty.toLocaleString("es-CL",{maximumFractionDigits:4})+(p.qty===1?" acción":" acciones")); if(p.usd>0) dato("En dólares",A.usd(p.usd)); } if(p.cok&&p.cost>0) dato("Ganancia",sg(p.pl)+A.usd(Math.abs(p.pl))+" ("+mpct(p.pl/p.cost*100)+")",p.pl>=0?"up":"dn");
  var cd=A.num(q.changePct), av; if(isFinite(cd)) dato("Última sesión",mpct(cd),cd>=0?"up":"dn"); if(p.qty) dato("Pesa en tu total",t.all>0?A.pct(p.clp/t.all*100):"");
  if(p.cok&&p.cost>0) dato("Costo promedio",A.usd(p.cost/p.qty)); av=A.annualVol(tk); if(isFinite(av)) dato("Volatilidad anual",A.pct(av*100));
  var pf={}; S.holdings.forEach(function(h){ if(String(h.ticker||"").toUpperCase()!==tk) return; var l=A.lugar(h), z=A.holdValue(h).vUsd; if(l) pf[l]=(pf[l]||0)+(z||0); }); var pk=Object.keys(pf); if(pk.length===1) dato(pk[0]==="trii"?"Corredora":"Perfil",pk[0]); else pk.forEach(function(l){ dato(l==="trii"?"En trii":"En Racional, "+l,A.usd(pf[l])); });
  var gu=A.guiaDe(tk), rol=gu&&gu.role?A.G_ROLE(String(gu.role)):null; if(rol) dato("Rol en tu guía",rol[0]); if(gu&&A.num(gu.targetWeight)>=0&&A.num(gu.weight)>=0) dato("Peso objetivo",Math.round(A.num(gu.weight))+"% → "+Math.round(A.num(gu.targetWeight))+"%"); if(gu&&gu.horizon) dato("Plazo",String(gu.horizon));
  var dec=decide(p,gu,tk), esc=el("div",{class:"fesc ent",hidden:""}), dos=el("div",{class:"fdos"},(dec?[dec]:[]).concat([esc]));
  var ir=el("button",{class:"fgo ent",type:"button",text:"Preguntarle al analista por "+tk}), fut=el("div",{class:"ffut ent"}), ord=window.COMPRAS&&/^[A-Z.]{1,6}$/.test(tk)?el("button",{class:"fgo ent",type:"button",text:"Preparar orden en trii"}):null; if(ord) ord.onclick=function(){ cierraFicha(true); setTimeout(function(){ COMPRAS.orden(tk); },420); };
  /* hacia adelante: qué tan ancho es el abanico si se sigue moviendo como el último año. No dice para dónde va */
  function futuro(vol){ A.clear(fut); if(!(p.px>0)||!isFinite(vol)||!(vol>0)) return; var bs=el("div",{class:"frg",role:"group","aria-label":"Plazo"}), dib=el("div",{class:"fab"}), tx=el("p"); fut.appendChild(el("h3",{text:"Rango esperado"})); fut.appendChild(bs); fut.appendChild(dib); fut.appendChild(tx);
    function pon2(T,nom,ya){ var a=p.px*Math.exp(-1.2816*vol*Math.sqrt(T)), b=p.px*Math.exp(1.2816*vol*Math.sqrt(T)), M=p.px*Math.exp(1.2816*vol), m=p.px*Math.exp(-1.2816*vol), Y=function(z){ return 12+126*(1-(z-m)/(M-m)); }, up="", dn="", i;
      for(i=0;i<=24;i++){ var u=i/24, w=1.2816*vol*Math.sqrt(T*u), xx=(u*250).toFixed(1); up+=(i?"L":"M")+xx+" "+Y(p.px*Math.exp(w)).toFixed(1); dn="L"+xx+" "+Y(p.px*Math.exp(-w)).toFixed(1)+dn; }
      A.clear(dib); var g=sv("svg",{viewBox:"0 0 250 150",preserveAspectRatio:"none","aria-hidden":"true"}); g.appendChild(sv("path",{class:"cono"+(ya||!MOV?"":" abre"),d:up+dn+"Z"})); g.appendChild(sv("path",{class:"med",d:"M0 "+Y(p.px)+"H250"})); dib.appendChild(g);
      [[b,"up",Y(b)],[p.px,"",Y(p.px)],[a,"dn",Y(a)]].forEach(function(z){ var n=el("b",{class:z[1],text:A.usd(z[0])}); n.style.top=z[2]/150*100+"%"; dib.appendChild(n); });
      A.clear(tx); tx.appendChild(D.createTextNode("Con "+Math.round(vol*100)+"% de volatilidad, 8 de cada 10 escenarios terminan dentro de este rango en "+nom+". ")); if(p.qty){ var fx=A.fxRate(); tx.appendChild(D.createTextNode("Tu posición quedaría entre ")); tx.appendChild(el("b",{text:A.clp(p.qty*a*fx)})); tx.appendChild(D.createTextNode(" y ")); tx.appendChild(el("b",{text:A.clp(p.qty*b*fx)})); tx.appendChild(D.createTextNode(". ")); } tx.appendChild(D.createTextNode("Mide cuánto se puede mover, no para dónde va."));
      [].forEach.call(bs.children,function(x){ x.setAttribute("aria-pressed",x.textContent===nom?"true":"false"); }); }
    [[.25,"3 meses"],[.5,"6 meses"],[1,"un año"]].forEach(function(z){ var b=el("button",{type:"button",text:z[1]}); b.onclick=function(){ A.pick(); pon2(z[0],z[1]); }; bs.appendChild(b); }); pon2(.5,"6 meses",true); }
  futuro(av); var inn=el("div",{class:"in"},[cab,gx,sub,dos,gr,rg,dts,fut,ir].concat(ord?[ord]:[],window.SEGUIR&&/^[A-Z][A-Z0-9.\-]{0,9}$/.test(tk)?[SEGUIR.boton(tk,q.name||(info&&info.n))]:[])), pan=el("div",{class:"ficha",role:"dialog","aria-modal":"true","aria-label":"Ficha de "+tk},[el("div",{class:"aura"}),inn]);
  var F=FI={tk:tk,fila:fila,pan:pan,c:[91,124,255],sucio:true,mira:-1,mk:1,foco:D.activeElement,ser:null,de:null,costo:p.cok&&p.cost>0?p.cost/p.qty:NaN,sal:gu&&A.num(gu.exitBelow)>0?A.num(gu.exitBelow):NaN,entra:MOV?0:1}; escala(esc,p,gu,F.costo); pintaDat();
  pan.style.setProperty("--mc","#5b7cff"); A.logoColor(tk,"#5b7cff",function(k){ var v=A.vivid(k||"#5b7cff"); F.c=v; pan.style.setProperty("--mc","rgb("+v.join(",")+")"); F.sucio=true; despierta(); });
  D.body.appendChild(pan); F.dial=new Dial(gx,FUSD); function precio(){ gx.hidden=!(p.px>0); F.dial.k=.0045; F.dial.a(p.px>0?p.px*.9:0,true); F.dial.k=.0055; if(p.px>0) F.dial.a(Math.round(p.px*100+1e-6)/100); } precio();
  /* serie remuestreada a 160 puntos para que un período se transforme en el otro */
  var voo=A.closesOf("VOO"), qv=S.quotes.VOO; if(qv&&A.num(qv.price)>0) voo=voo.concat([A.num(qv.price)]);
  function serie(n){ var s=c.slice(-n), o=[], i; for(i=0;i<160;i++){ var z=i/159*(s.length-1), k=Math.floor(z); o.push(mez(s[k],s[Math.min(s.length-1,k+1)],z-k)); }
    var R={o:o,lo:Math.min.apply(null,s),hi:Math.max.apply(null,s),n:s.length}; /* si la salida queda un poco más abajo, el gráfico baja hasta mostrarla */
    if(F.sal<R.lo&&R.lo-F.sal<(R.hi-R.lo)*.7) R.lo=F.sal-(R.hi-F.sal)*.05; if(F.cmp){ var w=voo.slice(-Math.max(2,s.length-entre((S.history.VOO||{}).to,H.to))), k0=s[0]/w[0]; R.b=[]; for(i=0;i<160;i++){ z=i/159*(w.length-1); k=Math.floor(z); R.b.push(mez(w[k],w[Math.min(w.length-1,k+1)],z-k)*k0); }
      R.lo=Math.min(R.lo,Math.min.apply(null,R.b)); R.hi=Math.max(R.hi,Math.max.apply(null,R.b)); R.vp=(w[w.length-1]/w[0]-1)*100; } return R; }
  function pon(n,ya){ FR=n; F.de=ya?null:F.vis; F.ser=serie(n); F.mk=ya||!MOV?1:0; F.sucio=true; lee(-1);
    [].forEach.call(rg.querySelectorAll("[data-n]"),function(b){ b.setAttribute("aria-pressed",+b.getAttribute("data-n")===n?"true":"false"); }); despierta(); }
  function lee(i){ var s=F.ser.o, v=i<0?p.px:s[i], a=i<0?s[0]:v, z=i<0?p.px:p.px, ch=(z/a-1)*100; A.clear(sub);
    if(i<0){ sub.className="fsub "+(ch>=0?"up":"dn"); sub.appendChild(D.createTextNode(mpct(ch))); sub.appendChild(el("span",{text:"  "+({22:"en un mes",63:"en 3 meses",126:"en 6 meses",252:"en un año"}[FR])})); if(F.ser.b){ sub.appendChild(el("span",{text:" · S&P 500 "+mpct(F.ser.vp)})); } F.dial.a(Math.round(p.px*100+1e-6)/100); }
    else { var hs=H, b=+new Date((hs.to||new Date().toISOString().slice(0,10))+"T12:00"), a0=+new Date((hs.from||hs.to||0)+"T12:00"), ss=sesiones(hs), f=b-(b-a0)*(1-i/159)*(F.ser.n-1)/Math.max(1,c.length-2); if(ss) f=ss[Math.min(ss.length-1,c.length-F.ser.n+Math.round(i/159*(F.ser.n-1)))];
      sub.className="fsub"; sub.appendChild(D.createTextNode((ss?"":"cerca del ")+FM.format(new Date(f)))); sub.appendChild(el("span",{text:"  desde ahí "+mpct(ch)})); F.dial.k=.03; F.dial.a(v); F.dial.k=.03; } }
  function grafica(){ gr.hidden=rg.hidden=false; A.clear(rg); F.cmp=false; [["1M",22],["3M",63],["6M",126],["1A",252]].forEach(function(r){ var b=el("button",{type:"button","data-n":r[1],text:r[0]}); b.onclick=function(){ A.pick(); pon(r[1]); }; rg.appendChild(b); });
    if(tk!=="VOO"&&voo.length>=c.length){ var vs=el("button",{class:"fvs",type:"button","aria-pressed":"false",text:"vs S&P 500"}); vs.onclick=function(){ F.cmp=!F.cmp; vs.setAttribute("aria-pressed",F.cmp?"true":"false"); A.pick(); pon(FR); }; rg.appendChild(vs); } pon(FR,true); }
  if(c.length>10) grafica();
  else { gr.hidden=rg.hidden=true; sub.textContent="Buscando el precio…";
    traer(tk).catch(function(){ return {error:1}; }).then(function(j){ if(FI!==F) return;
      if(!(j.price>0)){ sub.textContent=p.px>0?"Sin historia de precios todavía.":j.falta?"Para ver el precio de empresas que no sigues falta actualizar la función mesa-precios en Supabase.":"No pude traer el precio de "+tk+". Intenta de nuevo en un rato."; return; }
      p.px=A.num(j.price); var h=j.historia||{}; if(h.c&&h.c.length){ H=h; c=h.c.concat([p.px]); }
      if(!DT.length||!p.qty){ DT=[]; var cj=A.num(j.changePct); if(isFinite(cj)) dato("Última sesión",mpct(cj),cj>=0?"up":"dn"); var vj=A.dailyVol(c)*Math.sqrt(252); if(isFinite(vj)){ dato("Volatilidad anual",A.pct(vj*100)); futuro(vj); } if(j.alto&&j.bajo){ dato("Máximo del año",A.usd(j.alto)); dato("Mínimo del año",A.usd(j.bajo)); } if(j.industria) dato("Industria",j.industria); } escala(esc,p,gu,F.costo); pintaDat();
      precio(); if(c.length>10){ grafica(); F.entra=MOV?0:1; F.tam(); } else sub.textContent="Todavía no tiene suficiente historia para un gráfico."; despierta(); }); }
  F.vis=null; var ctx=cv.getContext("2d"), cw=0, chh=0;
  F.tam=function(){ if(esc._ac) esc._ac(); var r=gr.getBoundingClientRect(), d=Math.min(3,devicePixelRatio||1); cw=gr.clientWidth; chh=gr.clientHeight; cv.width=cw*d; cv.height=chh*d; ctx.setTransform(d,0,0,d,0,0); F.sucio=true; };
  F.paso=function(dt){
    if(!F.ser||!cw) return false; var mueve=false;
    if(F.mk<1){ F.mk=Math.min(1,F.mk+dt/520); mueve=true; } if(F.entra<1){ F.entra=Math.min(1,F.entra+dt/1100); mueve=true; }
    if(!mueve&&!F.sucio) return false; F.sucio=false;
    var e=F.mk<1?1-Math.pow(1-F.mk,3):1, b=F.ser, a=F.de||b, lo=mez(a.lo,b.lo,e), hi=mez(a.hi,b.hi,e), s=[], i; for(i=0;i<160;i++) s.push(mez(a.o[i],b.o[i],e)); F.vis={o:s,lo:lo,hi:hi};
    var top=26, bot=chh-20, rn=(hi-lo)||1, X=function(k){ return k/159*(cw-26); }, Y=function(v){ return bot-(v-lo)/rn*(bot-top); };
    var fin=Math.max(1,Math.round(159*(1-Math.pow(1-F.entra,3)))), col=F.c.join(","), cs=getComputedStyle(pan), tx=cs.color;
    ctx.clearRect(0,0,cw,chh); ctx.beginPath(); for(i=0;i<=fin;i++) ctx[i?"lineTo":"moveTo"](X(i),Y(s[i])); 
    ctx.save(); ctx.lineTo(X(fin),chh); ctx.lineTo(0,chh); ctx.closePath(); var g=ctx.createLinearGradient(0,top,0,chh); g.addColorStop(0,"rgba("+col+",.42)"); g.addColorStop(1,"rgba("+col+",0)"); ctx.fillStyle=g; ctx.fill(); ctx.restore();
    if(isFinite(F.costo)&&F.costo>lo&&F.costo<hi){ var yc=Y(F.costo); ctx.setLineDash([5,6]); ctx.strokeStyle=tx; ctx.globalAlpha=.5; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(0,yc); ctx.lineTo(cw,yc); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=.85; ctx.fillStyle=tx; ctx.font="600 13px system-ui,sans-serif"; ctx.fillText("tu costo",20,yc-7); ctx.globalAlpha=1; }
    if(isFinite(F.sal)&&F.sal>lo&&F.sal<hi){ var ys=Y(F.sal), rj=cs.getPropertyValue("--dn").trim()||"#ff8296"; ctx.setLineDash([5,6]); ctx.strokeStyle=rj; ctx.globalAlpha=.8; ctx.lineWidth=1.4; ctx.beginPath(); ctx.moveTo(0,ys); ctx.lineTo(cw,ys); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1; ctx.fillStyle=rj; ctx.font="650 13px system-ui,sans-serif"; ctx.fillText("salida",isFinite(F.costo)&&Math.abs(Y(F.costo)-ys)<20?92:20,ys-7); }
    if(b.b){ ctx.setLineDash([2,6]); ctx.lineCap="round"; ctx.strokeStyle=tx; ctx.globalAlpha=.8*e; ctx.lineWidth=2.2; ctx.beginPath(); for(i=0;i<=fin;i++) ctx[i?"lineTo":"moveTo"](X(i),Y(b.b[i])); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1; }
    function linea(d,h){ ctx.beginPath(); for(var k=d;k<=h;k++) ctx[k>d?"lineTo":"moveTo"](X(k),Y(s[k])); ctx.stroke(); }
    ctx.lineJoin=ctx.lineCap="round"; ctx.strokeStyle="rgba("+col+",.28)"; ctx.lineWidth=9; linea(0,fin); ctx.strokeStyle=tx; ctx.lineWidth=2.4;
    if(F.mira>=0){ ctx.globalAlpha=.35; linea(0,F.mira); ctx.globalAlpha=1; if(F.mira<159) linea(F.mira,159); } else linea(0,fin);
    var m=F.mira>=0?F.mira:fin, mx=X(m), my=Y(s[m]);
    if(F.mira>=0){ var gb=ctx.createLinearGradient(0,0,0,chh); gb.addColorStop(0,"rgba("+col+",0)"); gb.addColorStop(lim(my/chh,.05,.95),"rgba("+col+",.9)"); gb.addColorStop(1,"rgba("+col+",0)"); ctx.fillStyle=gb; ctx.fillRect(mx-1,0,2,chh); }
    var gs=ctx.createRadialGradient(mx,my,0,mx,my,24); gs.addColorStop(0,"rgba("+col+",.75)"); gs.addColorStop(1,"rgba("+col+",0)"); ctx.fillStyle=gs; ctx.fillRect(mx-24,my-24,48,48); ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(mx,my,5.5,0,7); ctx.fill();
    return mueve; };
  F.tarea=function(dt){ return F.paso(dt); }; tareas.push(F.tarea);
  function mira(e){ var r=gr.getBoundingClientRect(), i=lim(Math.round((e.clientX-r.left)/(cw-26)*159),0,159); if(i===F.mira) return; F.mira=i; F.sucio=true; lee(i); despierta(); }
  function suelta(){ if(F.mira<0) return; F.mira=-1; F.sucio=true; F.dial.k=.008; lee(-1); despierta(); }
  gr.addEventListener("pointerdown",mira); gr.addEventListener("pointermove",function(e){ if(e.pointerType==="mouse"||e.buttons) mira(e); }); ["pointerup","pointercancel","pointerleave"].forEach(function(k){ gr.addEventListener(k,suelta); });
  x.onclick=function(){ cierraFicha(); }; ir.onclick=function(){ var k=tk, t=p.qty?"¿Cómo ves "+k+"? ¿Sumo, aguanto o corto?":"¿Te gusta "+k+" para mi cartera o paso?"; cierraFicha(true); setTimeout(function(){ A.chat(t); },380); };
  tirar(cab,pan,cierraFicha,true);
  /* nace de la fila: el recorte crece y el ticker vuela a su lugar */
  pan.style.clipPath=pan.style.webkitClipPath=fila?rectDe(fila):""; pan.classList.add("va"); F.tam(); void pan.offsetWidth;
  var de=fila&&fila.querySelector(".tk b"), tx0=de&&de.getBoundingClientRect(), a=h2.getBoundingClientRect(), cl=null;
  if(MOV&&G&&tx0&&tx0.width){ cl=el("div",{class:"vuela",text:tk}); D.body.appendChild(cl); h2.style.opacity=0; var es=tx0.height/a.height*.8;
    G.fromTo(cl,{x:tx0.left,y:tx0.top,scale:es},{x:a.left,y:a.top,scale:1,duration:.56,ease:"power3.out",onComplete:function(){ h2.style.opacity=""; cl.remove(); }}); }
  requestAnimationFrame(function(){ pan.style.clipPath=pan.style.webkitClipPath="inset(0px 0px 0px 0px round 0px)"; setTimeout(function(){ pan.classList.add("lista"); },MOV?170:0); });
  F.tt=setTimeout(function(){ tapado=true; },700);  enfoca(pan); despierta();
}
function enfoca(n){ n.tabIndex=-1; n.focus({preventScroll:true}); }
function cierraFicha(rapido){
  var F=FI; if(!F) return; FI=null; tapado=false; clearTimeout(F.tt); toca(1200);
  var fila=F.fila&&F.fila.isConnected?F.fila:null; if(!fila) [].forEach.call(D.querySelectorAll("#positions .prow"),function(n){ var b=n.querySelector(".tk b"); if(b&&b.textContent===F.tk) fila=fila||n; });
  var r=fila&&fila.getBoundingClientRect(), ve=r&&r.width&&r.bottom>0&&r.top<innerHeight;
  F.pan.classList.remove("lista"); F.pan.style.transition="clip-path .42s cubic-bezier(.4,0,.2,1),-webkit-clip-path .42s cubic-bezier(.4,0,.2,1),transform .42s cubic-bezier(.4,0,.2,1),opacity .2s ease .26s";
  F.pan.style.transform=""; F.pan.style.opacity=0; F.pan.style.clipPath=F.pan.style.webkitClipPath=ve&&rapido!==true?rectDe(fila):"inset(48% 30% 48% 30% round 30px)";
  setTimeout(function(){ F.pan.remove(); tareas.splice(tareas.indexOf(F.tarea),1); },MOV?470:0); if(F.foco&&F.foco.focus) F.foco.focus({preventScroll:true});
}
D.addEventListener("click",function(e){
  if(e.target.closest&&e.target.closest(".pmet")) return; var n=e.target.closest&&e.target.closest("#positions .prow,#hoy .hmv"); if(!n) return; var b=n.querySelector(".tk b"), tk=b?b.textContent:null;
  if(!tk){ var t=n.querySelector(".t"); tk=t&&t.lastChild?t.lastChild.textContent:""; } if(!tk) return; e.stopPropagation(); e.preventDefault(); abreFicha(tk.trim(),n);
},true);
D.addEventListener("keydown",function(e){ if((e.key==="Enter"||e.key===" ")&&e.target.closest&&!e.target.closest(".pmet")&&e.target.closest("#positions .prow,#hoy .hmv,.wrow")){ e.preventDefault(); e.stopPropagation(); e.target.click(); }
  if(e.key==="Escape"){ if(FI) cierraFicha(); else if(MODO==="cuento") cierraDia(); else if(MODO==="torm") cierraTorm(); } },true);
addEventListener("resize",function(){ if(FI){ FI.tam(); despierta(); } });

/* ═════════ Tu día ═════════ */
var DD=null;
function abreDia(){
  if(MODO||FI) return; var d=delDia(); if(!d.hay) return; MODO="cuento"; palT=0; H.classList.add("cuento"); A.open(); toca();
  var es=[], ps=porTicker().map(function(p){ var q=p.q||{}, c=A.num(q.change), fx=A.fxRate(); return {tk:p.tk,p:A.num(q.changePct),clp:c*p.qty*fx}; }).filter(function(p){ return isFinite(p.p)&&isFinite(p.clp); });
  var hoy=new Date().toISOString().slice(0,10)===d.ult, asp=W/HH, c=clima(d.pc);
  es.push({t:6500,cielo:{h:.72,sx:asp*.5,sy:d.ch>=0?.52:.60,tor:c.tor,nub:c.nub,ola:.12+c.tor*.7,velo:0},f:function(n){
    n.appendChild(el("h3",{text:(hoy?"Hoy cerraste ":"La última sesión cerraste ")+(d.ch>=0?"arriba":"abajo")}));
    var g=el("div",{class:"gr num"}); n.appendChild(g); var o=new Dial(g,FDIF); o.k=.0032; o.a(0,true); setTimeout(function(){ o.a(d.ch); },350);
    n.appendChild(el("p",{text:mpct(d.p)+" sobre el total. "+({"Cielo despejado":"Un día despejado.","Cielo claro":"Cielo claro, sin sobresaltos.","Nublado":"Un poco nublado, nada fuera de lo normal.","Lluvia":"Llovió sobre la cartera.","Tormenta":"Fue un día de tormenta."}[c.n]||"")})); }});
  if(ps.length>1){
    var sel=ps.slice().sort(function(a,b){ return Math.abs(b.p)-Math.abs(a.p); }).slice(0,W<500?5:8), mx=Math.max.apply(null,sel.map(function(p){ return Math.abs(p.p); }))||1;
    es.push({t:8500,cielo:{h:.56,sx:asp*.86,sy:.30,tor:c.tor*.5,nub:c.nub*.7,ola:.35,velo:0},f:function(n){
      n.appendChild(el("h3",{text:ps.every(function(p){ return p.p>=0; })?"Ese día todas flotaron":ps.every(function(p){ return p.p<0; })?"Ese día todas se hundieron":"Quién flotó y quién se hundió"})); var m=el("div",{class:"mar"}); D.body.contains(n); n.parentNode.insertBefore(m,n);
      sel.sort(function(a,b){ return ((a.p*7919)%1)-((b.p*7919)%1); }).forEach(function(p,i){ var up=p.p>=0, y=.56*HH-(up?1:-1)*(34+Math.abs(p.p)/mx*(up?.17:.20)*HH)-24;
        var b=el("div",{class:"boya"+(up?"":" hund"),style:"left:"+((i+.5)/sel.length*Math.min(W-16,720)+(W-Math.min(W-16,720))/2)+"px;top:0"},[A.coin(p.tk,null,40),el("span",{},[D.createTextNode(p.tk),el("em",{class:up?"up":"dn",text:mpct(p.p)})])]); m.appendChild(b);
        if(MOV&&G){ G.fromTo(b,{y:.56*HH-24,opacity:0,scale:.5},{y:y,opacity:1,scale:1,duration:1.5,delay:.35+i*.1,ease:up?"back.out(1.5)":"power2.out"}); G.to(b,{y:"+=9",duration:1.7+i*.13,delay:1.95+i*.1,yoyo:true,repeat:-1,ease:"sine.inOut"}); } else b.style.transform="translateY("+y+"px)"; });
      n.appendChild(el("p",{text:"La línea del agua es el cierre anterior."})); }}); }
  var s2=ps.slice().sort(function(a,b){ return b.clp-a.clp; }), g1=s2[0], g2=s2[s2.length-1];
  if(g1&&g2&&g1!==g2) es.push({t:7000,cielo:{h:.8,sx:asp*.2,sy:.66,tor:c.tor*.6,nub:c.nub,ola:.2,velo:.12},f:function(n){
    n.appendChild(el("h3",{text:g2.clp<0&&Math.abs(g2.clp)>=g1.clp?g2.tk+" fue lo que más pesó":g1.tk+" tiró del carro"}));
    var w=el("div",{class:"pers"}), M=Math.max(Math.abs(g1.clp),Math.abs(g2.clp),d.caja)||1;
    [[g1.tk,g1.clp],[g2.tk,g2.clp],["Intereses de tus cuentas",d.caja]].forEach(function(r,i){ if(!r[1]) return; var u=el("u",{style:"left:0;width:"+Math.max(1.5,Math.abs(r[1])/M*100)+"%;background:"+(r[1]>=0?"var(--up)":"var(--dn)")});
      w.appendChild(el("div",{},[el("span",{text:r[0]}),el("b",{class:r[1]>=0?"up":"dn",text:mclp(r[1])}),el("s",{},[u])])); if(MOV&&G) G.from(u,{scaleX:0,duration:1.1,delay:.3+i*.18,ease:"expo.out"}); });
    n.appendChild(w); }});
  var hs=historia(252);
  if(hs&&hs.n>130) es.push({t:8000,cielo:{h:.86,sx:asp*.74,sy:.7,tor:0,nub:.25,ola:.1,velo:.12},f:function(n){
    n.appendChild(el("h3",{text:"Un día es ruido. Así vienen tus acciones"})); var w=el("div",{class:"pers"}), z=hs.v[hs.n-1]-hs.caja, R=[["Una semana",5],["Un mes",21],["Seis meses",126],["Un año",hs.n-1]].map(function(r){ var a=hs.v[Math.max(0,hs.n-1-r[1])]-hs.caja; return [r[0],(z/a-1)*100]; }), M=Math.max.apply(null,R.map(function(r){ return Math.abs(r[1]); }))||1;
    R.forEach(function(r,i){ var u=el("u",{style:"left:0;width:"+Math.max(1.5,Math.abs(r[1])/M*100)+"%;background:"+(r[1]>=0?"var(--up)":"var(--dn)")}); w.appendChild(el("div",{},[el("span",{text:r[0]}),el("b",{class:r[1]>=0?"up":"dn",text:mpct(r[1])}),el("s",{},[u])])); if(MOV&&G) G.from(u,{scaleX:0,duration:1.2,delay:.3+i*.16,ease:"expo.out"}); });
    n.appendChild(w); n.appendChild(el("p",{text:"Con las posiciones y el dólar de hoy. No descuenta los aportes que hiciste en el camino."})); }});
  if(S.brief&&S.brief.headline) es.push({t:9000,cielo:{h:.66,sx:asp*.5,sy:.47,tor:0,nub:.12,ola:.12,velo:0},f:function(n){
    n.appendChild(el("h3",{text:S.brief.headline})); var b=el("button",{class:"lbtn",type:"button",text:"Leer el reporte"}); b.onclick=function(){ cierraDia(); A.show("mercado"); }; n.appendChild(b); }});
  var barra=el("div",{class:"dbar"}), x=el("button",{class:"dx",type:"button","aria-label":"Cerrar"},[svg(CERRAR)]), nodo=el("div",{class:"dia",role:"dialog","aria-modal":"true","aria-label":"Tu día"},[barra,x]);
  es.forEach(function(){ barra.appendChild(el("i",{},[el("b")])); }); D.body.appendChild(nodo);
  DD={es:es,i:-1,n:nodo,barra:barra,p:0,pausa:false,foco:D.activeElement}; x.onclick=cierraDia; void nodo.offsetWidth; nodo.classList.add("on");
  var x0=0,y0=0,tt=0,id=null;
  nodo.addEventListener("pointerdown",function(e){ if(e.target.closest("button")) return; id=e.pointerId; x0=e.clientX; y0=e.clientY; tt=e.timeStamp; DD.pausa=true; });
  nodo.addEventListener("pointerup",function(e){ if(e.pointerId!==id||!DD) return; id=null; DD.pausa=false; var dy=e.clientY-y0; if(dy>90){ cierraDia(); return; } if(e.timeStamp-tt<320&&Math.abs(e.clientX-x0)<14) escena(DD.i+(e.clientX<innerWidth*.3?-1:1)); despierta(); });
  nodo.addEventListener("pointercancel",function(){ id=null; if(DD) DD.pausa=false; });
  escena(0); enfoca(nodo);
}
function escena(i){
  var d=DD; if(!d) return; if(i>=d.es.length){ cierraDia(); return; } i=Math.max(0,i); d.i=i; d.p=0;
  [].forEach.call(d.barra.children,function(b,k){ b.firstChild.style.transform="scaleX("+(k<i?1:0)+")"; });
  [].slice.call(d.n.querySelectorAll(".desc,.mar")).forEach(function(v){ if(G) G.killTweensOf(v.querySelectorAll("*")); v.style.transition="opacity .28s ease"; v.style.opacity=0; setTimeout(function(){ v.remove(); },300); });
  var n=el("div",{class:"desc"}); d.n.insertBefore(n,d.n.lastChild); d.es[i].f(n); OBJ={}; for(var k in d.es[i].cielo) OBJ[k]=d.es[i].cielo[k]; A.pick();
  if(MOV&&G) G.from(n.children,{y:26,opacity:0,duration:.75,stagger:.13,ease:"power3.out",clearProps:"transform,opacity"}); toca();
}
tareas.push(function(dt){ var d=DD; if(!d) return false; if(!d.pausa){ d.p+=dt/d.es[d.i].t; d.barra.children[d.i].firstChild.style.transform="scaleX("+Math.min(1,d.p)+")"; if(d.p>=1) escena(d.i+1); } activo=performance.now()+300; return !!DD; });
function cierraDia(){ var d=DD; if(!d) return; DD=null; H.classList.remove("cuento"); d.n.classList.remove("on"); if(G) G.killTweensOf(d.n.querySelectorAll("*")); setTimeout(function(){ d.n.remove(); },460); OBJ={}; SOL.salta=true; setTimeout(function(){ SOL.salta=false; },1100); setTimeout(function(){ if(MODO==="cuento"){ MODO=""; palT=0; toca(1500); } },900); toca(2400); if(d.foco) d.foco.focus({preventScroll:true}); }
bdia.onclick=abreDia;

/* ═════════ ¿Y si cae? ═════════ */
function beta(tk){ /* cuánto se mueve con el S&P 500 (VOO), último año */
  var a=A.closesOf(tk), b=A.closesOf("VOO"), n=Math.min(a.length,b.length)-1, i, x=[], y=[], mx=0,my=0,c=0,v=0; if(tk==="VOO") return 1; if(n<60) return 1;
  a=a.slice(-n-1); b=b.slice(-n-1); for(i=1;i<=n;i++){ y.push(a[i]/a[i-1]-1); x.push(b[i]/b[i-1]-1); mx+=x[i-1]; my+=y[i-1]; } mx/=n; my/=n; for(i=0;i<n;i++){ c+=(x[i]-mx)*(y[i]-my); v+=(x[i]-mx)*(x[i]-mx); } return v>0?lim(c/v,0,3):1; }
var TT=null;
function abreTorm(){
  if(MODO||FI) return; var t=A.totals(), ps=porTicker().filter(function(p){ return p.clp>0; }); if(!(t.all>0)||!ps.length) return; ps.forEach(function(p){ p.b=beta(p.tk); });
  MODO="torm"; H.classList.add("simula"); vi.scrollTo({top:0,behavior:MOV?"smooth":"auto"}); A.open();
  var res=el("p",{class:"res","aria-live":"polite"}), chips=el("div",{class:"chips"}), x=el("button",{class:"dx",type:"button","aria-label":"Cerrar",style:"top:14px"},[svg(CERRAR)]);
  /* con las compras que faltan ya hechas: la plata sale de la cuenta vista y entra a los ETF del plan */
  var rs=window.PLATA&&PLATA.resta(), sw=null, hoyT=t, hoyP=ps, conT=null, conP=null;
  if(rs&&rs.m>0&&rs.s.length&&t.dis>=rs.m){ conT={eq:t.eq+rs.m,cash:t.cash-rs.m,all:t.all}; conP=ps.slice(); rs.s.forEach(function(k){ conP.push({tk:k.t,clp:rs.m*k.p/100,b:beta(k.t)}); });
    sw=el("button",{type:"button",class:"sw nz",role:"switch","aria-checked":"false","aria-label":"Con tu plan completo"},[el("i")]); sw.onclick=function(){ var on=t===hoyT; t=on?conT:hoyT; ps=on?conP:hoyP; sw.setAttribute("aria-checked",on?"true":"false"); A.tick(); calc(); }; }
  function mando(nom,mi,ma){ var i=el("input",{type:"range",min:mi,max:ma,step:1,value:0}), o=el("output",{text:"0%"}); i.style.setProperty("--cero",(-mi/(ma-mi)*100)+"%"); return {i:i,o:o,n:el("label",{class:"mando"},[el("span",{},[D.createTextNode(nom),o]),i])}; }
  var m1=mando("La bolsa de EE.UU.",-50,30), m2=mando("El dólar",-25,25);
  var tc=el("div",{class:"tc"},[el("div",{class:"asa"}),el("h3",{text:"¿Y si cae la bolsa?"})]);
  var p=el("div",{class:"torm",role:"dialog","aria-label":"Simular una caída"},[tc,res,chips,sw?el("div",{class:"ajr"},[el("span",{},[D.createTextNode("Con tu plan completo"),el("small",{text:A.clp(rs.m)+" ya invertidos en "+rs.s.map(function(k){ return k.t; }).join(", ")})]),sw]):null,m1.n,m2.n,el("p",{class:"pie",text:"Cada acción cae según su beta del último año. Si no tiene historia suficiente, cae igual que la bolsa. Sirve para dimensionar el golpe, no para adivinar."}),x].filter(Boolean));
  function calc(){ var a=+m1.i.value, f=+m2.i.value, eq=0, w=[]; ps.forEach(function(q){ var v=q.clp*Math.max(.03,1+q.b*a/100)*(1+f/100); eq+=v; var ig=w.filter(function(z){ return z[0]===q.tk; })[0]; if(ig) ig[1]+=v-q.clp; else w.push([q.tk,v-q.clp]); });
    var nt=eq+t.cash, d=nt-t.all, pc=d/t.all*100; m1.o.textContent=(a>0?"+":a<0?"−":"")+Math.abs(a)+"%"; m2.o.textContent=(f>0?"+":f<0?"−":"")+Math.abs(f)+"%"; total.a(nt); navega(nt);
    A.clear(res); if(!a&&!f) res.textContent="Mueve el sol de abajo o elige una caída que ya pasó.";
    else { w.sort(function(p,q){ return d<0?p[1]-q[1]:q[1]-p[1]; }); res.appendChild(el("b",{text:(d<0?"Perderías ":"Ganarías ")+A.clp(Math.abs(d))+" ("+mpct(pc)+")."})); 
      res.appendChild(D.createTextNode(" "+(d<0?"Donde más te pega: ":"Lo que más sumaría: ")+w.slice(0,2).map(function(z){ return z[0]; }).join(" y ")+". "+(t.cash>0?"Tus cuentas seguirían en "+A.clp(t.cash)+".":"")+(d<0?" Para recuperarte, tus acciones tendrían que subir "+A.pct((t.eq/eq-1)*100)+".":""))); }
    var k=lim(-pc/22,0,1); OBJ={tor:k?.12+k*.86:0,nub:k?.35+k*.65:pc>0?0:.15,ola:.12+k*2.4}; toca(1500);
    [].forEach.call(chips.children,function(b){ b.setAttribute("aria-pressed",+b.getAttribute("data-a")===a&&!f?"true":"false"); }); }
  [["Hoy",0],["Corrección −10%",-10],["2022: −19%",-19],["Covid: −34%",-34],["2008: −37%",-37]].forEach(function(r){ var b=el("button",{type:"button","data-a":r[1],text:r[0]}); b.onclick=function(){ A.pick(); m2.i.value=0; var o={v:+m1.i.value}; if(MOV&&G) G.to(o,{v:r[1],duration:.9,ease:"power2.inOut",onUpdate:function(){ m1.i.value=Math.round(o.v); calc(); }}); else { m1.i.value=r[1]; calc(); } }; chips.appendChild(b); });
  m1.i.oninput=m2.i.oninput=calc; x.onclick=function(){ cierraTorm(); }; tirar(tc,p,cierraTorm,false); D.body.appendChild(p); TT={n:p,foco:D.activeElement}; calc(); void p.offsetWidth; p.classList.add("on"); enfoca(p); total.k=.011;
}
function cierraTorm(){ var t=TT; if(!t) return; TT=null; t.n.style.transform=""; t.n.classList.remove("on"); H.classList.remove("simula"); MODO=""; OBJ={}; total.k=.0075; total.a(A.totals().all); navega(A.totals().all); toca(2600); setTimeout(function(){ t.n.remove(); },520); if(t.foco) t.foco.focus({preventScroll:true}); }
btor.onclick=abreTorm;
/* ═════════ la barra es agua: columnas unidas por resortes. Tocar salpica, deslizar empuja, los iconos flotan ═════════ */
var nav=D.querySelector("nav"), agua=el("canvas",{id:"marea","aria-hidden":"true"}), ag=null, gw=null, UW={}, NC=84, ALT=24, yy=new Float32Array(NC), vv=new Float32Array(NC), gotas=[], cen=[], nW=0, nH=0, posA=-1, deb2=0, bots=[].slice.call(nav.querySelectorAll("button[data-go]"));
nav.insertBefore(agua,nav.firstChild);
/* la pinta la tarjeta gráfica. Con canvas 2D el procesador repasaba toda la barra en cada cuadro, y era lo más caro de la app.
   Las alturas del oleaje viajan en una textura de NC columnas (16 bits cada una). Sin WebGL queda el dibujo 2D de siempre */
var FA=[
"precision highp float;uniform vec2 S;uniform float D,T,OL,PX,Z,NG,L;uniform vec2 HV;uniform sampler2D A;uniform vec4 c1,b0,b1,b2,b3,cr;uniform vec3 so,cb,cg;uniform vec2 ga;uniform vec3 G[16];",
"float al(float i){vec4 t=texture2D(A,vec2((i+.5)/84.,.5));return (t.r*255.*256.+t.g*255.)/65535.*40.-20.;}",
"float alto(float x){float c=clamp(x/S.x*83.,0.,81.99),i=floor(c);return mix(al(i),al(i+1.),c-i);}",
"float sup(float x,float k){float h=(x-PX)/46.,j=(x-HV.x)/34.;return 23.-HV.y*mix(7.,3.,k)*exp(-j*j)+alto(x)*mix(1.,.55,k)+OL*(1.5*sin(x*.021+T*1.25+k*2.1)+.9*sin(x*.047-T*1.8+k))-mix(4.5,1.,k)*exp(-h*h)-k*3.5;}",
"vec4 ac;void pon(vec3 c,float a){a=clamp(a,0.,1.);ac=vec4(c*a,a)+ac*(1.-a);}",
"float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
"void main(){float x=gl_FragCoord.x/D,y=S.y-gl_FragCoord.y/D;ac=vec4(0.);float e=.5*D,s0=sup(x,0.),s1=sup(x,1.);",
" float f=clamp((y-s0)*D+.5,0.,1.);pon(c1.rgb,c1.a*clamp((y-s1)*D+.5,0.,1.)*(1.-Z*f));", /* con vidrio, la ola de atrás solo asoma en la cresta: debajo taparía lo que se ve a través */
" if(f>0.){float u=clamp((y-14.)/(S.y-14.),0.,1.);vec4 g=u<ga.x?mix(b0,b1,u/ga.x):u<.66?mix(b1,b2,(u-ga.x)/(.66-ga.x)):mix(b2,b3,(u-.66)/.34);pon(g.rgb,g.a*f);",
"  if(Z>0.){pon(vec3(1.),ga.y*(1.-clamp((y-18.)/36.,0.,1.))*f);vec2 q=floor(gl_FragCoord.xy/max(1.,floor(D+.5)));pon(vec3(step(.5,H(q))),H(q+7.)*.026*f);}",
"  float d=length(vec2(x-PX,(y-26.)/1.25))/58.;if(d<1.)pon(so,(d<.5?mix(mix(.38,.42,L),.13,d*2.):mix(.13,0.,d*2.-1.))*f);}",
" if(HV.y>.01&&f>0.){float d=length(vec2(x-HV.x,(y-26.)/1.2))/62.;if(d<1.)pon(so,HV.y*mix(.2,.26,L)*(1.-d)*(1.-d)*f);}",
" if(abs(x-PX)<34.){for(int i=0;i<5;i++){float n=float(i),o=i==0?4.:i==1?9.:i==2?57.:i==3?65.:72.,w=(i<2?24.-n*7.:20.-(n-2.)*5.)*(.6+.4*sin(T*1.7+n*1.9));",
"  float dx=max(abs(x-PX-sin(T+n)*3.)-w,0.),dd=length(vec2(dx,y-24.-o));pon(so,mix(.5,.6,L)*(1.-n/8.)*clamp((.85-dd)*D+.5,0.,1.));}}",
" float m=clamp(1.-abs(x-PX)/150.,0.,1.),dy=dFz(s0,x);pon(mix(cb,cr.rgb,m),mix(.38,1.,m)*clamp((.9-abs(y-s0)*dy)*D+.5,0.,1.));",
" if(NG>0.)for(int i=0;i<16;i++){if(float(i)>=NG)break;pon(cg,.95*clamp((G[i].z-distance(vec2(x,y),G[i].xy))*D+.5,0.,1.));}",
" gl_FragColor=ac;}"].join("\n").replace("dy=dFz(s0,x)","k=sup(x+1.,0.)-s0,dy=1./sqrt(1.+k*k)");
function aguaGL(){
  try{ gw=agua.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:FINO?"high-performance":"default"}); }catch(e){ gw=null; } if(!gw) return false;
  var g=gw, p=g.createProgram(); [[g.VERTEX_SHADER,"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"],[g.FRAGMENT_SHADER,FA]].forEach(function(q){ var o=g.createShader(q[0]); g.shaderSource(o,q[1]); g.compileShader(o); if(!g.getShaderParameter(o,g.COMPILE_STATUS)&&!g.isContextLost()) console.warn("cielo agua",g.getShaderInfoLog(o)); g.attachShader(p,o); });
  g.bindAttribLocation(p,0,"a"); g.linkProgram(p); if(!g.getProgramParameter(p,g.LINK_STATUS)){ gw=null; return false; } g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer()); g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
  g.bindTexture(g.TEXTURE_2D,g.createTexture()); [[g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]].forEach(function(q){ g.texParameteri(g.TEXTURE_2D,q[0],q[1]); });
  ["S","D","T","OL","PX","Z","NG","L","HV","A","c1","b0","b1","b2","b3","cr","so","cb","cg","ga","G"].forEach(function(k){ UW[k]=g.getUniformLocation(p,k); }); return true; }
/* si WebGL falla, un lienzo nuevo con dibujo 2D (uno que ya fue WebGL no sirve para 2D) */
function agua2D(){ var n=el("canvas",{id:"marea","aria-hidden":"true"}); agua.replaceWith(n); agua=n; ag=n.getContext("2d"); gw=null; }
if(!aguaGL()) agua2D(); else{ agua.addEventListener("webglcontextlost",function(e){ e.preventDefault(); gw=null; }); agua.addEventListener("webglcontextrestored",function(){ if(aguaGL()) nW=0; }); }
var tx84=new Uint8Array(NC*4), gt16=new Float32Array(48);
/* en pantalla ancha el interior de la barra mide siempre lo mismo (cambian los márgenes), así que un ResizeObserver
   normal no avisa al pasar de un monitor a otro: se compara también el ancho de la página y la densidad de la pantalla */
/* vidrio esmerilado bajo el agua: desenfoca lo que pasa por detrás. */
var hielo=el("div",{class:"hielo","aria-hidden":"true"}), HIELO=!!(window.CSS&&CSS.supports&&(CSS.supports("backdrop-filter","blur(1px)")||CSS.supports("-webkit-backdrop-filter","blur(1px)"))), grano=null;
nav.insertBefore(hielo,agua); hielo.hidden=!HIELO;
if(HIELO&&!CSS.supports("-webkit-touch-callout","none")){ hielo.className="hielo capa fin"; [0,1].forEach(function(){ nav.insertBefore(el("div",{class:"hielo capa","aria-hidden":"true"}),hielo); }); }
(function(){ var c=el("canvas"), x, d, i; c.width=c.height=96; x=c.getContext("2d"); d=x.createImageData(96,96); for(i=0;i<d.data.length;i+=4){ var v=Math.random()<.5?0:255; d.data[i]=d.data[i+1]=d.data[i+2]=v; d.data[i+3]=Math.random()*7; } x.putImageData(d,0,0); if(ag) grano=ag.createPattern(c,"repeat"); })();
var navK=""; function claveNav(){ return main.clientWidth+"x"+devicePixelRatio; }
function mideNav(){ TIRA=null; deb2=99; navK=claveNav(); nW=nav.offsetWidth; nH=nav.offsetHeight+ALT; var d=Math.min(2,devicePixelRatio||1); agua.width=nW*d; agua.height=nH*d; if(gw) gw.viewport(0,0,agua.width,agua.height); else if(ag) ag.setTransform(d,0,0,d,0,0); cen=bots.map(function(b){ return b.offsetLeft+b.offsetWidth/2; }); posA=-1; despierta(); }
function xDe(pos){ var i=lim(Math.floor(pos),0,cen.length-1), j=Math.min(cen.length-1,i+1); return mez(cen[i],cen[j],lim(pos-i,0,1)); }
function salpica(x,f){ if(!MOV) return; var c=x/nW*(NC-1); for(var i=0;i<NC;i++){ var g=(i-c)/2.6; vv[i]+=f*Math.exp(-g*g); }
  for(i=0;i<7;i++) gotas.push({x:x+(Math.random()-.5)*26,y:ALT-2,vx:(Math.random()-.5)*.16,vy:-.13-Math.random()*.16,r:1.2+Math.random()*1.9}); toca(1800); }
function alto(x){ var c=lim(x/nW*(NC-1),0,NC-1.01), i=Math.floor(c); return mez(yy[i],yy[i+1],c-i); }
function css3(c,a){ return "rgba("+Math.round(lim(c[0],0,1)*255)+","+Math.round(lim(c[1],0,1)*255)+","+Math.round(lim(c[2],0,1)*255)+","+a+")"; }
/* iOS 26 deja la ventana de la app instalada más corta que la pantalla, y bajo la barra asoma el color de fondo. Ahí el
   fondo toma el color profundo del agua y la barra se apoya sobre él: el mar llega hasta el borde. */
var hondoK="", HUECO=0, capasN=$("capas"), capasK="";
/* las capas de «Tu plata» toman el color del mar a esa hora, cada vez más hondo */
function tinta(mar,ho){ if(!capasN) return; var f=[.05,.07,.2], m=function(a,b,t){ return [mez(a[0],b[0],t),mez(a[1],b[1],t),mez(a[2],b[2],t)]; }, fijo=[[.68,.4,.52],[.44,.26,.5],[.37,.3,.6],[.27,.25,.53],[.18,.21,.48],[.09,.11,.29]], /* sobre una base de atardecer, para que de noche no queden negras */ l=[m(m(ho,mar,.35),f,.2),m(m(ho,mar,.6),f,.36),m(mar,f,.2),m(mar,f,.4),m(mar,f,.45),m(mar,f,.7)].map(function(c,i){ return m(c,fijo[i],.55); }), k=l.map(function(c){ return c.map(function(x){ return Math.round(lim(x,0,1)*42)*6; }).join(","); }), j=k.join("|"); if(j===capasK) return; capasK=j; ["--m1","--m1b","--m2","--m2b","--m3","--m3b"].forEach(function(n,i){ capasN.style.setProperty(n,"rgb("+k[i]+")"); }); }
function hueco(){ var a=navigator.standalone===true, v=innerHeight>innerWidth, g=a&&v?Math.round(screen.height-innerHeight):0; g=g>=20&&g<=110?g:0; if(g&&!H.classList.contains("alta")){ H.style.setProperty("--alto",screen.height+"px"); H.classList.add("alta"); setTimeout(hueco,400); } if(g===HUECO) return; HUECO=g; H.classList.toggle("hueco",!!g); hondoK=""; if(!g) H.style.removeProperty("--hondo"); mideNav(); }
function hondo(c){ if(!HUECO) return; var k=c.map(function(x){ return Math.round(lim(x,0,1)*51)*5; }).join(","); if(k!==hondoK){ hondoK=k; H.style.setProperty("--hondo","rgb("+k+")"); } }
addEventListener("resize",function(){ setTimeout(hueco,60); }); setTimeout(hueco,0); setTimeout(hueco,1500);
var aguaTs=0, navT=0, fisA=0, HN={x:0,tx:0,a:0,ta:0,ux:0,ut:0};
function pintaAgua(dt,ts){
  if(!nW||ts-navT>600&&(navT=ts,navK!==claveNav())) mideNav(); if(!nW||tapado) return false;
  var pos=tira(), px0=xDe(pos), i, s, viva=0;
  if(posA<0) posA=pos; var emp=(pos-posA); posA=pos;
  if(MOV&&emp){ var c=px0/nW*(NC-1), f=lim(Math.abs(emp)*3.4,0,.55); for(i=0;i<NC;i++){ var g=(i-c-(emp>0?4:-4))/4; vv[i]-=f*Math.exp(-g*g); } }
  fisA=Math.min(fisA+dt,56); if(MOV) for(;fisA>=8;fisA-=8){ for(i=0;i<NC;i++){ var a=yy[i?i-1:0], b=yy[i<NC-1?i+1:i]; vv[i]+=(-.011*yy[i]+.17*(a+b-2*yy[i])); vv[i]*=.978; } for(i=0;i<NC;i++) yy[i]=lim(yy[i]+vv[i],-17,15); } for(i=0;i<NC;i++) viva=Math.max(viva,Math.abs(yy[i]),Math.abs(vv[i])*4);
  gotas=gotas.filter(function(q){ q.vy+=.00072*dt; q.x+=q.vx*dt; q.y+=q.vy*dt; return q.y<ALT+3; });
  var kh=1-Math.exp(-dt*.013); HN.x+=(HN.tx-HN.x)*kh; HN.a+=(HN.ta-HN.a)*(1-Math.exp(-dt*.009));
  deb2+=ts-aguaTs; aguaTs=ts; var act=viva>.25||gotas.length>0||Math.abs(emp)>0||Math.abs(HN.ta-HN.a)>.01||HN.ta&&Math.abs(HN.tx-HN.x)>.3, sig=act||(PLENO&&MOV);
  if(!sig&&deb2<34) return MOV?40-deb2:false; deb2=0;
  var T=MOV?ts/1000:3, L=claro()&&!H.classList.contains("cuento"), OL=MOV?1+E.ola*1.7:.6;
  function sup(x,k){ var h=(x-px0)/46, j=(x-HN.x)/34; return ALT-1-HN.a*(k?3:7)*Math.exp(-j*j)+alto(x)*(k?.55:1)+OL*(1.5*Math.sin(x*.021+T*1.25+k*2.1)+.9*Math.sin(x*.047-T*1.8+k)) - (k?1:4.5)*Math.exp(-h*h) - k*3.5; }
  var mar=pal[4], ho=pal[2], sol=pal[3], bl=[1,1,1];
  function mx(a,b,t){ return [mez(a[0],b[0],t),mez(a[1],b[1],t),mez(a[2],b[2],t)]; }
  tinta(mar,ho); hondo(!HIELO?(L?mx(mar,bl,.62):mx(mar,[.03,.05,.12],.42)):L?mx(mx(ho,bl,.6),[.955,.96,.985],.85):mx([.065,.085,.3],mx(mx(mar,ho,.5),bl,.12),.16)); /* el color del vidrio sobre una tarjeta: la franja bajo la barra lo continúa */
  if(gw){
    var g=gw, fo=[.035,.055,.11], Z=HIELO, u4=function(k,c,a){ g.uniform4f(UW[k],c[0],c[1],c[2],a); };
    for(i=0;i<NC;i++){ var q16=Math.round((yy[i]+20)/40*65535); tx84[i*4]=q16>>8; tx84[i*4+1]=q16&255; }
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,NC,1,0,g.RGBA,g.UNSIGNED_BYTE,tx84);
    g.uniform2f(UW.S,nW,agua.height/(agua.width/nW)); g.uniform1f(UW.D,agua.width/nW); g.uniform1f(UW.T,T%6283.185); g.uniform1f(UW.OL,OL); g.uniform1f(UW.PX,px0); g.uniform2f(UW.HV,HN.x,HN.a); g.uniform1f(UW.Z,Z?1:0); g.uniform1f(UW.L,L?1:0);
    if(L){ u4("c1",mx(ho,bl,.35),.7); u4("b0",mx(ho,bl,.8),Z?.28:.95); u4("b1",[.969,.98,1],Z?.32:.97); u4("b2",[.953,.969,.996],Z?.34:.98); u4("b3",[.933,.953,.988],Z?.38:.99); g.uniform2f(UW.ga,.35,Z?.3:.5); }
    else{ u4("c1",mx(mar,ho,.5),.5); if(Z){ u4("b0",mx(ho,bl,.6),.13); u4("b1",mx(mx(mar,ho,.6),bl,.35),.12); u4("b2",mx(mx(mar,ho,.6),bl,.25),.12); u4("b3",mx(mx(mar,ho,.5),bl,.12),.15); } else{ u4("b0",mx(mx(mar,fo,.35),ho,.16),.95); u4("b1",mx(mar,fo,.6),.97); u4("b2",mx(mar,fo,.72),.98); u4("b3",mx(mar,fo,.82),.99); } g.uniform2f(UW.ga,.4,Z?.16:.13); }
    g.uniform3fv(UW.so,L?[1,.68,.25]:sol); g.uniform3fv(UW.cb,L?[.35,.5,.75]:mx(ho,bl,.25)); u4("cr",L?[1,.6,.15]:mx(sol,bl,.2),1); g.uniform3fv(UW.cg,L?[.98,.62,.2]:mx(sol,bl,.35));
    var ng=Math.min(16,gotas.length); for(i=0;i<ng;i++){ gt16[i*3]=gotas[i].x; gt16[i*3+1]=gotas[i].y; gt16[i*3+2]=gotas[i].r; } g.uniform1f(UW.NG,ng); if(ng) g.uniform3fv(UW.G,gt16);
    g.drawArrays(g.TRIANGLES,0,3);
  } else if(ag){
  function capa(k){ ag.beginPath(); ag.moveTo(0,nH); for(var x=0;x<=nW+6;x+=6) ag.lineTo(x,sup(x,k)); ag.lineTo(nW+6,nH); ag.closePath(); }
  ag.clearRect(0,0,nW,nH);
  capa(1); ag.fillStyle=css3(L?mx(ho,bl,.35):mx(mar,ho,.5),L?.7:.5); ag.fill(); if(HIELO){ ag.globalCompositeOperation="destination-out"; capa(0); ag.fillStyle="#000"; ag.fill(); ag.globalCompositeOperation="source-over"; }
  capa(0); var g1=ag.createLinearGradient(0,ALT-10,0,nH); /* Chrome desenfoca a medias junto al borde de la pantalla: el tinte se cierra ahí abajo */ var Z=HIELO; if(L){ g1.addColorStop(0,css3(mx(ho,bl,.8),Z?.28:.95)); g1.addColorStop(.35,"rgba(247,250,255,"+(Z?.32:.97)+")"); if(Z) g1.addColorStop(.66,"rgba(243,247,254,.34)"); g1.addColorStop(1,"rgba(238,243,252,"+(Z?.38:.99)+")"); } else { var fo=[.035,.055,.11]; g1.addColorStop(0,Z?css3(mx(ho,bl,.6),.13):css3(mx(mx(mar,fo,.35),ho,.16),.95)); g1.addColorStop(.4,Z?css3(mx(mx(mar,ho,.6),bl,.35),.12):css3(mx(mar,fo,.6),.97)); if(Z) g1.addColorStop(.66,css3(mx(mx(mar,ho,.6),bl,.25),.12)); g1.addColorStop(1,Z?css3(mx(mx(mar,ho,.5),bl,.12),.15):css3(mx(mar,fo,.82),.99)); } ag.fillStyle=g1; ag.fill();
  if(Z){ var g4=ag.createLinearGradient(0,ALT-6,0,ALT+30); g4.addColorStop(0,"rgba(255,255,255,"+(L?.3:.16)+")"); g4.addColorStop(1,"rgba(255,255,255,0)"); ag.fillStyle=g4; ag.fill(); ag.fillStyle=grano; ag.fill(); }
  /* el reflejo del sol se posa bajo la pestaña activa */
  ag.save(); ag.clip(); var so=L?[1,.68,.25]:sol; ag.translate(px0,ALT+2); ag.scale(1,1.25); var g2=ag.createRadialGradient(0,0,0,0,0,58); g2.addColorStop(0,css3(so,L?.42:.38)); g2.addColorStop(.5,css3(so,.13)); g2.addColorStop(1,css3(so,0)); ag.fillStyle=g2; ag.fillRect(-60,-30,120,100); ag.restore();
  ag.save(); ag.lineCap="round"; [4,9,57,65,72].forEach(function(o,i){ var w=(i<2?24-i*7:20-(i-2)*5)*(.6+.4*Math.sin(T*1.7+i*1.9)), y=ALT+o; ag.strokeStyle=css3(so,(L?.6:.5)*(1-i/8)); ag.lineWidth=1.7; ag.beginPath(); ag.moveTo(px0-w+Math.sin(T+i)*3,y); ag.lineTo(px0+w+Math.sin(T+i)*3,y); ag.stroke(); }); ag.restore();
  var g3=ag.createLinearGradient(px0-150,0,px0+150,0), base0=L?[.35,.5,.75]:mx(ho,bl,.25); g3.addColorStop(0,css3(base0,.38)); g3.addColorStop(.5,css3(L?[1,.6,.15]:mx(sol,bl,.2),1)); g3.addColorStop(1,css3(base0,.38));
  ag.beginPath(); for(var x=0;x<=nW+6;x+=6) ag[x?"lineTo":"moveTo"](x,sup(x,0)); ag.strokeStyle=g3; ag.lineWidth=1.8; ag.stroke();
  ag.fillStyle=css3(L?[.98,.62,.2]:mx(sol,bl,.35),.95); gotas.forEach(function(q){ ag.beginPath(); ag.arc(q.x,q.y,q.r,0,7); ag.fill(); });
  }
  bots.forEach(function(b,k){ var z=MOV?lim((sup(cen[k],0)-ALT+1)*(k===2?.45:.75),-7,7):0; if(Math.abs((b._z||0)-z)>.15){ b._z=z; b.style.translate="0 "+z.toFixed(1)+"px"; } });
  return sig?true:MOV?40:false;
}
tareas.push(pintaAgua);
/* el agua se levanta bajo el cursor y deja estela; cada icono tiene su propio gesto */
var GESTOS={mercado:[["path",{d:"M3.500 20h17"}],["path",{d:"M4.500 15.500l4.500-4.500 3.200 3.200L20 7",class:"g-lin",pathLength:"1"}],["path",{d:"M20 7h-4.600M20 7v4.600",class:"g-pun"}]],
  cartera:[["g",{class:"g-pie"},[["path",{d:"M12 3.500v8.500h8.500"}],["path",{d:"M20.300 15.200A8.500 8.500 0 1 1 8.800 3.900"}]]],["path",{d:"M15 3.800a8.500 8.500 0 0 1 5.200 5.200",class:"g-taj"}]],
  plan:[["circle",{cx:12,cy:12,r:8.5,class:"g-a1"}],["circle",{cx:12,cy:12,r:4.6,class:"g-a2"}],["circle",{cx:12,cy:12,r:1.1,fill:"currentColor"}],["path",{d:"M12 12l8.500-8.500M20.500 3.500h-3M20.500 3.500v3",class:"g-dar"}]],
  gastos:[["g",{class:"g-bol"},[["path",{d:"M6 3.500h12v17l-2.400-1.600-2.400 1.600-1.200-.8-1.200.8-2.400-1.600L6 20.500z"}],["path",{d:"M9 8.500h6",class:"g-r1",pathLength:"1"}],["path",{d:"M9 12h6",class:"g-r2",pathLength:"1"}],["path",{d:"M9 15.500h3.500",class:"g-r3",pathLength:"1"}]]]],
  inicio:[["path",{d:"M6.500 5.500V3.200h9.500v2.300",class:"g-bil"}],["path",{d:"M3 8a2.500 2.500 0 0 1 2.500-2.500H17A2 2 0 0 1 19 7.500V9",class:"g-tap"}],["path",{d:"M3 8v9a2.500 2.500 0 0 0 2.500 2.500H19A2 2 0 0 0 21 17.500V15"}],["path",{d:"M21.500 9.500H17a2.500 2.500 0 0 0 0 5h4.500z",class:"g-bro"}]]};
function nodos(p,l){ l.forEach(function(x){ var n=sv(x[0],x[1]); if(x[2]) nodos(n,x[2]); p.appendChild(n); }); }
function gesto(b){ if(!MOV) return; b.classList.remove("ges"); void b.offsetWidth; b.classList.add("ges"); clearTimeout(b._g); b._g=setTimeout(function(){ b.classList.remove("ges"); },900); }
bots.forEach(function(b){ var g=GESTOS[b.getAttribute("data-go")], v=b.querySelector("svg"); if(!g||!v) return; A.clear(v); nodos(v,g); b.removeAttribute("title");
  b.addEventListener("pointerenter",function(e){ if(e.pointerType==="mouse"){ gesto(b); A.tick(); } }); });
nav.addEventListener("pointermove",function(e){ if(e.pointerType!=="mouse") return; var x=e.clientX, t=e.timeStamp; if(!HN.ta) HN.x=x; HN.tx=x; HN.ta=1;
  var v=(x-HN.ux)/Math.max(8,t-HN.ut); HN.ux=x; HN.ut=t; if(MOV&&nW&&Math.abs(v)<8){ var c=x/nW*(NC-1); for(var i=0;i<NC;i++){ var g=(i-c)/2.2; vv[i]-=lim(Math.abs(v)*.16,0,.34)*Math.exp(-g*g); } } despierta(); },{passive:true});
nav.addEventListener("pointerleave",function(){ HN.ta=0; despierta(); });
main.addEventListener("scroll",function(){ despierta(); },{passive:true});
if(window.ResizeObserver) new ResizeObserver(function(){ if(nW!==nav.offsetWidth||nH!==nav.offsetHeight+ALT) mideNav(); }).observe(nav,{box:"border-box"});
addEventListener("resize",mideNav);
new MutationObserver(function(){ deb2=99; despierta(); }).observe(H,{attributes:true,attributeFilter:["data-theme","data-view","class"]});

/* recorrer las pestañas pasando el dedo por la barra · mantener presionado el centro abre el abanico */
var hm=nav.querySelector('button[data-go="inicio"]'), calla=0, ND=null;
function posDeX(x){ x-=nav.getBoundingClientRect().left; if(x<=cen[0]) return 0; for(var i=0;i<cen.length-1;i++) if(x<=cen[i+1]) return i+(x-cen[i])/(cen[i+1]-cen[i]); return cen.length-1; }
function ondea(){ var a=el("i",{class:"onda"}); hm.querySelector(".hm").appendChild(a); setTimeout(function(){ a.remove(); },900); }
nav.addEventListener("pointerdown",function(e){
  if(e.button||AB&&!e.target.closest("nav")) return; var b=e.target.closest("button"); ND={id:e.pointerId,x:e.clientX,y:e.clientY,b:b,rec:false};
  if(b===hm&&!AB&&!MODO) ND.t=setTimeout(function(){ if(ND&&!ND.rec){ ND.man=true; calla=performance.now()+6e4; abreAbanico(); } },330);
});
addEventListener("pointermove",function(e){
  var d=ND; if(!d||e.pointerId!==d.id) return;
  if(d.man){ apunta(e.clientX,e.clientY); return; }
  if(!d.rec){ if(Math.abs(e.clientX-d.x)<14||AB||MODO||H.getAttribute("data-view")==="ajustes") return; clearTimeout(d.t); d.rec=true; calla=performance.now()+6e4; main.style.scrollSnapType="none"; main.style.scrollBehavior="auto"; }
  main.scrollLeft=posDeX(e.clientX)*main.clientWidth;
});
function sueltaNav(e){ var d=ND; if(!d||e.pointerId!==d.id) return; ND=null; clearTimeout(d.t);
  if(d.man){ calla=performance.now()+350; if(AB&&AB.i>=0&&e.type==="pointerup") corre(AB.i); return; }
  if(d.rec){ calla=performance.now()+350; var W0=main.clientWidth, i=lim(Math.round(main.scrollLeft/W0),0,cen.length-1), fin=function(){ main.style.scrollSnapType=""; main.style.scrollBehavior=""; };
    if(MOV&&G) G.to(main,{scrollLeft:i*W0,duration:.32,ease:"power3.out",onComplete:fin}); else { main.scrollLeft=i*W0; fin(); } } }
addEventListener("pointerup",sueltaNav); addEventListener("pointercancel",sueltaNav);
nav.addEventListener("contextmenu",function(e){ e.preventDefault(); });
D.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("nav button[data-go]"); if(!b) return;
  if(performance.now()<calla){ calla=0; e.stopPropagation(); e.preventDefault(); return; }
  if(AB){ cierraAbanico(); if(b===hm){ e.stopPropagation(); e.preventDefault(); return; } }
  salpica(cen[bots.indexOf(b)],b===hm?1.5:1.15); if(b!==hm) return; ondea();
  if(H.getAttribute("data-view")==="inicio"&&!MODO){ e.stopPropagation(); e.preventDefault(); if(vi.scrollTop>8) vi.scrollTo({top:0,behavior:MOV?"smooth":"auto"}); else abreAbanico(); }
},true);

/* ═════════ abanico ═════════ */
var TIP=null; /* un aviso, una sola vez: el botón del centro ahora hace más */
function avisa(){ if(lee1("abanico")||TIP) return; TIP=el("div",{class:"tipo",text:"Toca aquí para más"}); hm.appendChild(TIP); setTimeout(function(){ if(TIP){ TIP.remove(); TIP=null; } },9000); }
var AB=null, IC={dia:["M12 4v2","M5.6 6.6L7 8","M18.4 6.6L17 8","M7.5 15a4.5 4.5 0 0 1 9 0","M3 15h18","M7 19h10"], cae:["M7 15.5a4 4 0 0 1 .4-8A5.5 5.5 0 0 1 18 9a3.4 3.4 0 0 1-.4 6.5","M12.5 11l-2.5 4.5h3.5L11 20"], meta:["M12 3v12","M12 4l6 9h-6","M12 7l-5 6h5","M4 16h16l-2.5 4h-11z"],
  mar:["M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0","M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0","M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"], bus:["M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z","M15.5 15.5L20 20"], ojo:["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z","M12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z"], noj:["M4 4l16 16","M9.5 6a9 9 0 0 1 2.5-.4c6 0 9.500 6.400 9.500 6.400a16 16 0 0 1-2.700 3.400","M6.300 7.600A15.500 15.500 0 0 0 2.500 12S6 18.400 12 18.400a9 9 0 0 0 3.700-.8"]};
function enInicio(f){ return function(){ if(H.getAttribute("data-view")!=="inicio"){ A.show("inicio"); setTimeout(f,MOV?480:30); } else f(); }; }
function opciones(){ return [["Mareas",IC.mar,abreMareas],["Tu día",IC.dia,enInicio(abreDia)],["Tu meta",IC.meta,enInicio(abreMeta)],["Buscar",IC.bus,abreBusca],["¿Y si cae?",IC.cae,enInicio(abreTorm)],[OCU?"Mostrar":"Ocultar",OCU?IC.ojo:IC.noj,function(){ oculta(!OCU); }]]; }
/* el menú queda armado y escondido desde que la app está en calma: al tocar solo se mueve. Lo mueve la tarjeta gráfica (transform y
   opacidad con Web Animations), así no compite con el mar ni con el vidrio de la barra, que ocupan el procesador en cada cuadro */
var ABN=null, RESORTE=(function(){ var z=.7, w=7.7, d=w*Math.sqrt(1-z*z), p=[], i, t; for(i=0;i<=36;i++){ t=i/36; p.push(i===36?1:+(1-Math.exp(-z*w*t)*(Math.cos(d*t)+z*w/d*Math.sin(d*t))).toFixed(4)); } var l="linear("+p.join(",")+")"; try{ if(CSS.supports("transition-timing-function",l)) return l; }catch(e){} return "cubic-bezier(.22,1.28,.36,1)"; })();
function armaAbanico(){
  var ops=opciones(), r=hm.querySelector(".hm").getBoundingClientRect(), bajo=innerHeight<500, cx=r.left+r.width/2, cy=r.top+r.height/2, rx=Math.min(bajo?250:148,innerWidth/2-46), ry=bajo?150:200, k=[innerWidth,innerHeight,Math.round(cx),Math.round(cy/8)].join();
  if(!ABN){ ABN={n:el("div",{class:"abanico",role:"menu","aria-label":"Accesos"}),k:"",p:[],o:[],a:[]}; ops.forEach(function(o,i){ var b=el("button",{type:"button",role:"menuitem"},[el("i",{},[svg(o[1])]),el("span",{text:o[0]})]); b.onclick=function(){ corre(i); }; ABN.n.appendChild(b); });
    ABN.n.addEventListener("click",function(e){ if(e.target===ABN.n&&performance.now()>calla) cierraAbanico(); }); D.body.appendChild(ABN.n); }
  /* «Ocultar» cambia de nombre y de icono */
  var u=ABN.n.children[5]; if(u.lastChild.textContent!==ops[5][0]){ u.lastChild.textContent=ops[5][0]; A.clear(u.firstChild); u.firstChild.appendChild(svg(ops[5][1])); }
  if(k!==ABN.k){ ABN.k=k; ABN.p=[]; ABN.o=[]; ops.forEach(function(o,i){ var a=(161-i*(142/(ops.length-1)))*Math.PI/180, x=cx+rx*Math.cos(a), y=cy-(bajo?22:34)-ry*Math.sin(a), b=ABN.n.children[i]; ABN.p.push([x,y]); ABN.o.push("translate3d("+(cx-x).toFixed(1)+"px,"+(cy-y).toFixed(1)+"px,0) scale(.4)"); b.style.left=x+"px"; b.style.top=y+"px"; }); }
  ABN.ops=ops; return ABN; }
/* cada botón parte desde donde esté: abrir y cerrar se pueden cortar a la mitad sin saltos */
function mueveAbanico(si){ var B=[].slice.call(ABN.n.children), d=B.map(function(b,i){ var q=ABN.a[i]; if(!q) return null; var z=getComputedStyle(b); return [z.transform,z.opacity]; }); ABN.a.forEach(function(q){ q.forEach(function(x){ x.cancel(); }); }); ABN.a=B.map(function(b,i){ var f=d[i]||(si?[ABN.o[i],0]:["none",1]), e=Math.abs(i-2.5);
    return si?[b.animate([{transform:f[0]},{transform:"none"}],{duration:560,delay:e*16,easing:RESORTE,fill:"both"}),b.animate([{opacity:f[1]},{opacity:1}],{duration:150,delay:e*16,easing:"ease-out",fill:"both"})]
      :[b.animate([{transform:f[0]},{transform:ABN.o[i]}],{duration:210,delay:(2.5-e)*8,easing:"cubic-bezier(.5,0,.75,.4)",fill:"both"}),b.animate([{opacity:f[1]},{opacity:0}],{duration:150,delay:50+(2.5-e)*8,easing:"ease-in",fill:"both"})]; }); }
function abreAbanico(){
  if(AB||MODO||FI) return; var q=armaAbanico(); AB={n:q.n,i:-1,p:q.p,ops:q.ops}; clearTimeout(q.t); q.n.classList.add("on"); if(MOV&&q.n.animate) mueveAbanico(true);
  H.classList.add("abierto"); hm.setAttribute("aria-expanded","true"); A.open(); salpica(cen[2],2.1); ondea(); requestAnimationFrame(function(){ guarda1("abanico",1); if(TIP){ TIP.remove(); TIP=null; } });
}
function apunta(x,y){ if(!AB) return; var m=-1, md=52; AB.p.forEach(function(p,i){ var d=Math.hypot(x-p[0],y-p[1]); if(d<md){ md=d; m=i; } }); if(m!==AB.i){ AB.i=m; [].forEach.call(AB.n.children,function(b,i){ b.classList.toggle("mira",i===m); }); if(m>=0) A.tick(); } }
function cierraAbanico(){ var q=AB; if(!q) return; AB=null; H.classList.remove("abierto"); hm.removeAttribute("aria-expanded"); q.n.classList.remove("on"); [].forEach.call(q.n.children,function(b){ b.classList.remove("mira"); }); if(MOV&&q.n.animate) mueveAbanico(false); ABq=performance.now()+270; setTimeout(function(){ toca(900); },280);
  ABN.t=setTimeout(function(){ if(AB) return; ABN.a.forEach(function(x){ x.forEach(function(y){ y.cancel(); }); }); ABN.a=[]; },340); }
function corre(i){ var f=AB&&AB.ops[i][2]; cierraAbanico(); A.pick(); if(f) f(); }

/* ═════════ ocultar montos: toca el total para esconderlos o mostrarlos ═════════ */
var OCU=!!lee1("oculto"), OB=null, REM=/(\$\s?\d)|(\d\s?UF\b)|(\bUF\s?\d)/;
function marca(r){
  if(r.nodeType===3) r=r.parentElement; if(!r||r.nodeType!==1) return; var w=D.createTreeWalker(r,4), t;
  while((t=w.nextNode())){ if(!REM.test(t.nodeValue)) continue; var p=t.parentElement; if(!p||p.closest("script,style,#v-mercado,#watchlist,.fpx,.odo,.subrow,.subtabs")) continue; p.classList.add("oc"); }
}
function oculta(si,callado){
  OCU=si; guarda1("oculto",si?1:null); H.classList.toggle("oculto",si); if(!callado) A.pick(); ltot.setAttribute("aria-label",si?"Montos ocultos. Toca para mostrarlos":"Toca para ocultar los montos");
  if(si){ marca(D.body); if(!OB) OB=new MutationObserver(function(ms){ ms.forEach(function(m){ if(m.type==="characterData") marca(m.target); else [].forEach.call(m.addedNodes,marca); }); }); OB.observe(D.body,{childList:true,subtree:true,characterData:true}); }
  else if(OB) OB.disconnect();
}
ltot.setAttribute("role","button"); ltot.tabIndex=0; ltot.addEventListener("click",function(){ if(!MODO) oculta(!OCU); }); ltot.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); if(!MODO) oculta(!OCU); } });
oculta(OCU,true);

/* ═════════ tu meta: un barco que navega por el horizonte hasta la isla ═════════ */
function dibujo(vb,ps){ var s=sv("svg",{viewBox:vb,"aria-hidden":"true"}); ps.forEach(function(p){ s.appendChild(sv("path",{d:p[0],fill:p[1]})); }); return s; }
var barcoSVG=function(){ return dibujo("0 0 44 44",[["M21.500 4v27H8.500C10 20 15 10 21.500 4z","#fff5df"],["M23.500 10c5 5 8.500 12 9.500 21h-9.500z","#ffc36b"],["M4 33.500h36c-2 5-5.500 7.500-10 7.500H14c-4.500 0-8-2.500-10-7.500z","#141b3a"]]); };
var barco=el("button",{class:"lbarco",type:"button"},[barcoSVG(),el("span")]), isla=el("div",{class:"lisla","aria-hidden":"true"},[dibujo("0 0 74 46",[["M0 46C10 34 22 30 38 30s28 6 36 16z","#141b3a"],["M37 32c-1-8 0-14 4-21l2 1c-3 7-4 12-3 20z","#141b3a"],["M42 12C36 5 29 5 25 10c6-2 11-1 17 2zM42 12c-1-8 4-12 11-11-5 2-8 5-11 11zM42 12c8-3 14 0 16 7-5-4-10-6-16-7zM42 12c-8 0-12 4-12 11 3-5 7-8 12-11z","#141b3a"]])]), META=lee1("meta"), bx=null;
esce.insertBefore(isla,bsol); esce.appendChild(barco);
function xBarco(p){ var m=medMar(); return mar?mez(m.s*.62+(m.g?70:26),Math.max(90,ESC.w-m.i*1.78-m.s*.42),lim(p,0,1)):mez(18,Math.max(60,ESC.w-104),lim(p,0,1)); }
function navega(v,ya){
  barco.hidden=!RUTA.n&&!META; isla.hidden=!META; var p=META&&META.monto>0?v/META.monto:0, tx=META?(p>=1?"Llegaste":Math.floor(p*100)+"%")+(META.nombre?" · "+META.nombre:""):"Pon una meta";
  if(barco.lastChild.textContent!==tx) barco.lastChild.textContent=tx; barco.setAttribute("aria-label",META?"Tu meta: "+tx:"Poner una meta");
  var x=xBarco(META?p:.04); if(bx===x) return; if(mar){ bx=x; var ms=medMar(); esce.style.setProperty("--sb",ms.s+"px"); barco.classList.toggle("der",x>ESC.w*.5); toca(1600); return; } barco.classList.toggle("atras",bx!==null&&x<bx-1); bx=x; barco.style.transitionDuration=MODO==="viaje"||MODO==="torm"?".45s":""; barco.style.transform="translate3d("+x.toFixed(1)+"px,0,0)"; clearTimeout(barco._t); barco._t=setTimeout(function(){ barco.classList.remove("atras"); },MODO?500:1700);
  barco.classList.toggle("der",x>ESC.w*.5);
}
barco.onclick=function(){ abreMeta(); };
var PM=null;
function numero(s){ return parseInt(String(s).replace(/\D/g,""),10)||0; }
function mil(n){ return n?String(n).replace(/\B(?=(\d{3})+$)/g,"."):""; }
/* la meta vive en settings/meta, así se ve en todos tus equipos. Quitarla la deja en cero: así otro equipo
   con una copia vieja no la revive. La copia local sirve mientras cargan los datos */
var metaSub=false;
function subeMeta(m){ guarda1("meta",m); if(S.db) S.db.collection("settings").doc("meta").set(m?{nombre:m.nombre,monto:m.monto,aporte:m.aporte,tasa:m.tasa,updatedAt:new Date().toISOString()}:{monto:0,updatedAt:new Date().toISOString()}).catch(function(){}); }
function leeMeta(){
  if(!(S.settings||[]).length) return; var d=S.settings.filter(function(x){ return x&&x.__id==="meta"; })[0];
  if(!d){ if(META&&abierto&&!metaSub){ metaSub=true; subeMeta(META); } return; }
  var n=A.num(d.monto)>0?{nombre:String(d.nombre||""),monto:A.num(d.monto),aporte:A.num(d.aporte)||0,tasa:A.num(d.tasa)||0}:null;
  if(JSON.stringify(n)!==JSON.stringify(META)){ META=n; guarda1("meta",n); if(abierto&&!MODO) navega(A.totals().all); } }
function abreMeta(){
  if(MODO||FI) return; var t0=A.totals(), t=t0.all, fal=window.PLATA?Math.min(PLATA.resta().m,t0.dis):0, rinde=t0.eq+t0.aho+fal; if(!(t>0)) return; MODO="meta"; H.classList.add("simula"); vi.scrollTo({top:0,behavior:MOV?"smooth":"auto"}); A.open();
  var ap0=0; (S.settings||[]).forEach(function(x){ var m=A.num(x&&x.monthlyClp); if(m>ap0) ap0=m; }); var M=META?{nombre:META.nombre,monto:META.monto,aporte:META.aporte,tasa:META.tasa}:{nombre:"",monto:0,aporte:ap0||100000,tasa:4};
  var no=el("input",{type:"text",maxlength:"22",placeholder:"Casa, viaje, colchón…",value:M.nombre,autocomplete:"off"}), mo=el("input",{type:"text",inputmode:"numeric",placeholder:"20.000.000",value:mil(M.monto),autocomplete:"off"});
  var ra=el("input",{type:"range",min:0,max:Math.max(1000000,M.aporte*2),step:10000,value:M.aporte}), ou=el("output"), res=el("p",{class:"res","aria-live":"polite"}), chips=el("div",{class:"chips"}), via=el("div",{class:"via","aria-hidden":"true"},[el("i",{},[barcoSVG()])]);
  ra.style.setProperty("--cero","0%");
  var x=el("button",{class:"dx",type:"button","aria-label":"Cerrar",style:"top:14px"},[svg(CERRAR)]), tc=el("div",{class:"tc"},[el("div",{class:"asa"}),el("h3",{text:"Tu meta"})]), li=el("button",{class:"lbtn",type:"button",text:"Guardar y zarpar"}), qu=el("button",{class:"quita",type:"button",text:"Quitar meta"}); qu.hidden=!META;
  var p=el("div",{class:"torm meta",role:"dialog","aria-label":"Tu meta"},[tc,el("div",{class:"dos"},[el("label",{},[el("span",{text:"¿Para qué?"}),no]),el("label",{},[el("span",{text:"¿Cuánto? (CLP)"}),mo])]),via,res,el("label",{class:"mando"},[el("span",{},[D.createTextNode("Aportas al mes"),ou]),ra]),el("div",{class:"tit",text:"Rentabilidad al año, sobre la inflación"}),chips,el("p",{class:"pie",text:"Cuenta toda tu plata"+(fal>0?" y que completas los "+A.clp(fal)+" de tu plan de compras":"")+". Lo que queda en la cuenta vista no rinde; el resto rinde lo mismo cada año. En la vida real hay años malos y puedes demorarte más."}),el("div",{class:"fila"},[li,qu]),x]);
  function calc(){ var v=t, m=0, q=Math.pow(1+M.tasa/100,1/12), g=M.monto; ou.textContent=A.clp(M.aporte); A.clear(res); via.firstChild.style.left="calc("+lim(g?t/g:0,0,1)*100+"% - "+lim(g?t/g:0,0,1)*34+"px)"; li.disabled=!g;
    [].forEach.call(chips.children,function(b){ b.setAttribute("aria-pressed",+b.getAttribute("data-a")===M.tasa?"true":"false"); });
    if(!g){ res.textContent="Escribe un monto y te muestro cuánto falta."; return; } if(t>=g){ res.appendChild(el("b",{text:"Ya llegaste. "})); res.appendChild(D.createTextNode("Tienes "+A.clp(t)+".")); return; }
    var pr=rinde, qt=t-rinde; while(v<g&&m<720){ pr=pr*q+M.aporte; v=pr+qt; m++; } /* la cuenta vista no rinde */ if(m>=720){ res.appendChild(el("b",{text:"Así no llegas en 60 años. "})); res.appendChild(D.createTextNode("Prueba con un aporte mayor.")); return; }
    var f=new Date(); f.setDate(1); f.setMonth(f.getMonth()+m); var a=Math.floor(m/12), r=m%12, du=(a?a+(a===1?" año":" años"):"")+(a&&r?" y ":"")+(r?r+(r===1?" mes":" meses"):"");
    res.appendChild(el("b",{text:"Llegarías en "+FY.format(f)+", en "+du+". "})); res.appendChild(D.createTextNode("Llevas "+A.pct(t/g*100)+". De lo que falta, "+A.clp(Math.min(g-t,M.aporte*m))+" saldría de tus aportes"+(M.tasa&&g-t>M.aporte*m?" y "+A.clp(g-t-M.aporte*m)+" de la rentabilidad.":"."))); }
  [["Nada",0],["4%, prudente",4],["7%, como la bolsa a largo plazo",7]].forEach(function(c){ var b=el("button",{type:"button","data-a":c[1],text:c[0]}); b.onclick=function(){ M.tasa=c[1]; A.pick(); calc(); }; chips.appendChild(b); });
  mo.oninput=function(){ M.monto=Math.min(numero(mo.value),1e12); mo.value=mil(M.monto); calc(); }; no.oninput=function(){ M.nombre=no.value.trim(); }; ra.oninput=function(){ M.aporte=+ra.value; calc(); };
  li.onclick=function(){ META=M; subeMeta(M); cierraMeta(); if(mar){ setTimeout(function(){ navega(A.totals().all); salpica(cen[2],1.4); toca(4000); },380); return; } bx=null; barco.style.transition="none"; barco.style.transform="translate3d("+xBarco(0)+"px,0,0)"; void barco.offsetWidth; barco.style.transition=""; bx=-1; setTimeout(function(){ navega(A.totals().all); salpica(cen[2],1.4); },380); };
  qu.onclick=function(){ META=null; subeMeta(null); cierraMeta(); navega(A.totals().all); }; x.onclick=cierraMeta; tirar(tc,p,cierraMeta,false); D.body.appendChild(p); PM={n:p,foco:D.activeElement}; calc(); void p.offsetWidth; p.classList.add("on"); enfoca(p);
}
function cierraMeta(){ var t=PM; if(!t) return; PM=null; if(D.activeElement&&D.activeElement.blur) D.activeElement.blur(); t.n.style.transform=""; t.n.classList.remove("on"); H.classList.remove("simula"); MODO=""; toca(1500); setTimeout(function(){ t.n.remove(); },520); }

/* ═════════ mareas: cada día de la bolsa como un estanque que sube o baja ═════════ */
function dias(){
  var h=historia(252); if(!h||!h.ex) return null; var o=[], i;
  for(i=1;i<h.m;i++){ var ch=0, an=0, mv=[]; h.con.forEach(function(c){ if(c.c.length<20) return; var L=c.c.length-h.m+i, d=c.p.qty*(c.c[L]-c.c[L-1])*h.fx; an+=c.p.qty*c.c[L-1]*h.fx; ch+=d; mv.push([c.p.tk,d]); }); if(an>0) o.push({f:h.f[i],ch:ch,p:ch/an*100,an:an,mv:mv}); }
  /* la última sesión, si el historial todavía no la trae */
  var u=delDia(), ult=u.ult&&new Date(u.ult+"T12:00"); if(o.length&&ult&&ult-o[o.length-1].f>432e5){ var mv2=[], c2=0, tot=0; porTicker().forEach(function(p){ var q=p.q||{}, c=A.num(q.change); tot+=p.clp; if(isFinite(c)&&String(q.asof||"").slice(0,10)===u.ult){ var d=c*p.qty*h.fx; c2+=d; mv2.push([p.tk,d]); } }); if(tot>0) o.push({f:+ult,ch:c2,p:c2/(tot-c2)*100,an:tot-c2,mv:mv2}); }
  return o;
}
var MA=null, FD=new Intl.DateTimeFormat("es-CL",{weekday:"long",day:"numeric",month:"long"});
function abreMareas(){
  if(MODO||FI||MA) return; var ds=dias(); if(!ds||ds.length<5) return; A.open(); MODO="mareas"; toca(900);
  var ms=[], x=el("button",{class:"fx",type:"button","aria-label":"Cerrar"},[svg(CERRAR)]); ds.forEach(function(d,i){ var f=new Date(d.f), k=f.getFullYear()*12+f.getMonth(), m=ms[ms.length-1]; if(!m||m.k!==k) ms.push(m={k:k,d:[]}); m.d.push(d); });
  var mejor=ds.reduce(function(a,b){ return b.p>a.p?b:a; }), peor=ds.reduce(function(a,b){ return b.p<a.p?b:a; }), ra=0, mr=0, ar=0; ds.forEach(function(d){ if(d.ch>0){ ra++; ar++; mr=Math.max(mr,ra); } else ra=0; });
  var tit=el("h3"), sub=el("p",{class:"msub"}), gr=el("div",{class:"mgr"}), det=el("p",{class:"mdet","aria-live":"polite"}), pv=el("button",{type:"button","aria-label":"Mes anterior"},[svg(["M15 5l-7 7 7 7"])]), nx=el("button",{type:"button","aria-label":"Mes siguiente"},[svg(["M9 5l7 7-7 7"])]);
  function ir(d){ var j=ms.findIndex(function(m){ return m.d.indexOf(d)>=0; }); pinta2(j,d); }
  function rec(k,d,t){ var b=el("button",{type:"button"},[el("small",{text:k}),el("b",{class:d?(d.p>=0?"up":"dn"):"",text:d?mpct(d.p):t}),el("small",{text:d?FM.format(new Date(d.f)):"seguidos en alza"})]); if(d) b.onclick=function(){ A.pick(); ir(d); }; else b.disabled=true; return b; }
  var cab=el("div",{class:"fcab"},[el("div",{class:"asa"}),el("div",{class:"f1"},[el("div",{},[el("h2",{text:"Mareas"}),el("p",{text:"Tus acciones, día por día"})]),x])]);
  var inn=el("div",{class:"in"},[cab,el("div",{class:"mnav"},[pv,tit,nx]),sub,el("div",{class:"mdow","aria-hidden":"true"},["Lun","Mar","Mié","Jue","Vie"].map(function(t){ return el("span",{text:t}); })),gr,det,el("div",{class:"mrec"},[rec("Mejor día",mejor),rec("Peor día",peor),rec("Mejor racha",null,mr+" días")]),el("p",{class:"pie",text:"El último año: "+ar+" días en alza y "+(ds.length-ar)+" en baja. Calculado con las posiciones y el dólar de hoy."})]);
  var pan=el("div",{class:"mareas",role:"dialog","aria-modal":"true","aria-label":"Mareas"},[inn]), cur=-1;
  function detalle(d,b){ [].forEach.call(gr.children,function(n){ n.setAttribute("aria-pressed",n===b?"true":"false"); }); A.clear(det); var t=FD.format(new Date(d.f)), s=d.mv.slice().sort(function(a,c){ return d.ch>=0?c[1]-a[1]:a[1]-c[1]; }).slice(0,2).filter(function(z){ return d.ch>=0?z[1]>0:z[1]<0; });
    det.appendChild(el("b",{text:t.charAt(0).toUpperCase()+t.slice(1)+": "})); det.appendChild(el("span",{class:d.ch>=0?"up":"dn",text:mclp(d.ch)+" ("+mpct(d.p)+")"})); if(s.length) det.appendChild(D.createTextNode(". Lo que más pesó: "+s.map(function(z){ return z[0]; }).join(" y ")+".")); }
  function pinta2(j,sel){
    j=lim(j,0,ms.length-1); var dir=j>cur?1:-1; cur=j; var m=ms[j], y=Math.floor(m.k/12), mo=m.k%12, por={}, tope=1; m.d.forEach(function(d){ por[new Date(d.f).getDate()]=d; tope=Math.max(tope,Math.abs(d.p)); });
    var t=FY.format(new Date(y,mo,1)); tit.textContent=t.charAt(0).toUpperCase()+t.slice(1); pv.disabled=!j; nx.disabled=j===ms.length-1;
    var fac=m.d.reduce(function(a,d){ return a*(1+d.p/100); },1), up=m.d.filter(function(d){ return d.ch>0; }).length; A.clear(sub); sub.appendChild(el("b",{class:fac>=1?"up":"dn",text:mpct((fac-1)*100)})); sub.appendChild(D.createTextNode("  "+up+" en alza, "+(m.d.length-up)+" en baja"));
    A.clear(gr); var n=new Date(y,mo+1,0).getDate(), pr=0, bs=null, ult=null;
    for(var i=1;i<=n;i++){ var w=new Date(y,mo,i,12).getDay(); if(w%6===0) continue; if(!pr){ pr=1; for(var h=1;h<w;h++) gr.appendChild(el("span",{class:"hue"})); } var d=por[i];
      if(!d){ gr.appendChild(el("span",{class:"nada",text:String(i)})); continue; }
      (function(d){ var niv=50+lim(d.p/tope,-1,1)*40, ag2=el("i",{class:"agua"}), b=el("button",{type:"button",class:d.p>=0?"sube":"baja","aria-label":FD.format(new Date(d.f))+", "+mpct(d.p)},[ag2,el("small",{text:String(i)}),el("b",{text:(d.p>=0?"+":"−")+Math.abs(d.p).toFixed(1).replace(".",",")})]); b.onclick=function(){ A.pick(); detalle(d,b); }; gr.appendChild(b);
        if(MOV&&G) G.fromTo(ag2,{y:"100%"},{y:(100-niv)/1.25+"%",duration:1,delay:(dir>0?i:n-i)*.018,ease:"back.out(1.4)"}); else ag2.style.transform="translateY("+(100-niv)/1.25+"%)"; if(d===sel) bs=[d,b]; ult=[d,b]; })(d); }
    bs=bs||ult; if(bs) detalle(bs[0],bs[1]);
  }
  pv.onclick=function(){ A.pick(); pinta2(cur-1); }; nx.onclick=function(){ A.pick(); pinta2(cur+1); }; x.onclick=cierraMareas;
  var sx=null; gr.addEventListener("pointerdown",function(e){ sx=e.clientX; }); gr.addEventListener("pointerup",function(e){ if(sx!==null&&Math.abs(e.clientX-sx)>50){ var j=cur+(e.clientX<sx?1:-1); if(j>=0&&j<ms.length) pinta2(j); } sx=null; });
  tirar(cab,pan,cierraMareas,false); D.body.appendChild(pan); MA={n:pan,foco:D.activeElement}; pinta2(ms.length-1); void pan.offsetWidth; pan.classList.add("on"); enfoca(pan); MA.t=setTimeout(function(){ tapado=true; },750);
}
function cierraMareas(){ var m=MA; if(!m) return; MA=null; MODO=""; tapado=false; clearTimeout(m.t); m.n.style.transform=""; m.n.classList.remove("on"); toca(1500); if(G) G.killTweensOf(m.n.querySelectorAll(".agua")); setTimeout(function(){ m.n.remove(); },620); if(m.foco&&m.foco.focus) m.foco.focus({preventScroll:true}); }

/* ═════════ buscador: empresas, gastos y secciones ═════════ */
var BU=null, BOL=null, BOLP=null;
function plano(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); }
/* directorio de la bolsa de EE. UU. (scripts/bolsa.py): solo nombres, ordenado por tamaño. Se baja al abrir el buscador */
function bolsa(){ return BOLP||(BOLP=fetch("vivo/bolsa.json").then(function(r){ if(!r.ok) throw 0; return r.json(); }).then(function(j){
  var o=[]; [["acciones",""],["etf","ETF"]].forEach(function(k){ j[k[0]].split("\n").forEach(function(l,n){ var a=l.split("|"); o.push({tk:a[0],n:a[1],t:k[1],i:k[1]&&n<45?n*8:o.length,z:plano(a[0]+" "+a[1]+" "+(a[2]||"")),zn:plano(a[1])}); }); }); return BOL=o; }).catch(function(){ BOLP=null; return null; })); }
/* el buscador también responde: convierte monedas, saca cuentas y suma gastos por mes */
function numero(s){ s=String(s).replace(/\s/g,""); if(/,\d+$/.test(s)&&s.split(",").length===2) s=s.replace(/\./g,"").replace(",","."); else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,""); else s=s.replace(/,/g,""); return s===""?NaN:Number(s); }
function cuenta(t){ /* + − × ÷ ( ) y %, sin eval */
  var s=t.replace(/\$/g,"").replace(/%\s*de\s+/g,"% * ").replace(/(\d)\s*x\s*(?=[\d(])/g,"$1*").replace(/[×]/g,"*").replace(/[÷:]/g,"/").replace(/−/g,"-"), tk=s.match(/\d[\d.,]*|[-+*\/()%]/g), i=0, op=0; if(!tk||/[^\d.,+\-*\/()%\s]/.test(s)) return NaN;
  function at(){ var x=tk[i++]; if(x==="("){ var r=su(); if(tk[i++]!==")") return NaN; return r; } if(x==="-") return -at(); return /^\d/.test(x||"")?numero(x):NaN; }
  function po(){ var r=at(); if(tk[i]==="%"){ i++; op++; return {p:r/100}; } return r; } function va(x){ return typeof x==="object"?x.p:x; }
  function pr(){ var r=po(); while(tk[i]==="*"||tk[i]==="/"){ var o=tk[i++], b=va(po()); op++; r=o==="*"?va(r)*b:va(r)/b; } return r; }
  function su(){ var r=va(pr()); while(tk[i]==="+"||tk[i]==="-"){ var o=tk[i++], b=pr(); op++; if(typeof b==="object") b=r*b.p; r=o==="+"?r+b:r-b; } return r; }
  var r=su(); return i===tk.length&&op?r:NaN; }
function responde(t){ var q=plano(t.trim()), m, fx=A.fxRate(), uf=A.uf(), n, N=function(x,d){ return x.toLocaleString("es-CL",{maximumFractionDigits:d}); };
  if((m=/^(?:us\$?|usd)?\s*([\d.,]+)\s*(?:usd|us\$?|dolar(?:es)?)?$/.exec(q))&&/us|dolar/.test(q)&&(n=numero(m[1]))>0&&fx>0) return {a:A.clp(n*fx),b:A.usd(n)+" con el dólar a $"+N(fx,2)};
  if((m=/^(?:uf\s*([\d.,]+)|([\d.,]+)\s*uf)$/.exec(q))&&(n=numero(m[1]||m[2]))>0&&uf>0) return {a:A.clp(n*uf),b:N(n,4)+" UF a $"+N(uf,2)};
  if((m=/^(?:\$\s*([\d.,]+)|([\d.,]+)\s*(?:clp|pesos?|lucas?|palos?|mil|millon(?:es)?))$/.exec(q))&&(n=numero(m[1]||m[2]))>0&&fx>0){ n*=/luca|mil$/.test(q)?1e3:/palo|millon/.test(q)?1e6:1; return {a:A.usd(n/fx),b:A.clp(n)+(uf>0?", o "+N(n/uf,2)+" UF":"")}; }
  if(/[+*\/%x×÷:−-]/.test(q)&&/^[\d(\-$]/.test(q)){ n=cuenta(q); if(isFinite(n)) return {a:N(n,2),b:t.trim()}; }
  return null; }
var MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
/* "cuánto gasté en uber en noviembre" → qué buscar y en qué mes */
function pregunta(t){ var q=" "+plano(t).replace(/[¿?]/g,"")+" ", h=new Date(), k=null, tx="", g=/ (gaste|gasto|gastos|gastado|pague) /.test(q);
  if(/ (este mes) /.test(q)) k=[h.getFullYear(),h.getMonth()]; else if(/ (mes pasado) /.test(q)){ var a=new Date(h.getFullYear(),h.getMonth()-1,1); k=[a.getFullYear(),a.getMonth()]; } else MESES.forEach(function(m,i){ if(q.indexOf(" "+m+" ")>=0) k=[h.getFullYear()-(i>h.getMonth()?1:0),i]; });
  if(k) tx=" en "+MESES[k[1]]+(k[0]!==h.getFullYear()?" de "+k[0]:""); if(!g&&!k) return null;
  q=q.replace(/ (este mes|mes pasado) /g," "); MESES.forEach(function(m){ q=q.replace(" "+m+" "," "); }); q=q.replace(/ (cuanto|gaste|gasto|gastos|gastado|pague|he|se|me|mi|mis|en|de|el|la|los|las|durante) (?=(.*))/g," ");
  for(var z=0;z<6;z++) q=q.replace(/ (cuanto|gaste|gasto|gastos|gastado|pague|he|se|me|mi|mis|en|de|el|la|los|las|durante) /g," "); return {q:q.trim(),k:k,t:tx}; }
function abreBusca(){
  if(MODO||FI||BU) return; A.open(); MODO="busca"; var inp=el("input",{type:"search","aria-label":"Buscar",autocomplete:"off",autocapitalize:"off",spellcheck:"false",enterkeyhint:"search"}), out=el("div",{class:"bres"}), x=el("button",{class:"bx",type:"button",text:"Cerrar"}), solo=false, tope=12, falla=false;
  var mios={}, tuyas=porTicker().filter(function(p){ return p.qty>0; }).sort(function(a,b){ return b.clp-a.clp; }), fx=A.fxRate(); tuyas.forEach(function(p){ mios[p.tk]=p; });
  var fT=el("button",{type:"button",text:"Todo"}), fO=el("button",{type:"button"},[D.createTextNode("Owned"),el("i",{text:String(tuyas.length)})]), fil=el("div",{class:"bfil",role:"group","aria-label":"Filtro"},[fT,fO]);
  var pan=el("div",{class:"busca",role:"dialog","aria-modal":"true","aria-label":"Buscar"},[el("div",{class:"btop"},[el("div",{class:"bcab"},[svg(IC.bus),inp,x]),fil]),out]);
  var base=null, conB=null;
  function lista(){ if(base&&conB===BOL) return base; conB=BOL; var ya={}, o=(BOL||[]).slice(); o.forEach(function(b){ ya[b.tk]=1; });
    tuyas.map(function(p){ return p.tk; }).concat(Object.keys(S.quotes)).forEach(function(k){ if(ya[k]) return; ya[k]=1; var n=(S.quotes[k]||{}).name||k; o.push({tk:k,n:n,t:"",i:BOL?1e5:0,z:plano(k+" "+n),zn:plano(n)}); }); return base=o; }
  /* primero el ticker exacto, después lo tuyo, lo que empieza igual y lo que solo lo contiene; entre iguales, la más grande */
  function halla(q){ q=q.replace(/^([a-z]{2,4})[-\/]([a-z])$/,"$1.$2"); var ps=q.split(/\s+/), r=[]; lista().forEach(function(o){ if(solo&&!mios[o.tk]) return; for(var i=0;i<ps.length;i++) if(o.z.indexOf(ps[i])<0) return;
      var t=o.tk.toLowerCase(), pal=" "+o.z; r.push({o:o,s:t===q?0:(t.indexOf(q)===0||o.zn.indexOf(q)===0?2:ps.every(function(p){ return pal.indexOf(" "+p)>=0; })?3:5)-(mios[o.tk]?1.5:0)}); });
    return r.sort(function(a,b){ return a.s-b.s||a.o.i-b.o.i; }).map(function(z){ return z.o; }); }
  function gasto(g){ var a=A.num(g.amount); return g.currency==="USD"?a*fx:a; }
  var gs=(S.gastos||[]).map(function(g){ return {g:g,c:gasto(g),f:new Date(g.date),n:A.gxName(g),z:plano([g.merchant,A.gxName(g),g.category,g.source].join(" "))}; }).filter(function(g){ return isFinite(g.c)&&!isNaN(g.f); }).sort(function(a,b){ return b.f-a.f; });
  var ICS={rep:["M5 4.500h11v15H7a2 2 0 0 1-2-2z","M16 9h3v8.500a2 2 0 0 1-2 2","M8 8.500h5M8 12h5M8 15.500h3"],car:["M12 3.500v8.500h8.500","M20.300 15.200A8.500 8.500 0 1 1 8.800 3.900"],pla:["M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17z","M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z"],wat:["M12 4l2.400 5 5.500.700-4 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500-4-3.800 5.500-.700z"],gas:["M6 3.500h12v17l-2.400-1.600-2.400 1.600-1.200-.8-1.200.8-2.400-1.600L6 20.500z","M9 8.500h6M9 12h6"],aju:["M4 7h9M17 7h3M4 17h3M11 17h9","M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z","M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],pre:["M19 8a7.500 7.500 0 0 0-13.500 1M5 16a7.500 7.500 0 0 0 13.500-1","M19 4v4h-4M5 20v-4h4"],mus:["M9 18V6l10-2v12","M6.500 15.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z","M16.500 13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z"],tem:["M12 3.500a8.500 8.500 0 1 0 0 17z","M12 3.500a8.500 8.500 0 0 1 0 17"]};
  var sec=[["Mareas","calendario día por día resultados",abreMareas,IC.mar],["Tu día","resumen hoy",enInicio(abreDia),IC.dia],["Tu meta","objetivo ahorro barco",enInicio(abreMeta),IC.meta],["¿Y si cae?","tormenta simular caída bolsa crisis",enInicio(abreTorm),IC.cae],["Reporte del mercado","noticias congreso dólar uf",function(){ A.show("mercado"); },ICS.rep],["Cartera","posiciones sectores análisis riesgo diversificación rayos x contra el s&p 500",function(){ A.show("cartera"); },ICS.car],["Plan","guía destacado watchlist compras recurrentes trii aporte",function(){ A.show("plan"); },ICS.pla],["Editar watchlist","agregar sacar quitar seguir seguimiento ticker favoritos",function(){ if(window.SEGUIR) SEGUIR.abre(); },ICS.wat],["Gastos","banco categorías mes",function(){ A.show("gastos"); },ICS.gas],["Ajustes","tema cuenta datos planilla",function(){ A.show("ajustes"); },ICS.aju],[OCU?"Mostrar montos":"Ocultar montos","privacidad esconder saldo",function(){ oculta(!OCU); },OCU?IC.ojo:IC.noj],["Actualizar precios","refrescar cotizaciones",function(){ A.toast("Pidiendo precios…"); A.precios().then(function(j){ A.toast(!j?"No pude pedir los precios.":j.updated>0?"Precios al día: "+j.updated+" cambiaron.":"Ya tenías los últimos precios."); }); },ICS.pre],["Música de fondo","cancion pausar reproducir sonido",function(){ if(window.MUSICA) MUSICA.cambia(); },ICS.mus],["Cambiar el tema","claro oscuro noche dia modo",function(){ A.show("ajustes"); setTimeout(function(){ var b=$("stTheme"); if(b) b.scrollIntoView({block:"center",behavior:MOV?"smooth":"auto"}); },500); },ICS.tem]].map(function(s){ return {n:s[0],f:s[2],ic:s[3],z:plano(s[0]+" "+s[1])}; });
  function item(ic,a,b,c,d,f,sello){ var n=el("button",{class:"bit",type:"button"},[ic||el("i",{class:"bpt"}),el("span",{class:"bn"},[el("b",{},[D.createTextNode(a),sello?el("em",{text:sello}):D.createTextNode("")]),el("small",{text:b})]),el("span",{class:"bv"},[el("b",{text:c||""}),d?el("small",{class:d.c,text:d.t}):el("small")])]); n.onclick=function(){ cierraBusca(); A.pick(); setTimeout(f,60); }; return n; }
  function empresa(o,marca){ var q=S.quotes[o.tk]||{}, px=A.num(q.price), ch=A.num(q.changePct); return item(A.coin(o.tk,null,38),o.tk,q.name||o.n,px>0?A.usd(px):"",px>0&&isFinite(ch)?{c:ch>=0?"up":"dn",t:mpct(ch)}:null,function(){ abreFicha(o.tk,null,o); },marca&&mios[o.tk]?"Owned":o.t); }
  /* los accesos van en dos columnas, cada uno con su icono */
  function accesos(l){ out.appendChild(el("h4",{text:"Ir a"})); out.appendChild(el("div",{class:"birs"},l.map(function(o){ var b=el("button",{class:"bit bir nz",type:"button"},[el("i",{class:"bic"},[svg(o.ic)]),el("b",{text:o.n})]); b.onclick=function(){ cierraBusca(); A.pick(); setTimeout(o.f,60); }; return b; }))); }
  function mas(t,f){ var b=el("button",{class:"bmas",type:"button",text:t}); b.onclick=f; out.appendChild(b); }
  function pinta3(){
    var q=plano(inp.value.trim()), va=function(z){ return q.split(/\s+/).every(function(p){ return z.indexOf(p)>=0; }); }; A.clear(out);
    fT.setAttribute("aria-pressed",solo?"false":"true"); fO.setAttribute("aria-pressed",solo?"true":"false"); inp.placeholder=solo?"Busca entre las tuyas":"Empresa, gasto o 150 usd";
    var rs=q&&!solo?responde(inp.value):null, pg=q&&!solo&&!rs?pregunta(inp.value):null, qt=inp.value.trim();
    if(rs){ var rb=el("button",{class:"bresp",type:"button"},[el("b",{text:rs.a}),el("small",{text:rs.b}),el("em",{text:"Toca para copiar"})]); rb.onclick=function(){ try{ navigator.clipboard.writeText(rs.a).then(function(){ rb.lastChild.textContent="Copiado"; }); }catch(e){} A.tick(); }; out.appendChild(rb); return; }
    var e=q?halla(q):tuyas.slice(0,solo?99:4).map(function(p){ return {tk:p.tk,n:(p.q&&p.q.name)||p.tk,t:""}; }), s=solo?[]:sec.filter(function(o){ return !q||va(o.z); }), g=q&&!solo?gs.filter(function(o){ return pg?(!pg.k||(o.f.getFullYear()===pg.k[0]&&o.f.getMonth()===pg.k[1]))&&pg.q.split(/\s+/).every(function(p){ return o.z.indexOf(p)>=0; }):va(o.z); }):[]; if(pg&&(g.length||pg.k)){ e=[]; s=[]; if(!g.length) out.appendChild(el("p",{class:"bsum",text:"Ningún movimiento"+(pg.q?" con “"+pg.q+"”":"")+pg.t+"."})); }
    /* lo que más calza va arriba: si buscas una sección o un comercio por su nombre, no queda bajo cien empresas */
    s.sort(function(a,b){ return ((" "+plano(b.n)).indexOf(" "+q)>=0)-((" "+plano(a.n)).indexOf(" "+q)>=0); });
    if(q&&s.length&&(" "+plano(s[0].n)).indexOf(" "+q)>=0&&!(e[0]&&e[0].tk.toLowerCase()===q)){ accesos(s); s=[]; }
    if(e.length){ out.appendChild(el("h4",{text:q?"Empresas y ETF":solo?"Tus posiciones":"Tus posiciones más grandes"})); var n=q&&!solo?(g.length?Math.min(tope,tope>12?tope:6):tope):99; e.slice(0,n).forEach(function(o){ out.appendChild(empresa(o,q&&!solo)); }); if(e.length>n) mas("Ver más ("+(e.length-n).toLocaleString("es-CL")+")",function(){ tope=n+30; pinta3(); }); }
    if(q&&!solo&&!BOL) out.appendChild(el("p",{class:"bsum",text:falla?"No pude cargar la lista completa de la bolsa. Por ahora busco entre las que sigues.":"Cargando la lista completa de la bolsa…"}));
    if(g.length){ var so=g.filter(function(o){ return o.g.kind==="gasto"; }), sm=so.reduce(function(a,o){ return a+o.c; },0); out.appendChild(el("h4",{text:"Gastos"})); if(so.length>1||pg) out.appendChild(el("p",{class:"bsum"},[el("b",{text:A.clp(sm)}),D.createTextNode(" en "+so.length+(so.length===1?" gasto":" gastos")+(pg?pg.t.replace(" en "," de "):""))])); g.slice(0,12).forEach(function(o){ out.appendChild(item(null,o.n||"Movimiento",FM.format(o.f)+(o.g.category?" · "+o.g.category:""),(o.g.kind==="ingreso"?"+":"")+A.clp(o.c),null,function(){ A.show("gastos"); })); }); }
    if(s.length) accesos(s);
    if(qt.length>6&&!solo&&!(pg&&(pg.k||g.length))&&(/\?$/.test(qt)||(/\s/.test(qt)&&!out.querySelector(".bit")))) out.insertBefore(item(el("i",{class:"bic"},[svg(["M4 5h16v11H10l-5 4v-4H4z","M8 9h8","M8 12h5"])]),"Preguntarle al analista",qt,"",null,function(){ A.chat(qt); }),out.firstChild);
    if(!out.querySelector(".bit")&&!(pg&&pg.k)&&(BOL||solo||falla)){ A.clear(out); out.appendChild(el("p",{class:"bsum",text:solo?(q?"No tienes nada con “"+inp.value.trim()+"”.":"Todavía no tienes posiciones."):"Nada con “"+inp.value.trim()+"”. Prueba con el ticker o con otra parte del nombre."})); if(solo&&q) mas("Buscar en toda la bolsa",function(){ filtra(false); }); }
  }
  function filtra(v){ if(solo===v) return; solo=v; tope=12; A.pick(); pan.scrollTop=0; pinta3(); }
  fT.onclick=function(){ filtra(false); }; fO.onclick=function(){ filtra(true); };
  inp.oninput=function(){ tope=12; pan.scrollTop=0; pinta3(); }; inp.addEventListener("keydown",function(e){ if(e.key==="Enter"){ var b=out.querySelector(".bresp,.bit"); if(b) b.click(); } }); x.onclick=cierraBusca; pan.addEventListener("click",function(e){ if(e.target===pan) cierraBusca(); });
  D.body.appendChild(pan); BU={n:pan}; pinta3(); if(!BOL) bolsa().then(function(o){ falla=!o; if(BU&&BU.n===pan&&inp.value.trim()) pinta3(); }); void pan.offsetWidth; pan.classList.add("on"); inp.focus({preventScroll:true});
}
function cierraBusca(){ var b=BU; if(!b) return; BU=null; MODO=""; b.n.classList.remove("on"); if(D.activeElement) D.activeElement.blur(); setTimeout(function(){ b.n.remove(); },320); toca(900); }
D.addEventListener("keydown",function(e){
  if(e.key==="Escape"){ if(AB) cierraAbanico(); else if(BU) cierraBusca(); else if(MA) cierraMareas(); else if(PM) cierraMeta(); }
  var t=e.target, esc2=t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName); if((e.key==="k"&&(e.metaKey||e.ctrlKey))||(e.key==="/"&&!esc2)){ if(!BU&&!MODO&&!FI&&abierto){ e.preventDefault(); if(AB) cierraAbanico(); abreBusca(); } } },true);
/* la lista de seguimiento, el congreso y los tickers dentro de un texto también abren ficha */
function tickerDe(t){ var w=t&&t.closest&&t.closest(".tkl,.wrow,.trow[data-tk],.mp[data-tk],#positions .prow,#hoy .hmv"); if(!w) return null; var tk=w.getAttribute("data-tk"), b=w.querySelector(".wtk b,.tk b"); if(!tk) tk=b?b.textContent:(w.querySelector(".t")||{lastChild:null}).lastChild&&w.querySelector(".t").lastChild.textContent; return tk?{tk:tk.trim(),n:w,nm:w.getAttribute("data-nm")||""}:null; }
D.addEventListener("click",function(e){ var o=tickerDe(e.target); if(!o||!o.n.matches(".tkl,.wrow,.trow")) return; tarjeta(null); abreFicha(o.tk,o.n.matches(".wrow")?o.n:null,{n:o.nm||(S.quotes[o.tk]||{}).name||o.tk}); });
/* con el mouse sobre un ticker del texto aparece su tarjeta: precio, cambio y seis meses */
var TJ=null, tjT=0;
function tarjeta(n,tk){ clearTimeout(tjT); if(TJ){ var o=TJ; TJ=null; o.classList.remove("on"); setTimeout(function(){ o.remove(); },180); } if(!n) return;
  tjT=setTimeout(function(){ var q=S.quotes[tk]||{}, c=A.closesOf(tk).slice(-126), ch=A.num(q.changePct), p=A.num(q.price); if(p>0) c.push(p); if(!n.isConnected||!(p>0)) return;
    var k=el("div",{class:"hcard"},[el("div",{class:"hc1"},[A.coin(tk,null,36),el("div",{},[el("b",{text:tk}),el("small",{text:q.name||""})]),el("div",{class:"hc2"},[el("b",{text:A.usd(p)}),isFinite(ch)?el("small",{class:ch>=0?"up":"dn",text:mpct(ch)}):null])])]);
    if(c.length>10){ var lo=Math.min.apply(null,c), hi=Math.max.apply(null,c), g=sv("svg",{viewBox:"0 0 240 62",preserveAspectRatio:"none"}); g.appendChild(sv("path",{pathLength:1,d:c.map(function(z,i){ return (i?"L":"M")+(i/(c.length-1)*240).toFixed(1)+" "+(4+54*(1-(z-lo)/((hi-lo)||1))).toFixed(1); }).join("")})); k.appendChild(g); var s6=(c[c.length-1]/c[0]-1)*100; k.appendChild(el("p",{},[el("b",{class:s6>=0?"up":"dn",text:mpct(s6)}),D.createTextNode(" en 6 meses")])); }
    D.body.appendChild(k); var r=n.getBoundingClientRect(), w=k.offsetWidth, h=k.offsetHeight, ab=r.top-h-12<8; k.style.left=lim(r.left+r.width/2-w/2,10,innerWidth-w-10)+"px"; k.style.top=(ab?r.bottom+12:r.top-h-12)+"px"; k.style.transformOrigin="50% "+(ab?"0":"100%"); TJ=k; void k.offsetWidth; k.classList.add("on"); },130); }
if(FINO){ D.addEventListener("pointerover",function(e){ var t=e.target.closest&&e.target.closest(".tkl"); if(t) tarjeta(t,t.getAttribute("data-tk")); }); D.addEventListener("pointerout",function(e){ if(e.target.closest&&e.target.closest(".tkl")) tarjeta(null); }); D.addEventListener("scroll",function(){ if(TJ||tjT) tarjeta(null); },{passive:true,capture:true}); }
/* clic derecho (o dejar el dedo) sobre una acción: lo que se puede hacer con ella */
function menuTk(o,x,y){ A.pop(o.n,[{o:[{t:"Ver ficha",f:function(){ abreFicha(o.tk,null,{n:o.nm||o.tk}); }},{t:"Preguntarle al analista",f:function(){ A.chat("¿Cómo ves "+o.tk+"? ¿Sumo, aguanto o corto?"); }},window.COMPRAS?{t:"Preparar orden en trii",f:function(){ COMPRAS.orden(o.tk); }}:null,window.SEGUIR?{t:SEGUIR.sigue(o.tk)?"Sacar de la watchlist":"Agregar a la watchlist",f:function(){ SEGUIR.cambia(o.tk,o.nm||(S.quotes[o.tk]||{}).name); }}:null,{t:"Copiar "+o.tk,f:function(){ try{ navigator.clipboard.writeText(o.tk).then(function(){ A.toast(o.tk+" copiado."); }); }catch(e){} }}]}],{x:x,y:y}); }
D.addEventListener("contextmenu",function(e){ var o=tickerDe(e.target); if(!o||!A.pop) return; e.preventDefault(); menuTk(o,e.clientX,e.clientY); });
/* mientras el dedo está sobre un ticker no se puede seleccionar texto (html.pulsa): si no, el iPhone abre además su propia selección en azul */
function sinSel(){ try{ var s=getSelection(); if(s&&s.rangeCount&&!/^(INPUT|TEXTAREA)$/.test((D.activeElement||{}).tagName||"")) s.removeAllRanges(); }catch(e){} }
(function(){ var t=0, x=0, y=0, ya=false, tq=0; function suelta(){ clearTimeout(tq); tq=setTimeout(function(){ H.classList.remove("pulsa"); },450); }
  D.addEventListener("touchstart",function(e){ ya=false; var o=tickerDe(e.target), p=e.touches[0]; clearTimeout(t); if(!o||e.touches.length>1) return; clearTimeout(tq); H.classList.add("pulsa"); x=p.clientX; y=p.clientY; t=setTimeout(function(){ ya=true; sinSel(); menuTk(o,x,y); if(navigator.vibrate) navigator.vibrate(8); },480); },{passive:true});
  D.addEventListener("touchmove",function(e){ var p=e.touches[0]; if(Math.abs(p.clientX-x)+Math.abs(p.clientY-y)>12) clearTimeout(t); },{passive:true}); ["touchend","touchcancel"].forEach(function(k){ D.addEventListener(k,function(e){ clearTimeout(t); suelta(); if(ya){ sinSel(); if(e.cancelable) e.preventDefault(); } },{passive:false}); }); })();
/* reflejo que sigue al cursor dentro de los botones de la portada */
esce.querySelector(".lacc").addEventListener("pointermove",function(e){ var b=e.target.closest("button"); if(b){ var r=b.getBoundingClientRect(); b.style.setProperty("--bx",e.clientX-r.left+"px"); b.style.setProperty("--by",e.clientY-r.top+"px"); } },{passive:true});
setTimeout(function(){ if(abierto) navega(A.totals().all); mideNav(); },50);
window.VIVO={feriados:feriados,bolsa:bolsa,plano:plano,modo:function(m){ MODO=m; },abreDia:enInicio(abreDia),abreMeta:enInicio(abreMeta),abreTorm:enInicio(abreTorm),abreMareas:abreMareas,abreBusca:abreBusca,abreFicha:abreFicha,oculta:function(){ oculta(!OCU); },ocupado:function(){ return !!(MODO||FI||BU||MA||PM||AB); },mov:MOV,fino:FINO,vista:vista,toca:toca,lee:lee1,guarda:guarda1,mpct:mpct,mclp:mclp,svg:svg};
window.__lab={pleno:function(v){ if(v!==undefined) PLENO=v; despierta(); return PLENO; },hielo:function(){ return HIELO; },barra:function(){ return {luz:xDe(main.scrollLeft/Math.max(1,main.clientWidth)),nW:nW,lienzo:agua.width,dpr:devicePixelRatio,real:bots.map(function(b){ var r=b.getBoundingClientRect(); return r.left-nav.getBoundingClientRect().left+r.width/2; })}; },abreMeta:abreMeta,abreMareas:abreMareas,abreBusca:abreBusca,oculta:oculta,dias:dias,sesiones:sesiones,dial:total,abreFicha:abreFicha,abreDia:abreDia,escena:escena,abreTorm:abreTorm,estado:function(){ return {E:E,Q:Q,MODO:MODO,n:RUTA.n,SOL:SOL,ESC:ESC,cal:calidad,gl:!!gl}; }};
if(window.ResizeObserver) new ResizeObserver(function(){ if(MODO) return; var a=ESC.top, b=ESC.w; mideEsc(); if(a!==ESC.top||b!==ESC.w){ trazaRuta(); toca(600); } }).observe(hero);
mideEsc(); toca(1000);
PLENO=FINO&&!SOFT;
/* las pestañas que no se ven duermen: seguían armándose al costado con todos sus gráficos, y eso cargaba cada cuadro.
   Despiertan apenas la tira empieza a moverse. Solo en computador; en el teléfono la vecina debe estar lista para el dedo */
(function(){
  if(!FINO||!(window.CSS&&CSS.supports&&CSS.supports("content-visibility","hidden"))) return;
  var vs=[].slice.call(main.querySelectorAll(":scope>.view")), t=0;
  function duerme(){ var v=vista(), p=main.scrollLeft/Math.max(1,main.clientWidth); if(!abierto||Math.abs(p-Math.round(p))>.01&&H.getAttribute("data-view")!=="ajustes"){ t=setTimeout(duerme,250); return; } vs.forEach(function(n){ n.classList.toggle("dorm",n!==v); }); }
  function arriba(){ clearTimeout(t); vs.forEach(function(n){ n.classList.remove("dorm"); }); t=setTimeout(duerme,600); }
  nav.addEventListener("pointerdown",arriba); D.addEventListener("keydown",function(e){ if(!/^(Shift|Control|Alt|Meta)$/.test(e.key)&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) arriba(); },true);
  main.addEventListener("scroll",function(e){ if(e.target===main) arriba(); },{passive:true}); addEventListener("resize",arriba);
  new MutationObserver(arriba).observe(H,{attributes:true,attributeFilter:["data-view"]}); t=setTimeout(duerme,3500);
})();
/* Ajustes: el paisaje sigue la hora o se queda en un momento del día */
(function(){ var b=$("stCielo"); if(!b) return; function marca2(){ var c=lee1("cielo")||""; [].forEach.call(b.children,function(x){ x.setAttribute("aria-pressed",x.getAttribute("data-v")===c?"true":"false"); }); } marca2();
  b.onclick=function(e){ var o=e.target.closest("button"); if(!o) return; guarda1("cielo",o.getAttribute("data-v")||null); A.pick(); palT=0; hondoK=""; toca(1500); marca2(); }; })();
/* Ajustes: a cuántos cuadros corre y con qué gráfica */
(function(){
  var h=$("fxInfo"); if(!h) return;
  function info(){ if(H.getAttribute("data-view")!=="ajustes") return; var n=0, t0=0; requestAnimationFrame(function k(t){ if(!t0) t0=t; else n++; if(t-t0<1000){ requestAnimationFrame(k); return; }
      var g=(GPU.match(/ANGLE \([^,]*, *([^,(]+)/)||[0,GPU])[1].trim(); h.textContent=Math.round(n*1000/(t-t0))+" cuadros por segundo"+(SOFT?". El navegador no está usando la tarjeta gráfica: actívala en su Configuración, Sistema, «Usar aceleración gráfica».":g?" · "+g:"")+(navigator.standalone===true?". Pantalla "+screen.width+"×"+screen.height+", ventana "+innerWidth+"×"+innerHeight:""); }); }
  new MutationObserver(function(){ setTimeout(info,700); }).observe(H,{attributes:true,attributeFilter:["data-view"]}); info();
})();
})();
