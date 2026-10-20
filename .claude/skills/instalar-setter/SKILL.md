---
name: instalar-setter
description: Instala el Setter IA completo (Supabase, GitHub, Vercel, n8n, ManyChat) en las cuentas de un cliente nuevo, pidiendo los datos de uno en uno y verificando cada paso. Usar cuando Oscar diga "instalamos a [cliente]", "/instalar-setter" o quiera montar el setter a un cliente.
---

# Instalar el Setter IA a un cliente

Trabajas DENTRO de las cuentas del cliente con las llaves (tokens/API keys) que él genera. Nunca uses las cuentas ni conexiones personales de Oscar para recursos del cliente (salvo GitHub si Oscar lo indica).

## Paso previo — tener la plantilla a mano
Todos los archivos que se usan (SQL, flujos de n8n, `.env.example`, `CHECKLIST.md`) están en el repositorio `aimblanquejpg/setter-plantilla`.
- Si la carpeta actual no es ese repositorio, clónalo (`git clone https://github.com/aimblanquejpg/setter-plantilla`) o pide a Oscar que abra una sesión de Claude Code con ese repositorio.
- Lee `INSTALLATION.md` y `CHECKLIST.md` antes de empezar.

## Reglas
- Oscar no es técnico: español, frases cortas, una petición cada vez, diciendo exactamente dónde hacer clic.
- Pide las claves **de una en una**. No las repitas en tus mensajes, no las escribas en archivos del repo, no las subas a GitHub. Guárdalas solo en variables de la sesión (`export X=...` en el mismo comando que las usa, o un archivo temporal fuera del repo que borras al final).
- No marques un paso como hecho sin comprobarlo (respuesta de la API, consulta SQL, URL que carga, ejecución en verde).
- Antes de nada, crea una lista de tareas con las fases de abajo y ve marcándolas.
- Si un comando falla, explica el error en una frase y propone la solución; no sigas como si nada.
- Al final, rellena con Oscar el SOP de Notion del cliente (datos sin claves) y recuérdale que el cliente revoque los tokens de instalación.

## Fase 0 — Datos (pregunta uno a uno)
1. Nombre del negocio (para el panel) e Instagram.
2. Zona horaria (por defecto `Europe/Madrid`).
3. Email del cliente para entrar al panel.
4. ¿Quiere demo pública? (sí/no). Si sí: nombre a mostrar, iniciales, "llamada con ___", enlace de Calendly.
5. **¿Para qué canales es el setter? Instagram, WhatsApp o ambos.** Apúntalo: decide qué flujos se crean en las Fases 4 y 5 y qué se prueba en la Fase 7.
6. ¿Slack? Webhook de alertas y webhook de avisos de leads (pueden quedar vacíos).

## Fase 1 — Supabase
Pide: **Supabase access token** (Account → Access Tokens) y si ya existe el proyecto, su **Project ref**; si no, crea uno (pide nombre de organización y región; Europa → `eu-west-1`).
- API: `https://api.supabase.com/v1` con `Authorization: Bearer $SB_TOKEN`.
- Crear proyecto: `POST /v1/projects` `{name, organization_id, region, db_pass}` (genera `db_pass` aleatoria y dásela a Oscar para su gestor de contraseñas). Espera a `ACTIVE_HEALTHY` (`GET /v1/projects/{ref}`).
- Ejecutar SQL: `POST /v1/projects/{ref}/database/query` `{"query": "<contenido de supabase/instalacion.sql>"}`. Comprueba que `select cuenta from setter_config` devuelve `principal` y `demo`.
- Crear usuario del cliente: `POST https://{ref}.supabase.co/auth/v1/admin/users` con cabeceras `apikey` y `Authorization: Bearer <service_role>` y cuerpo `{email, password, email_confirm: true}` (contraseña provisional aleatoria → a Oscar).
- Ejecutar `supabase/nuevo-cliente.sql` con los valores reales → guarda `cuenta_id` y **`api_key`**.
- Claves: `GET /v1/projects/{ref}/api-keys` → `anon` y `service_role`. URL: `https://{ref}.supabase.co`.
- Pooler para n8n: `GET /v1/projects/{ref}/config/database/pooler` (host, puerto 5432 session, usuario `postgres.{ref}`).

## Fase 2 — GitHub
Opción A (recomendada): `gh repo create <owner>/<nombre>-setter-panel --private --template aimblanquejpg/setter-plantilla` en la cuenta que Oscar indique (la del cliente si te ha dado acceso; si no, la de Oscar y luego se transfiere).
Si `gh` no tiene permisos: pide a Oscar que pulse "Use this template" y te diga el nombre.

## Fase 3 — Vercel
Pide: **Vercel token** (Account Settings → Tokens) y, si el cliente tiene equipo, el `teamId`.
- El cliente debe tener la app de GitHub de Vercel con acceso al repo (si la API devuelve error de acceso al repo, guía a Oscar: Vercel → Add New → Project → Import → "Adjust GitHub App permissions").
- Crear proyecto: `POST https://api.vercel.com/v11/projects` `{name, framework: "nextjs", gitRepository: {type: "github", repo: "<owner>/<repo>"}}`.
- Variables: `POST /v10/projects/{id}/env?upsert=true` (array; `type: "encrypted"`, `target: ["production","preview"]`) con todas las de `.env.example`: Supabase (URL, anon, service_role), `NEXT_PUBLIC_NOMBRE_PANEL`, `NEXT_PUBLIC_ZONA_HORARIA`, `MANYCHAT_API_KEY`, `KIE_API_KEY` (sin "Bearer"), `ANTHROPIC_API_KEY`, y las de demo/Slack si aplica.
- Región: si Supabase no está en `eu-west-1`, edita `vercel.json` del repo del cliente a la región más cercana.
- Desplegar: `POST /v13/deployments` `{name, gitSource: {type: "github", repoId, ref: "main"}, target: "production"}` (o un commit vacío al repo). Espera `READY`. URL final = dominio de producción del proyecto (`GET /v9/projects/{id}` → `targets.production.alias`), NO la del deployment.
- Supabase Auth: `PATCH /v1/projects/{ref}/config/auth` `{site_url: "<url panel>", uri_allow_list: "<url panel>/**"}`.
- Comprueba con `curl -s -o /dev/null -w "%{http_code}" <url>/login` → 200.

