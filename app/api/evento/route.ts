import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { autenticarCuenta } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EVENTOS = ["inicio", "diagnosticado", "oferta", "agendado"] as const;

const ALIAS: Record<string, (typeof EVENTOS)[number]> = {
  agendada: "agendado",
  agenda: "agendado",
  reservado: "agendado",
  reservada: "agendado",
  diagnostico: "diagnosticado",
  diagnosticada: "diagnosticado",
  ofertado: "oferta",
  ofertada: "oferta",
};

/** trim + minúsculas + sin tildes, y conversión de variantes conocidas. */
function normalizarEvento(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const limpio = v.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return ALIAS[limpio] ?? limpio;
}

const bodySchema = z.object({
  subscriber_id: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().min(1, "subscriber_id es obligatorio").max(200)),
  evento: z.enum(EVENTOS, { message: `evento debe ser uno de: ${EVENTOS.join(", ")}` }),
  detalle: z.string().max(5000).nullish(),
});

export async function POST(request: NextRequest) {
  const auth = await autenticarCuenta(request);
  if ("response" in auth) return auth.response;
  const { cuentaId, supabase } = auth;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "El cuerpo debe ser JSON válido" }, { status: 400 });
  }

  const body = json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
  const eventoRecibido = body?.evento;
  const parsed = bodySchema.safeParse(body && { ...body, evento: normalizarEvento(body.evento) });
  if (!parsed.success) {
    const detalles = parsed.error.issues.map((i) =>
      i.path[0] === "evento"
        ? `evento: valor no válido, recibido ${JSON.stringify(eventoRecibido) ?? "(ausente)"}; debe ser uno de: ${EVENTOS.join(", ")}`
        : `${i.path.join(".")}: ${i.message}`,
    );
    return NextResponse.json({ error: "Datos incorrectos", detalles }, { status: 400 });
  }

  const { subscriber_id, evento, detalle } = parsed.data;
  const { data, error } = await supabase
    .from("eventos")
    .insert({ cuenta_id: cuentaId, subscriber_id, evento, detalle: detalle ?? null })
    .select("id")
    .single();

  if (error) {
    console.error("evento: error insertando", error.message);
    return NextResponse.json({ error: "No se pudo guardar el evento" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
