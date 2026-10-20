-- =====================================================================
--  Crear la cuenta del cliente y darle acceso al panel.
--  ANTES: Supabase → Authentication → Users → Add user → "Create new user"
--         (email del cliente + contraseña, marcando "Auto Confirm User").
--  Cambia los 3 valores entre comillas y ejecuta.
-- =====================================================================
with nueva as (
  insert into public.cuentas (nombre, instagram)
  values ('NOMBRE DEL NEGOCIO', 'usuario_instagram_sin_arroba')
  returning id, api_key
)
insert into public.miembros (user_id, cuenta_id, rol)
select u.id, nueva.id, 'admin'
from nueva, auth.users u
where u.email = 'EMAIL_DEL_CLIENTE@ejemplo.com'
returning cuenta_id;

-- Copia la api_key para el nodo "Ajustes del cliente" de n8n:
select nombre, api_key from public.cuentas;

-- (Opcional) Dar acceso a otra persona (p. ej. tú como instalador) a la misma cuenta:
-- insert into public.miembros (user_id, cuenta_id, rol)
-- select u.id, c.id, 'admin' from auth.users u, public.cuentas c
-- where u.email = 'OTRO_EMAIL' and c.nombre = 'NOMBRE DEL NEGOCIO';
