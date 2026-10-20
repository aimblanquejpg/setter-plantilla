"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessageSquare, Pause, Play, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { TZ } from "@/lib/dates";
import { FASE_INFO } from "@/lib/fases";
import type { Fase } from "@/lib/types";
import { Conversacion } from "./conversacion";
import { PausadoBadge } from "./lead-actions";
import { LeadNombre, useNombres } from "./nombres";

interface Item {
  id: string;
  mensajes: number;
  actualizada: string;
  ultimo_mensaje: { rol: "lead" | "setter"; texto: string } | null;
  fase: string | null;
  pausado: boolean;
}


const fHora = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fDia = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, day: "2-digit", month: "short" });
const clave = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);

/** Hora si es de hoy, fecha corta si no. */
function fechaCorta(iso: string) {
  const d = new Date(iso);
  return clave(d) === clave(new Date()) ? fHora.format(d) : fDia.format(d);
}

function FaseChip({ fase }: { fase: string }) {
  const k = fase.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const info = FASE_INFO[k as Fase];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
      {info && <span className="size-1.5 rounded-full" style={{ background: info.color }} aria-hidden />}
      {info?.label ?? fase}
    </span>
  );
}

export function Bandeja({ inicial }: { inicial?: string | null }) {
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(inicial ?? null);
  const [pausadoSel, setPausadoSel] = useState(false);
  const req = useRef(0);
  const { setter, recargar: recargarNombres } = useNombres();

  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), 350);
    return () => clearTimeout(t);
  }, [busqueda]);

  const cargar = useCallback(
    async (offset: number) => {
      const id = ++req.current;
      setCargando(true);
      setError(false);
      try {
        const sp = new URLSearchParams({ offset: String(offset), limite: "40" });
        if (q) sp.set("q", q);
        const r = await fetch(`/api/conversaciones?${sp}`, { cache: "no-store" });
        if (!r.ok) throw new Error();
        const j = await r.json();
        if (id !== req.current) return;
        if (offset === 0) recargarNombres();
        setItems((prev) => (offset === 0 ? j.conversaciones : [...prev, ...j.conversaciones]));
        setTotal(j.total);
        setHayMas(!!j.hay_mas);
      } catch {
        if (id === req.current) setError(true);
      }
      if (id === req.current) setCargando(false);
    },
    [q, recargarNombres],
  );

  useEffect(() => {
    cargar(0);
  }, [cargar]);

  const actual = items.find((i) => i.id === sel);

  return (
    <div className="grid h-[calc(100dvh-12rem)] min-h-[28rem] overflow-hidden rounded-xl border bg-card md:grid-cols-[20rem_1fr]">
      <div className={cn("flex min-h-0 flex-col border-r", sel && "hidden md:flex")}>
        <div className="relative border-b p-3">
          <Search className="pointer-events-none absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por nombre o mensaje…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar conversaciones" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && (
            <div role="alert" className="m-3 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
              No se han podido cargar.
              <Button size="sm" variant="outline" onClick={() => cargar(0)}>Reintentar</Button>
            </div>
          )}
          {!error && !cargando && !items.length && <p className="p-6 text-center text-sm text-muted-foreground">No hay conversaciones.</p>}
          <ul>
            {items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSel(i.id);
                    setPausadoSel(i.pausado);
                  }}
                  className={cn(
                    "w-full border-b px-4 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none",
                    sel === i.id && "bg-accent/60",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <LeadNombre id={i.id} className="truncate text-sm" />
                    <time className="shrink-0 text-[11px] text-muted-foreground">{fechaCorta(i.actualizada)}</time>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {i.ultimo_mensaje ? `${i.ultimo_mensaje.rol === "setter" ? `${setter}: ` : ""}${i.ultimo_mensaje.texto}` : "Sin mensajes"}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {i.fase && i.fase.toLowerCase() !== "ninguna" && <FaseChip fase={i.fase} />}
                    {i.pausado && <PausadoBadge />}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {cargando && <div className="flex justify-center py-4"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>}
          {hayMas && !cargando && (
            <div className="flex justify-center p-3">
              <Button variant="ghost" size="sm" onClick={() => cargar(items.length)}>Ver más ({total - items.length} restantes)</Button>
            </div>
          )}
        </div>
      </div>

      <div className={cn("flex min-h-0 flex-col", !sel && "hidden md:flex")}>
        {sel ? (
          <>
            <div className="flex items-center gap-3 border-b px-4 py-3">
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSel(null)} aria-label="Volver a la lista">
                <ArrowLeft />
              </Button>
              <LeadNombre id={sel} className="text-sm" />
              {actual?.fase && actual.fase.toLowerCase() !== "ninguna" && <FaseChip fase={actual.fase} />}
              {pausadoSel && <PausadoBadge />}
              <BotonPausa
                key={sel}
                subscriberId={sel}
                pausado={pausadoSel}
                onCambio={(p) => {
                  setPausadoSel(p);
                  setItems((prev) => prev.map((x) => (x.id === sel ? { ...x, pausado: p } : x)));
                }}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <Conversacion key={sel} subscriberId={sel} onCargada={setPausadoSel} responder />
            </div>
          </>
        ) : (
          <div className="grid flex-1 place-items-center text-sm text-muted-foreground">
            <div className="flex flex-col items-center gap-2">
              <MessageSquare className="size-8 opacity-50" />
              Elige una conversación
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pausar / reactivar el setter para el lead abierto (actualiza ManyChat). */
function BotonPausa({ subscriberId, pausado, onCambio }: { subscriberId: string; pausado: boolean; onCambio: (p: boolean) => void }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cambiar = async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch(`/api/leads/${encodeURIComponent(subscriberId)}/pausa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pausado: !pausado }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se pudo cambiar");
      onCambio(!pausado);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar");
    }
    setCargando(false);
  };
  return (
    <div className="ml-auto flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <Button size="sm" variant={pausado ? "default" : "outline"} onClick={cambiar} disabled={cargando}>
        {cargando ? <Loader2 className="animate-spin" /> : pausado ? <Play /> : <Pause />}
        {pausado ? "Reactivar setter" : "Pausar setter"}
      </Button>
    </div>
  );
}
