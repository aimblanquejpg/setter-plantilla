# Contexto para Claude

Plantilla del **Setter IA** de Oscar (Consultoría HTS) para instalar en las cuentas de cada cliente (in-house: cada cliente tiene su Vercel, Supabase, n8n en Elestio, ManyChat y claves de IA).

- Instalar un cliente = seguir `INSTALLATION.md` paso a paso, pidiendo a Oscar los datos de uno en uno, y verificar con `CHECKLIST.md`. No marcar nada como hecho sin comprobarlo.
- Oscar no es técnico: instrucciones en español, muy simples, paso a paso, con dónde hacer clic.
- Nunca subir secretos al repo. Lo específico de cada cliente va en variables de Vercel (`.env.example`) y en el nodo **Ajustes del cliente** de n8n.
- Skill de instalación: `.claude/skills/instalar-setter/SKILL.md` (comando `/instalar-setter`).
- `setter_config`: fila `principal` = setter; fila `demo` = demo web.
- Si se mejora el flujo de una instalación, actualizar también `n8n/setter.json` aquí (sin credenciales) y el SQL si cambia el esquema (debe poder ejecutarse más de una vez).
