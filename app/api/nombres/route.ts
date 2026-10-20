import { NextResponse, type NextRequest } from "next/server";
import { autenticarAcceso } from "@/lib/api-auth";
import { leerNombres } from "@/lib/nombres";
import { CONFIG } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Nombres de los leads visibles + nombre del setter, para mostrarlos en lugar del ID. */
export async function GET(request: NextRequest) {
  const acceso = await autenticarAcceso(request);
  if ("response" in acceso) return acceso.response;
  try {
    const [leads, cfg] = await Promise.all([
      acceso.idsDeLeads().then((ids) => leerNombres(acceso.admin, ids)),
      acceso.admin.from("setter_config").select("nombre_setter").eq("cuenta", CONFIG.configId).maybeSingle(),
    ]);
    return NextResponse.json({ setter: cfg.data?.nombre_setter || "Setter", leads });
  } catch (e) {
    console.error("nombres:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Error al leer los nombres" }, { status: 500 });
  }
}
