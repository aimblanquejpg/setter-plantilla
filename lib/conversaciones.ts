import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aBurbujas, parseLineaFase, type MensajeFila } from "./setter-chat";

const PAGINA = 1000;

export interface Conversacion {
  id: string;
  mensajes: number;
  creada: string;
  actualizada: string;
}

export interface ConversacionEnriquecida extends Conversacion {
  ultimo_mensaje: { rol: "lead" | "setter"; texto: string } | null;
  fase: string | null;
  pausado: boolean;
}

/** Subscribers de una cuenta (por `eventos`). */
export async function idsDeCuenta(admin: SupabaseClient, cuentaId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await admin
      .from("eventos")
      .select("subscriber_id")
      .eq("cuenta_id", cuentaId)
      .order("id")
      .range(desde, desde + PAGINA - 1);
    if (error) throw error;
    for (const r of data ?? []) ids.add(String(r.subscriber_id));
    if ((data?.length ?? 0) < PAGINA) break;
  }
  return ids;
}

/**
 * Conversaciones agregadas por subscriber, solo de `permitidos`. Con `desde`/`hasta` cuenta únicamente los
 * mensajes de ese intervalo [desde, hasta).
 */
export async function agregarConversaciones(
  admin: SupabaseClient,
  permitidos: Set<string>,
  opts: { desde?: Date | null; hasta?: Date | null; maxPaginas?: number } = {},
): Promise<{ conversaciones: Conversacion[]; truncado: boolean }> {
  const maxPaginas = opts.maxPaginas ?? 50;
  const porId = new Map<string, Conversacion>();
  let truncado = false;

  for (let i = 0; i < maxPaginas; i++) {
    let q = admin.from("setter_mensajes").select("id, subscriber_id, created_at");
    if (opts.desde) q = q.gte("created_at", opts.desde.toISOString());
    if (opts.hasta) q = q.lt("created_at", opts.hasta.toISOString());
    const { data, error } = await q
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(i * PAGINA, (i + 1) * PAGINA - 1);
    if (error) throw error;
    for (const r of data ?? []) {
      const id = String(r.subscriber_id);
      if (!permitidos.has(id)) continue;
      const c = porId.get(id);
      if (!c) porId.set(id, { id, mensajes: 1, creada: r.created_at, actualizada: r.created_at });
      else {
        c.mensajes++;
        if (r.created_at < c.creada) c.creada = r.created_at; // filas de más nueva a más antigua
      }
    }
    if ((data?.length ?? 0) < PAGINA) break;
    if (i === maxPaginas - 1) truncado = true;
  }
  const conversaciones = [...porId.values()].sort((a, b) => Date.parse(b.actualizada) - Date.parse(a.actualizada));
  return { conversaciones, truncado };
}

/** Subscribers (de `permitidos`) cuyo id o cuyos mensajes contienen `texto`. */
export async function buscarConversaciones(admin: SupabaseClient, permitidos: Set<string>, texto: string) {
  const term = texto.trim().toLowerCase();
  const out = new Set([...permitidos].filter((id) => id.toLowerCase().includes(term)));
  const patron = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { data: porNombre } = await admin
    .from("setter_leads")
    .select("subscriber_id")
    .or(`nombre.ilike.${JSON.stringify(patron)},username.ilike.${JSON.stringify(patron)}`)
    .limit(1000);
  for (const r of porNombre ?? []) if (permitidos.has(String(r.subscriber_id))) out.add(String(r.subscriber_id));
  for (let desde = 0; desde < 3000; desde += PAGINA) {
    const { data, error } = await admin
      .from("setter_mensajes")
      .select("subscriber_id")
      .ilike("content", patron)
      .order("id", { ascending: false })
      .range(desde, desde + PAGINA - 1);
    if (error) throw error;
    for (const r of data ?? []) if (permitidos.has(String(r.subscriber_id))) out.add(String(r.subscriber_id));
    if ((data?.length ?? 0) < PAGINA) break;
  }
  return out;
}

