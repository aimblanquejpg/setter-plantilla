import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { CAMPO_PAUSADO, ManychatError, setCustomField } from "@/lib/manychat";
import { guardarPausa } from "@/lib/pausas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ pausado: z.boolean() });

/** Pausa (`AI > Pausado` = «si») o reactiva («no»; ManyChat no acepta vacío) el setter para un lead. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const id = (await params).id.trim();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!id || id.length > 300 || !parsed.success) return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  const { pausado } = parsed.data;

  try {
    const { data, error } = await s.supabase.from("eventos").select("id").eq("subscriber_id", id).limit(1);
    if (error) throw error;
    if (!data?.length) return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 });

    try {
      await setCustomField(id, CAMPO_PAUSADO, pausado ? "si" : "no");
    } catch (e) {
      console.error("pausa: manychat:", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: e instanceof ManychatError ? e.message : "Error con ManyChat" }, { status: 502 });
    }
    try {
      await guardarPausa(s.admin, id, pausado);
    } catch (e) {
      console.error("pausa: setter_pausas:", e instanceof Error ? e.message : e);
      return NextResponse.json(
        { error: "ManyChat se actualizó, pero no se pudo guardar el estado en el panel (¿falta la tabla setter_pausas?)." },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true, pausado });
  } catch (e) {
    console.error("pausa:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo cambiar el estado del setter" }, { status: 500 });
  }
}
