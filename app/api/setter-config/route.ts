import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSesion } from "@/lib/api-auth";
import { CONFIG } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CUENTA = CONFIG.configId;

export async function GET() {
  const s = await requireSesion();
  if ("response" in s) return s.response;
  const { data, error } = await s.admin
    .from("setter_config")
    .select("*")
    .eq("cuenta", CUENTA)
    .maybeSingle();
  if (error) {
    console.error("setter-config GET:", error.message);
    return NextResponse.json({ error: "Error al leer la configuración" }, { status: 500 });
  }
  const { data: demo } = await s.admin.from("setter_config").select("prompt").eq("cuenta", "demo").maybeSingle();
  return NextResponse.json({
    demo_prompt: demo?.prompt ?? "",
    prompt: data?.prompt ?? "",
    conocimiento: data?.conocimiento ?? "",
    nombre_setter: data?.nombre_setter || "Setter",
    updated_at: data?.updated_at ?? null,
  });
}

const bodySchema = z.object({
  campo: z.enum(["prompt", "conocimiento", "nombre_setter", "demo_prompt"]),
  valor: z.string().max(500_000),
  /** `updated_at` que tenía el editor al cargar: evita pisar un cambio hecho desde otro sitio. */
  base_updated_at: z.string().nullable(),
});

export async function PUT(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos incorrectos" }, { status: 400 });
  const { campo, valor, base_updated_at } = parsed.data;
  if (campo === "demo_prompt") {
    const { error } = await s.admin
      .from("setter_config")
      .upsert({ cuenta: "demo", prompt: valor, updated_at: new Date().toISOString() });
    if (error) {
      console.error("setter-config PUT demo:", error.message);
      return NextResponse.json({ error: "Error al guardar el prompt de la demo" }, { status: 500 });
    }
    return NextResponse.json({ ok: true, updated_at: base_updated_at });
  }
  if (campo === "nombre_setter") {
    const nombre = valor.trim();
    if (!nombre || nombre.length > 40) return NextResponse.json({ error: "El nombre debe tener entre 1 y 40 caracteres" }, { status: 400 });
    const { error } = await s.admin.from("setter_config").update({ nombre_setter: nombre }).eq("cuenta", CUENTA);
    if (error) {
      console.error("setter-config PUT nombre:", error.message);
      return NextResponse.json({ error: "Error al guardar el nombre" }, { status: 500 });
    }
    return NextResponse.json({ ok: true, updated_at: base_updated_at });
  }

  let q = s.admin
    .from("setter_config")
    .update({ [campo]: valor, updated_at: new Date().toISOString() })
    .eq("cuenta", CUENTA);
  if (base_updated_at) q = q.eq("updated_at", base_updated_at);
  const { data, error } = await q.select("updated_at");
  if (error) {
    console.error("setter-config PUT:", error.message);
    return NextResponse.json({ error: "Error al guardar" }, { status: 500 });
  }
  if (!data?.length) {
    return NextResponse.json(
      { error: "La configuración ha cambiado desde que la abriste. Recarga para ver la última versión." },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true, updated_at: data[0].updated_at });
}
