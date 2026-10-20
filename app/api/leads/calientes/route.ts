import { NextResponse } from "next/server";
import { requireSesion } from "@/lib/api-auth";
import { fetchLeads } from "@/lib/leads-query";
import { leerPausados } from "@/lib/pausas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Leads calientes: su última fase es «diagnosticado» u «oferta» y no tienen «agendado». Más antiguos primero
 * (llevan más tiempo sin avanzar). Se lee con la sesión del usuario, así que solo ve sus cuentas.
 */
export async function GET() {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  try {
    const { data: cuentas, error } = await s.supabase.from("cuentas").select("id");
    if (error) throw error;
    const leads = await fetchLeads(s.supabase, (cuentas ?? []).map((c) => c.id as string), null, null);
    const pausados = await leerPausados(s.admin);

    const calientes = leads
      .filter((l) => !l.agendado && (l.oferta || l.diagnosticado))
      .map((l) => {
        const fase = l.oferta ? "oferta" : "diagnosticado";
        return { ...l, fase, desde: (l.oferta ?? l.diagnosticado) as string, pausado: pausados.has(l.subscriber_id) };
      })
      .sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde));
    return NextResponse.json({ leads: calientes });
  } catch (e) {
    console.error("calientes:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se han podido cargar los leads calientes" }, { status: 500 });
  }
}
