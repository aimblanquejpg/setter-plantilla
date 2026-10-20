import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { autenticarCuenta } from "@/lib/api-auth";
import { isValidKey } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fecha = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.string().refine(isValidKey, "debe ser una fecha YYYY-MM-DD válida").nullable())
  .nullish();

const bodySchema = z
  .object({
    titulo: z.string().trim().min(1, "titulo es obligatorio").max(300),
    contenido: z.string().trim().min(1, "contenido es obligatorio").max(200_000),
    periodo_desde: fecha,
    periodo_hasta: fecha,
  })
  .refine((b) => !b.periodo_desde || !b.periodo_hasta || b.periodo_desde <= b.periodo_hasta, {
    message: "periodo_desde no puede ser posterior a periodo_hasta",
    path: ["periodo_desde"],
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

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos incorrectos", detalles: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }

  const { titulo, contenido, periodo_desde, periodo_hasta } = parsed.data;
  const { data, error } = await supabase
    .from("informes")
    .insert({
      cuenta_id: cuentaId,
      titulo,
      contenido,
      periodo_desde: periodo_desde ?? null,
      periodo_hasta: periodo_hasta ?? null,
    })
    .select("id")
    .single();

  if (error) {
    console.error("informe: error insertando", error.message);
    return NextResponse.json({ error: "No se pudo guardar el informe" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
