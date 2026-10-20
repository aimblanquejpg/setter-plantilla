"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TZ } from "@/lib/dates";
import { FASE_INFO } from "@/lib/fases";
import type { Fase } from "@/lib/types";

interface Msg {
  rol: "lead" | "setter";
  texto: string;
  fecha: string;
  fase?: string;
  detalle?: string;
  manual?: boolean;
}

const hora = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dia = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const claveDia = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date(iso));

/** Conversación de un lead con aspecto de DM de Instagram: lead a la izquierda, setter a la derecha. */
export function Conversacion({
  subscriberId,
  onCargada,
  responder = false,
}: {
  subscriberId: string;
  onCargada?: (pausado: boolean) => void;
  /** Muestra el cuadro para contestar a mano. */
  responder?: boolean;
}) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [error, setError] = useState(false);
  const [truncado, setTruncado] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errEnvio, setErrEnvio] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);
  const total = useRef(0);

  useEffect(() => {
    const ctl = new AbortController();
    let primera = true;
    setMsgs(null);
    setError(false);
    total.current = 0;
    const cargar = () =>
      fetch(`/api/conversaciones/${encodeURIComponent(subscriberId)}`, { signal: ctl.signal, cache: "no-store" })
        .then(async (r) => {
          if (r.status === 404) return { mensajes: [] as Msg[] };
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        })
        .then((j) => {
          setMsgs(j.mensajes as Msg[]);
          setTruncado(!!j.truncado);
          onCargada?.(!!j.pausado);
          primera = false;
        })
        .catch((e) => e?.name !== "AbortError" && primera && setError(true));
    cargar();
    // Mensajes nuevos sin recargar: se consulta cada 15 s mientras la pestaña está visible.
    const t = setInterval(() => document.visibilityState === "visible" && cargar(), 15_000);
    return () => {
      ctl.abort();
      clearInterval(t);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscriberId]);

  useEffect(() => {
    // Solo baja al final cuando llegan mensajes nuevos.
    if (msgs && msgs.length !== total.current) {
      total.current = msgs.length;
      fin.current?.scrollIntoView({ block: "end" });
    }
  }, [msgs]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    setErrEnvio(null);
    try {
      const r = await fetch(`/api/leads/${encodeURIComponent(subscriberId)}/responder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: t }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se pudo enviar");
      setTexto("");
      setMsgs((m) => [...(m ?? []), { rol: "setter", texto: t, fecha: new Date().toISOString(), manual: true }]);
      if (j.pausado) onCargada?.(true);
    } catch (e) {
      setErrEnvio(e instanceof Error ? e.message : "No se pudo enviar");
    }
    setEnviando(false);
  };

  const composer = responder && (
    <div className="sticky bottom-0 mt-3 border-t bg-card pt-3">
      {errEnvio && <p role="alert" className="mb-2 text-sm text-destructive">{errEnvio}</p>}
      <div className="flex items-end gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              enviar();
            }
          }}
          rows={1}
          maxLength={1000}
          placeholder="Escribe al lead… (pausa el setter para este lead)"
          aria-label="Responder a mano"
          className="max-h-32 min-h-10 flex-1 resize-y rounded-2xl border bg-background px-3.5 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <Button size="icon" onClick={enviar} disabled={enviando || !texto.trim()} aria-label="Enviar">
          {enviando ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </div>
    </div>
  );

  if (error) return <p className="text-sm text-destructive">No se ha podido cargar la conversación.</p>;
  if (!msgs)
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  if (!msgs.length)
    return (
      <>
        <p className="text-sm text-muted-foreground">Este lead no tiene mensajes guardados.</p>
        {composer}
      </>
    );

  return (
    <div className="flex flex-col gap-0.5" aria-label="Conversación">
      {truncado && <p className="pb-2 text-center text-xs text-muted-foreground">Mostrando solo los primeros mensajes.</p>}
      {msgs.map((m, i) => {
        const prev = msgs[i - 1];
        const sig = msgs[i + 1];
        const nuevoDia = !prev || claveDia(prev.fecha) !== claveDia(m.fecha);
        const ultimaDelGrupo = !sig || sig.rol !== m.rol || sig.fecha !== m.fecha;
        const setter = m.rol === "setter";
        return (
          <div key={i} className="flex flex-col">
            {nuevoDia && <div className="my-3 text-center text-xs capitalize text-muted-foreground">{dia.format(new Date(m.fecha))}</div>}
            <div className={cn("flex flex-col", setter ? "items-end" : "items-start", prev && prev.rol !== m.rol && !nuevoDia && "mt-2")}>
              {m.texto && (
                <div
                  className={cn(
                    "max-w-[80%] whitespace-pre-wrap break-words rounded-3xl px-3.5 py-2 text-sm",
                    setter ? (m.manual ? "bg-emerald-600 text-white" : "bg-primary text-primary-foreground") : "bg-muted text-foreground",
                  )}
                >
                  {m.texto}
                </div>
              )}
              {ultimaDelGrupo && (
                <div className="mt-0.5 flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
                  {m.manual && <span className="font-medium text-emerald-400">Tú</span>}
                  {m.fase && m.fase.toLowerCase() !== "ninguna" && <FaseTag fase={m.fase} detalle={m.detalle} />}
                  <time dateTime={m.fecha}>{hora.format(new Date(m.fecha))}</time>
                </div>
              )}
              {!ultimaDelGrupo && m.fase && m.fase.toLowerCase() !== "ninguna" && <FaseTag fase={m.fase} detalle={m.detalle} />}
            </div>
          </div>
        );
      })}
      <div ref={fin} />
      {composer}
    </div>
  );
}

function FaseTag({ fase, detalle }: { fase: string; detalle?: string }) {
  const k = fase.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const info = FASE_INFO[k as Fase];
  return (
    <span title={detalle} className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
      {info && <span className="size-1.5 rounded-full" style={{ background: info.color }} aria-hidden />}
      {info?.label ?? fase}
    </span>
  );
}
