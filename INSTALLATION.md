# Instalación de un cliente nuevo

Tiempo estimado: 1,5–2 h. Haz los pasos **en este orden**: cada uno usa datos del anterior.
Apunta los valores en la tabla de la sección 0 a medida que los obtengas (en un sitio seguro, no en el chat).

---

## 0. Antes de empezar (lo prepara el cliente)

El cliente crea estas cuentas **con su email y su tarjeta** y te da acceso:

| Cuenta | Para qué | Cómo te da acceso |
|---|---|---|
| GitHub | guardar su copia del panel | te invita como colaborador del repo (o lo creas tú en su cuenta) |
| Vercel (Hobby, gratis) | publicar el panel | login compartido por gestor de contraseñas / videollamada |
| Supabase (Free) | base de datos | Organization → Members → invitarte |
| Elestio | servidor de n8n (~16 $/mes) | login compartido |
| Kie.ai | IA principal (Claude) | te pasa la API key |
| Anthropic Console | IA de respaldo | te pasa la API key (`sk-ant-…`) |
| OpenAI Platform | transcribir audios | te pasa la API key (`sk-…`) |
| ManyChat (Pro) con su Instagram conectado | DMs | Settings → Team → invitarte como Admin |
| Slack (opcional) | avisos y alertas | 2 webhooks (ver paso 6) |

Datos a reunir:

| Dato | Valor |
|---|---|
| Nombre del negocio / del panel | |
| Zona horaria (p. ej. `Europe/Madrid`) | |
| Email del cliente para el panel | |
| URL de Supabase, anon key, service_role key | |
| API key de la cuenta (sale en el paso 2) | |
| URL del panel en Vercel (sale en el paso 3) | |
| API key de ManyChat | |
| `flow_ns` del flujo de respuestas de ManyChat | |
| API keys de Kie, Anthropic, OpenAI | |
| Webhooks de Slack (avisos / alertas) | |

---

## 1. Supabase — base de datos
1. Supabase → **New project** (región **Europa Oeste (Irlanda)** si el cliente está en Europa). Guarda la contraseña de la base de datos.
2. **SQL Editor → New query** → pega TODO `supabase/instalacion.sql` → **Run**. Debe terminar sin errores (los avisos "already exists" son normales si se repite).
3. **Authentication → Users → Add user → Create new user** con el email del cliente y una contraseña provisional, marcando **Auto Confirm User**.
   - Si tú también vas a entrar a su panel, crea también tu usuario.
4. **SQL Editor** → pega `supabase/nuevo-cliente.sql`, cambia los 3 valores entre comillas → **Run**. Apunta la **`api_key`** que devuelve.
5. **Authentication → URL Configuration**: lo completarás en el paso 3 con la URL del panel.
6. **Project Settings → API**: apunta **Project URL**, **anon/publishable key** y **service_role/secret key**.
7. **Project Settings → Database → Connection string → "Session pooler"**: apunta host, puerto, usuario y contraseña (para n8n, paso 4).

## 2. GitHub — copia del panel
1. En este repositorio: **Use this template → Create a new repository** en la cuenta del cliente (privado), p. ej. `setter-panel`.
   - Si no tienes acceso a su cuenta: créalo en la tuya y transfiérelo (Settings → Transfer) o dale acceso.

## 3. Vercel — publicar el panel
1. Vercel → **Add New → Project** → importa el repo del paso 2.
2. **Environment Variables**: copia las de `.env.example` y rellénalas:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_NOMBRE_PANEL`, `NEXT_PUBLIC_ZONA_HORARIA`
   - `MANYCHAT_API_KEY`, `KIE_API_KEY` (sin "Bearer"), `ANTHROPIC_API_KEY`
   - Demo (opcional): `NEXT_PUBLIC_DEMO_ACTIVA=true` y el resto de `NEXT_PUBLIC_DEMO_*`, `SLACK_WEBHOOK_AVISOS`
3. **Deploy**. Apunta la URL final del proyecto (la de **Visit**, tipo `https://xxx.vercel.app`, NO la de un deployment concreto con letras aleatorias).
4. **Región**: `vercel.json` fija `dub1` (Dublín). Si el Supabase del cliente NO está en Irlanda, cambia la región a la más cercana a su Supabase (p. ej. `fra1` Frankfurt, `iad1` EE. UU. este) y vuelve a desplegar.
5. Vuelve a **Supabase → Authentication → URL Configuration**:
   - **Site URL**: la URL del panel.
   - **Redirect URLs**: `https://xxx.vercel.app/**`
