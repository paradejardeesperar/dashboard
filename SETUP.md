# Dashboard como web app

App estática (sin build) publicada en GitHub Pages, con los datos en Supabase.

## Archivos

- `index.html` — el dashboard. Lee los datos por `window.claude.use("db")`, igual que cuando era artifact.
- `db.js` — implementa esa interfaz sobre Supabase: login con código por email, copia local para abrir sin conexión, cambios en vivo.
- `config.js` — URL y llave pública del proyecto de Supabase.
- `sw.js`, `manifest.webmanifest`, `icons/` — lo que la hace instalable en el iPhone.
- `supabase/schema.sql` — la tabla `docs` y su regla de seguridad (cada fila solo la ve su dueño).
- `dev/serve.py` + `dev/data.json` — servidor local con datos FICTICIOS (`python3 dev/serve.py`).

## Configurar Supabase (una vez)

1. Crea un proyecto en supabase.com (región São Paulo).
2. SQL Editor → pega `supabase/schema.sql` → Run.
3. Authentication → Users → Add user → tu email, con "Auto Confirm User".
4. Authentication → Sign In / Providers → Email → apaga "Allow new users to sign up".
5. Authentication → Emails → plantilla "Magic Link": reemplaza el cuerpo por
   `<p>Tu código para entrar al Dashboard: <b>{{ .Token }}</b></p>`
   (sin esto llega un link en vez del código, y el link no abre dentro de la app instalada).
6. Project Settings → API: copia la Project URL y la llave publishable/anon a `config.js`.

La llave secreta (`sb_secret_...` / service_role) NUNCA va en este repo: solo la usa la
tarea programada que refresca precios, guardada como secreto de su entorno.

## Instalar en el iPhone

Abre la URL de GitHub Pages en Safari → Compartir → Agregar a pantalla de inicio.
