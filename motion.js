/* Movimiento de Mesa: GSAP (animaciones) y Lenis (scroll suave en computador).
   Todo es opcional: si las librerías no cargan, si en Ajustes se apagan, o si el sistema pide reducir el
   movimiento y en Ajustes no se forzaron, MOTION.on queda en false y la app se ve igual que antes, sin animar nada.
   Regla: se anima lo que cambia por un gesto del usuario (abrir, cambiar de pestaña, elegir
   un tramo) o al abrir la app; nunca las actualizaciones en vivo que llegan de Supabase. */
(function(){
  var M = window.MOTION = { on:false, lenis:null };
  var g = window.gsap;
  var mq = function(q){ return !!(window.matchMedia && matchMedia(q).matches); };
  /* preferencia de la app (Ajustes → Animaciones): "1" siempre, "0" nunca, vacío = lo que diga el sistema */
  var pref = null; try{ pref = localStorage.getItem("mesa_motion"); }catch(e){}
  M.pref = pref;
  M.sysReduce = mq("(prefers-reduced-motion: reduce)");
  if(!g || pref === "0" || (pref !== "1" && M.sysReduce)) return;
  M.on = true;
  document.documentElement.classList.add("motion");
  g.defaults({ ease:"power3.out", duration:0.5 });

  /* 1. contador: el número viaja desde el valor anterior hasta el nuevo */
  var cnt = {};
  M.count = function(key, node, to, fmt, opt){
    opt = opt || {};
    var c = cnt[key] || (cnt[key] = { v:0, tw:null });
    if(c.tw) c.tw.kill();
    if(!isFinite(to) || c.v === to){ c.v = to; return; }
    var o = { v:isFinite(opt.from) ? opt.from : (isFinite(c.v) ? c.v : 0) };
    c.v = to;
    var sp = opt.blur && node.span, dur = opt.duration || 1.1, ease = g.parseEase(opt.ease || "expo.out"), last = o.v;
    if(sp){
      /* el ancho queda fijo en el del número final: crece hacia la izquierda sin mover nada a su alrededor */
      node.nodeValue = fmt(to);
      sp.style.display = "inline-block"; sp.style.textAlign = "right";
      sp.style.minWidth = sp.getBoundingClientRect().width + "px";
      sp.style.willChange = "filter";
    }
    node.nodeValue = fmt(o.v);
    var from = o.v, p = { t:0 };
    c.tw = g.to(p, { t:1, duration:dur, delay:opt.delay || 0, ease:"none",
      onUpdate:function(){
        var k = ease(p.t), v = from + (to - from) * k;
        node.nodeValue = fmt(v);
        if(sp){ /* desenfoque de movimiento: fuerte mientras corre, se aclara al frenar */
          var dk = ease(Math.min(1, p.t + 0.01)) - k, b = Math.min(opt.blur, dk * 100 * opt.blur / 4);
          sp.style.filter = b > 0.15 ? "blur(" + b.toFixed(2) + "px)" : "";
        }
        last = v;
      },
      onComplete:function(){ node.nodeValue = fmt(to); c.tw = null;
        if(sp){ sp.style.filter = ""; sp.style.willChange = ""; sp.style.minWidth = ""; sp.style.display = ""; sp.style.textAlign = ""; } } });
  };

  /* 2. entrada de una pestaña: sus bloques suben y aparecen en cascada */
  M.enter = function(view, dir){
    if(!view) return;
    var kids = [].filter.call(view.children, function(n){ return n.tagName !== "STYLE" && !n.hidden; }).slice(0, 7);
    if(!kids.length) return;
    g.killTweensOf(kids);
    g.fromTo(kids, { autoAlpha:0, y:16, x:(dir || 0) * 12 },
      { autoAlpha:1, y:0, x:0, duration:0.55, stagger:0.05, clearProps:"opacity,visibility,transform" });
    [].forEach.call(view.querySelectorAll(".drawme"), drawLine);
  };

  /* 3. segmentos de la barra de distribución: del ancho y posición anteriores al nuevo.
        La app reconstruye la barra en cada clic, por eso las transiciones CSS nunca se veían. */
  var segPrev = null;
  M.segSnap = function(bars){
    segPrev = {};
    [].forEach.call(bars.querySelectorAll("[data-mid]"), function(s){
      segPrev[s.getAttribute("data-mid")] = { left:s.style.left, width:s.style.width};
    });
  };
  M.segPlay = function(bars){
    var prev = segPrev; segPrev = null;
    var segs = bars.querySelectorAll("[data-mid]");
    if(!prev){
      g.fromTo(segs, { scaleX:0, transformOrigin:"0% 50%" },
        { scaleX:1, duration:0.7, stagger:0.06, ease:"expo.out", clearProps:"transform" });
      return;
    }
    [].forEach.call(segs, function(s){
      var p = prev[s.getAttribute("data-mid")];
      /* left y width los pone la app en línea: el tween termina en ellos, así que no se limpian */
      /* GSAP termina en píxeles: al final se devuelven los valores de la app (calc con %), para que siga
         adaptándose al ancho de la pantalla */
      var L = s.style.left, W = s.style.width;
      if(p) g.from(s, { left:p.left, width:p.width, duration:0.45, ease:"power3.inOut",
        onComplete:function(){ s.style.left = L; s.style.width = W; } });
      else g.from(s, { autoAlpha:0, scaleX:0.6, transformOrigin:"0% 50%", duration:0.4, delay:0.12, clearProps:"opacity,visibility,transform" });
    });
    var lbl = document.querySelectorAll("#annot .lead, #annotTop .lead");
    if(lbl.length) g.from(lbl, { autoAlpha:0, y:-4, duration:0.35, stagger:0.025, delay:0.2, clearProps:"opacity,visibility,transform" });
  };

  /* 4. gráficos: la línea se dibuja de izquierda a derecha. Pasa cuando cambia el ticker o el
        tramo (key/id), y cada vez que se entra a la pestaña que la contiene (clase .drawme). */
  var drawn = {};
  function drawLine(line){
    g.fromTo(line, { clipPath:"inset(0 100% 0 0)" }, { clipPath:"inset(0 0% 0 0)", duration:0.9, ease:"power2.inOut", clearProps:"clipPath" });
    var after = line.__after;
    /* sin clearProps: varios traen su opacidad en línea (el abanico es .16) y el tween termina en ella */
    if(after && after.length) g.from(after, { opacity:0, duration:0.4, delay:0.75 });
  }
  M.draw = function(key, id, line, after){
    line.classList.add("drawme");
    line.__after = (after || []).filter(Boolean);
    if(drawn[key] === id) return;
    drawn[key] = id;
    if(!line.closest(".view[hidden]")) drawLine(line);
  };

  /* 5. desplegables de la guía: abren y cierran con altura, no de golpe */
  document.addEventListener("click", function(e){
    var su = e.target.closest && e.target.closest("details.gp > summary");
    if(!su) return;
    var d = su.parentNode;
    var body = [].filter.call(d.children, function(n){ return n !== su; });
    if(!body.length) return;
    e.preventDefault();
    if(d.__tw) d.__tw.kill();
    if(!d.open){
      d.open = true;
      d.__tw = g.fromTo(body, { height:0, autoAlpha:0, overflow:"hidden" },
        { height:"auto", autoAlpha:1, duration:0.35, ease:"power2.out", clearProps:"height,opacity,visibility,overflow" });
    } else {
      d.__tw = g.to(body, { height:0, autoAlpha:0, overflow:"hidden", duration:0.25, ease:"power2.in",
        onComplete:function(){ d.open = false; g.set(body, { clearProps:"height,opacity,visibility,overflow" }); } });
    }
  }, true);

  /* 6. solo en computador: luz que sigue al cursor sobre las tarjetas, y scroll suave con Lenis */
  if(mq("(hover: hover) and (pointer: fine)")){
    var last = null, raf = 0, ev = null;
    document.addEventListener("pointermove", function(e){
      if(window.LAB && LAB.vivo) return; /* la capa viva tiene su propia luz */
      ev = e;
      if(raf) return;
      raf = requestAnimationFrame(function(){
        raf = 0;
        var c = ev.target.closest && ev.target.closest(".card");
        if(last && last !== c) last.classList.remove("lit");
        last = c;
        if(!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty("--mx", (ev.clientX - r.left) + "px");
        c.style.setProperty("--my", (ev.clientY - r.top) + "px");
        c.classList.add("lit");
      });
    }, { passive:true });
    document.addEventListener("pointerleave", function(){ if(last){ last.classList.remove("lit"); last = null; } });

    /* con las pestañas en carrusel cada una tiene su propio scroll nativo: Lenis (scroll de la ventana) sobra */
    if(window.Lenis && !document.documentElement.classList.contains("pager")){
      M.lenis = new Lenis({ autoRaf:true, lerp:0.12, wheelMultiplier:1, smoothWheel:true, syncTouch:false });
      M.toTop = function(){ M.lenis.scrollTo(0, { immediate:true }); };
    }
  }
})();
