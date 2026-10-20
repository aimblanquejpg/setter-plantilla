import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { CAMPO_PAUSADO, ManychatError, enviarTexto, setCustomField } from "@/lib/manychat";
import { guardarPausa } from "@/lib/pausas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ texto: z.string().trim().min(1).max(1000) });
const H = 3_600_000;

/** Responde a mano a un lead (vía ManyChat), lo guarda en la conversación y pausa el setter para ese lead. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const id = (await params).id.trim();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!id || id.length > 300 || !parsed.success) return NextResponse.json({ error: "Escribe un mensaje (máx. 1000 caracteres)" }, { status: 400 });
  const { texto } = parsed.data;

  try {
    const { data: ev, error } = await s.supabase.from("eventos").select("id").eq("subscriber_id", id).limit(1);
    if (error) throw error;
    if (!ev?.length) return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 });

    // Ventana de Meta: 24 h normal; hasta 7 días como respuesta humana.
    const { data: ult } = await s.admin
      .from("setter_mensajes")
      .select("created_at")
      .eq("subscriber_id", id)
      .eq("role", "user")
      .order("id", { ascending: false })
      .limit(1);
    const desde = ult?.[0] ? Date.now() - Date.parse(ult[0].created_at) : Infinity;
    if (desde > 7 * 24 * H) {
      return NextResponse.json(
        { error: "Instagram no permite escribir a este lead: lleva más de 7 días sin escribirte. Tendrá que escribirte él primero." },
        { status: 409 },
      );
    }

    try {
      const { data: lead } = await s.admin.from("setter_leads").select("*").eq("subscriber_id", id).maybeSingle();
      const canal = (lead as { canal?: string } | null)?.canal ?? "instagram";
      if (canal === "whatsapp" && desde > 24 * H) {
        return NextResponse.json(
          { error: "WhatsApp no permite mensajes libres pasadas 24 h desde el último mensaje del lead (solo plantillas aprobadas)." },
          { status: 409 },
        );
      }
      await enviarTexto(id, texto, desde > 24 * H, canal);
    } catch (e) {
      console.error("responder: manychat:", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: e instanceof ManychatError ? e.message : "Error con ManyChat" }, { status: 502 });
    }

    // Guardar en la conversación (el setter lo tendrá en memoria) y pausar el setter para no pisarse.
    const { error: errIns } = await s.admin
      .from("setter_mensajes")
      .insert({ subscriber_id: id, role: "assistant", content: texto, manual: true });
    if (errIns) console.error("responder: guardar:", errIns.message);
    let pausado = true;
    try {
      await setCustomField(id, CAMPO_PAUSADO, "si");
      await guardarPausa(s.admin, id, true);
    } catch (e) {
      pausado = false;
      console.error("responder: pausa:", e instanceof Error ? e.message : e);
    }
    return NextResponse.json({ ok: true, pausado, guardado: !errIns });
  } catch (e) {
    console.error("responder:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo enviar el mensaje" }, { status: 500 });
  }
}
