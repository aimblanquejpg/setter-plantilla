import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { CONFIG } from "@/lib/config";
import { DEMO, SLACK_AVISOS, esVisitante, faseDe, ipDe, sinFase } from "@/lib/demo";
import { KieError, streamClaude, type MensajeClaude } from "@/lib/kie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const inicioDia = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
};

async function historial(admin: ReturnType<typeof createAdminClient>, visitante: string) {
  const { data, error } = await admin
    .from("demo_mensajes")
    .select("role, content, created_at")
    .eq("visitante", visitante)
    .order("id", { ascending: true })
    .limit(200);
  if (error) throw error;
  return data ?? [];
}

/** Historial del visitante (para recuperar el chat al recargar) y mensajes restantes. */
export async function GET(request: NextRequest) {
  const v = request.nextUrl.searchParams.get("visitante");
  if (!esVisitante(v)) return NextResponse.json({ mensajes: [], restantes: DEMO.MAX_MENSAJES_VISITANTE });
  try {
    const filas = await historial(createAdminClient(), v);
    const usados = filas.filter((f) => f.role === "user").length;
    return NextResponse.json({
      mensajes: filas.map((f) => ({ role: f.role, content: f.role === "assistant" ? sinFase(f.content) : f.content })),
      restantes: Math.max(0, DEMO.MAX_MENSAJES_VISITANTE - usados),
    });
  } catch {
    return NextResponse.json({ mensajes: [], restantes: DEMO.MAX_MENSAJES_VISITANTE });
  }
}

const bodySchema = z.object({ visitante: z.string(), mensaje: z.string().trim().min(1).max(DEMO.MAX_CARACTERES) });

export async function POST(request: NextRequest) {
  if (!CONFIG.demo.activa) return NextResponse.json({ error: "La demo no está activada." }, { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !esVisitante(parsed.data.visitante)) {
    return NextResponse.json({ error: `Escribe un mensaje (máximo ${DEMO.MAX_CARACTERES} caracteres).` }, { status: 400 });
  }
  const { visitante, mensaje } = parsed.data;
  const ip = ipDe(request.headers);
  const admin = createAdminClient();

  try {
    const previos = await historial(admin, visitante);
    const usados = previos.filter((f) => f.role === "user").length;
    if (usados >= DEMO.MAX_MENSAJES_VISITANTE) {
      return NextResponse.json({ error: "limite", restantes: 0 }, { status: 429 });
    }
    const ultimo = previos.filter((f) => f.role === "user").pop();
    if (ultimo && Date.now() - Date.parse(ultimo.created_at) < DEMO.SEGUNDOS_ENTRE_MENSAJES * 1000) {
      return NextResponse.json({ error: "Espera un momento antes de enviar otro mensaje." }, { status: 429 });
    }
    const [{ count: porIp }, { count: hoy }] = await Promise.all([
      admin.from("demo_mensajes").select("id", { count: "exact", head: true }).eq("ip", ip).eq("role", "user").gte("created_at", inicioDia()),
      admin.from("demo_mensajes").select("id", { count: "exact", head: true }).eq("role", "user").gte("created_at", inicioDia()),
    ]);
    if ((porIp ?? 0) >= DEMO.MAX_MENSAJES_IP_DIA) return NextResponse.json({ error: "limite", restantes: 0 }, { status: 429 });
    if ((hoy ?? 0) >= DEMO.MAX_MENSAJES_DIA_TOTAL) {
      return NextResponse.json({ error: "La demo ha llegado a su límite de hoy. Vuelve mañana." }, { status: 429 });
    }

    const { data: cfg } = await admin.from("setter_config").select("prompt").eq("cuenta", "demo").maybeSingle();
    const prompt = cfg?.prompt?.trim();
    if (!prompt) return NextResponse.json({ error: "La demo no está disponible ahora mismo." }, { status: 503 });

    await admin.from("demo_mensajes").insert({ visitante, ip, role: "user", content: mensaje });

    // Historial para el modelo: turnos alternos (mensajes seguidos del mismo rol se juntan).
    const mensajes: MensajeClaude[] = [];
    for (const f of [...previos, { role: "user", content: mensaje }]) {
      const role = f.role === "assistant" ? "assistant" : "user";
      const ult = mensajes[mensajes.length - 1];
      if (ult && ult.role === role) ult.content += `\n${f.content}`;
      else mensajes.push({ role, content: f.content });
    }
    while (mensajes.length && mensajes[0].role !== "user") mensajes.shift();
    const restantes = DEMO.MAX_MENSAJES_VISITANTE - usados - 1;
    const faseAntes = new Set(previos.filter((f) => f.role === "assistant").flatMap((f) => faseDe(f.content).fases));

    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const enviar = (o: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
        enviar({ t: "meta", restantes });
        try {
          const texto = await streamClaude(
            {
              system: [{ type: "text", text: prompt, cache_control: { type: "ephemeral" } }],
              mensajes: mensajes.slice(-40),
              maxTokens: 700,
              modelo: "claude-opus-5-5",
            },
            (x) => enviar({ t: "d", x }),
          );
          await admin.from("demo_mensajes").insert({ visitante, ip, role: "assistant", content: texto });
          // Aviso a Slack la primera vez que un visitante llega a oferta o agenda.
          const { fases, detalle } = faseDe(texto);
          const nueva = fases.find((f) => (f === "oferta" || f === "agendado") && !faseAntes.has(f));
          if (nueva && SLACK_AVISOS) {
            const resumen = [...mensajes.filter((m) => m.role === "user").slice(-3).map((m) => `> ${m.content.slice(0, 150)}`)].join("\n");
            await fetch(SLACK_AVISOS, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: `${nueva === "agendado" ? ":calendar: *Demo web: alguien dice que ha agendado*" : ":fire: *Demo web: se le ha ofrecido la llamada a un visitante*"}${detalle ? `\n*Detalle:* ${detalle}` : ""}\n*Últimos mensajes:*\n${resumen}`,
              }),
              signal: AbortSignal.timeout(5000),
            }).catch(() => {});
          }
          enviar({ t: "fin" });
        } catch (e) {
          console.error("demo:", e instanceof Error ? e.message : e);
          enviar({ t: "err", e: e instanceof KieError ? "El setter está saturado ahora mismo. Prueba de nuevo en unos segundos." : "No se pudo responder" });
        }
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
    });
  } catch (e) {
    console.error("demo:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo responder" }, { status: 500 });
  }
}
