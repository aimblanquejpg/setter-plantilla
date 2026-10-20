"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/dates";
import { FASES, FASE_INFO, faseActual } from "@/lib/fases";
import type { Lead } from "@/lib/types";
import { fmtInt } from "./format";
import { PausadoBadge } from "./lead-actions";
import { LeadNombre, textoLead, useNombres } from "./nombres";

const PAGE_SIZE = 25;

export function FaseBadge({ lead }: { lead: Lead }) {
  const f = FASE_INFO[faseActual(lead)];
  return (
    <Badge className="border-transparent bg-muted/60">
      <span className="size-2 rounded-full" style={{ background: f.color }} aria-hidden />
      {f.label}
    </Badge>
  );
}

export function filterLeads(
  leads: Lead[],
  q: string,
  fase: string,
  nombre: (id: string) => string,
  nombreLead: (id: string) => string = () => "",
) {
  const term = q.trim().toLowerCase();
  return leads
    .filter((l) => fase === "todas" || faseActual(l) === fase)
    .filter((l) => !term || l.subscriber_id.toLowerCase().includes(term) || nombreLead(l.subscriber_id).toLowerCase().includes(term) || nombre(l.cuenta_id).toLowerCase().includes(term))
    .sort((a, b) => (b.ultima_actividad ?? b.inicio ?? "").localeCompare(a.ultima_actividad ?? a.inicio ?? ""));
}

export function LeadsTable({
  leads,
  showCuenta,
  nombre,
  pausados,
  onSelect,
  onExport,
  search,
  setSearch,
  fase,
  setFase,
}: {
  leads: Lead[];
  showCuenta: boolean;
  nombre: (id: string) => string;
  pausados: Set<string>;
  onSelect: (l: Lead) => void;
  onExport: () => void;
  search: string;
  setSearch: (s: string) => void;
  fase: string;
  setFase: (s: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { leads: nombresLeads } = useNombres();
  const rows = useMemo(
    () => filterLeads(leads, search, fase, nombre, (id) => textoLead(nombresLeads, id)),
    [leads, search, fase, nombre, nombresLeads],
  );
  const visible = rows.slice(0, limit);

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex items-center justify-between">
          <CardTitle>Leads <span className="font-normal text-muted-foreground">({fmtInt(rows.length)})</span></CardTitle>
          <Button variant="outline" size="sm" onClick={onExport} disabled={!rows.length}>
            Exportar CSV
          </Button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar por ID de subscriber…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="Buscar leads"
            />
          </div>
          <Select
            value={fase}
            onValueChange={(v) => {
              setFase(v);
              setLimit(PAGE_SIZE);
            }}
          >
            <SelectTrigger className="sm:w-52" aria-label="Filtrar por fase">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las fases</SelectItem>
              {FASES.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Subscriber</TableHead>
              {showCuenta && <TableHead className="hidden md:table-cell">Cuenta</TableHead>}
              <TableHead>Fase</TableHead>
              <TableHead>Inicio</TableHead>
              <TableHead className="hidden lg:table-cell">Diagnosticado</TableHead>
              <TableHead className="hidden lg:table-cell">Oferta</TableHead>
              <TableHead className="hidden lg:table-cell">Agendado</TableHead>
              <TableHead className="hidden sm:table-cell pr-5">Última actividad</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((l) => (
              <TableRow
                key={`${l.cuenta_id}:${l.subscriber_id}`}
                tabIndex={0}
                role="button"
                onClick={() => onSelect(l)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(l))}
                className="cursor-pointer hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
              >
                <TableCell className="pl-5 font-mono text-xs">
                  <span className="flex flex-wrap items-center gap-2"><LeadNombre id={l.subscriber_id} />{pausados.has(l.subscriber_id) && <PausadoBadge />}</span>
                </TableCell>
                {showCuenta && <TableCell className="hidden md:table-cell">{nombre(l.cuenta_id)}</TableCell>}
                <TableCell><FaseBadge lead={l} /></TableCell>
                <TableCell className="text-muted-foreground">{fmtDateTime(l.inicio)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{fmtDateTime(l.diagnosticado)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{fmtDateTime(l.oferta)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{fmtDateTime(l.agendado)}</TableCell>
                <TableCell className="hidden pr-5 text-muted-foreground sm:table-cell">{fmtDateTime(l.ultima_actividad)}</TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  No hay leads que coincidan.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {rows.length > visible.length && (
          <div className="flex justify-center pt-4">
            <Button variant="ghost" size="sm" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              Ver más ({fmtInt(rows.length - visible.length)} restantes)
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
