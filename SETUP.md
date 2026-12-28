# Dashboard como web app

App estática (sin build) publicada en GitHub Pages, con los datos en Supabase.

## Archivos

- `index.html` — el dashboard. Lee los datos por `window.claude.use("db")`, igual que cuando era artifact.
- `db.js` — implementa esa interfaz sobre Supabase: login con email y contraseña, copia local para abrir sin conexión, cambios en vivo.
- `vivo/vivo.js` y `vivo/vivo.css` — la capa viva: cielo, barra de agua, fichas de empresa, Tu día, ¿Y si cae?, Tu meta, Mareas, buscador y ocultar montos. Lee los datos por `window.LAB` (definido en `index.html`) y lo único que escribe es la meta (`settings/meta`). Si no carga, la app funciona con su diseño base.
- `vivo/mar.js` — palmeras, velero e isla: mallas dibujadas por la tarjeta gráfica con la luz del cielo.
- `settings/gastos` (en la base) — el tope mensual de Gastos (`tope`) y si cuenta lo transferido a personas (`personas`).
- `vivo/util.js` — estado de la bolsa, lo que viene, última visita, tirar para actualizar, atajos y planillas. Solo lee.
- `vivo/analisis.js` — tú contra el S&P 500, diversificación real y rayos X de los ETF, con los precios que ya están en la base.
- `vivo/compras.js` — tu próxima compra, dentro de la guía (`settings/compras`): monto, reparto, fechas e historial. Arma el pedido para Claude; no envía órdenes.
- `vivo/seguir.js` — editor de la watchlist (`watchlist/<TICKER>`): agregar y sacar tickers. La lista la maneja solo el usuario desde la app; ninguna tarea la escribe.
- `vivo/radar.js` — radar de la watchlist: un barrido pasa a la siguiente cada 2 segundos. Solo corre mientras se ve.
- `vivo/plata.js` — «Tu plata»: disponible (cuenta vista), ahorro e invertido en capas, y la foto diaria del total en la colección `historia` (la app la guarda al abrirse; `scripts/precios.py`, después del cierre).
- `vivo/avisos.js` — sección Avisos de Ajustes: enciende y apaga los avisos de cada equipo y elige cuáles llegan.
- `vivo/musica.js` — música de fondo que el usuario elige de su teléfono. El archivo queda en IndexedDB de ese dispositivo y no se sube.
- `vivo/suscr.js` — suscripciones: cuáles se mantienen y cuáles no se renuevan. Se detectan por la categoría; la decisión vive en `settings/suscripciones`. Marcarlas no cancela nada en la empresa.
- `vivo/agenda.js` — la agenda de Inicio: junta por día las compras del plan, la revisión de la guía, las suscripciones y el calendario del reporte. Solo lee.
- `vivo/bolsa.json` — nombres y tickers de EE. UU. para el buscador. Lo actualiza cada domingo `.github/workflows/bolsa.yml`; a mano, `python3 -I scripts/bolsa.py`.
- `config.js` — URL y llave pública del proyecto de Supabase.
- `sw.js`, `manifest.webmanifest`, `icons/` — lo que la hace instalable en el iPhone.
- `supabase/schema.sql` — la tabla `docs` y su regla de seguridad (cada fila solo la ve su dueño).
- `supabase/functions/mesa-chat/index.ts` — el analista (chat con Gemini). Corre en Supabase, no en el navegador.
- `supabase/functions/mesa-precios/index.ts` — precios al día mientras la app está abierta: con la bolsa de EE. UU. abierta, la app la llama si los precios tienen más de 10 minutos. Se despliega igual que `mesa-chat` (nombre `mesa-precios`, "Verify JWT" apagado). No necesita secretos; solo escribe la colección `quotes`. Con `GET ?ver=TSLA` devuelve precio e historia de cualquier ticker sin guardar nada (lo usa el buscador). GitHub Actions sigue actualizando sectores, dólar y UF, pero sus corridas programadas se atrasan o se saltan.
- `dev/serve.py` + `dev/data.json` — servidor local con datos FICTICIOS (`python3 dev/serve.py`).
- `bg-*.jpg` — el fondo ya horneado (foto + degradado + film de color). Se regenera con
  `node dev/bake.js` a partir de `dev/bg-photo.jpg`. No vuelvas a mezclar capas en vivo con
  `mix-blend-mode` ni a poner `backdrop-filter` en las tarjetas: eso dejaba la página a ~20 fps en PC.

