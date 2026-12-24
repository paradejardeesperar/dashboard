/* La escena sobre el cielo: palmeras, velero e isla. Son mallas dibujadas por la tarjeta gráfica, no imágenes:
   el viento las mueve, el sol del cielo las ilumina y el agua las refleja. vivo.js llama a MAR.dibuja() en cada cuadro. */
window.MAR=(function(){
"use strict";
var g=null, cv=null, PM=null, PV=null, B={}, W=1, H=1, D=1, semilla=7;
function az(){ semilla=(semilla*16807)%2147483647; return semilla/2147483647; }
function mez(a,b,t){ return a+(b-a)*t; }

/* ───────── palmera: unidades de un largo de hoja; el centro de la copa es 0,0 y la y crece hacia abajo.
   vértice: x y · flexión · fase · normal x y · tono · tipo (0 tronco, 1 hoja, 2 coco) · peso del tronco ───────── */
function palmera(o){
  semilla=o.s||7; var v=[];
  function tri(a,b,c){ v.push.apply(v,a); v.push.apply(v,b); v.push.apply(v,c); }
  function P(x,y,f,ph,nx,ny,t,k,w){ return [x,y,f,ph,nx,ny,t,k,w]; }
  /* tronco: curva que se afina hacia arriba, con anillos marcados en el borde */
  if(o.th){ var N=34, bx=o.bx, th=o.th, cx=o.cx, prev=null;
    for(var i=0;i<=N;i++){ var s=i/N, x=2*(1-s)*s*cx+s*s*bx, y=2*(1-s)*s*th*.42+s*s*th, dx=2*(1-s)*cx+2*s*(bx-cx), dy=2*(1-s)*th*.42+2*s*(th-th*.42), l=Math.sqrt(dx*dx+dy*dy)||1, nx=dy/l, ny=-dx/l,
        r=mez(.034,.072,Math.pow(s,1.3))+(i%2?.0045:0)+(s>.93?(s-.93)*.5:0), w=Math.pow(1-s,1.5), t=.25+.2*(i%2);
      var a=P(x-nx*r,y-ny*r,0,0,-nx,-ny,t,0,w), m=P(x,y,0,0,0,-.2,t*.5,0,w), b=P(x+nx*r,y+ny*r,0,0,nx,ny,t,0,w);
      if(prev){ tri(prev[0],prev[1],a); tri(prev[1],m,a); tri(prev[1],prev[2],m); tri(prev[2],b,m); } prev=[a,m,b]; } }
  /* hojas: nervio que nace hacia afuera y cae por su peso, con folíolos a los dos lados */
  var n=o.n||15, hojas=[];
  for(i=0;i<n;i++){ var u=(i+.5)/n, ang=mez(o.a0===undefined?-205:o.a0,o.a1===undefined?25:o.a1,u)+(az()-.5)*13; hojas.push({a:ang*Math.PI/180,l:mez(.82,1.08,az()),c:mez(.55,.95,az()),z:az(),ph:az()*6.28}); }
  hojas.sort(function(p,q){ return p.z-q.z; });
  hojas.forEach(function(h){
    var K=30, pts=[], ca=Math.cos(h.a), sa=Math.sin(h.a), x=0, y=0, dir=h.a, i;
    /* el nervio parte derecho y se dobla hacia abajo cada vez más */
    for(i=0;i<=K;i++){ var s=i/K; pts.push([x,y,dir,s]); var caida=(Math.PI/2-dir); if(caida>Math.PI) caida-=2*Math.PI; if(caida<-Math.PI) caida+=2*Math.PI;
      dir+=caida*h.c*(.012+.075*s*s)*1.25; x+=Math.cos(dir)*h.l/K; y+=Math.sin(dir)*h.l/K; }
    var fondo=.35*(1-h.z);
    for(i=0;i<K;i++){ var a=pts[i], b=pts[i+1], r1=.013*(1-a[3]*.85), r2=.013*(1-b[3]*.85), n1x=-Math.sin(a[2]), n1y=Math.cos(a[2]), n2x=-Math.sin(b[2]), n2y=Math.cos(b[2]);
      var A=P(a[0]-n1x*r1,a[1]-n1y*r1,a[3],h.ph,-n1x,-n1y,.7-fondo,1,1), A2=P(a[0]+n1x*r1,a[1]+n1y*r1,a[3],h.ph,n1x,n1y,.7-fondo,1,1), C=P(b[0]-n2x*r2,b[1]-n2y*r2,b[3],h.ph,-n2x,-n2y,.7-fondo,1,1), C2=P(b[0]+n2x*r2,b[1]+n2y*r2,b[3],h.ph,n2x,n2y,.7-fondo,1,1);
      tri(A,A2,C); tri(A2,C2,C); }
    var F=46; for(i=2;i<=F;i++){ var s=i/F, j=Math.min(K-1,Math.floor(s*K)), f=s*K-j, p=pts[j], q=pts[j+1], px=mez(p[0],q[0],f), py=mez(p[1],q[1],f), d=mez(p[2],q[2],f);
      for(var lado=-1;lado<=1;lado+=2){
        var largo=h.l*.36*Math.pow(Math.sin(Math.PI*Math.min(1,s*.86+.14)),.72)*mez(.86,1.12,az())+.012, abre=mez(1.02,.42,s)+(az()-.5)*.13, d0=d+lado*abre, x0=px,y0=py, an=.0135*(1-s*.45), seg=5, ult=null, dd=d0;
        for(var k=0;k<=seg;k++){ var e=k/seg, cae=(Math.PI/2-dd); while(cae>Math.PI) cae-=2*Math.PI; while(cae<-Math.PI) cae+=2*Math.PI; if(k){ dd+=cae*(.05+.17*e)*(.7+.5*h.c); x0+=Math.cos(dd)*largo/seg; y0+=Math.sin(dd)*largo/seg; }
          var nx=-Math.sin(dd), ny=Math.cos(dd), an2=an*(e<.25?.55+1.8*e:1-Math.pow((e-.25)/.75,1.7)), fl=s*.9+e*.16, t=.9-fondo-.25*e;
          var L1=P(x0-nx*an2,y0-ny*an2,fl,h.ph+e*.5+s*1.3,-nx,-ny,t,1,1), L2=P(x0+nx*an2,y0+ny*an2,fl,h.ph+e*.5+s*1.3,nx,ny,t-.2,1,1);
          if(ult){ tri(ult[0],ult[1],L1); if(k<seg) tri(ult[1],L2,L1); } ult=[L1,L2]; } } } });
  if(o.th) [[-.05,.045],[.04,.05],[-.005,.075],[.075,.02]].forEach(function(c){ for(var i=0;i<10;i++){ var a=i/10*6.283, b=(i+1)/10*6.283, r=.036; tri(P(c[0],c[1],0,0,0,-.3,.3,2,1),P(c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r*1.12,0,0,Math.cos(a),Math.sin(a),.3,2,1),P(c[0]+Math.cos(b)*r,c[1]+Math.sin(b)*r*1.12,0,0,Math.cos(b),Math.sin(b),.3,2,1)); } });
  return new Float32Array(v);
}

/* ───────── mallas 3D: x hacia proa, y arriba, z hacia quien mira. vértice: pos · normal · color · tipo ─────────
   tipos: 0 sólido, 1 vela (deja pasar la luz), 2 luz propia de noche, 3 bandera */
function Malla(){ this.v=[]; }
Malla.prototype={
  rej:function(fn,nu,nv,col,k,plano){ /* superficie paramétrica; plano=facetas a la vista */
    var P=[],i,j,e=.004; for(i=0;i<=nu;i++){ P[i]=[]; for(j=0;j<=nv;j++){ var u=i/nu,v=j/nv,p=fn(u,v),a=fn(Math.min(1,u+e),v),b=fn(Math.max(0,u-e),v),c=fn(u,Math.min(1,v+e)),d=fn(u,Math.max(0,v-e)); P[i][j]={p:p,n:nor(cruz(res(a,b),res(c,d)))}; } }
    for(i=0;i<nu;i++) for(j=0;j<nv;j++){ var q=[P[i][j],P[i+1][j],P[i+1][j+1],P[i][j+1]], cc=typeof col==="function"?col((i+.5)/nu,(j+.5)/nv,q[0].p):col; this.cara(q[0],q[1],q[2],cc,k,plano); this.cara(q[0],q[2],q[3],cc,k,plano); } return this; },
  cara:function(a,b,c,col,k,plano){ var n=plano?nor(cruz(res(b.p,a.p),res(c.p,a.p))):null, s=this; [a,b,c].forEach(function(q){ s.v.push.apply(s.v,q.p.concat(n||q.n,col,[k||0])); }); },
  caja:function(x0,y0,z0,x1,y1,z1,col,k){ var c=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], s=this;
    [[4,5,6,7],[1,0,3,2],[5,1,2,6],[0,4,7,3],[7,6,2,3],[0,1,5,4]].forEach(function(f){ var q=f.map(function(i){ return {p:c[i]}; }); s.cara(q[0],q[1],q[2],col,k,true); s.cara(q[0],q[2],q[3],col,k,true); }); return this; },
  tubo:function(a,b,r0,r1,n,col,k){ var d=nor(res(b,a)), t=Math.abs(d[1])>.9?[1,0,0]:[0,1,0], u=nor(cruz(d,t)), w=cruz(d,u); return this.rej(function(s,h){ var g=s*6.28318, r=mez(r0,r1,h), c=Math.cos(g)*r, q=Math.sin(g)*r; return [mez(a[0],b[0],h)+u[0]*c+w[0]*q,mez(a[1],b[1],h)+u[1]*c+w[1]*q,mez(a[2],b[2],h)+u[2]*c+w[2]*q]; },n,1,col,k); }
};
function res(a,b){ return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
function cruz(a,b){ return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
function nor(a){ var l=Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; }

function velero(){
  var m=new Malla(), CR=[.97,.95,.93], CO=[.96,.36,.34], MA=[.62,.4,.25];
  function manga(t){ return .165*(1-Math.pow(t,3))*(.66+.34*Math.min(1,t*3.4)); }
  function borda(t){ return .118+.085*Math.pow(Math.max(0,t-.3),1.8)+.012*Math.pow(1-t,3); }
  function casco(l){ return function(t,q){ var y=mez(borda(t),-.035,q), b=manga(t)*(1-.34*Math.pow(q,2.2)); return [-.5+t*(1.02+.1*(y)),y,l*b]; }; }
  [1,-1].forEach(function(l){ m.rej(casco(l),26,7,function(u,q){ return q<.16?CO:q>.86?[.12,.16,.32]:CR; },0); });
  m.rej(function(u,q){ var y=mez(borda(0),-.035,u); return [-.5+.1*y*0,y,mez(-1,1,q)*manga(0)*(1-.34*Math.pow(u,2.2))]; },5,6,CR,0); /* espejo de popa */
  m.rej(function(t,q){ return [-.5+t*(1.02+.1*borda(t)),borda(t)-.004,mez(-1,1,q)*manga(t)*.985]; },22,4,MA,0);
  m.caja(-.2,.11,-.075,.16,.185,.075,[.98,.96,.94],0); m.caja(-.16,.137,.0755,-.05,.168,.077,[1,.82,.45],2); m.caja(0,.137,.0755,.11,.168,.077,[1,.82,.45],2);
  m.caja(-.16,.137,-.077,-.05,.168,-.0755,[1,.82,.45],2); m.caja(0,.137,-.077,.11,.168,-.0755,[1,.82,.45],2);
  var mx=.07; m.tubo([mx,.12,0],[mx,1.2,0],.0095,.006,7,[.86,.84,.82],0); m.tubo([mx,.255,0],[-.42,.27,.035],.0075,.006,6,[.86,.84,.82],0);
  /* mayor: baluma curva y panza hacia sotavento */
  m.rej(function(u,q){ var y=mez(.275,1.17,q), an=(1-q)*.485+.028+.05*Math.sin(Math.PI*q), x=mx-.012-u*an; return [x,y-.008*Math.sin(Math.PI*u),.085*Math.sin(Math.PI*Math.pow(u,.8))*Math.pow(1-q,.5)+u*(1-q)*.035]; },12,16,function(u,q){ return (q>.31&&q<.335)||(q>.6&&q<.625)?[.93,.86,.82]:[1,.985,.96]; },1);
  /* foque */
  m.rej(function(u,q){ var ax=mez(.53,mx+.012,q), ay=mez(.21,1,q), bx=mez(.02,mx+.012,q), by=mez(.235,1,q); return [mez(ax,bx,u),mez(ay,by,u),.1*Math.sin(Math.PI*Math.pow(u,.85))*(1-q)+u*(1-q)*.03]; },10,14,[1,.955,.92],1);
  m.rej(function(u,q){ return [mx-u*.13,1.2-q*.05*(1-u*.4)-u*.012,0]; },8,2,CO,3);
  m.tubo([.525,.205,0],[mx,1.0,0],.0025,.0025,4,[.8,.8,.85],0);
  return new Float32Array(m.v);
}
function isla(){
  var m=new Malla(); semilla=31; var R=[]; for(var i=0;i<900;i++) R.push(az());
  function ru(x,z){ var a=Math.floor(x),b=Math.floor(z),f=x-a,h=z-b; f=f*f*(3-2*f); h=h*h*(3-2*h); function r(i,j){ return R[(((i*57+j*131)%900)+900)%900]; } return mez(mez(r(a,b),r(a+1,b),f),mez(r(a,b+1),r(a+1,b+1),f),h); }
  function alt(x,z){ var o=x*x+z*z*7.2, borde=Math.max(0,1-o); if(!borde) return -.03; var h=.44*Math.exp(-Math.pow((x+.2)/.25,2)-z*z*5)+.23*Math.exp(-Math.pow((x-.17)/.2,2)-z*z*6)+.1*Math.exp(-Math.pow((x-.68)/.13,2)); return (h*(.72+.56*ru(x*7+9,z*7+4))+.05*ru(x*13,z*13))*Math.min(1,borde*3.2)+borde*.03-.012; }
  m.rej(function(u,q){ var x=mez(-1,1,u), z=mez(-.4,.4,q); return [x,alt(x,z),z]; },64,20,function(u,q,p){ var y=p[1], k=ru(p[0]*9+3,y*34+p[2]*5); return y<.032?[.96,.83,.62]:y>.33+.06*k?[.5,.44,.46]:k>.6?[.3,.56,.4]:k>.3?[.2,.46,.36]:[.15,.38,.32]; },0,true);
  /* faro y cabaña */
  var fx=.7, fy=alt(.7,.02)-.01; for(var b=0;b<5;b++) m.tubo([fx,fy+b*.062,.02],[fx,fy+(b+1)*.062,.02],.036-b*.0032,.0328-b*.0032,10,b%2?[.94,.36,.35]:[.98,.96,.94],0);
  m.tubo([fx,fy+.31,.02],[fx,fy+.322,.02],.034,.034,10,[.25,.26,.4],0); m.tubo([fx,fy+.322,.02],[fx,fy+.365,.02],.017,.017,8,[1,.86,.5],2); m.tubo([fx,fy+.365,.02],[fx,fy+.4,.02],.026,.002,8,[.94,.36,.35],0);
  var cy=alt(.42,.2)-.004; m.caja(.36,cy-.02,.16,.48,cy+.055,.24,[.8,.6,.42],0); m.rej(function(u,q){ return [mez(.345,.495,u),cy+.055+.05*(1-Math.abs(q*2-1)),mez(.145,.255,q)]; },1,2,[.52,.32,.26],0,true); m.caja(.4,cy+.005,.2405,.435,cy+.035,.2415,[1,.82,.45],2);
  var mm=new Float32Array(m.v); mm.faro=[fx,fy+.345]; mm.alt=alt; return mm;
}

var VM="attribute vec3 a,n,c;attribute float k;uniform vec2 V,O;uniform float S,T,ya,ro,ca,rf,on;varying vec3 N,C;varying float K,Y;varying vec2 Q;"+
"void main(){vec3 p=a,m=n;if(k>2.5){float s=(.07-a.x)/.13;p.z+=.03*s*sin(T*7.-s*7.);p.y-=.014*s*sin(T*5.-s*5.);}"+
"float cr=cos(ro),sr=sin(ro);p.yz=mat2(cr,sr,-sr,cr)*p.yz;m.yz=mat2(cr,sr,-sr,cr)*m.yz;float cc=cos(ca),sc=sin(ca);p.xy=mat2(cc,sc,-sc,cc)*p.xy;m.xy=mat2(cc,sc,-sc,cc)*m.xy;"+
"float cy=cos(ya),sy=sin(ya);p.xz=mat2(cy,sy,-sy,cy)*p.xz;m.xz=mat2(cy,sy,-sy,cy)*m.xz;"+
"float py=p.y*.985-p.z*.15;Y=p.y;float y=rf>.5?-max(p.y,0.)*.62-p.z*.15:py;vec2 q=O+vec2(p.x,-y)*S;if(rf>.5){float d=q.y-O.y;q.x+=sin(q.y*.42-T*2.1)*min(d*.09,2.6)*on+sin(q.y*.17+T*1.3)*min(d*.06,2.)*on;}"+
"Q=q;N=m;C=c;K=k;gl_Position=vec4(q.x/V.x*2.-1.,1.-q.y/V.y*2.,-p.z*.4,1.);}";
var FM="precision highp float;varying vec3 N,C;varying float K,Y;varying vec2 Q;uniform vec2 L,O;uniform vec3 c0,c1,c2,cs;uniform float T,S,rf,noche,dia,bruma,al;"+
"void main(){if(Y<0.)discard;vec3 n=normalize(N);if(n.z<0.)n=-n;vec2 d2=L-Q;float ds=length(d2);vec3 l=normalize(vec3(d2.x,-d2.y,-ds*.22+40.*dia));"+
"float la=max(dot(n,l),0.),fr=max(n.z,0.),ar=n.y*.5+.5;vec3 am=mix(c1,c2,.45)*(.34+.42*ar)+vec3(.05,.05,.09);"+
"vec3 lu=am+cs*(.95*la+.16*fr)+vec3(.6,.64,.7)*dia*(.14+.28*ar);float ce=exp(-ds/(S*3.2+90.));vec3 c=C*lu;"+
"if(K>.5&&K<1.5){c=C*(am*mix(1.15,.8,dia)+cs*mix(.3+.5*la+.6*ce,.2+.34*la,dia)+vec3(.62,.68,.74)*dia*(.3+.3*fr));}"+
"if(K>1.5&&K<2.5){float e=max(noche,.0);c=mix(c*.8,C*1.25,clamp(e*1.6+.25*(1.-dia),0.,1.));}"+
"c+=cs*pow(1.-fr,3.)*la*.5;c=mix(c,mix(c2,cs,.12),bruma);float a=al;if(rf>.5){float h=Y;a*=.5*(1.-smoothstep(0.,.95,h))*(.62+.38*sin(Q.y*1.15-T*3.+sin(Q.x*.12+T)*1.4));c=mix(c,c2*.7,.25);}"+
"gl_FragColor=vec4(c*a,a);}";
var VP="attribute vec4 a;attribute vec4 b;attribute float w;uniform vec2 V,O;uniform float S,T,ph,vi,esp,th,on;varying vec2 N,Q;varying float t,k,F;"+
"void main(){vec2 p=a.xy;float f=a.z;float r=.55+.45*sin(T*.37+ph)*sin(T*.23+ph*1.7);float an=(f*f*(.075*sin(T*1.35+a.w+ph)+.038*sin(T*2.9+a.w*2.3)+.05*r)+f*.018*sin(T*.8+ph))*vi*on;"+
"float c=cos(an),s=sin(an);vec2 n=b.xy;if(b.w>.5&&b.w<1.5){p=mat2(c,s,-s,c)*p;n=mat2(c,s,-s,c)*n;p+=n*sin(T*5.2+a.w*7.)*.0045*f*vi*on;}"+
"p.x+=w*th*(.012*sin(T*.7+ph)+.016*r)*vi*on;p.x*=esp;n.x*=esp;vec2 q=O+p*S;N=n;Q=q;t=b.z;k=b.w;F=f;gl_Position=vec4(q.x/V.x*2.-1.,1.-q.y/V.y*2.,-.9,1.);}";
var FP="precision highp float;varying vec2 N,Q;varying float t,k,F;uniform vec2 L;uniform vec3 c0,c1,c2,cs;uniform float dia,bruma,al,R;"+
"void main(){vec2 d=L-Q;float ds=length(d);vec2 n=normalize(N+vec2(1e-4));float la=max(dot(n,d/max(ds,1.)),0.),ce=exp(-ds/R);"+
"vec3 som=mix(c0,c1,.3)*.2+vec3(.018,.01,.035);vec3 hoja=mix(vec3(.055,.2,.16),vec3(.3,.56,.27),t*(.45+.55*la)),tro=mix(vec3(.3,.22,.17),vec3(.66,.5,.37),t+.4*la);"+
"vec3 cd=k<.5?tro:k<1.5?hoja:vec3(.42,.27,.16);vec3 c=mix(som*(.75+.7*t),cd*(.72+.4*cs),dia*.88);"+
"c+=mix(cs,c2,.35)*(pow(la,2.)*(.05+1.15*ce)*(1.-.72*dia)+(ce*ce*.3+ce*.05)*step(.5,k)*(1.-dia*.7));c=mix(c,mix(c1,c2,.55),clamp(bruma+(1.-t)*.1*step(.5,k),0.,1.));gl_FragColor=vec4(c*al,al);}";
/* espuma, haz del faro y destellos: triángulos con color y opacidad por vértice */
var VL="attribute vec2 a;attribute vec4 c;uniform vec2 V;varying vec4 C;void main(){C=c;gl_Position=vec4(a.x/V.x*2.-1.,1.-a.y/V.y*2.,-.95,1.);}", FL="precision mediump float;varying vec4 C;void main(){gl_FragColor=vec4(C.rgb*C.a,C.a*.0);}";
var FE="precision mediump float;varying vec4 C;void main(){gl_FragColor=vec4(C.rgb*C.a,C.a);}";

function prog(vs,fs,at){ var p=g.createProgram(); [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]].forEach(function(q){ var s=g.createShader(q[0]); g.shaderSource(s,q[1]); g.compileShader(s); if(!g.getShaderParameter(s,g.COMPILE_STATUS)&&!g.isContextLost()) console.warn("cielo mar",g.getShaderInfoLog(s)); g.attachShader(p,s); });
  at.forEach(function(n,i){ g.bindAttribLocation(p,i,n); }); g.linkProgram(p); if(!g.getProgramParameter(p,g.LINK_STATUS)) throw 0; var u={}, n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS); for(var i=0;i<n;i++){ var x=g.getActiveUniform(p,i).name; u[x]=g.getUniformLocation(p,x); } return {p:p,u:u}; }
function buf(d,por){ var b=g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER,b); g.bufferData(g.ARRAY_BUFFER,d,g.STATIC_DRAW); return {b:b,n:d.length/por}; }
function ata(l,por){ var o=0; for(var i=0;i<4;i++) g.disableVertexAttribArray(i); l.forEach(function(n,i){ g.enableVertexAttribArray(i); g.vertexAttribPointer(i,n,g.FLOAT,false,por*4,o*4); o+=n; }); }