/** Vista previa del último mensaje y fase actual (última línea FASE del setter) de cada conversación. */
export async function enriquecer(
  admin: SupabaseClient,
  convs: Conversacion[],
  pausados: Set<string>,
): Promise<ConversacionEnriquecida[]> {
  return Promise.all(
    convs.map(async (c) => {
      const { data } = await admin
        .from("setter_mensajes")
        .select("id, subscriber_id, role, content, created_at")
        .eq("subscriber_id", c.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(8);
      const filas = ((data ?? []) as MensajeFila[]).reverse();
      const burbujas = aBurbujas(filas).filter((b) => b.texto);
      const ult = burbujas[burbujas.length - 1];
      const fase = [...aBurbujas(filas)].reverse().find((b) => b.fase)?.fase ?? null;
      return {
        ...c,
        ultimo_mensaje: ult ? { rol: ult.rol, texto: ult.texto.slice(0, 200) } : null,
        fase,
        pausado: pausados.has(c.id),
      };
    }),
  );
}

/** Texto plano de una conversación para el prompt de Claude. */
export function transcripcion(filas: MensajeFila[], maxChars: number): string {
  const lineas: string[] = [];
  for (const f of filas) {
    if (f.role === "user") {
      if (f.content?.trim()) lineas.push(`LEAD: ${f.content.trim().replace(/\s*\n\s*/g, " / ")}`);
    } else if (f.role === "assistant") {
      const partes: string[] = [];
      let fase = "";
      for (const l of (f.content ?? "").split(/\r?\n/)) {
        const m = /^\s*FASE\s*:\s*(.*?)\s*$/i.exec(l);
        if (m) {
          const p = parseLineaFase(m[1]);
          fase = ` [fase: ${p.fase ?? "?"}${p.detalle ? ` — ${p.detalle}` : ""}]`;
        } else if (l.trim()) partes.push(l.trim());
      }
      if (partes.length || fase) lineas.push(`SETTER: ${partes.join(" / ")}${fase}`);
    }
  }
  const t = lineas.join("\n");
  if (t.length <= maxChars) return t;
  const cabeza = Math.floor(maxChars * 0.3);
  return `${t.slice(0, cabeza)}\n[… mensajes intermedios omitidos …]\n${t.slice(t.length - (maxChars - cabeza))}`;
}

/** Mensajes en bruto de los subscribers indicados dentro de [desde, hasta), en orden cronológico. */
export async function mensajesDePeriodo(
  admin: SupabaseClient,
  ids: Set<string>,
  desde: Date | null,
  hasta: Date | null,
  maxPaginas = 40,
): Promise<{ porId: Map<string, MensajeFila[]>; truncado: boolean }> {
  const porId = new Map<string, MensajeFila[]>();
  let truncado = false;
  for (let i = 0; i < maxPaginas; i++) {
    let q = admin.from("setter_mensajes").select("id, subscriber_id, role, content, created_at");
    if (desde) q = q.gte("created_at", desde.toISOString());
    if (hasta) q = q.lt("created_at", hasta.toISOString());
    const { data, error } = await q
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(i * PAGINA, (i + 1) * PAGINA - 1);
    if (error) throw error;
    for (const r of (data ?? []) as MensajeFila[]) {
      const id = String(r.subscriber_id);
      if (!ids.has(id)) continue;
      const arr = porId.get(id);
      if (arr) arr.push(r);
      else porId.set(id, [r]);
    }
    if ((data?.length ?? 0) < PAGINA) break;
    if (i === maxPaginas - 1) truncado = true;
  }
  return { porId, truncado };
}

/**
 * Todas las conversaciones ya enriquecidas en UNA consulta (función SQL `setter_resumen_conversaciones`).
 * Devuelve null si la función no existe, para usar el camino antiguo.
 */
export async function resumenRapido(
  admin: SupabaseClient,
  permitidos: Set<string>,
  pausados: Set<string>,
): Promise<ConversacionEnriquecida[] | null> {
  const { data, error } = await admin.rpc("setter_resumen_conversaciones");
  if (error) {
    console.error("conversaciones: rpc no disponible:", error.message);
    return null;
  }
  type Fila = {
    subscriber_id: string;
    mensajes: number;
    creada: string;
    actualizada: string;
    ultimo_role: string | null;
    ultimo_content: string | null;
    ultimo_setter: string | null;
  };
  const out: ConversacionEnriquecida[] = [];
  for (const r of (data ?? []) as Fila[]) {
    const id = String(r.subscriber_id);
    if (!permitidos.has(id)) continue;
    let ultimo: ConversacionEnriquecida["ultimo_mensaje"] = null;
    if (r.ultimo_content) {
      const filas: MensajeFila[] = [{ id: 0, subscriber_id: id, role: r.ultimo_role ?? "user", content: r.ultimo_content, created_at: r.actualizada }];
      const b = aBurbujas(filas).filter((x) => x.texto);
      const u = b[b.length - 1];
      if (u) ultimo = { rol: u.rol, texto: u.texto.slice(0, 200) };
    }
    let fase: string | null = null;
    if (r.ultimo_setter) {
      const m = /FASE\s*:\s*(.*)$/im.exec(r.ultimo_setter);
      if (m) fase = parseLineaFase(m[1]).fase ?? null;
    }
    out.push({
      id,
      mensajes: Number(r.mensajes),
      creada: r.creada,
      actualizada: r.actualizada,
      ultimo_mensaje: ultimo,
      fase,
      pausado: pausados.has(id),
    });
  }
  return out.sort((a, b) => Date.parse(b.actualizada) - Date.parse(a.actualizada));
}
