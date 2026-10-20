import { fmtIsoMadrid } from "./dates";
import { FASE_INFO, faseActual } from "./fases";
import type { Lead } from "./types";

function cell(v: string): string {
  // Evita inyección de fórmulas al abrir en Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function leadsToCsv(leads: Lead[], nombreCuenta: (id: string) => string): string {
  const header = ["Cuenta", "Subscriber ID", "Fase actual", "Inicio", "Diagnosticado", "Oferta", "Agendado", "Última actividad"];
  const rows = leads.map((l) => [
    nombreCuenta(l.cuenta_id),
    l.subscriber_id,
    FASE_INFO[faseActual(l)].label,
    fmtIsoMadrid(l.inicio),
    fmtIsoMadrid(l.diagnosticado),
    fmtIsoMadrid(l.oferta),
    fmtIsoMadrid(l.agendado),
    fmtIsoMadrid(l.ultima_actividad),
  ]);
  // Separador ";" y BOM: Excel en español lo abre bien con tildes.
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

export function downloadCsv(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
