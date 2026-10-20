import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { delta, type Metrics } from "@/lib/metrics";
import { fmtInt, fmtPct } from "./format";

interface KpiDef {
  label: string;
  hint?: string;
  get: (m: Metrics) => number | null;
  kind: "int" | "pct";
  /** Si sube, es malo (p. ej. ofertas sin diagnóstico). */
  invert?: boolean;
}

const ROW_COUNTS: KpiDef[] = [
  { label: "Leads", get: (m) => m.leads, kind: "int" },
  { label: "Diagnosticados", get: (m) => m.diagnosticados, kind: "int" },
  { label: "Ofertas", get: (m) => m.ofertas, kind: "int" },
  { label: "Agendados", get: (m) => m.agendados, kind: "int" },
];
const ROW_RATES: KpiDef[] = [
  { label: "Lead → Diagnosticado", get: (m) => m.convLeadDiag, kind: "pct" },
  { label: "Diagnosticado → Oferta", get: (m) => m.convDiagOferta, kind: "pct" },
  { label: "Oferta → Agendado", get: (m) => m.convOfertaAgendado, kind: "pct" },
  { label: "% Agendados sobre leads", get: (m) => m.pctAgendados, kind: "pct" },
];
const ROW_ANOMALIES: KpiDef[] = [
  { label: "Ofertas sin diagnóstico", hint: "Ofertas de leads que no pasaron por diagnóstico", get: (m) => m.ofertasSinDiag, kind: "int", invert: true },
  { label: "Reservas sin oferta", hint: "Agendados de leads que no recibieron oferta", get: (m) => m.reservasSinOferta, kind: "int", invert: true },
];

function Delta({ cur, prev, def }: { cur: number | null; prev: number | null; def: KpiDef }) {
  const pp = def.kind === "pct";
  const d = delta(cur, prev, pp ? "pp" : "rel");
  if (d === null) return <span className="text-xs text-muted-foreground">Sin base previa</span>;
  const rounded = Math.round(d * 10) / 10;
  const flat = rounded === 0;
  const up = rounded > 0;
  const good = def.invert ? !up : up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const txt = `${up ? "+" : ""}${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(rounded)}${pp ? " pp" : " %"}`;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          flat ? "text-muted-foreground" : good ? "text-emerald-400" : "text-rose-400",
        )}
      >
        <Icon className="size-3.5" />
        {txt}
      </span>
      <span className="text-muted-foreground">vs. periodo anterior</span>
    </span>
  );
}

function KpiCard({ def, cur, prev, compare }: { def: KpiDef; cur: Metrics; prev: Metrics; compare: boolean }) {
  const v = def.get(cur);
  return (
    <Card className="gap-2 p-4" title={def.hint}>
      <div className="text-xs font-medium text-muted-foreground">{def.label}</div>
      <div className="text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">
        {v === null ? "—" : def.kind === "int" ? fmtInt(v) : fmtPct(v)}
      </div>
      <div className="min-h-4">{compare && <Delta cur={v} prev={def.get(prev)} def={def} />}</div>
    </Card>
  );
}

export function KpiCards({ cur, prev, compare }: { cur: Metrics; prev: Metrics; compare: boolean }) {
  const grid = (defs: KpiDef[], cols: string) => (
    <div className={cn("grid grid-cols-2 gap-3", cols)}>
      {defs.map((d) => (
        <KpiCard key={d.label} def={d} cur={cur} prev={prev} compare={compare} />
      ))}
    </div>
  );
  return (
    <section aria-label="Indicadores" className="space-y-3">
      {grid(ROW_COUNTS, "lg:grid-cols-4")}
      {grid(ROW_RATES, "lg:grid-cols-4")}
      {grid(ROW_ANOMALIES, "lg:grid-cols-4")}
    </section>
  );
}