## Configurar Supabase (una vez)

1. Crea un proyecto en supabase.com (región São Paulo).
2. SQL Editor → pega `supabase/schema.sql` → Run.
3. Authentication → Users → Add user → Create new user: tu email y una contraseña,
   con "Auto Confirm User" marcado.
4. Authentication → Sign In / Providers → Email → apaga "Allow new users to sign up".
5. Para cambiar la contraseña más adelante: borra y vuelve a crear el usuario NO sirve
   (borra tus datos). Usa Authentication → Users → tu usuario → "Send password recovery",
   o pídeselo a Claude con la llave secreta.
6. Project Settings → API: copia la Project URL y la llave publishable/anon a `config.js`.

La llave secreta (`sb_secret_...` / service_role) NUNCA va en este repo: solo la usa la
tarea programada que refresca precios, guardada como secreto de su entorno.

## Instalar en el iPhone

Abre la URL de GitHub Pages en Safari → Compartir → Agregar a pantalla de inicio.

## Ticker destacado del día

- `pick/score.py` (solo biblioteca estándar de Python) escanea ~1.000 acciones de EE.UU. (S&P 500, Nasdaq 100 y mid caps) con datos de stockanalysis.com y entrega los mejores candidatos por **precio** (fuerza relativa, tendencia, acumulación, sin estar estiradas), **empresa** (crecimiento, calidad, valoración, riesgo) y **encaje** (correlación con la cartera). No usa precios objetivo ni consenso de analistas.
- La tarea programada de la mañana (todos los días) lo corre con `--previous` = todos los destacados anteriores: un ticker nunca se repite como principal. Si uno anterior sigue entre los 3 mejores, sale en `stillStrong` y la tarea puede mostrarlo como `secondOption`. Luego revisa noticias de los mejores, elige uno y lo escribe en la colección `picks` con id = fecha (`AAAA-MM-DD`).
- La app lo muestra arriba en Mercado y compara cada pick anterior contra VOO desde el día en que se eligió. Para eso la tarea cotiza también los tickers de los picks de los últimos 120 días.
- Probar a mano: `python3 pick/score.py --holdings holdings.json --out candidatos.json` (holdings.json = la respuesta de Supabase para `col=holdings`).

## Guía del portafolio

- `pick/guide.py` (usa `score.py`) junta todas las cuentas en una sola cartera (el mismo ticker en dos cuentas se suma) y calcula pesos, riesgo (volatilidad, beta, caída máxima), concentración, solapamiento con los ETF y niveles mecánicos por posición: **salir bajo** (soporte por volatilidad, mínimo de 3 meses y media de 200 días) y **recortar sobre** (precio en que la posición supera el tope por acción según el perfil de riesgo).
- La tarea programada de la mañana la reescribe una vez por semana (o antes si cambias tu perfil de inversionista o la sincronización de Racional trae posiciones nuevas o cerradas): corre `guide.py`, revisa noticias de cada posición y escribe `guides/<AAAA-MM-DD>` con rol, acción, peso objetivo, horizonte y niveles por ticker, cantidad de posiciones objetivo, reparto del aporte mensual, lo que falta y los riesgos. No usa ratings ni precios objetivo de terceros.
- La app la muestra al final de Dinero. En Ajustes → *Perfil de inversionista* (uno solo, `settings/investor`) dejas el riesgo, horizonte, aporte mensual en CLP y objetivo; la guía siguiente lo usa (sin perfil supone moderado, más de 10 años).
- Probar a mano: `python3 pick/guide.py --holdings holdings.json --settings settings.json --out guia.json`.
- Los niveles son puntos de partida para revisar, no órdenes. La app no compra ni vende nada.

## Precios cada 15 minutos (GitHub Actions)

`scripts/precios.py` lo corre `.github/workflows/precios.yml` cada 15 minutos de lunes a viernes entre 13:00 y 21:59 UTC, que cubre la bolsa de EE. UU. abierta. No usa Claude. Lee de Supabase los tickers de holdings, watchlist y los picks de los últimos 120 días, saca el precio de stockanalysis.com y escribe solo en `quotes`, `market/fx` y `market/uf`. La tarea programada de Claude sigue dos veces al día con el reporte, el destacado, el Congreso, el historial y la guía.

