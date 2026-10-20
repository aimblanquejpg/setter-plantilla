import { NextResponse } from "next/server";
import { requireSesion } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Últimos leads calientes (diagnosticado / oferta) y llamadas agendadas de las cuentas del usuario. */
export async function GET() {
  const s = await requireSesion();
  if ("response" in s) return s.response;
  const { data, error } = await s.supabase
    .from("eventos")
    .select("id, subscriber_id, evento, detalle, fecha_hora")
    .in("evento", ["diagnosticado", "oferta", "agendado"])
    .order("fecha_hora", { ascending: false })
    .limit(30);
  if (error) {
    console.error("avisos:", error.message);
    return NextResponse.json({ error: "No se pudieron cargar los avisos" }, { status: 500 });
  }
  return NextResponse.json({ avisos: data ?? [] });
}