6. Entra en la URL con el email y la contraseña provisional del cliente. Debe verse el panel vacío.

## 4. n8n — el setter
1. Elestio → servicio **n8n** (Netcup Nuremberg, MEDIUM-2C-4G o similar). Activa la recarga automática de saldo. Crea el usuario administrador de n8n.
2. **Credentials → Add credential** (los nombres exactos ayudan a que se asignen solas al importar):
   | Nombre | Tipo | Datos |
   |---|---|---|
   | `Supabase (Postgres)` | Postgres | host/puerto/usuario/contraseña del Session pooler (paso 1.7), base de datos `postgres`, SSL **require** |
   | `Claude Kie` | Anthropic | API key = `Bearer <clave de Kie>` · Base URL = `https://api.kie.ai/anthropic` |
   | `Claude Anthropic` | Anthropic | API key de Anthropic (`sk-ant-…`) |
   | `OpenAI` | OpenAI | API key de OpenAI |
   | `ManyChat` | Bearer Auth | token = API key de ManyChat |
3. **Workflows → Import from file** → `n8n/alertas.json`. En el nodo **Aviso a Slack** pega el webhook de alertas (o borra el nodo si no hay Slack). **Publica**.
4. **Import from file** → `n8n/setter.json`.
   - Abre cada nodo con un aviso rojo de credencial y elige la del paso 2.
   - Rellena el nodo **Ajustes del cliente**:
     - `url_panel`: URL del panel (paso 3)
     - `clave_panel`: `api_key` de la cuenta (paso 1.4)
     - `flujo_respuesta`: `flow_ns` del flujo de respuestas de ManyChat (paso 5)
     - `slack_avisos`: webhook de avisos de leads (vacío = sin avisos)
     - `modelo`, `modelo_imagenes`, `idioma_audios`: dejar por defecto salvo que se quiera cambiar
   - **Settings del workflow → Error workflow** → "Alertas de errores (Slack)".
   - **Publica** el workflow. Copia la **Production URL** del nodo Webhook (`…/webhook/setter-ia`).

## 4b. WhatsApp (opcional)
Si el cliente también quiere WhatsApp: importa además `n8n/setter-whatsapp.json`, asígnale las mismas credenciales, rellena su **Ajustes del cliente** (el `flujo_respuesta` será el flujo de respuestas de WhatsApp) y publícalo. Production URL: `…/webhook/setter-ia-whatsapp`. Ver sección 7 de `manychat/guia.md`.

## 5. ManyChat
Sigue `manychat/guia.md`: campos, etiqueta, flujo de respuestas (de ahí sale el `flow_ns` del paso 4) y automatización que llama a n8n con la Production URL.

## 6. Slack (opcional)
api.slack.com/apps → Create New App → From scratch → **Incoming Webhooks** (o scope `incoming-webhook`) → Add New Webhook → elegir canal. Dos webhooks:
- `#alertas-setter` → nodo **Aviso a Slack** del flujo de alertas.
- `#leads-setter` → `slack_avisos` en **Ajustes del cliente** (y `SLACK_WEBHOOK_AVISOS` en Vercel si hay demo).

## 7. Prompt del setter
1. Construye el prompt con el cliente (skill `setter-ia-hts`) partiendo de `prompt/plantilla-prompt.md`.
2. Panel → **Mi setter**:
   - **Conocimiento**: fichas K-01… y documentos (botón *Añadir archivo*). Guardar.
   - **Prompt**: el prompt (con la PARTE de registro de FASE intacta). Guardar.
   - **Nombre del setter**.
   - **Probar setter**: haz una conversación completa de prueba.
3. (Opcional) **Demo web**: prompt de la demo y HTML para incrustar.

## 8. Verificación
Recorre `CHECKLIST.md` entera. Hasta que todo esté en ✅ la instalación no está terminada.

## 9. Entrega al cliente
- Que cambie su contraseña: Mi setter → *Crear o cambiar mi contraseña de acceso*.
- Enséñale: Conversaciones (pausar/responder a mano), Leads calientes, Informes, Coste IA, Mi setter.
- Revoca o cambia los accesos compartidos que ya no necesites.
