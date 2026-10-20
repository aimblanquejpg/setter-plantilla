import type { Fase, Lead } from "./types";

export const FASES: { key: Fase; label: string; color: string }[] = [
  { key: "inicio", label: "Lead", color: "oklch(0.72 0.15 255)" },
  { key: "diagnosticado", label: "Diagnosticado", color: "oklch(0.74 0.14 300)" },
  { key: "oferta", label: "Oferta", color: "oklch(0.8 0.15 80)" },
  { key: "agendado", label: "Agendado", color: "oklch(0.78 0.16 160)" },
];

export const FASE_INFO = Object.fromEntries(FASES.map((f) => [f.key, f])) as Record<Fase, (typeof FASES)[number]>;

/** Fase más avanzada alcanzada por el lead. */
export function faseActual(l: Lead): Fase {
  if (l.agendado) return "agendado";
  if (l.oferta) return "oferta";
  if (l.diagnosticado) return "diagnosticado";
  return "inicio";
}
