# Checklist de verificación

Marca cada punto solo cuando lo hayas visto funcionar. Usa una cuenta de Instagram de prueba (no un lead real).

## Base y panel
- [ ] `instalacion.sql` ejecutado sin errores; `setter_config` tiene filas `principal` y `demo`.
- [ ] El cliente entra al panel con email + contraseña y ve su nombre de panel.
- [ ] Mi setter: guardar prompt y conocimiento funciona (aparece "Guardado").
- [ ] Mi setter → Probar setter responde y muestra la FASE.

## Setter (desde la cuenta de prueba en Instagram)
- [ ] Mensaje de texto → respuesta en Instagram en < 1 min.
- [ ] La conversación aparece en **Conversaciones** con nombre/@usuario y etiqueta de fase.
- [ ] Audio → la respuesta tiene en cuenta lo dicho en el audio.
- [ ] Imagen → la respuesta tiene en cuenta la imagen.
- [ ] Varios mensajes seguidos → una sola respuesta coherente.
- [ ] El setter recuerda lo dicho antes (pregunta algo de mensajes anteriores).
- [ ] En n8n la ejecución sale en verde; `Guardar uso` y `Guardar historial` en verde.

## Fases y avisos
- [ ] Llevar la conversación hasta la oferta → aparece en **Leads calientes** y aviso en Slack de leads.
- [ ] Decir "ya he agendado" → fase AGENDADO, etiqueta `IA Agendado` en ManyChat, aviso 📅 en Slack.
- [ ] Campana de avisos del panel muestra los eventos.

## Control manual
- [ ] Pausar setter → el lead escribe → NO responde, pero el mensaje aparece en el panel.
- [ ] Responder a mano desde el panel → llega a Instagram, sale en verde "Tú", setter queda pausado.
- [ ] Reactivar setter → vuelve a responder.
- [ ] Marcar "Agendado" a mano en Leads calientes → se actualiza ManyChat.

## Informes y coste
- [ ] Informes → Generar informe funciona.
- [ ] Asistente responde (texto aparece mientras se escribe).
- [ ] Coste IA muestra el mes en curso con respuestas > 0.

## Errores
- [ ] Alertas: desactiva temporalmente la credencial de ManyChat en n8n, escribe un mensaje → llega 🚨 a Slack de alertas. Vuelve a activarla.

## Demo (si aplica)
- [ ] `/demo` carga, responde, muestra contador y botón de llamada al agotar.
- [ ] HTML incrustado en la web del cliente.

## Cierre
- [ ] Cuenta de prueba: borrar sus mensajes si no se quieren en las métricas (`delete from setter_mensajes where subscriber_id = '…'; delete from eventos where subscriber_id = '…';`).
- [ ] Cliente ha cambiado su contraseña.
