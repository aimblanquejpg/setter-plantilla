"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LeadNombre } from "./nombres";

interface Aviso {
  id: string | number;
  subscriber_id: string;
  evento: "diagnosticado" | "oferta" | "agendado";
  detalle: string | null;
  fecha_hora: string;
}

const TEXTO: Record<Aviso["evento"], { icono: string; texto: string }> = {
  agendado: { icono: "📅", texto: "ha agendado la llamada" },
  oferta: { icono: "🔥", texto: "ha recibido la oferta de llamada" },
  diagnosticado: { icono: "🔶", texto: "está diagnosticado" },
};
const CLAVE = "setter-dashboard:avisos-vistos";

function haceCuanto(iso: string) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 60) return `hace ${Math.max(min, 1)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

/** Campana con los últimos leads calientes y agendas. Marca como vistos al abrirla. */
export function Avisos({ onAbrir }: { onAbrir: (subscriberId: string) => void }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [visto, setVisto] = useState<string>("");
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => {
    fetch("/api/avisos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setAvisos(j.avisos))
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      setVisto(localStorage.getItem(CLAVE) ?? "");
    } catch {
      /* sin almacenamiento */
    }
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  useEffect(() => {
    if (!abierto) return;
    const f = (e: MouseEvent) => caja.current && !caja.current.contains(e.target as Node) && setAbierto(false);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [abierto]);

  const nuevos = avisos.filter((a) => a.fecha_hora > visto).length;

  const abrir = () => {
    setAbierto((v) => !v);
    const ultimo = avisos[0]?.fecha_hora;
    if (ultimo) {
      setVisto(ultimo);
      try {
        localStorage.setItem(CLAVE, ultimo);
      } catch {
        /* sin almacenamiento */
      }
    }
  };

  return (
    <div className="relative" ref={caja}>
      <Button variant="ghost" size="icon" onClick={abrir} aria-label={`Avisos${nuevos ? ` (${nuevos} nuevos)` : ""}`} aria-expanded={abierto}>
        <Bell />
        {nuevos > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {nuevos > 9 ? "9+" : nuevos}
          </span>
        )}
      </Button>
      {abierto && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-card shadow-xl">
          <p className="border-b px-4 py-2.5 text-sm font-semibold">Avisos</p>
          {!avisos.length ? (
            <p className="p-4 text-sm text-muted-foreground">Todavía no hay leads calientes ni agendas.</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {avisos.map((a) => {
                const t = TEXTO[a.evento];
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setAbierto(false);
                        onAbrir(a.subscriber_id);
                      }}
                      className={cn("flex w-full gap-3 border-b px-4 py-3 text-left text-sm hover:bg-accent/50", a.evento === "agendado" && "bg-emerald-500/5")}
                    >
                      <span aria-hidden>{t.icono}</span>
                      <span className="min-w-0 flex-1">
                        <LeadNombre id={a.subscriber_id} /> <span className="text-muted-foreground">{t.texto}</span>
                        {a.detalle && <span className="block truncate text-xs text-muted-foreground">{a.detalle}</span>}
                        <span className="block text-[11px] text-muted-foreground">{haceCuanto(a.fecha_hora)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