var DAT=null, PL,PE;
function inicia(canvas){
  cv=canvas; g=null; try{ g=cv.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:true,depth:true,powerPreference:"high-performance"}); }catch(e){} if(!g) return false;
  try{
    PM=prog(VM,FM,["a","n","c","k"]); PV=prog(VP,FP,["a","b","w"]); PL=prog(VL,FL,["a","c"]); PE=prog(VL,FE,["a","c"]);
    if(!DAT){ var I=isla(); DAT={barco:velero(),isla:I,faro:I.faro,
      alta:palmera({s:11,n:17,th:2.7,bx:-.95,cx:-.05}), baja:palmera({s:29,n:15,th:1.75,bx:-.5,cx:.1}), cuelga:palmera({s:53,n:13,a0:70,a1:215}), chica:palmera({s:5,n:11,th:1.5,bx:.25,cx:.02}), alt:I.alt}; }
    B={barco:buf(DAT.barco,10),isla:buf(DAT.isla,10),alta:buf(DAT.alta,9),baja:buf(DAT.baja,9),cuelga:buf(DAT.cuelga,9),chica:buf(DAT.chica,9),libre:g.createBuffer()};
  }catch(e){ g=null; return false; }
  g.enable(g.BLEND); g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA); g.depthFunc(g.LEQUAL); return true;
}
function mide(w,h,dpr,mas){ W=w; H=h; D=Math.min(2,dpr||1); var t=Math.sqrt(4.6e6*(mas||1)/(w*h*D*D)); if(t<1) D*=t; cv.width=Math.round(w*D); cv.height=Math.round(h*D); if(g) g.viewport(0,0,cv.width,cv.height); }
function luz(u,e){ g.uniform2f(u.V,W,H); if(u.L) g.uniform2f(u.L,e.sx,e.sy); if(u.T) g.uniform1f(u.T,e.T%3600); ["c0","c1","c2","cs"].forEach(function(k,i){ if(u[k]) g.uniform3fv(u[k],e.pal[i]); }); if(u.dia) g.uniform1f(u.dia,e.dia); if(u.on) g.uniform1f(u.on,e.quieto?0:1); if(u.noche) g.uniform1f(u.noche,e.noche); }
function palma(b,x,y,s,ph,o,e){ o=o||{}; var u=PV.u; g.bindBuffer(g.ARRAY_BUFFER,B[b].b); ata([4,4,1],9); g.uniform2f(u.O,x,y); g.uniform1f(u.S,s); g.uniform1f(u.ph,ph); g.uniform1f(u.vi,(o.v||1)*(1+e.tor*2.6)); g.uniform1f(u.esp,o.m||1); g.uniform1f(u.th,2.2); g.uniform1f(u.bruma,o.b||0); g.uniform1f(u.al,o.a===undefined?1:o.a); g.uniform1f(u.R,Math.max(150,W*.2)); g.drawArrays(g.TRIANGLES,0,B[b].n); }
function malla(b,x,y,s,o,e){ var u=PM.u; g.bindBuffer(g.ARRAY_BUFFER,B[b].b); ata([3,3,3,1],10); g.uniform2f(u.O,x,y); g.uniform1f(u.S,s); g.uniform1f(u.ya,o.ya||0); g.uniform1f(u.ro,o.ro||0); g.uniform1f(u.ca,o.ca||0); g.uniform1f(u.bruma,o.b||0); g.uniform1f(u.al,1);
  g.uniform1f(u.rf,1); g.disable(g.DEPTH_TEST); g.drawArrays(g.TRIANGLES,0,B[b].n); g.uniform1f(u.rf,0); g.enable(g.DEPTH_TEST); g.clear(g.DEPTH_BUFFER_BIT); g.drawArrays(g.TRIANGLES,0,B[b].n); g.disable(g.DEPTH_TEST); }
