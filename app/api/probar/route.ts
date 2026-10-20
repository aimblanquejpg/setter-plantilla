import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { KieError, streamClaude } from "@/lib/kie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  prompt: z.string().min(1).max(500_000),
  conocimiento: z.string().max(500_000),
  mensajes: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(20_000) }))
    .min(1)
    .max(100),
});

/**
 * Chat de prueba con el setter: mismo modelo y misma forma de montar el prompt que n8n, pero sin ManyChat
 * ni base de datos. Usa el prompt y conocimiento que hay en el editor (aunque no estén guardados).
 */
export async function POST(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  const { prompt, conocimiento, mensajes } = parsed.data;
  if (mensajes[mensajes.length - 1].role !== "user") return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });

  const system: { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[] = [{ type: "text", text: prompt.trim() }];
  if (conocimiento.trim()) {
    system.push({
      type: "text",
      text: `==================================================\nBASE DE CONOCIMIENTO (consulta solo cuando la situación aparezca)\n\n${conocimiento.trim()}`,
    });
  }
  system[system.length - 1].cache_control = { type: "ephemeral" };

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const enviar = (o: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      try {
        await streamClaude({ system, mensajes, maxTokens: 1024, modelo: "claude-opus-5-5" }, (x) => enviar({ t: "d", x }));
        enviar({ t: "fin" });
      } catch (e) {
        console.error("probar:", e instanceof Error ? e.message : e);
        enviar({ t: "err", e: e instanceof KieError ? e.message : "No se pudo responder" });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
