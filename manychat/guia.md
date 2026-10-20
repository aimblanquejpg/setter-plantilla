# ManyChat — configuración del cliente

ManyChat es la "tubería" con Instagram: recibe los DMs, los agrupa, llama a n8n y envía lo que n8n deja en los campos `AI > Answer`. El cerebro (prompt, memoria, fases) está en n8n + Supabase.

> ⚠️ Esta guía describe la estructura. La versión con capturas paso a paso está en Notion (vídeo de instalación).

## 1. Requisitos
- Plan **Pro** con la cuenta de Instagram del cliente conectada.
- Settings → **API** → generar API key (va a Vercel `MANYCHAT_API_KEY` y a la credencial `ManyChat` de n8n).

## 2. Campos de usuario (Settings → Fields → New field, tipo **Text**)
Nombres EXACTOS (con espacios alrededor de `>`):

| Campo | Para qué |
|---|---|
| `AI > User Messages` | mensajes del lead acumulados que se mandan a n8n |
| `AI > Answer 1` … `AI > Answer 6` | cada línea de la respuesta del setter (un DM por línea) |
| `AI > Fase` | última fase registrada (inicio / diagnosticado / oferta / agendado) |
| `AI > Pausado` | `si` = setter pausado para este lead; `no` o vacío = activo |

## 3. Etiqueta
- `IA Agendado` (Settings → Tags). n8n y el panel la ponen cuando el lead agenda. Úsala para excluir de follow-ups.

## 4. Flujo de respuestas (lo lanza n8n)
Flujo que **envía** las respuestas del setter:
- Un bloque de mensaje por cada campo: `{{AI > Answer 1}}`, `{{AI > Answer 2}}`… hasta 6, cada uno con la condición "si `AI > Answer N` **no está vacío**".
- Para obtener su **`flow_ns`**: abre el flujo → en la URL del navegador aparece `…/content2026…_xxxxx` → ese identificador (empieza por `content`) es el `flow_ns`. Va en **Ajustes del cliente → `flujo_respuesta`** en n8n.

## 5. Automatización que llama a n8n
Misma estructura que la instalación de referencia:
1. **Recoger** los mensajes del lead en `AI > User Messages` (incluye enlaces de audios/imágenes) con la espera para agrupar mensajes seguidos.
2. **Disparador del envío a la IA** → bloque **Acciones**:
   - Borrar campo `AI > Answer 1` … `AI > Answer 6` (siempre, antes de llamar a n8n).
3. Bloque **Acciones**:
   - **Solicitud externa (External Request)**: `POST` a la **Production URL** del webhook de n8n (`https://<n8n-del-cliente>/webhook/setter-ia`), cuerpo = **Full Contact Data** (todos los datos del contacto).
   - Borrar campo `AI > User Messages`.

> Importante: usar siempre la URL `/webhook/…` (producción), nunca `/webhook-test/…`.

## 6. Follow-ups (opcional, en ManyChat)
- Excluir a quien tenga `IA Agendado` o `AI > Pausado = si`.
- Condiciones por `AI > Fase` para que el texto encaje con el momento.
- Recuerda: pasadas 24 h desde el último mensaje del lead, Instagram no permite mensajes automáticos.

## 7. WhatsApp (si el cliente lo quiere)
Mismo sistema, otro canal. Se usa `n8n/setter-whatsapp.json` (webhook `…/webhook/setter-ia-whatsapp`).
- **ManyChat**: conectar el canal de WhatsApp (número que NO esté en la app de WhatsApp normal + verificación del negocio en Meta; Meta cobra por conversación).
- Los **mismos campos** (`AI > …`) y la misma etiqueta sirven para los dos canales.
- **Duplicar la automatización** con bloques de WhatsApp: recoger mensajes → borrar `AI > Answer 1-6` → Solicitud externa a la URL de WhatsApp → borrar `AI > User Messages`.
- **Flujo de respuestas de WhatsApp** (mensajes de WhatsApp con `{{AI > Answer N}}`) → su `flow_ns` va en **Ajustes del cliente** del flujo de WhatsApp.
- En n8n, el flujo de WhatsApp se importa aparte, con su propio "Ajustes del cliente" (misma `url_panel` y `clave_panel`).
- Prompt: quitar referencias a "he visto tu Instagram" si se usa el mismo para los dos canales.
- Pasadas 24 h sin mensaje del lead, WhatsApp solo admite **plantillas aprobadas** (de pago): tenlo en cuenta en los follow-ups. El panel avisa si intentas responder a mano fuera de plazo.
- El panel marca los leads de WhatsApp con la etiqueta **WA** y muestra su teléfono.
- ⚠️ Pendiente de verificar en la primera instalación con WhatsApp: el formato de los enlaces de audios/imágenes que manda ManyChat por WhatsApp (nodo "Mensajes del lead").
