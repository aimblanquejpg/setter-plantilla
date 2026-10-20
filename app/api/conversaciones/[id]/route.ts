import { NextResponse, type NextRequest } from "next/server";
import { autenticarAcceso } from "@/lib/api-auth";
import { leerPausados } from "@/lib/pausas";
import { aBurbujas, type MensajeFila } from "@/lib/setter-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGINA = 1000;
const MAX_PAGINAS = 20;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acceso = await autenticarAcceso(request);
  if ("response" in acceso) return acceso.response;

  const id = (await params).id.trim();
  if (!id || id.length > 300) return NextResponse.json({ error: "id no válido" }, { status: 400 });

  try {
    // 404 también si el lead existe pero es de otra cuenta: no se revela. Las consultas van en paralelo.
    const [tiene, pausados] = await Promise.all([acceso.tieneLead(id), leerPausados(acceso.admin)]);
    if (!tiene) return NextResponse.json({ error: "Conversación no encontrada" }, { status: 404 });

    const filas: MensajeFila[] = [];
    let truncado = false;
    for (let i = 0; i < MAX_PAGINAS; i++) {
      const { data, error } = await acceso.admin
        .from("setter_mensajes")
        .select("*")
        .eq("subscriber_id", id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(i * PAGINA, (i + 1) * PAGINA - 1);
      if (error) throw error;
      filas.push(...((data ?? []) as MensajeFila[]));
      if ((data?.length ?? 0) < PAGINA) break;
      if (i === MAX_PAGINAS - 1) truncado = true;
    }

    const mensajes = aBurbujas(filas).map(({ rol, texto, fecha, fase, detalle, manual }) => ({
      rol,
      ...(manual && { manual }),
      texto,
      fecha,
      ...(fase && { fase }),
      ...(detalle && { detalle }),
    }));
    const pausado = pausados.has(id);
    return NextResponse.json({ id, pausado, mensajes, ...(truncado && { truncado: true }) });
  } catch (e) {
    console.error("conversacion:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Error al leer la conversación" }, { status: 500 });
  }
}
