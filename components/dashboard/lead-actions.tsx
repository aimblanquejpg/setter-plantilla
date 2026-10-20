"use client";

import { useState } from "react";
import { CalendarCheck, Loader2, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

async function post(url: string, body: unknown): Promise<void> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Ha fallado la acción");
}

/** Botones «Marcar como agendado» y «Pausar/Reactivar setter» de un lead. */
export function LeadActions({
  cuentaId,
  subscriberId,
  agendado,
  pausado,
  onAgendado,
  onPausa,
  size = "sm",
}: {
  cuentaId: string;
  subscriberId: string;
  agendado: boolean;
  pausado: boolean;
  onAgendado: () => void;
  onPausa: (pausado: boolean) => void;
  size?: "sm" | "default";
}) {
  const [busy, setBusy] = useState<"agendar" | "pausa" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = encodeURIComponent(subscriberId);

  const agendar = async () => {
    if (!window.confirm("¿Marcar este lead como agendado? Se actualizará también ManyChat.")) return;
    setBusy("agendar");
    setError(null);
    try {
      await post(`/api/leads/${id}/agendar`, { cuenta_id: cuentaId });
      onAgendado();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ha fallado la acción");
    }
    setBusy(null);
  };

  const pausa = async () => {
    setBusy("pausa");
    setError(null);
    try {
      await post(`/api/leads/${id}/pausa`, { pausado: !pausado });
      onPausa(!pausado);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ha fallado la acción");
    }
    setBusy(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        {!agendado && (
          <Button size={size} variant="outline" onClick={agendar} disabled={busy !== null}>
            {busy === "agendar" ? <Loader2 className="animate-spin" /> : <CalendarCheck />} Marcar como agendado
          </Button>
        )}
        <Button size={size} variant="outline" onClick={pausa} disabled={busy !== null}>
          {busy === "pausa" ? <Loader2 className="animate-spin" /> : pausado ? <Play /> : <Pause />}
          {pausado ? "Reactivar setter" : "Pausar setter"}
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function PausadoBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-xs text-amber-400">
      <Pause className="size-3" /> Pausado
    </span>
  );
}