Para activarlo, en GitHub ve a Settings → Secrets and variables → Actions → New repository secret y crea:

- `SUPABASE_URL`: `https://smcacexkrhadtdcaulif.supabase.co`
- `SUPABASE_SECRET_KEY`: la llave secreta de Supabase (Project Settings → API Keys → Secret keys). Nunca la pegues en el código ni en el chat.
- `MESA_OWNER`: tu id de usuario (Supabase → Authentication → Users).

Para probarlo: pestaña Actions → Precios → Run workflow. GitHub pausa los cron de un repo público tras 60 días sin commits; si pasa, se reactiva con el botón "Enable workflow".

## Gastos desde Gmail

La sección Gastos se llena sola con los avisos de compra y transferencia que el banco manda por correo (Banco de Chile y Copec Pay). Nada se conecta al banco ni usa sus claves: un script de Google en tu Gmail manda esos avisos a la función `mesa-gastos`, que saca monto, comercio, fecha y últimos 4 dígitos y los guarda en la colección `gastos`. La publicidad se descarta. Si rediriges los avisos desde otra casilla y Gmail los manda a spam, el script los rescata, pero solo los que traen la firma del banco verificada. Lo que se manda a una corredora (trii, Racional, Fintual) o a una cuenta propia queda como traspaso: baja el saldo del banco, pero no suma en gastos. Los avisos de Copec Pay (carga bip!, compras, traspasos) posteriores al saldo anotado también mueven la cuenta cuyo nombre contiene "copec"; `balanceAt` guarda la hora en que se anotó ese saldo. Si un aviso no se entiende, aparece como "Sin leer bien" para ajustar las reglas.

1. **Función en Supabase.** Despliega `supabase/functions/mesa-gastos` igual que `mesa-chat` (Edge Functions → Deploy new function, pega `index.ts`). Supabase la dejó con el nombre `mesa_gastos` (guion bajo), que es el que usa el script y apaga "Verify JWT".
2. **Script de Google.** En script.google.com crea un proyecto nuevo, pega `scripts/gastos-gmail.gs` y ejecuta `generarLlave`. En el registro aparece una llave larga.
3. **Secretos de la función** (Edge Functions → Secrets): `GASTOS_TOKEN` = esa llave, y `MESA_OWNER` = tu id de usuario (ya lo tienes para el chat).
4. De vuelta en el script, ejecuta `instalar` y acepta los permisos. Queda revisando cada 10 minutos. Para traer los últimos 90 días, ejecuta `cargarHistorial`.

La categoría se adivina por el comercio y se puede cambiar tocándola en la app; lo que corrijas no se vuelve a pisar. La app aprende de esas correcciones: las aplica a los demás cobros del mismo comercio (`gxAprende` en `index.html`), y en las suscripciones solo si el monto es parecido. El chat de la app recibe el resumen de los últimos 3 meses y los últimos movimientos, así que le puedes preguntar por tus gastos.

## Movimiento (GSAP y Lenis)

- `vendor/gsap.min.js` (GSAP 3.15, licencia estándar gratuita de GreenSock) y `vendor/lenis.min.js` (Lenis 1.3, MIT), copiados tal cual desde npm. `motion.js` es el único que los usa.
- Si no cargan, o el teléfono tiene activado *Reducir movimiento*, `MOTION.on` queda en false y la app se ve igual que sin ellos.
- Qué anima: el total que cuenta hacia arriba al abrir, la entrada en cascada al cambiar de pestaña, la barra de distribución al abrir un segmento, la línea de los gráficos al cambiar de ticker o tramo, y los desplegables de la guía. Las actualizaciones en vivo de Supabase no se animan.
- Solo en computador: scroll suave con la rueda (Lenis) y una luz que sigue al cursor sobre las tarjetas. En el iPhone el scroll sigue siendo el nativo.

## Analista (chat)

El botón redondo a la derecha de la barra de abajo abre un chat con Gemini (API de Google, plan
gratis). La función elige sola el modelo Flash estable más nuevo; para fijar otro, agrega el
secreto `GEMINI_MODEL`. La primera pregunta de cada conversación lleva un resumen de lo que muestra
la app (posiciones con peso y ganancia, cuentas en pesos, seguimiento, destacado, reporte,
titulares). Gemini además puede leer los números de cualquier ticker de EE.UU. en stockanalysis.com
y buscar en Google. Tiene prohibido usar ratings, precios objetivo o recomendaciones de medios como
argumento, y no da órdenes.

