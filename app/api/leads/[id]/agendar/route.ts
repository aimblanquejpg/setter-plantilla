import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { CAMPO_FASE, ETIQUETA_AGENDADO, ManychatError, addTag, setCustomField } from "@/lib/manychat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ cuenta_id: z.string().min(1).max(100) });

/** Marca un lead como agendado: ManyChat (`AI > Fase`) y después un evento «agendado» en Supabase. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const id = (await params).id.trim();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!id || id.length > 300 || !parsed.success) return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  const { cuenta_id } = parsed.data;

  try {
    // Con RLS del usuario: solo puede actuar sobre leads de sus cuentas.
    const { data: previos, error } = await s.supabase
      .from("eventos")
      .select("evento")
      .eq("cuenta_id", cuenta_id)
      .eq("subscriber_id", id);
    if (error) throw error;
    if (!previos?.length) return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 });
    if (previos.some((e) => e.evento === "agendado")) return NextResponse.json({ ok: true, ya_agendado: true });

    try {
      await setCustomField(id, CAMPO_FASE, "agendado");
      // La etiqueta corta los follow-ups en ManyChat; si aún no existe, no bloquea el marcado.
      await addTag(id, ETIQUETA_AGENDADO).catch((e) => console.error("agendar: etiqueta:", e instanceof Error ? e.message : e));
    } catch (e) {
      console.error("agendar: manychat:", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: e instanceof ManychatError ? e.message : "Error con ManyChat" }, { status: 502 });
    }

    const { error: errIns } = await s.admin
      .from("eventos")
      .insert({ cuenta_id, subscriber_id: id, evento: "agendado", detalle: "marcado a mano" });
    if (errIns) {
      console.error("agendar: insert:", errIns.message);
      return NextResponse.json(
        { error: "ManyChat se actualizó, pero no se pudo guardar el evento. Vuelve a intentarlo." },
        { status: 500 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("agendar:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo marcar como agendado" }, { status: 500 });
  }
}
