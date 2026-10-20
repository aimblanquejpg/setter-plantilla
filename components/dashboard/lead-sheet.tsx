"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { createClient } from "@/lib/supabase/client";
import { fmtDateTime, fmtDuration } from "@/lib/dates";
import { FASE_INFO } from "@/lib/fases";
import type { Evento, Lead } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LeadActions, PausadoBadge } from "./lead-actions";
import { Conversacion } from "./conversacion";
import { FaseBadge } from "./leads-table";
import { LeadNombre } from "./nombres";

export function LeadSheet({
  lead,
  cuentaNombre,
  refreshKey,
  pausado,
  onAgendado,
  onPausa,
  onClose,
}: {
  lead: Lead | null;
  cuentaNombre: string;
  /** Cambia cuando llegan datos nuevos (Realtime) para recargar el timeline. */
  refreshKey: number;
  pausado: boolean;
  onAgendado: () => void;
  onPausa: (pausado: boolean) => void;
  onClose: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [vista, setVista] = useState<"chat" | "eventos">("chat");
  const subId0 = lead?.subscriber_id;
  useEffect(() => setVista("chat"), [subId0]);

  const cuentaId = lead?.cuenta_id;
  const subId = lead?.subscriber_id;

  useEffect(() => {
    if (!cuentaId || !subId) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    supabase
      .from("eventos")
      .select("id, cuenta_id, subscriber_id, evento, detalle, fecha_hora")
      .eq("cuenta_id", cuentaId)
      .eq("subscriber_id", subId)
      .order("fecha_hora", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setError(true);
        else setEventos((data ?? []) as Evento[]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, cuentaId, subId, refreshKey]);

  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg">
        {lead && (
          <>
            <div className="space-y-2 pr-8">
              <SheetTitle className="text-base"><LeadNombre id={lead.subscriber_id} /></SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-2">
                <span>{cuentaNombre}</span>
                <FaseBadge lead={lead} />
                {pausado && <PausadoBadge />}
              </SheetDescription>
            </div>

            <LeadActions
              cuentaId={lead.cuenta_id}
              subscriberId={lead.subscriber_id}
              agendado={!!lead.agendado}
              pausado={pausado}
              onAgendado={onAgendado}
              onPausa={onPausa}
            />

            <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-card p-3 text-sm">
              <Item label="Inicio" value={fmtDateTime(lead.inicio)} />
              <Item label="Diagnosticado" value={fmtDateTime(lead.diagnosticado)} />
              <Item label="Oferta" value={fmtDateTime(lead.oferta)} />
              <Item label="Agendado" value={fmtDateTime(lead.agendado)} />
              <Item label="Última actividad" value={fmtDateTime(lead.ultima_actividad)} />
              <Item
                label="Inicio → Agendado"
                value={lead.inicio && lead.agendado ? fmtDuration(new Date(lead.agendado).getTime() - new Date(lead.inicio).getTime()) : "—"}
              />
            </dl>

            <div role="tablist" aria-label="Vista del lead" className="flex gap-1 border-b">
              {(["chat", "eventos"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  type="button"
                  aria-selected={vista === v}
                  onClick={() => setVista(v)}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    vista === v ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {v === "chat" ? "Conversación" : "Timeline de eventos"}
                </button>
              ))}
            </div>
            <div className="-mr-2 flex-1 overflow-y-auto pr-2">
              {vista === "chat" ? (
                <Conversacion key={lead.subscriber_id} subscriberId={lead.subscriber_id} responder onCargada={(p) => p !== pausado && onPausa?.(p)} />
              ) : loading && !eventos.length ? (
                <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
              ) : error ? (
                <p className="text-sm text-destructive">No se han podido cargar los eventos.</p>
              ) : !eventos.length ? (
                <p className="text-sm text-muted-foreground">Este lead no tiene eventos registrados.</p>
              ) : (
                <ol className="relative ml-2 space-y-5 border-l pl-5">
                  {eventos.map((e) => {
                    const f = FASE_INFO[e.evento];
                    return (
                      <li key={e.id} className="relative">
                        <span
                          className="absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-background"
                          style={{ background: f?.color ?? "var(--muted-foreground)" }}
                          aria-hidden
                        />
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="text-sm font-medium">{f?.label ?? e.evento}</span>
                          <time className="text-xs text-muted-foreground">{fmtDateTime(e.fecha_hora)}</time>
                        </div>
                        {e.detalle && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{e.detalle}</p>}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
