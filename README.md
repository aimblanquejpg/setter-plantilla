# Setter IA — Plantilla de instalación

Sistema completo de setter de IA para Instagram DM, instalado **dentro de las cuentas del cliente** (in-house):

| Pieza | Dónde vive | En este repo |
|---|---|---|
| Panel (dashboard) | Vercel del cliente | código Next.js (raíz) |
| Base de datos | Supabase del cliente | `supabase/instalacion.sql`, `supabase/nuevo-cliente.sql` |
| Cerebro del setter | n8n del cliente (Elestio) | `n8n/setter.json` (Instagram), `n8n/setter-whatsapp.json` (WhatsApp), `n8n/alertas.json` |
| Conexión con Instagram | ManyChat del cliente | `manychat/guia.md` |
| Prompt | Panel → Mi setter | `prompt/plantilla-prompt.md` |

**Para instalar un cliente:** sigue [`INSTALLATION.md`](INSTALLATION.md) y verifica con [`CHECKLIST.md`](CHECKLIST.md).

## Cómo funciona
1. El lead escribe por Instagram → ManyChat junta sus mensajes en `AI > User Messages` y llama al webhook de n8n.
2. n8n: si `AI > Pausado` = `si`, solo guarda el mensaje. Si no: transcribe audios (OpenAI), describe imágenes (Claude Haiku), lee prompt + conocimiento + historial de Supabase, llama a Claude (Kie → respaldo Anthropic), escribe las respuestas en `AI > Answer 1-6` y lanza el flujo de envío de ManyChat.
3. La línea interna `FASE: …` de cada respuesta registra el embudo (inicio → diagnosticado → oferta → agendado) en el panel, en ManyChat (`AI > Fase`, etiqueta `IA Agendado`) y en Slack.
4. El panel muestra conversaciones, leads calientes, métricas, informes con IA, coste de IA, y permite pausar, responder a mano, editar el prompt/conocimiento y probar el setter.

## Variables de entorno
Ver [`.env.example`](.env.example). Las `NEXT_PUBLIC_*` se ven en el navegador: nunca pongas claves ahí.

## Desarrollo
`npm install && npm run dev` · comprobar tipos: `npm run lint` · compilar: `npm run build`.