function libre(v,suma){ if(!v.length) return; var p=suma?PL:PE; g.useProgram(p.p); g.uniform2f(p.u.V,W,H); g.bindBuffer(g.ARRAY_BUFFER,B.libre); g.bufferData(g.ARRAY_BUFFER,new Float32Array(v),g.DYNAMIC_DRAW); ata([2,4],6); g.drawArrays(g.TRIANGLES,0,v.length/6); }
function disco(v,x,y,r,c,a){ for(var i=0;i<14;i++){ var p=i/14*6.283,q=(i+1)/14*6.283; v.push(x,y,c[0],c[1],c[2],a, x+Math.cos(p)*r,y+Math.sin(p)*r,c[0],c[1],c[2],0, x+Math.cos(q)*r,y+Math.sin(q)*r,c[0],c[1],c[2],0); } }

/* e: T segundos · hz altura del mar · sx,sy sol · pal [c0,c1,c2,cs] · dia, noche 0..1 · tor tormenta · pan corrimiento ·
   barco {x,y,s,ya,ro,ca,vel} · isla {x,y,s} · palmas [{b,x,y,s,ph,m,b,a}] */
function dibuja(e){
  if(!g) return; g.clearColor(0,0,0,0); g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  var i=e.isla, b=e.barco, sum=[], esp=[];
  if(i){ g.useProgram(PM.p); luz(PM.u,e); g.uniform1f(PM.u.al,1); malla("isla",i.x,i.y,i.s,{b:.2+.12*e.tor},e);
    g.useProgram(PV.p); luz(PV.u,e); [[-.5,.05,.25,1],[.05,.16,.21,-1],[.27,.13,.27,1]].forEach(function(p,k){ var s=i.s*p[2]*.72, y=i.y-(DAT.alt(p[0],p[1])*.985-p[1]*.15)*i.s; palma("chica",i.x+p[0]*i.s-.25*s*p[3],y-1.5*s,s,k*2.1+4,{b:.24,m:p[3],v:.9},e); });
    if(e.noche>.05){ var fx=i.x+DAT.faro[0]*i.s, fy=i.y-DAT.faro[1]*.985*i.s, gi=Math.cos(e.T*.55), an=(Math.abs(gi)*.92+.08)*i.s*3.4*(gi<0?-1:1), fu=e.noche*(.16+.14*(1-Math.abs(gi))), cl=[1,.88,.62];
      sum.push(fx,fy,cl[0],cl[1],cl[2],fu*1.7, fx+an,fy-i.s*.17,cl[0],cl[1],cl[2],0, fx+an,fy+i.s*.13,cl[0],cl[1],cl[2],0); disco(sum,fx,fy,i.s*(.1+.14*(1-Math.abs(gi))),cl,e.noche*.95); } }
  if(b){ /* estela */ var f=Math.min(1,Math.abs(b.vel)), dir=b.vel>=0?-1:1, n; for(n=0;n<6;n++){ var ex=b.x+dir*b.s*(.32+n*.2), ey=b.y+b.s*(.035+n*.018), la=b.s*(.16+.05*n)*(.6+f), al=(.32-.045*n)*(.28+.72*f)*(.7+.3*Math.sin(e.T*2.4+n*1.9)), co=[e.pal[3][0]*.5+.5,e.pal[3][1]*.5+.5,e.pal[3][2]*.5+.5];
      esp.push(ex-la,ey,co[0],co[1],co[2],0, ex,ey-1.1,co[0],co[1],co[2],al, ex,ey+1.1,co[0],co[1],co[2],al*.4, ex+la,ey,co[0],co[1],co[2],0, ex,ey-1.1,co[0],co[1],co[2],al, ex,ey+1.1,co[0],co[1],co[2],al*.4); }
    g.useProgram(PM.p); luz(PM.u,e); malla("barco",b.x,b.y,b.s,{ya:b.ya,ro:b.ro,ca:b.ca},e); libre(esp,false);
    if(e.noche>.1) disco(sum,b.x,b.y-b.s*.17,b.s*.3,[1,.75,.4],e.noche*.34); }
  libre(sum,true);
  g.useProgram(PV.p); luz(PV.u,e); (e.palmas||[]).forEach(function(p){ palma(p.k,p.x,p.y,p.s,p.ph,p,e); });
}
return {inicia:inicia,mide:mide,dibuja:dibuja,listo:function(){ return !!g; },pierde:function(){ g=null; }};
})();
