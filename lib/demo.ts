import "server-only";

/** Límites de la demo pública (anti-spam y tope de gasto). */
export const DEMO = {
  MAX_MENSAJES_VISITANTE: 20,
  MAX_MENSAJES_IP_DIA: 40,
  MAX_MENSAJES_DIA_TOTAL: 400,
  SEGUNDOS_ENTRE_MENSAJES: 3,
  MAX_CARACTERES: 600,
};

/** Avisos de leads de la demo al canal de Slack de avisos (opcional). */
export const SLACK_AVISOS = process.env.SLACK_WEBHOOK_AVISOS?.trim() || "";

export const esVisitante = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9-]{16,64}$/.test(v);

export function ipDe(headers: Headers) {
  return (headers.get("x-forwarded-for")?.split(",")[0] ?? headers.get("x-real-ip") ?? "").trim().slice(0, 64);
}

const LINEA_FASE = /^\s*FASE\s*:\s*([^|\n]*)(?:\|\s*DETALLE\s*:\s*(.*))?$/im;

export function faseDe(texto: string): { fases: string[]; detalle: string } {
  const m = LINEA_FASE.exec(texto);
  if (!m) return { fases: [], detalle: "" };
  return {
    fases: m[1]
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    detalle: (m[2] ?? "").trim(),
  };
}

/** Quita la línea interna FASE del texto que ve el visitante. */
export const sinFase = (texto: string) =>
  texto
    .split(/\r?\n/)
    .filter((l) => !/^\s*FASE\s*:/i.test(l))
    .join("\n")
    .trim();
