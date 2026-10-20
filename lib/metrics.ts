import { addDaysKey, dayKey, keyToStart, type Range } from "./dates";
import type { Lead } from "./types";

export interface Metrics {
  leads: number;
  diagnosticados: number;
  ofertas: number;
  agendados: number;
  convLeadDiag: number | null;
  convDiagOferta: number | null;
  convOfertaAgendado: number | null;
  pctAgendados: number | null;
  ofertasSinDiag: number;
  reservasSinOferta: number;
  tiempos: { inicioDiag: number | null; diagOferta: number | null; ofertaAgendado: number | null };
}

const ratio = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);

function avgGap(leads: Lead[], from: keyof Lead, to: keyof Lead): number | null {
  let sum = 0;
  let n = 0;
  for (const l of leads) {
    const a = l[from];
    const b = l[to];
    if (!a || !b) continue;
    const diff = new Date(b).getTime() - new Date(a).getTime();
    if (diff >= 0) {
      sum += diff;
      n++;
    }
  }
  return n ? sum / n : null;
}

export function computeMetrics(leads: Lead[]): Metrics {
  const diagnosticados = leads.filter((l) => l.diagnosticado).length;
  const ofertas = leads.filter((l) => l.oferta).length;
  const agendados = leads.filter((l) => l.agendado).length;
  return {
    leads: leads.length,
    diagnosticados,
    ofertas,
    agendados,
    convLeadDiag: ratio(diagnosticados, leads.length),
    convDiagOferta: ratio(ofertas, diagnosticados),
    convOfertaAgendado: ratio(agendados, ofertas),
    pctAgendados: ratio(agendados, leads.length),
    ofertasSinDiag: leads.filter((l) => l.oferta && !l.diagnosticado).length,
    reservasSinOferta: leads.filter((l) => l.agendado && !l.oferta).length,
    tiempos: {
      inicioDiag: avgGap(leads, "inicio", "diagnosticado"),
      diagOferta: avgGap(leads, "diagnosticado", "oferta"),
      ofertaAgendado: avgGap(leads, "oferta", "agendado"),
    },
  };
}

/** Variación respecto al periodo anterior. `null` si no hay base de comparación. */
export function delta(cur: number | null, prev: number | null, mode: "rel" | "pp"): number | null {
  if (cur === null || prev === null) return null;
  if (mode === "pp") return cur - prev;
  if (prev === 0) return cur === 0 ? 0 : null;
  return ((cur - prev) / prev) * 100;
}

export interface DayPoint {
  key: string;
  leads: number;
  agendados: number;
}

/** Serie diaria por cohorte: cada lead cuenta en el día de su `inicio`. */
export function dailySeries(leads: Lead[], range: Range, now = new Date()): DayPoint[] {
  const withInicio = leads.filter((l) => l.inicio);
  if (!withInicio.length && (range.start === null || range.end === null)) return [];

  const todayKey = dayKey(now);
  let first: string;
  let last: string;
  if (range.start) {
    first = dayKey(range.start);
    const endKey = range.end ? dayKey(new Date(range.end.getTime() - 1)) : todayKey;
    last = endKey > todayKey ? todayKey : endKey;
  } else {
    first = withInicio.reduce((m, l) => { const k = dayKey(new Date(l.inicio!)); return k < m ? k : m; }, todayKey);
    last = todayKey;
  }
  if (first > last) return [];

  const map = new Map<string, DayPoint>();
  for (let k = first, i = 0; k <= last && i < 3700; k = addDaysKey(k, 1), i++) map.set(k, { key: k, leads: 0, agendados: 0 });
  for (const l of withInicio) {
    const p = map.get(dayKey(new Date(l.inicio!)));
    if (!p) continue;
    p.leads++;
    if (l.agendado) p.agendados++;
  }
  return [...map.values()];
}

export { keyToStart };
