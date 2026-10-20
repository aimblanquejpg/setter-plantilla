import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Auth = { cuentaId: string; supabase: ReturnType<typeof createAdminClient> } | { response: NextResponse };

/** Valida `x-api-key` contra `cuentas.api_key`. Devuelve la cuenta o la respuesta 401/500 lista para devolver. */
export async function autenticarCuenta(request: NextRequest): Promise<Auth> {
  const apiKey = request.headers.get("x-api-key")?.trim();
  if (!apiKey) return { response: NextResponse.json({ error: "API key no válida" }, { status: 401 }) };

  const supabase = createAdminClient();
  const { data, error } = await supabase.from("cuentas").select("id").eq("api_key", apiKey).maybeSingle();
  if (error) {
    console.error("api: error validando api key", error.message);
    return { response: NextResponse.json({ error: "Error interno" }, { status: 500 }) };
  }
  if (!data) return { response: NextResponse.json({ error: "API key no válida" }, { status: 401 }) };
  return { cuentaId: data.id as string, supabase };
}

export interface Acceso {
  /** Service role: el alcance ya se comprueba con `tieneLead`/`idsDeLeads`. */
  admin: ReturnType<typeof createAdminClient>;
  /** ¿Puede quien llama ver a este subscriber? (según `eventos`) */
  tieneLead(subscriberId: string): Promise<boolean>;
  /** Todos los subscriber_id visibles para quien llama. */
  idsDeLeads(): Promise<Set<string>>;
}

/**
 * Acepta `x-api-key` (una cuenta) o la sesión del dashboard (sus cuentas, vía RLS de `eventos`).
 * `setter_mensajes` no tiene cuenta: el alcance se deduce de los subscriber_id de `eventos`.
 */
export async function autenticarAcceso(request: NextRequest): Promise<Acceso | { response: NextResponse }> {
  const admin = createAdminClient();
  let cliente: SupabaseClient;
  let cuentaId: string | null = null;

  if (request.headers.get("x-api-key")?.trim()) {
    const auth = await autenticarCuenta(request);
    if ("response" in auth) return auth;
    cliente = admin;
    cuentaId = auth.cuentaId;
  } else {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { response: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
    cliente = supabase;
  }

  const eventos = () => {
    const q = cliente.from("eventos").select("subscriber_id");
    return cuentaId ? q.eq("cuenta_id", cuentaId) : q;
  };

  return {
    admin,
    async tieneLead(subscriberId) {
      const { data, error } = await eventos().eq("subscriber_id", subscriberId).limit(1);
      if (error) throw new Error("No se pudo comprobar el acceso al lead");
      return (data?.length ?? 0) > 0;
    },
    async idsDeLeads() {
      const ids = new Set<string>();
      for (let desde = 0; ; desde += 1000) {
        const { data, error } = await eventos().order("id").range(desde, desde + 999);
        if (error) throw new Error("No se pudieron leer los leads");
        for (const r of data ?? []) ids.add(String(r.subscriber_id));
        if ((data?.length ?? 0) < 1000) break;
      }
      return ids;
    },
  };
}

/** Usuario con sesión (para endpoints solo del dashboard). */
export async function usuarioDeSesion() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

/** Endpoints solo del dashboard: sesión obligatoria. `supabase` aplica RLS del usuario; `admin` es service role. */
export async function requireSesion(): Promise<
  { supabase: SupabaseClient; admin: ReturnType<typeof createAdminClient> } | { response: NextResponse }
> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { response: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  return { supabase, admin: createAdminClient() };
}
