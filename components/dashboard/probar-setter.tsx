"use client";

import { useRef, useState } from "react";
import { Loader2, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Turno {
  role: "user" | "assistant";
  content: string;
}

/** Separa la línea interna «FASE: …» del resto de la respuesta. */
function partir(texto: string) {
  const lineas = texto.split(/\r?\n/);
  let fase: string | null = null;
  const msgs: string[] = [];
  for (const l of lineas) {
    const m = /^\s*FASE\s*:\s*(.*)$/i.exec(l);
    if (m) fase = m[1].trim();
    else if (l.trim()) msgs.push(l.trim());
  }
  return { msgs, fase };
}

/** Chat de prueba: hablas como si fueras un lead, con el prompt y conocimiento del editor (guardados o no). */
export function ProbarSetter({ prompt, conocimiento }: { prompt: string; conocimiento: string }) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando) return;
    // Como en Instagram: mensajes seguidos del lead se juntan en un turno.
    const previos = turnos[turnos.length - 1]?.role === "user" ? turnos.slice(0, -1) : turnos;
    const ultimo = turnos[turnos.length - 1]?.role === "user" ? `${turnos[turnos.length - 1].content}\n${t}` : t;
    const siguiente: Turno[] = [...previos, { role: "user", content: ultimo }];
    setTurnos(siguiente);
    setTexto("");
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch("/api/probar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, conocimiento, mensajes: siguiente.slice(-50) }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error ?? "No se pudo responder");
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let resp = "";
      let fallo: string | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const linea = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!linea.trim()) continue;
          const ev = JSON.parse(linea);
          if (ev.t === "d") resp += ev.x;
          else if (ev.t === "err") fallo = ev.e;
        }
        if (resp) setTurnos([...siguiente, { role: "assistant", content: resp }]);
        fin.current?.scrollIntoView({ block: "end" });
      }
      if (fallo) throw new Error(fallo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo responder");
    }
    setEnviando(false);
    setTimeout(() => fin.current?.scrollIntoView({ block: "end" }), 50);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>Escribe como si fueras un lead. Usa el prompt y el conocimiento de las otras pestañas, aunque no estén guardados. No envía nada a Instagram.</span>
        <Button variant="ghost" size="sm" onClick={() => setTurnos([])} disabled={enviando || !turnos.length}>
          <RotateCcw /> Empezar de nuevo
        </Button>
      </div>
      <div className="flex h-[55dvh] flex-col gap-1 overflow-y-auto rounded-lg border bg-background p-4">
        {!turnos.length && (
          <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">
            Empieza como lo haría un lead real, por ejemplo: «sí, ya vi la clase de introducción».
          </p>
        )}
        {turnos.map((t, i) => {
          if (t.role === "user") {
            return (
              <div key={i} className="mt-2 flex flex-col items-start gap-1">
                {t.content.split("\n").map((l, j) => (
                  <div key={j} className="max-w-[80%] whitespace-pre-wrap rounded-3xl bg-muted px-3.5 py-2 text-sm">{l}</div>
                ))}
              </div>
            );
          }
          const { msgs, fase } = partir(t.content);
          return (
            <div key={i} className="mt-2 flex flex-col items-end gap-1">
              {msgs.map((l, j) => (
                <div key={j} className="max-w-[80%] whitespace-pre-wrap rounded-3xl bg-primary px-3.5 py-2 text-sm text-primary-foreground">{l}</div>
              ))}
              {fase && (
                <span className="rounded-full border bg-muted/60 px-2 py-px text-[10px] uppercase tracking-wide text-muted-foreground">FASE: {fase}</span>
              )}
            </div>
          );
        })}
        {enviando && turnos[turnos.length - 1]?.role === "user" && (
          <div className="mt-2 flex justify-end"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
        )}
        <div ref={fin} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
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
          placeholder="Escribe como el lead…"
          aria-label="Mensaje de prueba"
          className={cn("max-h-32 min-h-10 flex-1 resize-y rounded-2xl border bg-background px-3.5 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50")}
        />
        <Button size="icon" onClick={enviar} disabled={enviando || !texto.trim() || !prompt.trim()} aria-label="Enviar">
          {enviando ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </div>
    </div>
  );
}
