"use client";

import { useCallback, useEffect, useState } from "react";
import { Flame, Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/dates";
import { FASE_INFO } from "@/lib/fases";
import type { Fase, Lead } from "@/lib/types";
import { LeadActions, PausadoBadge } from "./lead-actions";
import { LeadNombre } from "./nombres";

export interface LeadCaliente extends Lead {
  fase: Fase;
  desde: string;
  pausado: boolean;
}

export function tiempoSin(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.floor((ahora - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} d`;
}

export function Calientes({
  nombre,
  showCuenta,
  scope,
  refreshKey,
  pausados,
  onOpen,
  onAgendado,
  onPausa,
}: {
  nombre: (id: string) => string;
  showCuenta: boolean;
  scope: string;
  refreshKey: number;
  pausados: Set<string>;
  onOpen: (l: Lead) => void;
  onAgendado: () => void;
  onPausa: (subscriberId: string, pausado: boolean) => void;
}) {
  const [leads, setLeads] = useState<LeadCaliente[] | null>(null);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    setError(false);
    try {
      const r = await fetch("/api/leads/calientes", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setLeads((await r.json()).leads);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar, refreshKey]);

  if (error)
    return (
      <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
        No se han podido cargar los leads calientes.
        <Button size="sm" variant="outline" onClick={cargar}>Reintentar</Button>
      </div>
    );
  if (!leads) return <div className="flex justify-center py-10"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
  const visibles = leads.filter((l) => !l.agendado && (scope === "all" || l.cuenta_id === scope));
  if (!visibles.length)
    return (
      <Card className="items-center gap-2 py-12 text-center text-sm text-muted-foreground">
        <Flame className="size-8 opacity-50" />
        No hay leads calientes pendientes.
      </Card>
    );

  return (
    <ul className="space-y-2">
      {visibles.map((l) => {
        const f = FASE_INFO[l.fase];
        const pausado = pausados.has(l.subscriber_id);
        return (
          <li key={`${l.cuenta_id}:${l.subscriber_id}`} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <LeadNombre id={l.subscriber_id} className="text-sm" />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-2 py-0.5 text-xs">
                    <span className="size-2 rounded-full" style={{ background: f.color }} aria-hidden />
                    {f.label}
                  </span>
                  {pausado && <PausadoBadge />}
                  {showCuenta && <span className="text-xs text-muted-foreground">{nombre(l.cuenta_id)}</span>}
                </div>
                <p className="text-sm text-muted-foreground">
                  Sin avanzar desde hace <strong className="text-foreground">{tiempoSin(l.desde)}</strong> · {f.label} el {fmtDateTime(l.desde)}
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onOpen(l)}>
                <MessageSquare /> Ver conversación
              </Button>
            </div>
            <div className="mt-3">
              <LeadActions
                cuentaId={l.cuenta_id}
                subscriberId={l.subscriber_id}
                agendado={false}
                pausado={pausado}
                onAgendado={() => {
                  setLeads((prev) => prev?.filter((x) => x.subscriber_id !== l.subscriber_id) ?? prev);
                  onAgendado();
                }}
                onPausa={(p) => onPausa(l.subscriber_id, p)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
