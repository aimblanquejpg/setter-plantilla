import { NextResponse, type NextRequest } from "next/server";
import { requireSesion } from "@/lib/api-auth";
import { TZ } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Precios oficiales de Anthropic (USD por millón de tokens). Con Kie el coste real es menor. */
const PRECIOS: Record<string, { in: number; out: number; cw: number; cr: number }> = {
  opus: { in: 4, out: 20, cw: 5, cr: 0.2 },
  sonnet: { in: 2, out: 10, cw: 2.5, cr: 0.1 },
};
const precio = (modelo: string) => (/sonnet/i.test(modelo) ? PRECIOS.sonnet : PRECIOS.opus);

interface Mes {
  mes: string;
  respuestas: number;
  respaldo: number;
  creditos_kie: number;
  usd_lista: number;
  tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
}

/** Uso de IA del mes (YYYY-MM, por defecto el actual): respuestas, tokens, créditos de Kie y coste estimado. Con ?historico=1, todos los meses. */
export async function GET(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  if (request.nextUrl.searchParams.get("historico")) {
    const meses = new Map<string, Mes>();
    const claveMes = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date(iso)).slice(0, 7);
    try {
      for (let i = 0; i < 500; i++) {
        const { data, error } = await s.admin
          .from("setter_uso")
          .select("proveedor, modelo, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens, creditos_kie, created_at")
          .order("id")
          .range(i * 1000, i * 1000 + 999);
        if (error) throw error;
        for (const u of data ?? []) {
          const k = claveMes(u.created_at);
          const m =
            meses.get(k) ??
            { mes: k, respuestas: 0, respaldo: 0, creditos_kie: 0, usd_lista: 0, tokens: 0, input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0 };
          const p = precio(u.modelo);
          m.respuestas++;
          m.input_tokens += u.input_tokens;
          m.output_tokens += u.output_tokens;
          m.cache_write_tokens += u.cache_write_tokens;
          m.cache_read_tokens += u.cache_read_tokens;
          m.tokens += u.input_tokens + u.output_tokens + u.cache_write_tokens + u.cache_read_tokens;
          m.usd_lista += (u.input_tokens * p.in + u.output_tokens * p.out + u.cache_write_tokens * p.cw + u.cache_read_tokens * p.cr) / 1e6;
          m.creditos_kie += Number(u.creditos_kie) || 0;
          if (u.proveedor === "anthropic") m.respaldo++;
          meses.set(k, m);
        }
        if ((data?.length ?? 0) < 1000) break;
      }
      return NextResponse.json({ meses: [...meses.values()].sort((a, b) => b.mes.localeCompare(a.mes)) });
    } catch (e) {
      console.error("coste historico:", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "No se pudo calcular el coste" }, { status: 500 });
    }
  }

  const mesParam = request.nextUrl.searchParams.get("mes");
  const ahora = new Date();
  const [y, m] = mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam.split("-").map(Number) : [ahora.getUTCFullYear(), ahora.getUTCMonth() + 1];
  const desde = new Date(Date.UTC(y, m - 1, 1));
  const hasta = new Date(Date.UTC(y, m, 1));

  const r = { respuestas: 0, respaldo: 0, creditos_kie: 0, usd_lista: 0, usd_kie_equiv: 0, tokens: 0 };
  try {
    for (let i = 0; i < 100; i++) {
      const { data, error } = await s.admin
        .from("setter_uso")
        .select("proveedor, modelo, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens, creditos_kie")
        .gte("created_at", desde.toISOString())
        .lt("created_at", hasta.toISOString())
        .order("id")
        .range(i * 1000, i * 1000 + 999);
      if (error) throw error;
      for (const u of data ?? []) {
        const p = precio(u.modelo);
        const usd = (u.input_tokens * p.in + u.output_tokens * p.out + u.cache_write_tokens * p.cw + u.cache_read_tokens * p.cr) / 1e6;
        r.respuestas++;
        r.tokens += u.input_tokens + u.output_tokens + u.cache_write_tokens + u.cache_read_tokens;
        r.usd_lista += usd;
        r.creditos_kie += Number(u.creditos_kie) || 0;
        if (u.proveedor === "anthropic") r.respaldo++;
      }
      if ((data?.length ?? 0) < 1000) break;
    }
    return NextResponse.json({ mes: `${y}-${String(m).padStart(2, "0")}`, ...r });
  } catch (e) {
    console.error("coste:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo calcular el coste" }, { status: 500 });
  }
}
