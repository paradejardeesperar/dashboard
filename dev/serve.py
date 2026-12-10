#!/usr/bin/env python3
"""Servidor local para trabajar el dashboard fuera de Claude.

Sirve index.html inyectando un reemplazo de window.claude.use("db"), el puente
que dentro del artifact entrega la base de datos. Los datos salen de
dev/data.json, que es una fixture: los precios y el historial son reales del
cierre que se ve en el archivo, pero las posiciones, la watchlist y las cuentas son inventadas.

    python3 dev/serve.py        # http://localhost:8787
    python3 dev/serve.py 9000   # otro puerto

Lo que escribas en la app (agregar posicion, borrar cuenta) vive solo en la
memoria de la pestana: al recargar vuelve la fixture. Para tocar los datos de
verdad hay que escribir en la base del artifact, no aqui.
"""
import http.server, json, pathlib, socketserver, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8787

SHIM = """
<script>
(function(){
  var DATA = __DATA__;
  function rows(col){
    return Object.keys(DATA[col]||{}).map(function(id){
      var o = JSON.parse(JSON.stringify(DATA[col][id])); o.id = id; return o;
    });
  }
  function collection(path){
    var subs = [];
    function emit(){ subs.forEach(function(fn){ try{ fn(rows(path)); }catch(e){ console.error(e); } }); }
    return {
      get: function(){ return Promise.resolve(rows(path)); },
      onSnapshot: function(fn){ subs.push(fn); setTimeout(function(){ fn(rows(path)); }, 60); return function(){}; },
      doc: function(id){
        return {
          set: function(v){ (DATA[path]=DATA[path]||{})[id]=v; emit(); return Promise.resolve(); },
          update: function(v){ var c=(DATA[path]=DATA[path]||{})[id]||{}; for(var k in v) c[k]=v[k];
                               DATA[path][id]=c; emit(); return Promise.resolve(); },
          delete: function(){ if(DATA[path]) delete DATA[path][id]; emit(); return Promise.resolve(); },
          get: function(){ return Promise.resolve((DATA[path]||{})[id]||null); }
        };
      }
    };
  }
  function doc(path){
    var p = path.split("/"), col = p[0], id = p.slice(1).join("/");
    var v = function(){ return (DATA[col]||{})[id] || null; };
    return {
      get: function(){ return Promise.resolve(v()); },
      onSnapshot: function(fn){ setTimeout(function(){ fn(v()); }, 60); return function(){}; },
      set: function(x){ (DATA[col]=DATA[col]||{})[id]=x; return Promise.resolve(); }
    };
  }
  window.claude = window.claude || {};
  window.claude.use = function(what){
    if(what === "db") return Promise.resolve({ collection: collection, doc: doc });
    if(what === "user") return Promise.resolve({ id: function(){ return Promise.resolve("local-dev"); } });
    return Promise.resolve(null);
  };
  console.log("[dev] base de datos simulada en memoria, desde dev/data.json");
})();
</script>
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/index.html"):
            html = (ROOT / "index.html").read_text(encoding="utf-8")
            data = (ROOT / "dev" / "data.json").read_text(encoding="utf-8")
            shim = SHIM.replace("__DATA__", data)
            # antes de cualquier script de la pagina
            html = html.replace("</head>", shim + "</head>", 1)
            body = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, *a):
        pass


with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as s:
    print("Dashboard en http://localhost:%d  (Ctrl+C para parar)" % PORT)
    s.serve_forever()
