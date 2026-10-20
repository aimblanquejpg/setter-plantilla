import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { isValidKey } from "@/lib/dates";
import { AVISO_DATOS, construirContexto, periodo, PRESETS_INFORME } from "@/lib/informes-contexto";
import { KieError, llamarClaude } from "@/lib/kie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const bodySchema = z.object({
  cuenta_id: z.string().min(1).max(100),
  preset: z.enum(PRESETS_INFORME),
  desde: z.string().refine(isValidKey).optional(),
  hasta: z.string().refine(isValidKey).optional(),
});

const SYSTEM = `Eres un analista de ventas experto en setters de IA que cualifican leads por DM de Instagram. Redactas informes en español, claros y accionables, en Markdown.

Recibirás las métricas del embudo del periodo (inicio → diagnosticado → oferta → agendado) y las conversaciones del setter con los leads. Estructura del informe:
1. **Resumen de números**: leads, diagnosticados, ofertas, agendados y comparación con el periodo anterior si existe.
2. **Conversión entre fases**: tasa de cada paso y cuál rinde peor.
3. **Cuellos de botella**: en qué fase y por qué se caen los leads, con ejemplos reales (cita frases textuales breves de las conversaciones y su id).
4. **Objeciones frecuentes**: agrupadas, con cuántas veces aparecen aproximadamente y ejemplos.
5. **Recomendaciones concretas para el prompt del setter**: cambios específicos (qué añadir, quitar o reformular), priorizados.

Basa todo en los datos recibidos; si hay pocos datos, dilo en vez de inventar. ${AVISO_DATOS}`;

export async function POST(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (parsed.data.preset === "custom" && !(parsed.data.desde && parsed.data.hasta))) {
    return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  }
  const { cuenta_id, preset, desde, hasta } = parsed.data;
  if (desde && hasta && desde > hasta) return NextResponse.json({ error: "desde no puede ser posterior a hasta" }, { status: 400 });

  // Solo cuentas del usuario (RLS).
  const { data: cuenta } = await s.supabase.from("cuentas").select("id, nombre").eq("id", cuenta_id).maybeSingle();
  if (!cuenta) return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });

  try {
    const p = periodo(preset, desde, hasta);
    const ctx = await construirContexto(s.admin, cuenta_id, p.range, p.prev);
    const contenido = await llamarClaude({
      system: SYSTEM,
      maxTokens: 8000,
      mensajes: [{ role: "user", content: `Genera el informe del setter con estos datos.\n\n${ctx.texto}` }],
    });

    const titulo = `Informe del setter · ${p.desde === p.hasta ? p.desde : `${p.desde} → ${p.hasta}`}`;
    const { data, error } = await s.admin
      .from("informes")
      .insert({ cuenta_id, titulo, contenido, periodo_desde: p.desde, periodo_hasta: p.hasta })
      .select("id")
      .single();
    if (error) throw error;
    return NextResponse.json({ ok: true, id: data.id, titulo });
  } catch (e) {
    console.error("informes/generar:", e instanceof Error ? e.message : e);
    const status = e instanceof KieError ? 502 : 500;
    return NextResponse.json({ error: e instanceof KieError ? e.message : "No se pudo generar el informe" }, { status });
  }
}
