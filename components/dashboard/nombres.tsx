"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

interface DatosLead {
  nombre: string;
  username: string;
  foto: string;
  canal?: string;
}
interface Ctx {
  setter: string;
  leads: Record<string, DatosLead>;
  recargar: () => void;
}

const NombresCtx = createContext<Ctx>({ setter: "Setter", leads: {}, recargar: () => {} });

export function NombresProvider({ children }: { children: ReactNode }) {
  const [setter, setSetter] = useState("Setter");
  const [leads, setLeads] = useState<Record<string, DatosLead>>({});
  const recargar = useCallback(async () => {
    try {
      const r = await fetch("/api/nombres", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setSetter(j.setter || "Setter");
      setLeads(j.leads ?? {});
    } catch {
      /* sin nombres: se muestran los IDs */
    }
  }, []);
  useEffect(() => {
    recargar();
    // Los leads nuevos llegan mientras el panel está abierto: refresca cada minuto y al volver a la pestaña.
    const t = setInterval(recargar, 60_000);
    const alVolver = () => document.visibilityState === "visible" && recargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [recargar]);
  return <NombresCtx.Provider value={{ setter, leads, recargar }}>{children}</NombresCtx.Provider>;
}

export const useNombres = () => useContext(NombresCtx);

/** Texto para buscar: nombre + @usuario. */
export function textoLead(leads: Record<string, DatosLead>, id: string) {
  const d = leads[id];
  return d ? `${d.nombre} ${d.username}` : "";
}

/** Nombre del lead con su @usuario; si no se conoce, el ID. */
export function LeadNombre({ id, className }: { id: string; className?: string }) {
  const d = useNombres().leads[id];
  if (!d || (!d.nombre && !d.username)) return <span className={`font-mono ${className ?? ""}`}>{id}</span>;
  const wa = d.canal === "whatsapp";
  const usuario = wa ? d.username : `@${d.username}`;
  return (
    <span className={`inline-flex min-w-0 items-baseline gap-1.5 ${className ?? ""}`} title={`ID ${id}`}>
      <span className="truncate font-medium">{d.nombre || usuario}</span>
      {d.nombre && d.username && <span className="truncate text-xs text-muted-foreground">{usuario}</span>}
      {wa && <span className="shrink-0 rounded bg-emerald-500/15 px-1 text-[10px] font-medium text-emerald-400">WA</span>}
    </span>
  );
}
