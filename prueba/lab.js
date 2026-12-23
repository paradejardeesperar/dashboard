/* Versión de prueba. Capa encima de la app: solo LEE los datos (window.LAB), nunca escribe en Supabase.
   Piezas: cielo vivo · dial de números · viaje en el tiempo (el sol) · ficha de empresa · Tu día · ¿Y si cae? */
(function(){
"use strict";
var A=window.LAB; if(!A) return;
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
var CERRAR=["M6 6l12 12","M18 6L6 18"];

/* ═════════ un solo reloj para todo: se duerme cuando nada se mueve ═════════ */
var tareas=[], raf=0, ant=0;
function reloj(ts){ raf=0; var dt=ant?Math.min(50,ts-ant):16; ant=ts; var vivo=false;
  for(var i=0;i<tareas.length;i++) if(tareas[i](dt,ts)) vivo=true;
  if(vivo&&!D.hidden) raf=requestAnimationFrame(reloj); else ant=0; }
function despierta(){ if(!raf&&!D.hidden) raf=requestAnimationFrame(reloj); }
D.addEventListener("visibilitychange",function(){ if(!D.hidden) despierta(); });

/* ═════════ dial: cada dígito es una rueda que gira y arrastra a la siguiente ═════════ */
function Dial(host,fmt){
  this.n=el("span",{class:"odo",role:"img"}); host.insertBefore(this.n,host.firstChild);
  this.f=fmt; this.v=0; this.t=0; this.vel=0; this.k=0.0075; this.sig=""; this.ruedas=[]; var yo=this;
  tareas.push(function(dt){ return yo.paso(dt); });
}
Dial.prototype={
  a:function(v,ya){ if(!isFinite(v)) return; this.t=v; if(ya||!MOV) this.v=v; this.n.setAttribute("aria-label",this.f.txt(v)); this.pinta(); despierta(); },
  paso:function(dt){
    if(this.v===this.t) return false;
    var u=this.f.dec?0.005:0.5, d=this.t-this.v;
    this.v+=d*(1-Math.exp(-dt*this.k)); if(Math.abs(this.t-this.v)<u*0.6) this.v=this.t;
    this.pinta(); return this.v!==this.t; },
  pinta:function(){
    var dec=this.f.dec||0, x=Math.abs(this.v)*Math.pow(10,dec), meta=Math.round(Math.abs(this.t)*Math.pow(10,dec)), fijo=this.v===this.t; if(fijo) x=Math.round(x);
    var cifras=Math.max(dec+1,String(Math.floor(x+1e-6)).length), neg=this.v<0&&x>=1, sig=cifras+(neg?"n":"p"), i;
    if(sig!==this.sig){ this.sig=sig; this.arma(cifras,neg); }
    for(i=0;i<cifras;i++){
      var p=Math.pow(10,i), base=Math.floor(x/p+1e-9)%10, resto=(x%p)/p, pos;
      if(i===0) pos=x%10; else pos=base+Math.max(0,resto*Math.pow(10,Math.min(i,1))-(Math.pow(10,Math.min(i,1))-1));
      /* al acercarse al destino, cada rueda se va asentando derecha en su dígito */
      var fin=Math.floor(meta/p+1e-9)%10, cerca=lim(Math.abs(meta-x)/(p*.1),0,1), dif=((pos-fin+15)%10)-5; pos=(fin+dif*cerca+10)%10;
      this.ruedas[i].style.transform="translate3d(0,"+(-pos*1.18).toFixed(3)+"em,0)";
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
    pd=el("div",{class:"palma pd"},[el("img",{src:"prueba/palma-der.webp",alt:""})]),
    pi=el("div",{class:"palma pi"},[el("img",{src:"prueba/palma-izq.webp",alt:""})]), velo=el("div",{class:"velo"});
[lz,pi,pd,velo].forEach(function(n){ cielo.appendChild(n); }); D.body.insertBefore(cielo,D.body.firstChild);
var FS=[
"precision highp float;uniform vec2 R;uniform float T,h0,tor,pan,est,ola,nub;uniform vec2 sol;uniform vec3 c0,c1,c2,cs,cw;",
"float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
"float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}",
"float F(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*N(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}",
"vec3 cie(vec2 p,float dd){float y=clamp(p.y/max(h0,.05),0.,1.);vec3 c=mix(c0,c1,smoothstep(0.,.66,y));c=mix(c,c2,smoothstep(.48,1.,y));",
" float d=length(p-sol);",
" if(est>.01){vec2 g=(p+vec2(pan*.1,0.))*46.;vec2 id=floor(g);float r=H(id);vec2 q=fract(g)-.5-(vec2(H(id+3.),H(id+7.))-.5)*.7;c+=est*step(.88,r)*smoothstep(.09,.0,length(q))*(.55+.45*sin(T*(.6+r)+r*60.))*(1.-y)*(1.-tor);}",
" c=1.-(1.-c)*(1.-cs*(.40*exp(-d*7.)+.26*exp(-d*2.3))*(1.-.8*tor));",
" vec2 u=vec2((p.x+pan*.3)*1.7+T*.012,p.y*6.2-T*.003);float w=F(u+vec2(0.,F(u*.6+T*.01)*1.1));",
" float a=smoothstep(mix(.60,.30,nub),mix(.86,.62,nub),w)*smoothstep(-.05,.3,y);",
" vec3 k=mix(mix(c1,c2,.62)+cs*.22*exp(-d*2.6),mix(vec3(.13,.15,.22),c0,.35)*(.7+.6*w),tor);",
" float disco=dd*smoothstep(.0605,.0570,d);c=mix(c,mix(vec3(1.,.992,.95),min(cs*vec3(1.03,.93,.80),1.),clamp((p.y-sol.y)*9.+.42,.05,.95)),disco*(1.-.85*tor));",
" return mix(c,k,a*mix(.5,.93,tor)*(1.-disco*.55));}",
"void main(){vec2 uv=gl_FragCoord.xy/R;float y=1.-uv.y;vec2 p=vec2(uv.x*R.x/R.y,y);vec3 c;",
" float hz=h0+ola*.006*sin(p.x*17.+T*1.3)+ola*.004*sin(p.x*31.-T*1.9);",
" if(y<hz)c=cie(p,1.);else{float t=(y-hz)/max(1.-hz,.12);float z=1./(t+.045);",
"  float r1=N(vec2(p.x*z*.9+T*.10,z*2.6+T*(.35+ola*.5))),r2=N(vec2(p.x*(z*2.3+5.)-T*.16,z*5.2+t*26.+T*(.5+ola*.8)));float r=mix(r1,r2,.6);",
"  vec2 q=vec2(p.x+(r-.5)*(.03+.16*t)*(1.+ola),hz-(y-hz)*.72-(r-.5)*.05*(1.+ola));",
"  c=mix(cie(vec2(q.x,max(q.y,0.)),0.),cw,clamp(.30+.62*t,0.,.95));",
"  float b=exp(-abs(p.x-sol.x)/(.028+.22*t));c+=cs*b*smoothstep(.52,.80,r2+.12*(1.-t))*(1.-t*.55)*.75*(1.-.85*tor);",
"  c+=vec3(.5,.55,.65)*ola*.16*smoothstep(.70,.86,r2)*(1.-t);float an=1.6/R.y;if(y-hz<an)c=mix(cie(vec2(p.x,hz),1.),c,(y-hz)/an);}",
" if(tor>.4){vec2 g=vec2(p.x*62.+y*9.,y*2.6-T*3.4+H(vec2(floor(p.x*62.+y*9.),1.))*9.);float l=smoothstep(.16,.0,abs(fract(g.x)-.5))*step(.80,H(floor(g)))*smoothstep(0.,.5,fract(g.y));c+=vec3(.55,.62,.75)*l*.22*smoothstep(.4,.8,tor);}",
" gl_FragColor=vec4(c+(H(gl_FragCoord.xy+fract(T))-.5)/160.,1.);}"].join("\n");
var gl=null, U={}, W=innerWidth, HH=innerHeight, esc=1, t0=performance.now();
function iniciaGL(){
  try{ gl=lz.getContext("webgl",{alpha:false,antialias:false,depth:false,powerPreference:"low-power"}); }catch(e){}
  if(!gl) return;
  function sh(t,s){ var o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost()) console.warn("cielo",gl.getShaderInfoLog(o)); return o; }
  var p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)){ gl=null; return; } gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p,0,"a"); var l=gl.getAttribLocation(p,"a"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  ["R","T","h0","tor","pan","est","ola","nub","sol","c0","c1","c2","cs","cw"].forEach(function(k){ U[k]=gl.getUniformLocation(p,k); });
}
lz.addEventListener("webglcontextlost",function(e){ e.preventDefault(); gl=null; });
lz.addEventListener("webglcontextrestored",function(){ iniciaGL(); mide(); });
var calidad=1;
function mide(){ W=innerWidth; HH=innerHeight; var m=Math.sqrt(300000/(W*HH))*calidad; esc=Math.min(1,m); lz.width=Math.round(W*esc); lz.height=Math.round(HH*esc);
  if(gl) gl.viewport(0,0,lz.width,lz.height); }
iniciaGL(); mide();

function rgb(h){ var n=parseInt(h.slice(1),16); return [(n>>16)/255,((n>>8)&255)/255,(n&255)/255]; }
/* [arriba, medio, horizonte, sol, mar, estrellas] */
var PAL={ noche:["#050a1e","#131a4a","#40306f","#dbe4ff","#050b1f",1], alba:["#141d5a","#6b459c","#f58f84","#ffd29a","#241a4a",.25],
  dia:["#0c3a88","#2c74bd","#6cb4d6","#fff0c4","#082f58",0], ocaso:["#1b2b94","#8a3cbf","#ff7a62","#ffc24a","#260f49",.12] };
Object.keys(PAL).forEach(function(k){ PAL[k]=PAL[k].map(function(c){ return typeof c==="string"?rgb(c):c; }); });
function claro(){ var t=H.getAttribute("data-theme"); return t==="light"||(t!=="dark"&&matchMedia("(prefers-color-scheme: light)").matches); }
function paleta(){
  var d=new Date(), h=d.getHours()+d.getMinutes()/60, doy=(d-new Date(d.getFullYear(),0,0))/864e5, k=Math.cos((doy+10)/365.25*2*Math.PI);
  var sale=7.15-.6*k, pone=19.3+1.6*k; /* salida y puesta del sol en Santiago, aproximadas */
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
  MARGEN[1]=innerHeight<500?112:50; ESC={top:y,left:x,w:s.offsetWidth,h:s.offsetHeight}; ESC.hz=ESC.top+ESC.h-86; }
var OBJ={}; /* metas forzadas por un modo (cuento, tormenta) */
function pinta(dt,ts){
  if(!gl){ return false; }
  var pos=main.scrollLeft/Math.max(1,main.clientWidth), lejos=Math.min(1,Math.abs(pos-2)), sc=vi.scrollTop;
  var hz=(ESC.hz-sc)/HH, asp=W/HH;
  Q.h=mez(hz,.3,lejos); var ix=(ESC.left+SOL.x)/HH, iy=(ESC.top+SOL.y-sc)/HH;
  Q.sx=ix+(2-pos)*asp*.16; Q.sy=mez(iy,.2,lejos);
  Q.velo=Math.max(lejos*.66,suave(.05,.62,sc/HH)*.62); Q.tor=CLIMA.tor; Q.nub=CLIMA.nub; Q.ola=.12+CLIMA.tor*.5;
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
  var py=(E.h*HH), mostrar=E.h>-.2;
  pd.style.transform="translate3d("+(lejos*36)+"px,"+(Math.min(0,(py-ESC.hz))*.55).toFixed(1)+"px,0)";
  pi.style.transform="translate3d("+(-lejos*46)+"px,"+(py-pi.offsetWidth*1.16).toFixed(1)+"px,0)";
  if(!idx) return false; /* bajo el agua ya no se dibuja */
  gl.uniform2f(U.R,lz.width,lz.height); gl.uniform1f(U.T,MOV?(ts-t0)/1000%4000:8); gl.uniform1f(U.h0,E.h); gl.uniform1f(U.tor,E.tor*(claro()&&MODO!=="cuento"?.55:1)); gl.uniform1f(U.pan,pos-2);
  gl.uniform1f(U.est,pal[5]); gl.uniform1f(U.ola,E.ola); gl.uniform1f(U.nub,E.nub); gl.uniform2f(U.sol,E.sx,E.sy);
  gl.uniform3fv(U.c0,pal[0]); gl.uniform3fv(U.c1,pal[1]); gl.uniform3fv(U.c2,pal[2]); gl.uniform3fv(U.cs,pal[3]); gl.uniform3fv(U.cw,pal[4]);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return true;
}
/* en reposo va a ~24 cuadros por segundo; con el dedo encima, a todo lo que dé la pantalla.
   Si el equipo no alcanza, baja la resolución del cielo en vez de trabarse. */
var debe=0, lento=0, rapidos=0;
function toca(ms){ activo=Math.max(activo,performance.now()+(ms||900)); despierta(); }
var tapado=false; /* true cuando una ficha cubre todo */
tareas.push(function(dt,ts){
  if(tapado) return false;
  var mov=ts<activo||MODO==="viaje";
  if(!MOV&&!mov) return false;
  debe+=dt; if(!mov&&debe<40) return true;
  var d=debe; debe=0; var sigue=pinta(Math.min(d,60),ts);
  if(mov&&dt>0){ if(dt>25) lento++; else rapidos++; if(lento+rapidos>90){ if(lento>40&&calidad>.5){ calidad*=.8; mide(); } lento=rapidos=0; } }
  return sigue||mov||(MODO!=="");
});
main.addEventListener("scroll",function(){ toca(700); },{passive:true});
Array.prototype.forEach.call(D.querySelectorAll("main>.view"),function(v){ v.addEventListener("scroll",function(){ toca(500); barra(v); },{passive:true}); });
addEventListener("resize",function(){ mide(); mideEsc(); trazaRuta(); toca(900); });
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
D.body.appendChild(el("a",{class:"lsello",href:"./index.html",text:"Prueba · salir"}));

/* tu cartera de hoy, hacia atrás: mismas posiciones, mismo dólar y mismas cuentas, con los cierres de cada día */
function porTicker(){
  var m={}; S.holdings.forEach(function(h){ var tk=String(h.ticker||"").toUpperCase(), v=A.holdValue(h); if(!tk||!isFinite(v.qty)) return;
    var o=m[tk]||(m[tk]={tk:tk,qty:0,clp:0,usd:0,cost:0,pl:0,q:v.q,px:v.px,filas:0,cok:true}); o.qty+=v.qty; o.filas++;
    if(isFinite(v.vClp)) o.clp+=v.vClp; if(isFinite(v.vUsd)) o.usd+=v.vUsd; if(isFinite(v.cost)){ o.cost+=v.cost; o.pl+=v.pl||0; } else o.cok=false; });
  return Object.keys(m).map(function(k){ return m[k]; });
}
var RUTA={v:[],f:[],n:0}, RNG=252;
function historia(max){
  var fx=A.fxRate(), t=A.totals(), ps=porTicker().filter(function(p){ return p.clp>0; }), n=max, a=0, b=0;
  if(!isFinite(fx)||!(t.all>0)||!ps.length) return null;
  var con=ps.map(function(p){ return {p:p,c:A.closesOf(p.tk)}; });
  con.forEach(function(o){ if(o.c.length>=20) n=Math.min(n,o.c.length); });
  if(!con.some(function(o){ return o.c.length>=20; })) return null;
  con.forEach(function(o){ var h=S.history[o.p.tk]; if(h&&h.from&&h.to&&!b){ a=+new Date(h.from+"T12:00"); b=+new Date(h.to+"T12:00"); a=b-(b-a)*(n-1)/(o.c.length-1); } });
  var v=[], f=[];
  for(var i=0;i<n;i++){ var s=t.cash; con.forEach(function(o){ s+= o.c.length>=20 ? o.p.qty*o.c[o.c.length-n+i]*fx : o.p.clp; }); v.push(s); f.push(a+(b-a)*i/(n-1)); }
  v.push(t.all); f.push(Date.now()); return {v:v,f:f,n:v.length};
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
  total.a(v); A.clear(cuando);
  cuando.appendChild(D.createTextNode(fin?"Hoy":(RNG<=22?"":"cerca del ")+FM.format(f)+(f.getFullYear()!==new Date().getFullYear()?" de "+f.getFullYear():"")));
  cuando.appendChild(el("span",{class:d>=0?"up":"dn",text:fin?"suelta para volver":"desde entonces "+mclp(d)+" ("+mpct(p)+")"}));
  viva.style.stroke=d>=0?"var(--up)":"var(--dn)";
  /* el clima de esos días: cuánto había caído desde su punto más alto */
  var alto=0; for(var k=0;k<=i;k++) alto=Math.max(alto,RUTA.v[k]); var c=(1-v/alto)*100; OBJ.tor=lim((c-1)/11,0,.92); OBJ.nub=lim(c/8,0,1); OBJ.ola=.1+OBJ.tor*.7;
  bsol.setAttribute("aria-valuenow",i); bsol.setAttribute("aria-valuetext",(fin?"Hoy":FM.format(f))+", "+A.clp(v));
  var m=FY.format(f); if(m!==mesAnt){ if(mesAnt) A.tick(); mesAnt=m; }
}
var vuelve=null, tViaje=0;
function empiezaViaje(){ if(!RUTA.n||MODO&&MODO!=="viaje") return false; if(vuelve){ vuelve.kill(); vuelve=null; } clearTimeout(tViaje); MODO="viaje"; cuando.style.height=$("dayLine").offsetHeight+"px"; H.classList.add("viaje"); total.k=.016; mesAnt=""; toca(); return true; }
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
function delDia(){ /* igual que la línea del día de la app */
  var fx=A.fxRate(), ch=0, hay=false, ult="", t=A.totals(), eqch=0;
  S.holdings.forEach(function(h){ var q=S.quotes[String(h.ticker||"").toUpperCase()], c=q?A.num(q.change):NaN, n=A.num(h.qty); if(isFinite(c)&&isFinite(n)&&isFinite(fx)){ ch+=c*n*fx; eqch+=c*n*fx; hay=true; if(q.asof&&String(q.asof)>ult) ult=String(q.asof); } });
  var caja=0; S.accounts.forEach(function(a){ if(A.isUf(a)) return; var d=A.dailyEarn(A.clpToday(a),Array.isArray(a.tiers)?a.tiers:[],a.minBalanceClp); if(isFinite(d)){ caja+=d; hay=true; } });
  ch+=caja; return {ch:ch,eq:eqch,caja:caja,hay:hay,p:t.all-ch>0?ch/(t.all-ch)*100:NaN,ult:ult.slice(0,10)};
}
var rAnt="";
function datosPortada(anima){
  var t=A.totals(); DIA=delDia(); var c=clima(DIA.p); CLIMA=c;
  A.clear(pista); pista.appendChild(el("b",{text:c.n})); pista.appendChild(D.createTextNode(RUTA.n||t.all>0?"Arrastra el sol para volver atrás":"Sin historia todavía"));
  if(MODO==="viaje") return;
  var nr=historia(RNG); RUTA=nr||{v:[],f:[],n:0};
  if(RUTA.n){ RUTA.lo=Math.min.apply(null,RUTA.v); RUTA.hi=Math.max.apply(null,RUTA.v); bsol.setAttribute("aria-valuemin",0); bsol.setAttribute("aria-valuemax",RUTA.n-1); bsol.setAttribute("aria-valuenow",RUTA.n-1); bsol.setAttribute("aria-valuetext","Hoy, "+A.clp(t.all)); }
  bsol.style.display=RUTA.n?"":"none"; SOL.i=Math.max(0,RUTA.n-1); trazaRuta();
  if(anima&&MOV&&base.animate&&RUTA.n){ var L=base.getTotalLength(); base.animate([{strokeDasharray:L+" "+L,strokeDashoffset:-L},{strokeDasharray:L+" "+L,strokeDashoffset:0}],{duration:900,easing:"cubic-bezier(.4,0,.2,1)"}); }
  if(!MODO&&abierto) total.a(t.all);
}
window.LABR=function(){ mideEsc(); datosPortada(false); toca(1200);
  [].forEach.call(D.querySelectorAll("#hoy .hmv"),function(n){ n.setAttribute("role","button"); n.setAttribute("tabindex","0"); }); };
/* al entrar: amanece. El sol sale del mar mientras el total sube desde cero */
window.LABO=function(){
  if(abierto) return; abierto=true; mideEsc(); datosPortada(true); if(!MOV){ total.a(A.totals().all,true); toca(400); return; }
  E.h=(ESC.hz)/HH; E.sx=(ESC.left+SOL.x)/HH; E.sy=E.h+.1; E.tor=0; E.nub=.1; SOL.salta=true; total.k=.0026; total.a(0,true); total.a(A.totals().all); toca(4200);
  setTimeout(function(){ SOL.salta=false; total.k=.0075; },3200);
};
var fuentes=D.fonts&&D.fonts.ready; if(fuentes) fuentes.then(function(){ mideEsc(); trazaRuta(); });

/* ═════════ los efectos del video, adaptados: barra pegajosa con vidrio, foco de sol, inclinación, imán ═════════ */
var pega=el("button",{class:"lpega",type:"button","aria-label":"Volver arriba"}), pegaA=el("b"), pegaB=el("span"), pegaT="";
pega.appendChild(pegaA); pega.appendChild(pegaB); pega.appendChild(svg(["M12 19V6","M6 11.5L12 5.5l6 6"])); D.body.appendChild(pega);
var NOM={mercado:"Mercado",cartera:"Cartera",inicio:"",plan:"Plan",gastos:"Gastos"};
function vista(){ return $("v-"+H.getAttribute("data-view")); }
function barra(v){
  if(v!==vista()) return; var k=H.getAttribute("data-view"), lim0=k==="inicio"?ESC.top-30:90, on=v.scrollTop>lim0&&!MODO;
  if(k==="inicio") H.classList.toggle("lbaja",vi.scrollTop>40);
  H.classList.toggle("pegada",on); if(!on) return; var t=A.totals(), a=k==="inicio"?A.clp(t.all):NOM[k]||"", b=k==="inicio"?(isFinite(DIA.p)?mpct(DIA.p):""):A.clp(t.all);
  if(a+b+k!==pegaT){ pegaT=a+b+k; pegaA.textContent=a; pegaA.className=k==="inicio"?"plata":""; pegaB.textContent=b; pegaB.className=k==="inicio"?(DIA.p>=0?"up":"dn"):""; }
}
pega.onclick=function(){ var v=vista(); if(v) v.scrollTo({top:0,behavior:MOV?"smooth":"auto"}); };
new MutationObserver(function(){ var v=vista(); if(v&&NOM[H.getAttribute("data-view")]!==undefined) barra(v); else H.classList.remove("pegada"); }).observe(H,{attributes:true,attributeFilter:["data-view"]});

(function(){
  if(!MOV) return;
  var fino=matchMedia("(hover:hover) and (pointer:fine)").matches, X=-999, Y=-999, sucio=false, prend=0, halo=null, hx=0, hy=0, hs=1, sobre=false, IM=[], tarj=[], toque=0;
  /* foco: una luz de sol sigue al cursor (o al dedo) y enciende también los bordes de las tarjetas vecinas */
  function visibles(){ var v=FI||MODO==="cuento"?null:vista(); tarj=v?[].filter.call(v.querySelectorAll("section>.card"),function(c){ var r=c.getBoundingClientRect(); return r.bottom>0&&r.top<innerHeight; }):[]; }
  function luz(){
    tarj.forEach(function(c){ var r=c.getBoundingClientRect(), dx=Math.max(r.left-X,0,X-r.right), dy=Math.max(r.top-Y,0,Y-r.bottom), d=Math.sqrt(dx*dx+dy*dy), f=prend?lim(1-d/230,0,1):0;
      if(!c._foco||!c._foco.isConnected){ c._foco=el("i",{class:"lfoco","aria-hidden":"true"}); c.appendChild(c._foco); }
      c._foco.style.opacity=f.toFixed(2); if(f){ c._foco.style.setProperty("--mx",(X-r.left).toFixed(0)+"px"); c._foco.style.setProperty("--my",(Y-r.top).toFixed(0)+"px"); }
      /* inclinación hacia el cursor; mientras más alta la tarjeta, menos ángulo, para que siga siendo legible */
      if(fino){ var den=d===0&&prend, k=den?Math.min(4.5,1500/r.height):0, a=den?((Y-r.top)/r.height-.5)*-2:0, b=den?((X-r.left)/r.width-.5)*2:0, m=Math.sqrt(a*a+b*b); c.style.rotate=m*k>.05?a.toFixed(3)+" "+b.toFixed(3)+" 0 "+(m*k).toFixed(2)+"deg":""; } });
  }
  /* imán: el botón se deja tirar cuando el cursor se acerca, y vuelve con rebote */
  function imanes(){ IM=[].slice.call(D.querySelectorAll(".lacc button,.lbtn,.fgo,.setfab,.chatfab,nav [data-go=\"inicio\"] .hm,.dx,.fx")).filter(function(n){ return n.offsetWidth; }); }
  function iman(){ if(!fino) return; IM.forEach(function(n){ var t=n._t||[0,0], r=n.getBoundingClientRect(), cx=r.left+r.width/2-t[0], cy=r.top+r.height/2-t[1], dx=X-cx, dy=Y-cy, al=Math.max(r.width,r.height)/2+46, d=Math.sqrt(dx*dx+dy*dy);
      if(prend&&d<al){ var f=.34*(1-d/al*.35); n._t=[lim(dx*f,-20,20),lim(dy*f,-13,13)]; n.classList.remove("suelta"); n.style.translate=n._t[0].toFixed(1)+"px "+n._t[1].toFixed(1)+"px"; }
      else if(n._t){ n._t=null; n.classList.add("suelta"); n.style.translate=""; } }); }
  tareas.push(function(dt){
    var v=false; if(sucio){ sucio=false; luz(); iman(); }
    if(halo){ var k=1-Math.exp(-dt*.014), z=sobre?1.7:1; hx+=(X-hx)*k; hy+=(Y-hy)*k; hs+=(z-hs)*k; halo.style.transform="translate3d("+hx.toFixed(1)+"px,"+hy.toFixed(1)+"px,0) scale("+hs.toFixed(3)+")"; halo.style.opacity=prend?1:0; v=Math.abs(X-hx)+Math.abs(Y-hy)>.4||Math.abs(z-hs)>.01; }
    return v||sucio; });
  function va(x,y,t){ X=x; Y=y; if(!prend||performance.now()-toque>400){ toque=performance.now(); visibles(); if(fino) imanes(); } prend=1; sucio=true; if(halo) sobre=!!(t&&t.closest&&t.closest("button,a,.prow,.hmv,input,select,[role=button]")); despierta(); }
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
function abreFicha(tk,fila){
  if(FI||MODO) return; var p=porTicker().filter(function(x){ return x.tk===tk; })[0]; if(!p) return;
  A.open(); var t=A.totals(), q=p.q||{}, c=A.closesOf(tk); if(p.px>0) c=c.concat([p.px]);
  var x=el("button",{class:"fx",type:"button","aria-label":"Cerrar"},[svg(CERRAR)]), h2=el("h2",{text:tk}), gx=el("div",{class:"fpx num"}), sub=el("div",{class:"fsub"}), cv=el("canvas"), gr=el("div",{class:"fgr ent"},[cv]), rg=el("div",{class:"frg ent",role:"group","aria-label":"Período"});
  var cab=el("div",{class:"fcab"},[el("div",{class:"asa"}), el("div",{class:"f1"},[el("div",{class:"moneda"},[el("span",{class:"giro"},[A.coin(tk,null,62)])]), el("div",{},[h2, el("p",{text:q.name||""})]), x])]);
  var dat=el("div",{class:"fdat ent"}); function dato(k,v,cl){ if(v) dat.appendChild(el("div",{},[el("small",{text:k}), el("b",{class:cl||"",text:v})])); }
  dato("Tienes",A.clp(p.clp)); if(p.cok&&p.cost>0) dato("Resultado",sg(p.pl)+A.usd(Math.abs(p.pl))+" ("+mpct(p.pl/p.cost*100)+")",p.pl>=0?"up":"dn");
  var cd=A.num(q.changePct); if(isFinite(cd)) dato("Última sesión",mpct(cd),cd>=0?"up":"dn"); dato("Pesa en tu total",t.all>0?A.pct(p.clp/t.all*100):"");
  if(p.cok&&p.cost>0) dato("Costo promedio",A.usd(p.cost/p.qty)); var av=A.annualVol(tk); if(isFinite(av)) dato("Volatilidad anual",A.pct(av*100));
  var gd=A.latestGuide(), rol=null; try{ gd.profiles.forEach(function(pr){ (pr.positions||pr.items||[]).forEach(function(it){ if(String(it.ticker||it.t||"").toUpperCase()===tk&&it.role) rol=A.G_ROLE(it.role); }); }); }catch(e){} if(rol) dato("Rol en tu guía",rol[0]);
  var ir=el("button",{class:"fgo ent",type:"button",text:"Ver proyección en Cartera"});
  var inn=el("div",{class:"in"},[cab,gx,sub,gr,rg,dat,ir]), pan=el("div",{class:"ficha",role:"dialog","aria-modal":"true","aria-label":"Ficha de "+tk},[el("div",{class:"aura"}),inn]);
  var F=FI={tk:tk,fila:fila,pan:pan,c:[91,124,255],sucio:true,mira:-1,mk:1,foco:D.activeElement,ser:null,de:null,costo:p.cok&&p.cost>0?p.cost/p.qty:NaN,entra:MOV?0:1};
  pan.style.setProperty("--mc","#5b7cff"); A.logoColor(tk,"#5b7cff",function(k){ var v=A.vivid(k||"#5b7cff"); F.c=v; pan.style.setProperty("--mc","rgb("+v.join(",")+")"); F.sucio=true; despierta(); });
  D.body.appendChild(pan); F.dial=new Dial(gx,FUSD); F.dial.k=.0045; F.dial.a(p.px>0?p.px*.9:0,true); F.dial.k=.0055; F.dial.a(p.px);
  /* serie remuestreada a 160 puntos para que un período se transforme en el otro */
  function serie(n){ var s=c.slice(-n), o=[], i; for(i=0;i<160;i++){ var z=i/159*(s.length-1), k=Math.floor(z); o.push(mez(s[k],s[Math.min(s.length-1,k+1)],z-k)); }
    return {o:o,lo:Math.min.apply(null,s),hi:Math.max.apply(null,s),n:s.length}; }
  function pon(n,ya){ FR=n; F.de=ya?null:F.vis; F.ser=serie(n); F.mk=ya||!MOV?1:0; F.sucio=true; lee(-1);
    [].forEach.call(rg.children,function(b){ b.setAttribute("aria-pressed",+b.getAttribute("data-n")===n?"true":"false"); }); despierta(); }
  function lee(i){ var s=F.ser.o, v=i<0?p.px:s[i], a=i<0?s[0]:v, z=i<0?p.px:p.px, ch=(z/a-1)*100; A.clear(sub);
    if(i<0){ sub.className="fsub "+(ch>=0?"up":"dn"); sub.appendChild(D.createTextNode(mpct(ch))); sub.appendChild(el("span",{text:"  "+({22:"en un mes",63:"en 3 meses",126:"en 6 meses",252:"en un año"}[FR])})); F.dial.a(p.px); }
    else { var hs=S.history[tk]||{}, b=+new Date((hs.to||new Date().toISOString().slice(0,10))+"T12:00"), a0=+new Date((hs.from||hs.to||0)+"T12:00"), f=b-(b-a0)*(1-i/159)*(F.ser.n-1)/Math.max(1,c.length-2);
      sub.className="fsub"; sub.appendChild(D.createTextNode((FR>22?"cerca del ":"")+FM.format(new Date(f)))); sub.appendChild(el("span",{text:"  desde ahí "+mpct(ch)})); F.dial.k=.03; F.dial.a(v); F.dial.k=.03; } }
  if(c.length>10){ [["1M",22],["3M",63],["6M",126],["1A",252]].forEach(function(r){ var b=el("button",{type:"button","data-n":r[1],text:r[0]}); b.onclick=function(){ A.pick(); pon(r[1]); }; rg.appendChild(b); }); pon(FR,true); }
  else { gr.hidden=rg.hidden=true; sub.textContent="Sin historia de precios todavía."; }
  F.vis=null; var ctx=cv.getContext("2d"), cw=0, chh=0;
  F.tam=function(){ var r=gr.getBoundingClientRect(), d=Math.min(3,devicePixelRatio||1); cw=gr.clientWidth; chh=gr.clientHeight; cv.width=cw*d; cv.height=chh*d; ctx.setTransform(d,0,0,d,0,0); F.sucio=true; };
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
  x.onclick=function(){ cierraFicha(); }; ir.onclick=function(){ var k=tk; cierraFicha(true); A.sel(k); A.show("cartera"); $("v-cartera").scrollTo({top:0,behavior:"smooth"}); };
  tirar(cab,pan,cierraFicha,true);
  /* nace de la fila: el recorte crece y el ticker vuela a su lugar */
  pan.style.clipPath=pan.style.webkitClipPath=fila?rectDe(fila):""; pan.classList.add("va"); F.tam(); void pan.offsetWidth;
  var de=fila&&fila.querySelector(".tk b"), tx0=de&&de.getBoundingClientRect(), a=h2.getBoundingClientRect(), cl=null;
  if(MOV&&G&&tx0&&tx0.width){ cl=el("div",{class:"vuela",text:tk}); D.body.appendChild(cl); h2.style.opacity=0; var es=tx0.height/a.height*.8;
    G.fromTo(cl,{x:tx0.left,y:tx0.top,scale:es},{x:a.left,y:a.top,scale:1,duration:.56,ease:"power3.out",onComplete:function(){ h2.style.opacity=""; cl.remove(); }}); }
  requestAnimationFrame(function(){ pan.style.clipPath=pan.style.webkitClipPath="inset(0px 0px 0px 0px round 0px)"; setTimeout(function(){ pan.classList.add("lista"); },MOV?170:0); });
  F.tt=setTimeout(function(){ tapado=true; },700); [].forEach.call(dat.children,function(n,i){ n.style.transitionDelay=(i*35)+"ms"; }); enfoca(pan); despierta();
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
  var n=e.target.closest&&e.target.closest("#positions .prow,#hoy .hmv"); if(!n) return; var b=n.querySelector(".tk b"), tk=b?b.textContent:null;
  if(!tk){ var t=n.querySelector(".t"); tk=t&&t.lastChild?t.lastChild.textContent:""; } if(!tk) return; e.stopPropagation(); e.preventDefault(); abreFicha(tk.trim(),n);
},true);
D.addEventListener("keydown",function(e){ if((e.key==="Enter"||e.key===" ")&&e.target.closest&&e.target.closest("#positions .prow,#hoy .hmv")){ e.preventDefault(); e.stopPropagation(); e.target.click(); }
  if(e.key==="Escape"){ if(FI) cierraFicha(); else if(MODO==="cuento") cierraDia(); else if(MODO==="torm") cierraTorm(); } },true);
addEventListener("resize",function(){ if(FI){ FI.tam(); despierta(); } });

/* ═════════ Tu día ═════════ */
var DD=null;
function abreDia(){
  if(MODO||FI) return; var d=delDia(); if(!d.hay) return; MODO="cuento"; palT=0; H.classList.add("cuento"); A.open(); toca();
  var es=[], ps=porTicker().map(function(p){ var q=p.q||{}, c=A.num(q.change), fx=A.fxRate(); return {tk:p.tk,p:A.num(q.changePct),clp:c*p.qty*fx}; }).filter(function(p){ return isFinite(p.p)&&isFinite(p.clp); });
  var hoy=new Date().toISOString().slice(0,10)===d.ult, asp=W/HH, c=clima(d.p);
  es.push({t:6500,cielo:{h:.72,sx:asp*.5,sy:d.ch>=0?.52:.60,tor:c.tor,nub:c.nub,ola:.12+c.tor*.7,velo:0},f:function(n){
    n.appendChild(el("h3",{text:hoy?"Hoy tu plata "+(d.ch>=0?"creció":"bajó"):"En la última sesión tu plata "+(d.ch>=0?"creció":"bajó")}));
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
    n.appendChild(el("h3",{text:g2.clp<0&&Math.abs(g2.clp)>=g1.clp?g2.tk+" fue lo que más pesó":g1.tk+" fue lo que más aportó"}));
    var w=el("div",{class:"pers"}), M=Math.max(Math.abs(g1.clp),Math.abs(g2.clp),d.caja)||1;
    [[g1.tk,g1.clp],[g2.tk,g2.clp],["Tus cuentas, solas",d.caja]].forEach(function(r,i){ if(!r[1]) return; var u=el("u",{style:"left:0;width:"+Math.max(1.5,Math.abs(r[1])/M*100)+"%;background:"+(r[1]>=0?"var(--up)":"var(--dn)")});
      w.appendChild(el("div",{},[el("span",{text:r[0]}),el("b",{class:r[1]>=0?"up":"dn",text:mclp(r[1])}),el("s",{},[u])])); if(MOV&&G) G.from(u,{scaleX:0,duration:1.1,delay:.3+i*.18,ease:"expo.out"}); });
    n.appendChild(w); }});
  var hs=historia(252);
  if(hs&&hs.n>130) es.push({t:8000,cielo:{h:.86,sx:asp*.74,sy:.7,tor:0,nub:.25,ola:.1,velo:.12},f:function(n){
    n.appendChild(el("h3",{text:"Un día es poco. Esto es lo que se ve desde más lejos"})); var w=el("div",{class:"pers"}), z=hs.v[hs.n-1], R=[["Una semana",5],["Un mes",21],["Seis meses",126],["Un año",hs.n-1]].map(function(r){ var a=hs.v[Math.max(0,hs.n-1-r[1])]; return [r[0],(z/a-1)*100]; }), M=Math.max.apply(null,R.map(function(r){ return Math.abs(r[1]); }))||1;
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
  function mando(nom,mi,ma){ var i=el("input",{type:"range",min:mi,max:ma,step:1,value:0}), o=el("output",{text:"0%"}); i.style.setProperty("--cero",(-mi/(ma-mi)*100)+"%"); return {i:i,o:o,n:el("label",{class:"mando"},[el("span",{},[D.createTextNode(nom),o]),i])}; }
  var m1=mando("La bolsa de EE.UU.",-50,30), m2=mando("El dólar",-25,25);
  var tc=el("div",{class:"tc"},[el("div",{class:"asa"}),el("h3",{text:"¿Y si cae la bolsa?"})]);
  var p=el("div",{class:"torm",role:"dialog","aria-label":"Simular una caída"},[tc,res,chips,m1.n,m2.n,el("p",{class:"pie",text:"Cada acción se mueve según cómo siguió a la bolsa este último año. Es una cuenta simple para dimensionar, no un pronóstico."}),x]);
  function calc(){ var a=+m1.i.value, f=+m2.i.value, eq=0, w=[]; ps.forEach(function(q){ var v=q.clp*Math.max(.03,1+q.b*a/100)*(1+f/100); eq+=v; w.push([q.tk,v-q.clp]); });
    var nt=eq+t.cash, d=nt-t.all, pc=d/t.all*100; m1.o.textContent=(a>0?"+":a<0?"−":"")+Math.abs(a)+"%"; m2.o.textContent=(f>0?"+":f<0?"−":"")+Math.abs(f)+"%"; total.a(nt);
    A.clear(res); if(!a&&!f) res.textContent="Mueve el sol de abajo o elige una caída que ya pasó.";
    else { w.sort(function(p,q){ return d<0?p[1]-q[1]:q[1]-p[1]; }); res.appendChild(el("b",{text:(d<0?"Perderías ":"Ganarías ")+A.clp(Math.abs(d))+" ("+mpct(pc)+")."})); 
      res.appendChild(D.createTextNode(" "+(d<0?"Lo que más dolería: ":"Lo que más sumaría: ")+w.slice(0,2).map(function(z){ return z[0]; }).join(" y ")+". "+(t.cash>0?"Tus cuentas seguirían en "+A.clp(t.cash)+".":"")+(d<0?" Para recuperarte, tus acciones tendrían que subir "+A.pct((t.eq/eq-1)*100)+".":""))); }
    var k=lim(-pc/22,0,1); OBJ={tor:k?.12+k*.86:0,nub:k?.35+k*.65:pc>0?0:.15,ola:.12+k*2.4}; toca(1500);
    [].forEach.call(chips.children,function(b){ b.setAttribute("aria-pressed",+b.getAttribute("data-a")===a&&!f?"true":"false"); }); }
  [["Hoy",0],["Corrección −10%",-10],["2022: −19%",-19],["Covid: −34%",-34],["2008: −37%",-37]].forEach(function(r){ var b=el("button",{type:"button","data-a":r[1],text:r[0]}); b.onclick=function(){ A.pick(); m2.i.value=0; var o={v:+m1.i.value}; if(MOV&&G) G.to(o,{v:r[1],duration:.9,ease:"power2.inOut",onUpdate:function(){ m1.i.value=Math.round(o.v); calc(); }}); else { m1.i.value=r[1]; calc(); } }; chips.appendChild(b); });
  m1.i.oninput=m2.i.oninput=calc; x.onclick=function(){ cierraTorm(); }; tirar(tc,p,cierraTorm,false); D.body.appendChild(p); TT={n:p,foco:D.activeElement}; calc(); void p.offsetWidth; p.classList.add("on"); enfoca(p); total.k=.011;
}
function cierraTorm(){ var t=TT; if(!t) return; TT=null; t.n.style.transform=""; t.n.classList.remove("on"); H.classList.remove("simula"); MODO=""; OBJ={}; total.k=.0075; total.a(A.totals().all); toca(2600); setTimeout(function(){ t.n.remove(); },520); if(t.foco) t.foco.focus({preventScroll:true}); }
btor.onclick=abreTorm;
window.__lab={dial:total,abreFicha:abreFicha,abreDia:abreDia,escena:escena,abreTorm:abreTorm,estado:function(){ return {E:E,Q:Q,MODO:MODO,n:RUTA.n,SOL:SOL,ESC:ESC,cal:calidad,gl:!!gl}; }};
if(window.ResizeObserver) new ResizeObserver(function(){ if(MODO) return; var a=ESC.top, b=ESC.w; mideEsc(); if(a!==ESC.top||b!==ESC.w){ trazaRuta(); toca(600); } }).observe(hero);
mideEsc(); toca(1000);
})();
