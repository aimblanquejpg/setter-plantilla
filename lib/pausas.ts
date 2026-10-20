import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Estado «setter pausado» por subscriber. El valor real vive en ManyChat (`AI > Pausado`); aquí se guarda
 * una copia en `setter_pausas` para poder mostrarlo en listas sin llamar a ManyChat por cada lead.
 * Si la tabla no existe todavía, se trata como «nadie pausado» en lectura.
 */
export async function leerPausados(admin: SupabaseClient): Promise<Set<string>> {
  const out = new Set<string>();
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin
      .from("setter_pausas")
      .select("subscriber_id")
      .eq("pausado", true)
      .order("subscriber_id")
      .range(desde, desde + 999);
    if (error) {
      console.error("pausas: no se pudo leer setter_pausas:", error.message);
      return out;
    }
    for (const r of data ?? []) out.add(String(r.subscriber_id));
    if ((data?.length ?? 0) < 1000) break;
  }
  return out;
}

export async function guardarPausa(admin: SupabaseClient, subscriberId: string, pausado: boolean) {
  const { error } = await admin
    .from("setter_pausas")
    .upsert({ subscriber_id: subscriberId, pausado, updated_at: new Date().toISOString() });
  if (error) throw error;
}
