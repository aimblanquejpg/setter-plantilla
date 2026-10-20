import { dayKey, TZ, type Range } from "./dates";
import { faseActual } from "./fases";
import { computeMetrics, delta, type Metrics } from "./metrics";
import type { Evento, Lead } from "./types";

const r2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);
const horas = (ms: number | null) => (ms === null ? null : r2(ms / 3_600_000));

/** Mismos KPIs que el dashboard, con nombres estables para la API. */
export function kpisJson(m: Metrics) {
  return {
    leads: m.leads,
    diagnosticados: m.diagnosticados,
    ofertas: m.ofertas,
    agendados: m.agendados,
    conversion_lead_diagnosticado: r2(m.convLeadDiag),
    conversion_diagnosticado_oferta: r2(m.convDiagOferta),
    conversion_oferta_agendado: r2(m.convOfertaAgendado),
    pct_agendados_sobre_leads: r2(m.pctAgendados),
    ofertas_sin_diagnostico: m.ofertasSinDiag,
    reservas_sin_oferta: m.reservasSinOferta,
  };
}

type Kpis = ReturnType<typeof kpisJson>;
const TASAS = new Set<keyof Kpis>([
  "conversion_lead_diagnosticado",
  "conversion_diagnosticado_oferta",
  "conversion_oferta_agendado",
  "pct_agendados_sobre_leads",
]);

/** Variación vs. periodo anterior: % relativo en recuentos y puntos porcentuales en tasas. */
function variacion(cur: Kpis, prev: Kpis) {
  const out: Record<string, number | null> = {};
  for (const k of Object.keys(cur) as (keyof Kpis)[]) {
    out[k] = r2(delta(cur[k], prev[k], TASAS.has(k) ? "pp" : "rel"));
  }
  return out;
}

const periodoJson = (r: Range) => ({
  desde: dayKey(r.start!),
  hasta: dayKey(new Date(r.end!.getTime() - 1)),
});

export function construirResumen(args: {
  leads: Lead[];
  prevLeads: Lead[];
  eventos: Evento[];
  range: Range;
  prev: Range;
}) {
  const { leads, prevLeads, eventos, range, prev } = args;
  const m = computeMetrics(leads);
  const mPrev = computeMetrics(prevLeads);
  const kpis = kpisJson(m);
  const kpisPrev = kpisJson(mPrev);

  const porLead = new Map<string, Evento[]>();
  for (const e of eventos) {
    const arr = porLead.get(e.subscriber_id);
    if (arr) arr.push(e);
    else porLead.set(e.subscriber_id, [e]);
  }

  return {
    periodo: { ...periodoJson(range), zona_horaria: TZ },
    kpis,
    comparacion: {
      periodo_anterior: periodoJson(prev),
      kpis: kpisPrev,
      variacion: variacion(kpis, kpisPrev),
    },
    tiempos_medios: {
      lead_a_diagnosticado_horas: horas(m.tiempos.inicioDiag),
      diagnosticado_a_oferta_horas: horas(m.tiempos.diagOferta),
      oferta_a_agendado_horas: horas(m.tiempos.ofertaAgendado),
    },
    leads: leads.map((l) => ({
      subscriber_id: l.subscriber_id,
      fase_actual: faseActual(l),
      fechas: { inicio: l.inicio, diagnosticado: l.diagnosticado, oferta: l.oferta, agendado: l.agendado },
      ultima_actividad: l.ultima_actividad,
      eventos: (porLead.get(l.subscriber_id) ?? []).map((e) => ({
        evento: e.evento,
        fecha_hora: e.fecha_hora,
        detalle: e.detalle,
      })),
    })),
  };
}
