import { NextResponse, type NextRequest } from "next/server";
import { parametroOpcional } from "@/lib/api-params";
import { autenticarCuenta } from "@/lib/api-auth";
import { addDaysKey, dayKey, daysBetweenKeys, isValidKey, resolveRange } from "@/lib/dates";
import { fetchEventos, fetchLeads, splitLeads } from "@/lib/leads-query";
import { construirResumen } from "@/lib/resumen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_DIAS = 366;

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(request: NextRequest) {
  const auth = await autenticarCuenta(request);
  if ("response" in auth) return auth.response;
  const { cuentaId, supabase } = auth;

  const sp = request.nextUrl.searchParams;
  const desdeP = parametroOpcional(sp.get("desde"));
  const hastaP = parametroOpcional(sp.get("hasta"));
  if (desdeP && !isValidKey(desdeP)) return bad("desde debe ser una fecha YYYY-MM-DD válida");
  if (hastaP && !isValidKey(hastaP)) return bad("hasta debe ser una fecha YYYY-MM-DD válida");

  // Sin parámetros: últimos 7 días (hoy incluido), en la zona horaria del negocio.
  const hoy = dayKey(new Date());
  const hasta = hastaP ?? hoy;
  const desde = desdeP ?? addDaysKey(hasta, -6);
  if (desde > hasta) return bad("desde no puede ser posterior a hasta");
  if (daysBetweenKeys(desde, hasta) + 1 > MAX_DIAS) return bad(`El periodo no puede superar ${MAX_DIAS} días`);

  const { range, prev } = resolveRange("custom", { from: desde, to: hasta });
  if (!prev) return NextResponse.json({ error: "Error interno" }, { status: 500 });

  try {
    // Siempre una sola cuenta: la de la api_key.
    const rows = await fetchLeads(supabase, [cuentaId], prev.start, range.end);
    const { leads, prevLeads } = splitLeads(rows, range, prev);
    const eventos = await fetchEventos(
      supabase,
      cuentaId,
      leads.map((l) => l.subscriber_id),
    );
    return NextResponse.json(construirResumen({ leads, prevLeads, eventos, range, prev }));
  } catch (e) {
    console.error("resumen: error", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo calcular el resumen" }, { status: 500 });
  }
}
