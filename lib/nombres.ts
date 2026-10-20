import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DatosLead {
  nombre: string;
  username: string;
  foto: string;
  canal: string;
}

/** Nombre, @usuario y foto de los leads (tabla `setter_leads`). Si la tabla no existe, devuelve vacío. */
export async function leerNombres(admin: SupabaseClient, ids: Set<string>): Promise<Record<string, DatosLead>> {
  const out: Record<string, DatosLead> = {};
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin
      .from("setter_leads")
      .select("*")
      .order("subscriber_id")
      .range(desde, desde + 999);
    if (error) {
      console.error("nombres: no se pudo leer setter_leads:", error.message);
      return out;
    }
    for (const r of data ?? []) {
      const id = String(r.subscriber_id);
      if (ids.has(id)) out[id] = { nombre: r.nombre ?? "", username: r.username ?? "", foto: r.foto ?? "", canal: r.canal ?? "instagram" };
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  return out;
}