## Fase 4 — n8n
Manual de Oscar primero (guíale): crear el servicio n8n en Elestio, crear su usuario, y en n8n **Settings → n8n API → Create API key**. Pide la URL de n8n y la API key.
- API: `<n8n>/api/v1` con cabecera `X-N8N-API-KEY`.
- Credenciales: `POST /api/v1/credentials` (consulta el esquema con `GET /api/v1/credentials/schema/{tipo}`):
  - `Supabase (Postgres)` tipo `postgres` (host/puerto/usuario del pooler, database `postgres`, contraseña, ssl `require`).
  - `Claude Kie` tipo `anthropicApi` (`apiKey: "Bearer <kie>"`, `url: "https://api.kie.ai/anthropic"`).
  - `Claude Anthropic` tipo `anthropicApi`.
  - `OpenAI` tipo `openAiApi`.
  - `ManyChat` tipo `httpBearerAuth` (`token: <manychat>`).
  Si la API rechaza alguna, guía a Oscar para crearla a mano con ese nombre exacto.
- Importar `n8n/alertas.json` (`POST /api/v1/workflows`, solo `name, nodes, connections, settings`), poniendo el webhook de alertas en el nodo "Aviso a Slack". Activar: `POST /api/v1/workflows/{id}/activate`.
- Importar `n8n/setter.json`: antes, en el JSON, asigna a cada nodo el `id` de su credencial por nombre y rellena el nodo **Ajustes del cliente** (`url_panel`, `clave_panel` = api_key de la Fase 1, `flujo_respuesta` (se completa en la Fase 5), `slack_avisos`). Pon `settings.errorWorkflow` = id del flujo de alertas. Crear y, cuando esté el `flujo_respuesta`, actualizar (`PUT`) y activar.
- Production URL del webhook: `<n8n>/webhook/setter-ia`.
- **Según los canales de la Fase 0:**
  - Solo Instagram → importa solo `n8n/setter.json` (webhook `<n8n>/webhook/setter-ia`).
  - Solo WhatsApp → importa solo `n8n/setter-whatsapp.json` (webhook `<n8n>/webhook/setter-ia-whatsapp`).
  - Ambos → importa los dos. Comparten credenciales, `url_panel` y `clave_panel`; cada uno tiene su propio `flujo_respuesta`. Los dos usan el mismo flujo de alertas.

## Fase 5 — ManyChat
Pide la API key de ManyChat (Settings → API).
- Campos (tipo texto): `POST https://api.manychat.com/fb/page/createCustomField` `{caption, type: "text"}` para `AI > User Messages`, `AI > Answer 1`…`AI > Answer 6`, `AI > Fase`, `AI > Pausado`. Antes, `GET /fb/page/getCustomFields` para no duplicar.
- Etiqueta: `POST /fb/page/createTag` `{name: "IA Agendado"}` (comprueba con `getTags`).
- **Por cada canal elegido** (Instagram y/o WhatsApp; ver sección 7 de `manychat/guia.md` para WhatsApp). Los campos y la etiqueta son comunes, se crean una sola vez.
- Automatización: guía a Oscar para importarla con el **enlace de compartir** del SOP de Notion; después: en el bloque "Solicitud externa" pegar la Production URL del webhook; abrir el flujo de respuestas y copiar el `flow_ns` (empieza por `content`) → pídelo y actualiza `flujo_respuesta` en el flujo de n8n de ese canal. Si son ambos canales, repite con la automatización y el flujo de respuestas de WhatsApp (URL `…/setter-ia-whatsapp`).
- WhatsApp: comprueba antes que el canal está conectado en ManyChat (número dedicado + negocio verificado en Meta); si no, pausa el canal WhatsApp y sigue con lo demás.

## Fase 6 — Prompt
- Si el prompt ya existe, guárdalo directamente: `update setter_config set prompt = $$...$$, conocimiento = $$...$$, nombre_setter = '...' where cuenta = 'principal';` (y `demo` si aplica).
- Si no, indica a Oscar que use la skill `setter-ia-hts` con el formulario del cliente y vuelva aquí para guardarlo.

## Fase 7 — Verificación
Recorre `CHECKLIST.md` con Oscar **en cada canal instalado** (cuenta de Instagram de prueba y/o un número de WhatsApp de prueba). En WhatsApp verifica especialmente que audios e imágenes se reconocen; si no, revisa el nodo "Mensajes del lead" con el formato real del enlace y actualiza `n8n/setter-whatsapp.json` en la plantilla. Tú compruebas en paralelo:
- Ejecuciones en n8n (`GET /api/v1/executions?workflowId=...`) en verde.
- `select count(*) from setter_mensajes`, `eventos`, `setter_uso` aumentan.
- Al acabar, borra los datos de prueba si Oscar quiere.

## Cierre
- Resumen: URLs (panel, n8n, webhook), email del cliente, qué queda pendiente.
- Recordatorio: el cliente cambia su contraseña del panel; revoca los tokens de Supabase, Vercel y la API key de n8n usada para instalar.
- Borra cualquier archivo temporal con claves.