La conversación se guarda solo en el teléfono, en el formato que devuelve la API (incluidas las
firmas de razonamiento de Gemini, que hay que devolverle tal cual). "Nueva" la borra.

Instalarlo (una vez):

1. Llave: aistudio.google.com → Get API key → Create API key. Sin tarjeta = plan gratis.
2. Supabase → Edge Functions → Deploy a new function → Via Editor. Nombre: `mesa-chat`.
   Pega el contenido de `supabase/functions/mesa-chat/index.ts` y Deploy.
3. En la función → Details → apaga "Verify JWT with legacy secret" (la función verifica la
   sesión por su cuenta) y guarda.
4. Edge Functions → Secrets → agrega `GEMINI_API_KEY` con la llave, y `MESA_OWNER` con tu id
   de usuario (Authentication → Users → tu usuario → UID) para que nadie más pueda usarla.

Plan gratis: tiene un tope de consultas por minuto y por día (cada pregunta usa entre 1 y 4
llamadas). Si se acaba, el chat lo dice y vuelve a funcionar más tarde. Google puede usar lo que
se manda en el plan gratis para mejorar sus productos, y eso incluye el resumen de la cartera.


## trii (lectura y compras con confirmación)

La app no guarda accesos de trii ni envía órdenes. Todo pasa por el conector oficial de trii en Claude (`https://mcp.trii.ws/mcp`):

- **Lectura:** una tarea de Claude con el conector en modo lectura escribe en la base lo que hay en trii. Solo puede tocar
  posiciones con `account: "trii"` (id `trii_<TICKER>`) y la cuenta `accounts/trii_usd` (`unit: "usd"`, `balanceUsd`, `restClp`,
  `source: "trii"`, `asof`). Nunca usa herramientas de órdenes.
- **Órdenes:** Plan, Compras y la ficha de cada acción escriben el pedido y lo abren en Claude. Ahí se simula y cada orden
  la confirma la persona. El conector no deposita ni cambia moneda: eso se hace en la app de trii.
- En Claude, deja las herramientas de órdenes en «Pedir aprobación»: así una tarea programada no puede comprar aunque quisiera.

## Avisos en el teléfono

Avisan del día de compra, del precio de salida de la guía, de gastos fuera de lo normal, de suscripciones, de una noticia que mueva la cartera y, si quieres, del cierre del día. Máximo cinco al día, nada entre las 22:30 y las 8:00, y no se repiten. **Dos pasos a mano, una sola vez:**

1. En Supabase → Edge Functions → Deploy new function, ponle `mesa-avisos` (el panel la puede dejar como `mesa_avisos`: sirven los dos), pega `supabase/functions/mesa-avisos/index.ts`, despliega y apaga **Verify JWT**. No hay secretos nuevos: usa `MESA_OWNER`, que ya existe, y calcula la clave de los avisos a partir de la service role key.
2. En Supabase → SQL Editor, pega `supabase/reloj.sql` y toca Run. Es el reloj: la base llama a la función cada 10 minutos. Si no está, los avisos no llegan solos.

Después, en cada equipo: Ajustes → Avisos → Activar. En iPhone hace falta iOS 16.4 o más nuevo y abrir la app desde la pantalla de inicio.

Quién hace qué:

- `supabase/reloj.sql` (pg_cron) llama a la función cada 10 minutos. `.github/workflows/avisos.yml` queda de respaldo, sin secretos ni datos. GitHub puede atrasarse unos minutos, y apaga las tareas programadas si el repositorio pasa 60 días sin cambios.
- `mesa-avisos` lee posiciones, precios, guía, plan de compras, gastos, suscripciones y el reporte. **Solo escribe en `quotes`** (precios, con la bolsa abierta y hasta el cierre) **y en `avisos`**: el documento `estado` (qué se envió, para no repetir) y borra equipos que ya no existen.
- La app escribe en `avisos` un documento por equipo (`d_…`) con la dirección que entrega el teléfono y tus preferencias.
- El contenido viaja cifrado de punta a punta (RFC 8291): Apple o Google lo entregan sin poder leerlo. La función solo acepta direcciones de Apple, Google, Mozilla y Microsoft.
- La función es pública, pero no recibe datos, no devuelve nada tuyo y no se puede usar para mandar avisos a gusto. El aviso de prueba exige tu sesión.
