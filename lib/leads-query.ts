import type { SupabaseClient } from "@supabase/supabase-js";
import { inRange, type Range } from "./dates";
import type { Evento, Lead } from "./types";

const PAGE = 1000;

/**
 * Lee la vista `leads` de las cuentas indicadas con `inicio` en [from, to).
 * Sin límites (null) trae todo, incluidos leads sin `inicio`. Lo usan el dashboard (cliente, con RLS)
 * y /api/resumen (servidor, con service role y siempre una sola cuenta).
 */
export async function fetchLeads(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  cuentaIds: string[],
  from: Date | null,
  to: Date | null,
): Promise<Lead[]> {
  const rows: Lead[] = [];
  if (!cuentaIds.length) return rows;
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase.from("leads").select("*").in("cuenta_id", cuentaIds);
    if (from) q = q.gte("inicio", from.toISOString());
    if (to) q = q.lt("inicio", to.toISOString());
    const { data, error } = await q
      .order("inicio", { ascending: false })
      .order("subscriber_id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    for (const r of data ?? []) rows.push({ ...(r as Lead), subscriber_id: String((r as Lead).subscriber_id) });
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/** Reparte los leads entre el periodo actual y el anterior según la fecha de `inicio`. */
export function splitLeads(rows: Lead[], range: Range, prev: Range | null) {
  return {
    leads: range.start === null ? rows : rows.filter((l) => inRange(l.inicio, range)),
    prevLeads: prev ? rows.filter((l) => inRange(l.inicio, prev)) : [],
  };
}

/** Eventos de una cuenta para un conjunto de subscribers (en bloques, por el límite de la URL). */
export async function fetchEventos(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  cuentaId: string,
  subscriberIds: string[],
): Promise<Evento[]> {
  const out: Evento[] = [];
  const CHUNK = 100;
  for (let i = 0; i < subscriberIds.length; i += CHUNK) {
    const chunk = subscriberIds.slice(i, i + CHUNK);
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await supabase
        .from("eventos")
        .select("id, cuenta_id, subscriber_id, evento, detalle, fecha_hora")
        .eq("cuenta_id", cuentaId)
        .in("subscriber_id", chunk)
        .order("fecha_hora", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + PAGE - 1);
      if (error) throw error;
      for (const r of data ?? []) out.push({ ...(r as Evento), subscriber_id: String((r as Evento).subscriber_id) });
      if (!data || data.length < PAGE) break;
    }
  }
  return out;
}
