import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { dayKey, isValidKey } from "@/lib/dates";
import { AVISO_DATOS, construirContexto, periodo, PRESETS_INFORME } from "@/lib/informes-contexto";
import { KieError, llamarClaude, streamClaude } from "@/lib/kie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  cuenta_id: z.string().min(1).max(100),
  /** "auto": el periodo se deduce de la pregunta. */
  preset: z.enum([...PRESETS_INFORME, "auto"]),
  desde: z.string().refine(isValidKey).optional(),
  hasta: z.string().refine(isValidKey).optional(),
  mensajes: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20_000) }))
    .min(1)
    .max(40),
});

const SYSTEM = `Eres el asistente de análisis de un panel de setters de IA (cualificación de leads por DM de Instagram). Responde en español, de forma directa, usando SOLO las métricas y conversaciones del periodo que se te dan. Cuando afirmes algo sobre las conversaciones, apóyate en ejemplos reales (id de conversación y cita breve). Si los datos no bastan para responder, dilo. ${AVISO_DATOS}`;

/** Deduce el periodo que pide la pregunta; por defecto, últimos 7 días. */
async function periodoDePregunta(pregunta: string) {
  const hoy = dayKey(new Date());
  const fallback = periodo("7d");
  try {
    const t = await llamarClaude({
      system: `Hoy es ${hoy}. Devuelve SOLO un JSON {"desde":"YYYY-MM-DD","hasta":"YYYY-MM-DD"} con el periodo al que se refiere la pregunta del usuario (p. ej. «la semana» = últimos 7 días, «este mes» = desde el día 1 del mes actual hasta hoy, «ayer»). Si no indica periodo, usa los últimos 7 días terminando hoy.`,
      maxTokens: 100,
      mensajes: [{ role: "user", content: pregunta.slice(0, 2000) }],
    });
    const j = JSON.parse(/\{[\s\S]*\}/.exec(t)?.[0] ?? "");
    if (isValidKey(j.desde) && isValidKey(j.hasta) && j.desde <= j.hasta) {
      const p = periodo("custom", j.desde, j.hasta);
      const dias = (p.range.end!.getTime() - p.range.start!.getTime()) / 86_400_000;
      if (dias <= 366) return p;
    }
  } catch (e) {
    if (e instanceof KieError && /KIE_API_KEY/.test(e.message)) throw e;
  }
  return fallback;
}

export async function POST(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  const { cuenta_id, preset, desde, hasta, mensajes } = parsed.data;
  if (preset === "custom" && !(desde && hasta && desde <= hasta)) {
    return NextResponse.json({ error: "Periodo personalizado no válido" }, { status: 400 });
  }
  if (mensajes[mensajes.length - 1].role !== "user") return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });

  const { data: cuenta } = await s.supabase.from("cuentas").select("id").eq("id", cuenta_id).maybeSingle();
  if (!cuenta) return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });

  // Respuesta en streaming: una línea JSON por evento (meta → trozos de texto → fin o error).
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const enviar = (o: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      try {
        const p = preset === "auto" ? await periodoDePregunta(mensajes[mensajes.length - 1].content) : periodo(preset, desde, hasta);
        enviar({ t: "meta", periodo: { desde: p.desde, hasta: p.hasta } });
        const ctx = await construirContexto(s.admin, cuenta_id, p.range, p.prev);
        await streamClaude(
          { system: `${SYSTEM}\n\n# Datos del periodo\n${ctx.texto}`, maxTokens: 4000, mensajes },
          (x) => enviar({ t: "d", x }),
        );
        enviar({ t: "fin" });
      } catch (e) {
        console.error("asistente:", e instanceof Error ? e.message : e);
        enviar({ t: "err", e: e instanceof KieError ? e.message : "No se pudo responder" });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
