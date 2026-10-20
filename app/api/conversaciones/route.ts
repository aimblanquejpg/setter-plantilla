import { NextResponse, type NextRequest } from "next/server";
import { autenticarAcceso } from "@/lib/api-auth";
import { parametroOpcional } from "@/lib/api-params";
import { agregarConversaciones, buscarConversaciones, enriquecer, resumenRapido } from "@/lib/conversaciones";
import { addDaysKey, isValidKey, keyToStart } from "@/lib/dates";
import { leerPausados } from "@/lib/pausas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(request: NextRequest) {
  const acceso = await autenticarAcceso(request);
  if ("response" in acceso) return acceso.response;

  const sp = request.nextUrl.searchParams;
  const desde = parametroOpcional(sp.get("desde"));
  const hasta = parametroOpcional(sp.get("hasta"));
  const minP = parametroOpcional(sp.get("min_mensajes"));
  const q = parametroOpcional(sp.get("q"));
  const offP = parametroOpcional(sp.get("offset"));
  const limP = parametroOpcional(sp.get("limite"));
  if (desde && !isValidKey(desde)) return bad("desde debe ser una fecha YYYY-MM-DD válida");
  if (hasta && !isValidKey(hasta)) return bad("hasta debe ser una fecha YYYY-MM-DD válida");
  if (desde && hasta && desde > hasta) return bad("desde no puede ser posterior a hasta");
  if (minP && !/^\d+$/.test(minP)) return bad("min_mensajes debe ser un entero positivo");
  if ((offP && !/^\d+$/.test(offP)) || (limP && !/^\d+$/.test(limP))) return bad("offset y limite deben ser enteros positivos");
  const minMensajes = minP ? Number(minP) : 0;
  const offset = offP ? Number(offP) : 0;
  const limite = Math.min(limP ? Number(limP) : 50, 100);

  try {
    const [permitidos, pausados] = await Promise.all([acceso.idsDeLeads(), leerPausados(acceso.admin)]);
    const rapido = await resumenRapido(acceso.admin, permitidos, pausados);
    const { conversaciones: todas, truncado } = rapido
      ? { conversaciones: rapido, truncado: false }
      : await agregarConversaciones(acceso.admin, permitidos);
    const coincidencias = q ? await buscarConversaciones(acceso.admin, permitidos, q) : null;

    // Filtro por fecha de actualización, en la zona horaria del negocio: [desde 00:00, hasta+1 00:00).
    const ini = desde ? keyToStart(desde).getTime() : null;
    const fin = hasta ? keyToStart(addDaysKey(hasta, 1)).getTime() : null;
    const filtradas = todas
      .filter((c) => c.mensajes >= minMensajes)
      .filter((c) => !coincidencias || coincidencias.has(c.id))
      .filter((c) => {
        const t = Date.parse(c.actualizada);
        return (ini === null || t >= ini) && (fin === null || t < fin);
      });

    const pagina = filtradas.slice(offset, offset + limite);
    const conversaciones = rapido ? pagina : await enriquecer(acceso.admin, pagina, pausados);
    return NextResponse.json({
      total: filtradas.length,
      ...(truncado && { truncado: true }),
      hay_mas: offset + limite < filtradas.length,
      conversaciones,
    });
  } catch (e) {
    console.error("conversaciones:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Error al leer las conversaciones" }, { status: 500 });
  }
}
