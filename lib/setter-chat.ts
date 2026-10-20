/** Mensajes de `setter_mensajes` → burbujas de chat. Sin dependencias de servidor. */
export interface MensajeFila {
  id: string | number;
  subscriber_id: string;
  role: string;
  content: string | null;
  created_at: string;
  manual?: boolean | null;
}

export interface Burbuja {
  rol: "lead" | "setter";
  texto: string;
  fecha: string;
  /** Solo en la última burbuja de una respuesta del setter que traía línea «FASE:». */
  fase?: string;
  /** Texto tras «DETALLE:» en la línea interna, si lo hay. */
  detalle?: string;
  /** Escrito a mano desde el panel. */
  manual?: boolean;
}

const LINEA_FASE = /^\s*FASE\s*:\s*(.*?)\s*$/i;
const SEP_DETALLE = /\s*\|\s*DETALLE\s*:\s*/i;

/** «FASE: x | DETALLE: y» → { fase, detalle }. */
export function parseLineaFase(valor: string): { fase?: string; detalle?: string } {
  const [fase, ...resto] = valor.split(SEP_DETALLE);
  return { fase: fase.trim() || undefined, detalle: resto.join(" | ").trim() || undefined };
}

/**
 * Las respuestas del setter llevan una línea interna «FASE: x»: no es un mensaje, es la fase.
 * Cada línea restante de una respuesta del setter es un mensaje distinto. El lead es un solo mensaje.
 */
export function aBurbujas(filas: MensajeFila[]): Burbuja[] {
  const out: Burbuja[] = [];
  for (const f of filas) {
    const contenido = f.content ?? "";
    if (f.role === "user") {
      if (contenido.trim()) out.push({ rol: "lead", texto: contenido.trim(), fecha: f.created_at });
      continue;
    }
    if (f.role !== "assistant") continue;
    let fase: string | undefined;
    let detalle: string | undefined;
    const inicio = out.length;
    for (const linea of contenido.split(/\r?\n/)) {
      const m = LINEA_FASE.exec(linea);
      if (m) ({ fase, detalle } = parseLineaFase(m[1]));
      else if (linea.trim()) out.push({ rol: "setter", texto: linea.trim(), fecha: f.created_at, ...(f.manual && { manual: true }) });
    }
    if (fase) {
      if (out.length === inicio) out.push({ rol: "setter", texto: "", fecha: f.created_at }); // respuesta con solo fase
      out[out.length - 1].fase = fase;
      if (detalle) out[out.length - 1].detalle = detalle;
    }
  }
  return out;
}
