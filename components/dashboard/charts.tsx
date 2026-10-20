"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDayKeyShort, fmtDuration } from "@/lib/dates";
import { FASE_INFO, FASES } from "@/lib/fases";
import type { DayPoint, Metrics } from "@/lib/metrics";

const AXIS = { fontSize: 11, fill: "oklch(0.7 0.02 265)" };
const GRID = "oklch(0.3 0.015 265 / 0.6)";
const C_LEADS = FASE_INFO.inicio.color;
const C_AGEND = FASE_INFO.agendado.color;

function TooltipBox({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-lg">{children}</div>;
}

export function DailyChart({ data }: { data: DayPoint[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Leads y agendados por día</CardTitle>
        <CardDescription>Cada lead cuenta en el día en que empezó; los agendados son los de esos leads</CardDescription>
        <div className="flex gap-4 pt-1 text-xs">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: C_LEADS }} />Leads</span>
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: C_AGEND }} />Agendados</span>
        </div>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Sin datos en este periodo</p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gLeads" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C_LEADS} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={C_LEADS} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="key" tickFormatter={fmtDayKeyShort} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ stroke: "oklch(0.7 0.02 265)", strokeDasharray: "3 3" }}
                  content={({ active, payload, label }) =>
                    active && payload?.length ? (
                      <TooltipBox>
                        <div className="mb-1 font-medium">{fmtDayKeyShort(String(label))}</div>
                        <div>Leads: <strong>{payload.find((p) => p.dataKey === "leads")?.value}</strong></div>
                        <div>Agendados: <strong>{payload.find((p) => p.dataKey === "agendados")?.value}</strong></div>
                      </TooltipBox>
                    ) : null
                  }
                />
                <Area type="monotone" dataKey="leads" stroke={C_LEADS} strokeWidth={2} fill="url(#gLeads)" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "oklch(0.185 0.014 265)" }} />
                <Area type="monotone" dataKey="agendados" stroke={C_AGEND} strokeWidth={2} fill="none" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "oklch(0.185 0.014 265)" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TimingChart({ m }: { m: Metrics }) {
  const rows = [
    { name: "Lead → Diagnóstico", ms: m.tiempos.inicioDiag, color: FASES[1].color },
    { name: "Diagnóstico → Oferta", ms: m.tiempos.diagOferta, color: FASES[2].color },
    { name: "Oferta → Agendado", ms: m.tiempos.ofertaAgendado, color: FASES[3].color },
  ];
  const data = rows.map((r) => ({ ...r, horas: r.ms === null ? 0 : r.ms / 3_600_000 }));
  const empty = rows.every((r) => r.ms === null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tiempo medio entre fases</CardTitle>
        <CardDescription>Media de los leads que han pasado por ambas fases</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Sin datos en este periodo</p>
        ) : (
          <>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} horizontal={false} />
                  <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} unit=" h" />
                  <YAxis type="category" dataKey="name" tick={AXIS} tickLine={false} axisLine={false} width={120} />
                  <Tooltip
                    cursor={{ fill: "oklch(0.7 0.02 265 / 0.08)" }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <TooltipBox>
                          <div className="font-medium">{payload[0].payload.name}</div>
                          <div>{fmtDuration(payload[0].payload.ms)}</div>
                        </TooltipBox>
                      ) : null
                    }
                  />
                  <Bar dataKey="horas" radius={[0, 4, 4, 0]} barSize={20}>
                    {data.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-3">
              {rows.map((r) => (
                <li key={r.name} className="flex justify-between gap-2 sm:block">
                  <span className="text-xs text-muted-foreground">{r.name}</span>
                  <div className="font-medium tabular-nums">{fmtDuration(r.ms)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
